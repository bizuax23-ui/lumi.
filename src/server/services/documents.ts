import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, or, sql } from "drizzle-orm";
import { getDb, schema } from "@/server/db";
import type { DocumentRow } from "@/server/db/schema";
import { getStorage } from "@/server/storage";
import { getAI, engineLabel } from "@/server/ai";
import { env } from "@/server/env";
import { ACCEPTED, chunkPages, cleanText, extractByKind, paginate, sniffMatches, type DocKind, type ExtractedPage } from "@/server/ingest/extract";
import { ocrImagesWithTesseract } from "@/server/ingest/ocr";
import { analyzeDocument, type LocalAnalysis } from "@/server/nlp/analyze";
import { contentHash, minhash } from "@/server/moderation/similarity";
import { normalizeText } from "@/lib/utils";
import { recordEvent } from "./events";

export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_IMAGES = 20;

export type NewFile = { name: string; mime: string; data: Buffer };

const EXT: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  "text/plain": "txt",
  "text/markdown": "md",
};

export function pageLabel(kind: string, page: number) {
  if (kind === "pdf") return `p. ${page}`;
  if (kind === "pptx") return `diap. ${page}`;
  if (kind === "image") return `foto ${page}`;
  return `sección ${page}`;
}

export function storageKeysFor(ownerId: string, docId: string, mimes: string[]) {
  return mimes.map((m, i) => `${ownerId}/${docId}/${i}.${EXT[m] ?? "bin"}`);
}

/** Create the document row (and store files when they come through the server). */
export async function createDocument(
  ownerId: string,
  meta: { title: string; subject: string; level: string; description?: string },
  files: { name: string; mime: string; size: number }[],
  data?: Buffer[],
): Promise<{ id: string; keys: string[] }> {
  const kinds = new Set(files.map((f) => ACCEPTED[f.mime]));
  if (kinds.size !== 1) throw new Error("Sube un solo archivo, o varias fotos de la misma lección.");
  const kind = [...kinds][0] as DocKind;
  if (kind !== "image" && files.length > 1) throw new Error("Solo se pueden combinar varias fotos en un documento.");
  const id = randomUUID();
  const keys = storageKeysFor(ownerId, id, files.map((f) => f.mime));
  if (data) {
    const storage = getStorage();
    await Promise.all(data.map((buf, i) => storage.put(keys[i], buf, files[i].mime)));
  }
  const db = await getDb();
  await db.insert(schema.documents).values({
    id,
    ownerId,
    title: meta.title.slice(0, 140),
    description: (meta.description ?? "").slice(0, 600),
    subject: meta.subject,
    level: meta.level,
    kind,
    mimeType: files[0].mime,
    fileName: files.map((f) => f.name).join(", ").slice(0, 300),
    sizeBytes: files.reduce((a, f) => a + f.size, 0),
    storageKey: keys.join(","),
    pageCount: kind === "image" ? files.length : 0,
  });
  return { id, keys };
}

async function aiTranscribe(kind: DocKind, buffers: Buffer[], mimes: string[]): Promise<ExtractedPage[] | null> {
  const ai = getAI();
  if (!ai || env.ocrMode === "tesseract") return null;
  const system =
    "Eres un transcriptor experto de apuntes escolares y universitarios. Transcribe el contenido con total fidelidad, " +
    "en su idioma original, sin resumir ni corregir el contenido. Conserva la estructura: títulos como encabezados Markdown (#, ##), " +
    "listas con guiones, tablas en Markdown y fórmulas en LaTeX ($...$). Si algo es ilegible escribe [ilegible]. " +
    "Si hay dibujos o esquemas, descríbelos brevemente entre corchetes: [Esquema: ...]. No añadas comentarios propios.";
  const pages: ExtractedPage[] = [];
  if (kind === "pdf") {
    const out = await ai.text({
      system,
      prompt: [
        { type: "pdf", data: buffers[0].toString("base64") },
        { type: "text", text: "Transcribe el documento completo. Separa cada página con una línea que diga exactamente: ===PÁGINA N===" },
      ],
      effort: "low",
    });
    const parts = out.split(/^===P[ÁA]GINA\s+\d+===\s*$/m).map((p) => p.trim()).filter(Boolean);
    parts.forEach((t, i) => pages.push({ page: i + 1, text: cleanText(t) }));
    return pages;
  }
  for (let i = 0; i < buffers.length; i++) {
    const text = await ai.text({
      system,
      prompt: [
        { type: "image", mime: mimes[i] as "image/jpeg", data: buffers[i].toString("base64") },
        { type: "text", text: "Transcribe esta página de apuntes." },
      ],
      effort: "low",
    });
    pages.push({ page: i + 1, text: cleanText(text) });
  }
  return pages;
}

export type ProcessResult = { status: DocumentRow["status"]; detail: string; method: string };

/** Extract → (OCR) → chunk → local analysis. Idempotent: re-running replaces chunks and analysis. */
export async function processDocument(docId: string, userId: string): Promise<ProcessResult> {
  const db = await getDb();
  const [doc] = await db.select().from(schema.documents).where(eq(schema.documents.id, docId)).limit(1);
  if (!doc || doc.ownerId !== userId) throw new Error("Documento no encontrado.");
  await db.update(schema.documents).set({ status: "processing", statusDetail: "" }).where(eq(schema.documents.id, docId));

  try {
    const storage = getStorage();
    const keys = (doc.storageKey ?? "").split(",").filter(Boolean);
    const buffers = await Promise.all(keys.map((k) => storage.get(k))).catch(() => {
      throw new Error("No se encontró el archivo subido. Vuelve a subirlo.");
    });
    // Files uploaded straight to storage are verified here (magic bytes must match the declared type).
    if (buffers.some((b) => b.length === 0 || !sniffMatches(b, doc.mimeType)))
      throw new Error("El contenido del archivo no coincide con su formato.");
    const kind = doc.kind as DocKind;
    const result = await extractByKind(kind, buffers[0]);
    let pages = result.pages;
    let method = result.method;
    const warnings = [...result.warnings];

    if (result.needsOcr) {
      const mimes = keys.map(() => doc.mimeType);
      const viaAI = await aiTranscribe(kind, buffers, mimes).catch((e: Error) => {
        warnings.push(`OCR con IA falló: ${e.message}`);
        return null;
      });
      if (viaAI && viaAI.some((p) => p.text.length > 20)) {
        pages = viaAI;
        method = "ocr-ai";
      } else if (kind === "image") {
        const { texts, confidence } = await ocrImagesWithTesseract(buffers);
        pages = texts.map((t, i) => ({ page: i + 1, text: cleanText(t) }));
        method = "ocr-tesseract";
        if (confidence < 60)
          warnings.push(
            "El reconocimiento local tuvo poca confianza (¿apuntes a mano?). Revisa el texto; con la IA configurada la transcripción de manuscritos es mucho mejor.",
          );
      } else {
        const detail = getAI()
          ? "No se pudo leer el texto de este PDF escaneado."
          : "Este PDF está escaneado (son imágenes). Para leerlo hace falta el OCR por IA: configura ANTHROPIC_API_KEY, o sube fotos de las páginas para usar el OCR local.";
        await db.update(schema.documents).set({ status: "needs_ocr", statusDetail: detail, extraction: method }).where(eq(schema.documents.id, docId));
        return { status: "needs_ocr", detail, method };
      }
    }

    pages = pages.filter((p) => p.text.trim().length > 0);
    if (pages.length === 0) {
      const detail = "No se ha encontrado texto en el archivo.";
      await db.update(schema.documents).set({ status: "failed", statusDetail: detail, extraction: method }).where(eq(schema.documents.id, docId));
      return { status: "failed", detail, method };
    }
    // Very long single "pages" (e.g. pasted text) are split into readable sections.
    if (kind === "text" || (pages.length === 1 && pages[0].text.length > 6000 && kind !== "image")) pages = paginate(pages.map((p) => p.text).join("\n\n"));

    const analysis = analyzeDocument(doc.title, pages);
    const fullText = pages.map((p) => p.text).join("\n\n");
    const chunks = chunkPages(pages);

    await db.transaction(async (tx) => {
      await tx.delete(schema.documentChunks).where(eq(schema.documentChunks.documentId, docId));
      if (chunks.length) {
        await tx.insert(schema.documentChunks).values(
          chunks.map((c, i) => ({
            documentId: docId,
            ord: i,
            page: c.page,
            heading: c.heading,
            content: c.content,
            searchText: normalizeText(`${c.heading} ${c.content}`),
          })),
        );
      }
      await tx
        .insert(schema.materials)
        .values({ documentId: docId, kind: "analysis", status: "ready", engine: "local", content: analysis })
        .onConflictDoUpdate({
          target: [schema.materials.documentId, schema.materials.kind],
          set: { status: "ready", engine: "local", content: analysis, error: "", updatedAt: new Date() },
        });
      await tx
        .update(schema.documents)
        .set({
          status: "ready",
          statusDetail: warnings.join(" "),
          extraction: method,
          pageCount: pages.length,
          wordCount: analysis.wordCount,
          language: analysis.language,
          keywords: analysis.keywords.map((k) => k.term).slice(0, 12),
          contentHash: contentHash(fullText),
          signature: minhash(fullText),
          searchText: normalizeText(
            [doc.title, doc.description, analysis.keywords.map((k) => k.term).join(" "), fullText.slice(0, 20000)].join(" "),
          ),
          updatedAt: new Date(),
        })
        .where(eq(schema.documents.id, docId));
    });
    await recordEvent(userId, "document_upload", { subject: doc.subject, detail: { documentId: docId } });
    return { status: "ready", detail: warnings.join(" "), method };
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Error al procesar el documento.";
    await db.update(schema.documents).set({ status: "failed", statusDetail: detail.slice(0, 500) }).where(eq(schema.documents.id, docId));
    return { status: "failed", detail, method: "error" };
  }
}

/** Load a document the user may see: their own, or a published one that passed moderation. */
export async function getReadableDocument(docId: string, userId: string): Promise<DocumentRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(docId)) return null;
  const db = await getDb();
  const [doc] = await db
    .select()
    .from(schema.documents)
    .where(
      and(
        eq(schema.documents.id, docId),
        or(
          eq(schema.documents.ownerId, userId),
          and(eq(schema.documents.visibility, "public"), sql`${schema.documents.moderation} in ('ok','pending')`),
        ),
      ),
    )
    .limit(1);
  return doc ?? null;
}

export async function getOwnedDocument(docId: string, userId: string): Promise<DocumentRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(docId)) return null;
  const db = await getDb();
  const [doc] = await db
    .select()
    .from(schema.documents)
    .where(and(eq(schema.documents.id, docId), eq(schema.documents.ownerId, userId)))
    .limit(1);
  return doc ?? null;
}

export async function getDocumentPages(docId: string): Promise<ExtractedPage[]> {
  const db = await getDb();
  const rows = await db
    .select({ page: schema.documentChunks.page, content: schema.documentChunks.content })
    .from(schema.documentChunks)
    .where(eq(schema.documentChunks.documentId, docId))
    .orderBy(asc(schema.documentChunks.ord));
  const pages = new Map<number, string[]>();
  for (const r of rows) pages.set(r.page, [...(pages.get(r.page) ?? []), r.content]);
  return [...pages.entries()].map(([page, parts]) => ({ page, text: parts.join("\n") }));
}

export async function getAnalysis(docId: string): Promise<LocalAnalysis | null> {
  const db = await getDb();
  const [m] = await db
    .select()
    .from(schema.materials)
    .where(and(eq(schema.materials.documentId, docId), eq(schema.materials.kind, "analysis")))
    .limit(1);
  return (m?.content as LocalAnalysis) ?? null;
}

export async function listMyDocuments(userId: string, limit = 60) {
  const db = await getDb();
  return db
    .select()
    .from(schema.documents)
    .where(eq(schema.documents.ownerId, userId))
    .orderBy(desc(schema.documents.updatedAt))
    .limit(limit);
}

/**
 * Retrieval for grounding the tutor. Small documents are sent whole (best fidelity);
 * large ones are searched with Postgres full-text search and the best chunks are sent.
 */
export async function documentContextFor(
  doc: DocumentRow,
  query: string,
  budgetChars = 110_000,
): Promise<{ text: string; mode: "full" | "retrieved" }> {
  const pages = await getDocumentPages(doc.id);
  const full = pages.map((p) => `[${pageLabel(doc.kind, p.page)}]\n${p.text}`).join("\n\n");
  if (full.length <= budgetChars) return { text: full, mode: "full" };
  const db = await getDb();
  const q = normalizeText(query).slice(0, 300);
  const rows = await db
    .select({ page: schema.documentChunks.page, heading: schema.documentChunks.heading, content: schema.documentChunks.content })
    .from(schema.documentChunks)
    .where(
      and(
        eq(schema.documentChunks.documentId, doc.id),
        sql`${schema.documentChunks.search} @@ websearch_to_tsquery('spanish', ${q})`,
      ),
    )
    .orderBy(sql`ts_rank(${schema.documentChunks.search}, websearch_to_tsquery('spanish', ${q})) desc`)
    .limit(40);
  // Always include the beginning of the document for orientation.
  const head = pages.slice(0, 2).map((p) => `[${pageLabel(doc.kind, p.page)}]\n${p.text}`).join("\n\n");
  let text = head;
  for (const r of rows) {
    const piece = `\n\n[${pageLabel(doc.kind, r.page)}${r.heading ? ` · ${r.heading}` : ""}]\n${r.content}`;
    if (text.length + piece.length > budgetChars) break;
    text += piece;
  }
  return { text, mode: "retrieved" };
}

export async function deleteDocument(docId: string, userId: string) {
  const doc = await getOwnedDocument(docId, userId);
  if (!doc) throw new Error("Documento no encontrado.");
  const db = await getDb();
  await db.delete(schema.documents).where(eq(schema.documents.id, docId));
  const keys = (doc.storageKey ?? "").split(",").filter(Boolean);
  await getStorage().remove(keys).catch(() => {});
}

export { engineLabel };
