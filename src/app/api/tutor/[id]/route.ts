import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { apiGuard, jsonError, UUID_RE } from "@/server/http";
import { getAI, engineLabel, AIError } from "@/server/ai";
import { getDb, schema } from "@/server/db";
import { getStorage } from "@/server/storage";
import { sniffMatches } from "@/server/ingest/extract";
import { recordEvent } from "@/server/services/events";
import {
  buildDocumentContext,
  conversationDocuments,
  conversationMessages,
  getOwnedConversation,
  historyToAI,
  loadAttachmentParts,
  localAnswer,
  turnContext,
  tutorSystemPrompt,
} from "@/server/services/tutor";
import type { MessageAttachment, TutorMode } from "@/lib/types";
import { truncate } from "@/lib/utils";

export const maxDuration = 300;

const Body = z.object({
  content: z.string().trim().min(1).max(12000),
  mode: z.enum(["explicacion", "cero", "pasos", "ejemplos", "visual", "examen", "tutor", "repaso"]).optional(),
  images: z
    .array(z.object({ mime: z.enum(["image/jpeg", "image/png", "image/webp"]), data: z.string().max(7_000_000) }))
    .max(3)
    .optional(),
  /** Regenerate: drop the last assistant message and answer the last user message again. */
  regenerate: z.boolean().optional(),
});

/**
 * Send a message to the tutor and stream the answer as NDJSON lines:
 * {"t":"text","v":"…"} … {"t":"done","id":"…"} | {"t":"error","v":"…"}
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await apiGuard({ bucket: "tutor", max: 120, windowMs: 60 * 60 * 1000 });
  if (guard.error) return guard.error;
  const user = guard.user;
  const { id } = await params;
  if (!UUID_RE.test(id)) return jsonError("Conversación no encontrada.", 404);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError("Mensaje no válido.");
  const conv = await getOwnedConversation(user.id, id);
  if (!conv) return jsonError("Conversación no encontrada.", 404);
  const db = await getDb();
  const mode = (parsed.data.mode ?? conv.mode) as TutorMode;

  let history = await conversationMessages(conv.id, 80);
  if (parsed.data.regenerate) {
    const last = history[history.length - 1];
    if (last?.role === "assistant") {
      await db.delete(schema.messages).where(eq(schema.messages.id, last.id));
      history = history.slice(0, -1);
    }
  } else {
    // Store attachments (photos of exercises, diagrams…).
    const attachments: MessageAttachment[] = [];
    for (const img of parsed.data.images ?? []) {
      const buf = Buffer.from(img.data, "base64");
      if (buf.length > 5 * 1024 * 1024 || !sniffMatches(buf, img.mime)) return jsonError("Imagen no válida (máx. 5 MB).");
      const key = `${user.id}/chat/${conv.id}/${randomUUID()}.${img.mime.split("/")[1]}`;
      await getStorage().put(key, buf, img.mime);
      attachments.push({ kind: "image", key, mime: img.mime });
    }
    const [userMsg] = await db
      .insert(schema.messages)
      .values({ conversationId: conv.id, role: "user", content: parsed.data.content, attachments, meta: { mode } })
      .returning();
    history = [...history, userMsg];
  }

  const isFirst = history.filter((m) => m.role === "user").length === 1;
  await db
    .update(schema.conversations)
    .set({
      mode,
      updatedAt: new Date(),
      ...(isFirst && conv.title === "Nueva conversación" ? { title: truncate(parsed.data.content.replace(/\s+/g, " "), 70) } : {}),
    })
    .where(eq(schema.conversations.id, conv.id));

  const docs = await conversationDocuments(conv, user.id);
  const ai = getAI();
  const encoder = new TextEncoder();
  const line = (o: unknown) => encoder.encode(JSON.stringify(o) + "\n");

  // No AI configured: answer honestly with passages from the notes (local search).
  if (!ai) {
    const text = await localAnswer(docs, history[history.length - 1]?.content ?? parsed.data.content);
    const [msg] = await db
      .insert(schema.messages)
      .values({ conversationId: conv.id, role: "assistant", content: text, meta: { mode, engine: "local" } })
      .returning({ id: schema.messages.id });
    return new Response(
      new ReadableStream({
        start(c) {
          c.enqueue(line({ t: "text", v: text }));
          c.enqueue(line({ t: "done", id: msg.id, engine: "local" }));
          c.close();
        },
      }),
      { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } },
    );
  }

  const lastUser = [...history].reverse().find((m) => m.role === "user");
  const images = lastUser?.attachments.length ? await loadAttachmentParts(lastUser.attachments) : [];
  const messages = await historyToAI(history, images);
  // Per-turn context (profile + weak concepts) goes into the newest user message, keeping the cached prefix stable.
  const tc = await turnContext(user, conv);
  const last = messages[messages.length - 1];
  if (last?.role === "user") {
    if (typeof last.content === "string") last.content = `${tc}\n\n${last.content}`;
    else last.content = [{ type: "text", text: tc }, ...last.content];
  }
  const docContext = await buildDocumentContext(docs, lastUser?.content ?? "");
  const abort = new AbortController();
  req.signal.addEventListener("abort", () => abort.abort());

  const stream = new ReadableStream({
    async start(controller) {
      let full = "";
      let stopReason: string | null = null;
      try {
        for await (const ev of ai.stream({
          system: tutorSystemPrompt(mode),
          context: docContext || undefined,
          messages,
          maxTokens: 8000,
          effort: mode === "examen" || mode === "pasos" ? "medium" : "medium",
          signal: abort.signal,
        })) {
          if (ev.type === "text") {
            full += ev.text;
            controller.enqueue(line({ t: "text", v: ev.text }));
          } else stopReason = ev.stopReason;
        }
        if (stopReason === "refusal" && !full) full = "Lo siento, no puedo ayudar con eso. ¿Te puedo explicar otra cosa de tus apuntes?";
        if (!full.trim()) throw new AIError("La IA no devolvió respuesta.", "upstream");
        const [msg] = await db
          .insert(schema.messages)
          .values({ conversationId: conv.id, role: "assistant", content: full, meta: { mode, engine: engineLabel(ai), stopReason } })
          .returning({ id: schema.messages.id });
        await recordEvent(user.id, "tutor_message", { subject: conv.subject, detail: { conversationId: conv.id } });
        controller.enqueue(line({ t: "done", id: msg.id, stopReason }));
      } catch (err) {
        const message = err instanceof Error ? err.message : "Error del tutor.";
        // Keep partial answers so the conversation is not lost.
        if (full.trim())
          await db.insert(schema.messages).values({ conversationId: conv.id, role: "assistant", content: full, meta: { mode, engine: engineLabel(ai), error: message } });
        controller.enqueue(line({ t: "error", v: message }));
      } finally {
        controller.close();
      }
    },
    cancel() {
      abort.abort();
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}
