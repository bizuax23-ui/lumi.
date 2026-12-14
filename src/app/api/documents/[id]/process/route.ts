import { NextResponse } from "next/server";
import { apiGuard, jsonError, UUID_RE } from "@/server/http";
import { getOwnedDocument, processDocument } from "@/server/services/documents";

export const maxDuration = 300;

/** Step 3: extract text (OCR if needed), chunk it and run the local analysis. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await apiGuard({ bucket: "process", max: 60, windowMs: 60 * 60 * 1000 });
  if (guard.error) return guard.error;
  const { id } = await params;
  if (!UUID_RE.test(id)) return jsonError("Documento no encontrado.", 404);
  const doc = await getOwnedDocument(id, guard.user.id);
  if (!doc) return jsonError("Documento no encontrado.", 404);
  if (doc.status === "processing" && Date.now() - doc.updatedAt.getTime() < 5 * 60 * 1000)
    return jsonError("Ya se está procesando.", 409);
  const result = await processDocument(id, guard.user.id);
  return NextResponse.json(result, { status: result.status === "failed" ? 422 : 200 });
}
