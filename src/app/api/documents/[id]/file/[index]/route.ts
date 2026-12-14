import { apiGuard, jsonError, UUID_RE } from "@/server/http";
import { getReadableDocument } from "@/server/services/documents";
import { getStorage } from "@/server/storage";

/** Serve an original file to users allowed to read the document (owner, or public + not removed). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; index: string }> }) {
  const guard = await apiGuard();
  if (guard.error) return guard.error;
  const { id, index } = await params;
  const i = Number(index);
  if (!UUID_RE.test(id) || !Number.isInteger(i) || i < 0) return jsonError("No encontrado.", 404);
  const doc = await getReadableDocument(id, guard.user.id);
  if (!doc) return jsonError("No encontrado.", 404);
  const keys = (doc.storageKey ?? "").split(",").filter(Boolean);
  if (i >= keys.length) return jsonError("No encontrado.", 404);
  try {
    const buf = await getStorage().get(keys[i]);
    const safeName = (doc.title || "documento").replace(/[^\w\- áéíóúñÁÉÍÓÚÑ]/g, "").slice(0, 80) || "documento";
    const ext = keys[i].split(".").pop();
    return new Response(new Uint8Array(buf), {
      headers: {
        "Content-Type": doc.mimeType,
        "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(`${safeName}.${ext}`)}`,
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return jsonError("El archivo original no está disponible.", 404);
  }
}
