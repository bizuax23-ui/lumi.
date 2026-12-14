import { describe, expect, it } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { Document, HeadingLevel, Packer, Paragraph } from "docx";
import JSZip from "jszip";
import { chunkPages, extractDocx, extractPdf, extractPptx, paginate, resolveMime, sniffMatches } from "@/server/ingest/extract";

async function makePdf(pages: string[][]) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const lines of pages) {
    const page = doc.addPage([595, 842]);
    lines.forEach((l, i) => page.drawText(l, { x: 50, y: 780 - i * 20, size: 12, font }));
  }
  return Buffer.from(await doc.save());
}

describe("ingest", () => {
  it("extracts PDF text per page keeping lines", async () => {
    const buf = await makePdf([
      ["1. La celula", "La celula es la unidad basica de la vida en todos los organismos."],
      ["2. Tipos de celulas", "Las celulas procariotas no tienen nucleo definido."],
    ]);
    expect(sniffMatches(buf, "application/pdf")).toBe(true);
    const r = await extractPdf(buf);
    expect(r.pages).toHaveLength(2);
    expect(r.pages[0].text).toContain("La celula es la unidad basica");
    expect(r.pages[0].text.split("\n")[0]).toContain("1. La celula");
    expect(r.needsOcr).toBe(false);
  });

  it("flags scanned PDFs (no text) for OCR", async () => {
    const doc = await PDFDocument.create();
    doc.addPage();
    const r = await extractPdf(Buffer.from(await doc.save()));
    expect(r.needsOcr).toBe(true);
  });

  it("extracts DOCX with headings as markdown", async () => {
    const d = new Document({
      sections: [{ children: [
        new Paragraph({ text: "Fotosíntesis", heading: HeadingLevel.HEADING_1 }),
        new Paragraph("La fotosíntesis es el proceso por el cual las plantas producen glucosa a partir de luz."),
      ] }],
    });
    const buf = await Packer.toBuffer(d);
    const r = await extractDocx(Buffer.from(buf));
    expect(r.pages[0].text).toContain("# Fotosíntesis");
    expect(r.pages[0].text).toContain("proceso por el cual");
  });

  it("extracts PPTX slides and notes", async () => {
    const zip = new JSZip();
    const slide = (t: string[]) => `<p:sld><p:txBody>${t.map((x) => `<a:p><a:r><a:t>${x}</a:t></a:r></a:p>`).join("")}</p:txBody></p:sld>`;
    zip.file("ppt/slides/slide1.xml", slide(["Revolución Francesa", "Comenzó en 1789 con la toma de la Bastilla."]));
    zip.file("ppt/slides/slide2.xml", slide(["Causas", "Crisis económica &amp; desigualdad"]));
    zip.file("ppt/notesSlides/notesSlide1.xml", slide(["Recordar fechas clave"]));
    const r = await extractPptx(Buffer.from(await zip.generateAsync({ type: "nodebuffer" })));
    expect(r.pages).toHaveLength(2);
    expect(r.pages[0].text).toMatch(/^## Revolución Francesa/);
    expect(r.pages[0].text).toContain("Notas: Recordar fechas clave");
    expect(r.pages[1].text).toContain("Crisis económica & desigualdad");
  });

  it("resolves mime from extension and paginates/chunks", () => {
    expect(resolveMime("apuntes.PDF", "application/octet-stream")).toBe("application/pdf");
    expect(resolveMime("virus.exe", "application/octet-stream")).toBeNull();
    const long = Array.from({ length: 30 }, (_, i) => `## Tema ${i}\n` + "palabra ".repeat(60)).join("\n\n");
    const pages = paginate(long, 450);
    expect(pages.length).toBeGreaterThan(3);
    const chunks = chunkPages(pages, 500);
    expect(chunks.every((c) => c.content.length <= 900)).toBe(true);
    expect(chunks[chunks.length - 1].heading).toMatch(/Tema/);
  });
});
