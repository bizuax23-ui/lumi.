import { NextResponse } from "next/server";
import { z } from "zod";
import { apiGuard, jsonError } from "@/server/http";
import { createDocument, MAX_FILE_BYTES, MAX_IMAGES } from "@/server/services/documents";
import { ACCEPTED, resolveMime } from "@/server/ingest/extract";
import { getStorage } from "@/server/storage";
import { isLevel, isSubject } from "@/lib/subjects";

const Body = z.object({
  title: z.string().trim().min(2, "Ponle un título (mínimo 2 caracteres).").max(140),
  subject: z.string().refine(isSubject, "Asignatura no válida."),
  level: z.string().refine(isLevel, "Nivel no válido."),
  description: z.string().max(600).optional(),
  files: z
    .array(z.object({ name: z.string().min(1).max(200), type: z.string().max(120), size: z.number().int().positive() }))
    .min(1)
    .max(MAX_IMAGES),
});

/**
 * Step 1 of an upload: validate metadata and create the document row.
 * Returns one upload target per file: a signed Supabase Storage URL (direct browser upload,
 * avoids serverless body limits) or this app's own upload endpoint (local storage).
 */
export async function POST(req: Request) {
  const guard = await apiGuard({ bucket: "upload", max: 40, windowMs: 60 * 60 * 1000 });
  if (guard.error) return guard.error;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(parsed.error.issues[0]?.message ?? "Datos no válidos.");
  const { files, ...meta } = parsed.data;

  const resolved: { name: string; mime: string; size: number }[] = [];
  for (const f of files) {
    const mime = resolveMime(f.name, f.type);
    if (!mime || !ACCEPTED[mime]) return jsonError(`Formato no admitido: ${f.name}. Usa PDF, Word, PowerPoint, imágenes o texto.`);
    if (f.size > MAX_FILE_BYTES) return jsonError(`${f.name} supera el máximo de 25 MB.`);
    resolved.push({ name: f.name, mime, size: f.size });
  }

  try {
    const { id, keys } = await createDocument(guard.user.id, meta, resolved);
    const storage = getStorage();
    const targets = await Promise.all(
      keys.map(async (key, i) =>
        storage.createUploadTarget
          ? { kind: "signed" as const, url: (await storage.createUploadTarget(key)).url, mime: resolved[i].mime }
          : { kind: "server" as const, url: `/api/uploads/${id}/${i}`, mime: resolved[i].mime },
      ),
    );
    return NextResponse.json({ id, targets });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "No se pudo crear el documento.");
  }
}
