import { NextResponse } from "next/server";
import { z } from "zod";
import { apiGuard, aiErrorResponse, jsonError, UUID_RE } from "@/server/http";
import { getReadableDocument } from "@/server/services/documents";
import { generateMaterial } from "@/server/services/materials";
import { AI_MATERIALS } from "@/lib/material-schemas";

export const maxDuration = 300;

const Body = z.object({ kind: z.enum(AI_MATERIALS) });

/** Generate (or regenerate) one AI study material for a document. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await apiGuard({ bucket: "materials", max: 80, windowMs: 60 * 60 * 1000 });
  if (guard.error) return guard.error;
  const { id } = await params;
  if (!UUID_RE.test(id)) return jsonError("Documento no encontrado.", 404);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError("Tipo de material no válido.");
  const doc = await getReadableDocument(id, guard.user.id);
  if (!doc) return jsonError("Documento no encontrado.", 404);
  try {
    const material = await generateMaterial(doc, parsed.data.kind, guard.user);
    return NextResponse.json({ material });
  } catch (err) {
    return aiErrorResponse(err);
  }
}
