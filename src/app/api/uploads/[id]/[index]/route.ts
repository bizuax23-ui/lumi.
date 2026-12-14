import { NextResponse } from "next/server";
import { apiGuard, jsonError, UUID_RE } from "@/server/http";
import { getOwnedDocument, MAX_FILE_BYTES } from "@/server/services/documents";
import { sniffMatches } from "@/server/ingest/extract";
import { getStorage } from "@/server/storage";

/** Step 2 (local storage mode): receive the raw bytes of one file. */
export async function PUT(req: Request, { params }: { params: Promise<{ id: string; index: string }> }) {
  const guard = await apiGuard();
  if (guard.error) return guard.error;
  const { id, index } = await params;
  const i = Number(index);
  if (!UUID_RE.test(id) || !Number.isInteger(i) || i < 0) return jsonError("Ruta no válida.", 404);
  const doc = await getOwnedDocument(id, guard.user.id);
  if (!doc) return jsonError("Documento no encontrado.", 404);
  if (doc.status !== "uploaded") return jsonError("Este documento ya se ha procesado.", 409);
  const keys = (doc.storageKey ?? "").split(",");
  if (i >= keys.length) return jsonError("Archivo no esperado.", 400);

  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_FILE_BYTES) return jsonError("El archivo supera el máximo de 25 MB.", 413);
  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.length === 0) return jsonError("El archivo está vacío.");
  if (buf.length > MAX_FILE_BYTES) return jsonError("El archivo supera el máximo de 25 MB.", 413);
  if (!sniffMatches(buf, doc.mimeType)) return jsonError("El contenido del archivo no coincide con su formato.", 415);

  await getStorage().put(keys[i], buf, doc.mimeType);
  return NextResponse.json({ ok: true });
}
