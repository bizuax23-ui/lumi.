/* Text extraction for every supported upload type. Pure Node (no Next APIs) so it is unit-testable. */
import JSZip from "jszip";

export type DocKind = "pdf" | "image" | "docx" | "pptx" | "text";

export type ExtractedPage = { page: number; text: string };

export type ExtractResult = {
  pages: ExtractedPage[];
  method: string; // pdf-text | docx | pptx | text | ocr-tesseract | ocr-ai
  needsOcr: boolean; // true when the file has (almost) no selectable text
  warnings: string[];
};

export const ACCEPTED: Record<string, DocKind> = {
  "application/pdf": "pdf",
  "image/jpeg": "image",
  "image/png": "image",
  "image/webp": "image",
  "image/gif": "image",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  "text/plain": "text",
  "text/markdown": "text",
};

const EXT_TO_MIME: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  txt: "text/plain",
  md: "text/markdown",
};

/** Resolve a reliable MIME type from the browser-provided type and the file extension. */
export function resolveMime(fileName: string, provided: string): string | null {
  if (ACCEPTED[provided]) return provided;
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  return EXT_TO_MIME[ext] ?? null;
}

/** Magic-byte sniffing so a renamed executable cannot pose as a PDF/image. */
export function sniffMatches(buf: Buffer, mime: string): boolean {
  const head = buf.subarray(0, 12);
  switch (mime) {
    case "application/pdf":
      return head.subarray(0, 5).toString("latin1") === "%PDF-";
    case "image/png":
      return head[0] === 0x89 && head.subarray(1, 4).toString("latin1") === "PNG";
    case "image/jpeg":
      return head[0] === 0xff && head[1] === 0xd8;
    case "image/gif":
      return head.subarray(0, 3).toString("latin1") === "GIF";
    case "image/webp":
      return head.subarray(0, 4).toString("latin1") === "RIFF" && head.subarray(8, 12).toString("latin1") === "WEBP";
    case "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    case "application/vnd.openxmlformats-officedocument.presentationml.presentation":
      return head[0] === 0x50 && head[1] === 0x4b; // ZIP
    case "text/plain":
    case "text/markdown":
      return !buf.subarray(0, 4096).includes(0);
    default:
      return false;
  }
}

export function cleanText(s: string): string {
  return s
    .replace(/\r\n?/g, "\n")
    .replace(/­/g, "") // soft hyphen
    .replace(/[\t\f\v ]+/g, " ")
    .replace(/(\p{L})-\n(\p{Ll})/gu, "$1$2") // re-join words hyphenated across lines
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/* ── PDF ─────────────────────────────────────────────────────────────────── */
export async function extractPdf(buf: Buffer): Promise<ExtractResult> {
  const { getDocumentProxy, extractTextItems } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(buf));
  const { items, totalPages } = await extractTextItems(pdf);
  const pages: ExtractedPage[] = [];
  for (let i = 0; i < totalPages; i++) {
    // Rebuild lines from positioned text items (keeps headings on their own line).
    const pageItems = (items[i] ?? []) as unknown as { str?: string; text?: string; transform?: number[]; y?: number; hasEOL?: boolean }[];
    let text = "";
    let lastY: number | null = null;
    for (const it of pageItems) {
      const str = it.str ?? it.text ?? "";
      const y = it.transform?.[5] ?? it.y ?? null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 2 && !text.endsWith("\n")) text += "\n";
      text += str;
      if (it.hasEOL) text += "\n";
      else if (str && !str.endsWith(" ")) text += " ";
      if (y !== null) lastY = y;
    }
    pages.push({ page: i + 1, text: cleanText(text) });
  }
  const chars = pages.reduce((a, p) => a + p.text.length, 0);
  const needsOcr = totalPages > 0 && chars / totalPages < 40;
  return {
    pages,
    method: "pdf-text",
    needsOcr,
    warnings: needsOcr ? ["El PDF parece escaneado: no contiene texto seleccionable."] : [],
  };
}

/* ── DOCX (keeps heading structure as markdown) ──────────────────────────── */
function htmlToStructuredText(html: string): string {
  return cleanText(
    html
      .replace(/<h1[^>]*>/gi, "\n# ")
      .replace(/<h2[^>]*>/gi, "\n## ")
      .replace(/<h3[^>]*>/gi, "\n### ")
      .replace(/<h[4-6][^>]*>/gi, "\n#### ")
      .replace(/<\/h[1-6]>/gi, "\n")
      .replace(/<li[^>]*>/gi, "\n- ")
      .replace(/<\/(p|li|tr|table|ul|ol)>/gi, "\n")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/t[dh]>/gi, " | ")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'"),
  );
}

/** Split long flowing text into pseudo-pages (~450 words), preferring heading boundaries. */
export function paginate(text: string, wordsPerPage = 450): ExtractedPage[] {
  const blocks = text.split(/\n(?=#{1,3} )|\n\n/);
  const pages: ExtractedPage[] = [];
  let buf: string[] = [];
  let count = 0;
  for (const b of blocks) {
    const n = b.split(/\s+/).filter(Boolean).length;
    if (count > 0 && count + n > wordsPerPage) {
      pages.push({ page: pages.length + 1, text: buf.join("\n\n").trim() });
      buf = [];
      count = 0;
    }
    buf.push(b.trim());
    count += n;
  }
  if (buf.length) pages.push({ page: pages.length + 1, text: buf.join("\n\n").trim() });
  return pages.filter((p) => p.text.length > 0);
}

export async function extractDocx(buf: Buffer): Promise<ExtractResult> {
  const mammoth = await import("mammoth");
  const { value, messages } = await mammoth.convertToHtml({ buffer: buf });
  const text = htmlToStructuredText(value);
  return {
    pages: paginate(text),
    method: "docx",
    needsOcr: text.length < 20,
    warnings: messages.filter((m) => m.type === "error").map((m) => m.message).slice(0, 3),
  };
}

/* ── PPTX (one page per slide, speaker notes appended) ───────────────────── */
function decodeXml(s: string) {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function slideXmlToText(xml: string): string {
  const paragraphs = xml.split(/<a:p[ >]/).slice(1);
  return paragraphs
    .map((p) => [...p.matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map((m) => decodeXml(m[1])).join(""))
    .map((l) => l.trim())
    .filter(Boolean)
    .join("\n");
}

export async function extractPptx(buf: Buffer): Promise<ExtractResult> {
  const zip = await JSZip.loadAsync(buf);
  const slideFiles = Object.keys(zip.files)
    .filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f))
    .sort((a, b) => Number(a.match(/(\d+)\.xml$/)![1]) - Number(b.match(/(\d+)\.xml$/)![1]));
  const pages: ExtractedPage[] = [];
  for (const f of slideFiles) {
    const n = Number(f.match(/(\d+)\.xml$/)![1]);
    const xml = await zip.file(f)!.async("string");
    let text = slideXmlToText(xml);
    const lines = text.split("\n");
    if (lines.length > 0 && lines[0].length < 90) lines[0] = `## ${lines[0]}`;
    text = lines.join("\n");
    const notes = zip.file(`ppt/notesSlides/notesSlide${n}.xml`);
    if (notes) {
      const notesText = slideXmlToText(await notes.async("string")).replace(/^\d+$/gm, "").trim();
      if (notesText) text += `\n\nNotas: ${notesText}`;
    }
    pages.push({ page: pages.length + 1, text: cleanText(text) });
  }
  const chars = pages.reduce((a, p) => a + p.text.length, 0);
  return {
    pages,
    method: "pptx",
    needsOcr: pages.length > 0 && chars / pages.length < 10,
    warnings: [],
  };
}

/* ── Plain text / Markdown ───────────────────────────────────────────────── */
export function extractPlainText(buf: Buffer): ExtractResult {
  const text = cleanText(buf.toString("utf8"));
  return { pages: paginate(text), method: "text", needsOcr: false, warnings: [] };
}

export async function extractByKind(kind: DocKind, buf: Buffer): Promise<ExtractResult> {
  switch (kind) {
    case "pdf":
      return extractPdf(buf);
    case "docx":
      return extractDocx(buf);
    case "pptx":
      return extractPptx(buf);
    case "text":
      return extractPlainText(buf);
    case "image":
      return { pages: [], method: "image", needsOcr: true, warnings: [] };
  }
}

/** Split pages into retrieval chunks (~1200 chars) that remember their page and current heading. */
export function chunkPages(pages: ExtractedPage[], maxChars = 1200): { page: number; heading: string; content: string }[] {
  const chunks: { page: number; heading: string; content: string }[] = [];
  let heading = "";
  for (const p of pages) {
    const paras = p.text.split(/\n{1,2}/);
    let buf = "";
    for (const para of paras) {
      const h = para.match(/^#{1,4}\s+(.+)/);
      if (h) heading = h[1].trim();
      if (buf && buf.length + para.length > maxChars) {
        chunks.push({ page: p.page, heading, content: buf.trim() });
        buf = "";
      }
      buf += (buf ? "\n" : "") + para;
    }
    if (buf.trim()) chunks.push({ page: p.page, heading, content: buf.trim() });
  }
  return chunks;
}
