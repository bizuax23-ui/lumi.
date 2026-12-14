import type { OutlineNode } from "@/lib/types";

export type Heading = { level: number; text: string; page: number; line: number };

const ROMAN = /^(?=[IVXLC]+\b)(C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})[.)]\s+/;

/** Detect heading-like lines in extracted text (markdown, numbering, ALL CAPS, short title lines). */
export function detectHeadings(pages: { page: number; text: string }[]): Heading[] {
  const out: Heading[] = [];
  let lineNo = 0;
  for (const { page, text } of pages) {
    const lines = text.split("\n");
    for (let i = 0; i < lines.length; i++) {
      lineNo++;
      const raw = lines[i].trim();
      if (!raw || raw.length > 90) continue;
      const nextLine = (lines[i + 1] ?? "").trim();
      let m: RegExpMatchArray | null;
      if ((m = raw.match(/^(#{1,4})\s+(.+)$/))) {
        out.push({ level: m[1].length, text: m[2].trim(), page, line: lineNo });
      } else if ((m = raw.match(/^(\d+(?:\.\d+){0,3})[.)]?\s+([A-ZÁÉÍÓÚÑ¿¡].{2,80})$/)) && !/[.;:,]$/.test(raw)) {
        out.push({ level: Math.min(4, m[1].split(".").filter(Boolean).length), text: m[2].trim(), page, line: lineNo });
      } else if (ROMAN.test(raw) && !/[.;,]$/.test(raw)) {
        out.push({ level: 1, text: raw.replace(ROMAN, "").trim(), page, line: lineNo });
      } else if (
        raw.length >= 4 &&
        raw.length <= 70 &&
        raw === raw.toUpperCase() &&
        /[A-ZÁÉÍÓÚÑ]{3}/.test(raw) &&
        !/[.;,]$/.test(raw)
      ) {
        out.push({ level: 1, text: titleCase(raw), page, line: lineNo });
      } else if (
        raw.length <= 60 &&
        /^[A-ZÁÉÍÓÚÑ¿¡]/.test(raw) &&
        !/[.;,:!?]$/.test(raw) &&
        raw.split(/\s+/).length <= 8 &&
        nextLine.length > 80
      ) {
        out.push({ level: 2, text: raw, page, line: lineNo });
      }
    }
  }
  return out;
}

function titleCase(s: string) {
  const lower = s.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

/** Build a tree from a flat heading list (levels normalized so the top level is 1). */
export function buildOutline(title: string, headings: Heading[], maxChildren = 12): OutlineNode {
  const root: OutlineNode = { label: title, children: [] };
  if (headings.length === 0) return root;
  const minLevel = Math.min(...headings.map((h) => h.level));
  const stack: { level: number; node: OutlineNode }[] = [{ level: minLevel - 1, node: root }];
  for (const h of headings) {
    const node: OutlineNode = { label: h.text, page: h.page, children: [] };
    while (stack.length > 1 && stack[stack.length - 1].level >= h.level) stack.pop();
    const parent = stack[stack.length - 1].node;
    if ((parent.children?.length ?? 0) < maxChildren) parent.children!.push(node);
    stack.push({ level: h.level, node });
  }
  return root;
}
