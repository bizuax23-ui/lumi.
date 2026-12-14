import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

/** Tesseract language data ships in npm packages; copy it to a writable dir tesseract can read from. */
function ensureLangDir(): string {
  const dir = path.join(os.tmpdir(), "lumi-tessdata");
  fs.mkdirSync(dir, { recursive: true });
  for (const lang of ["spa", "eng"]) {
    const target = path.join(dir, `${lang}.traineddata.gz`);
    if (fs.existsSync(target)) continue;
    // In bundled server builds require.resolve can return a module id, so look the file up on disk.
    const candidates = [path.join(process.cwd(), "node_modules", "@tesseract.js-data", lang)];
    try {
      const r = require.resolve(`@tesseract.js-data/${lang}/package.json`);
      if (typeof r === "string") candidates.push(path.dirname(r));
    } catch {}
    const src = candidates.map((d) => path.join(d, "4.0.0_best_int", `${lang}.traineddata.gz`)).find((f) => fs.existsSync(f));
    if (!src) throw new Error("No se encontraron los datos del lector de texto (OCR).");
    fs.copyFileSync(src, target);
  }
  return dir;
}

/**
 * OCR printed text in images with Tesseract (runs locally, no external service).
 * Handwriting recognition is poor: the AI vision path is preferred when configured.
 */
export async function ocrImagesWithTesseract(images: Buffer[]): Promise<{ texts: string[]; confidence: number }> {
  const { createWorker } = await import("tesseract.js");
  const langPath = ensureLangDir();
  const timeout = <T,>(p: Promise<T>, ms: number) =>
    Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new Error("La lectura de las fotos ha tardado demasiado. Prueba con menos fotos o pega el texto.")), ms))]);
  const worker = await timeout(createWorker(["spa", "eng"], 1, {
    langPath,
    cachePath: langPath,
    gzip: true,
    logger: () => {},
    errorHandler: () => {},
  }), 60_000);
  try {
    const texts: string[] = [];
    let confSum = 0;
    for (const img of images) {
      const { data } = await timeout(worker.recognize(img), 90_000);
      texts.push(data.text ?? "");
      confSum += data.confidence ?? 0;
    }
    return { texts, confidence: images.length ? confSum / images.length : 0 };
  } finally {
    await worker.terminate().catch(() => {});
  }
}
