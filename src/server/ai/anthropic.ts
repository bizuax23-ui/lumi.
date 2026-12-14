import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { AIError, type AIContentPart, type AIMessage, type AIProvider, type JsonOptions, type StreamEvent, type StreamOptions, type Effort } from "./provider";

// Server-side fallback: if the model declines for policy reasons (e.g. a biology question
// misread by a classifier), the API retries on the default fallback model in the same call.
const FALLBACK_BETA = "server-side-fallback-2026-07-01";

type BetaContent = Anthropic.Beta.BetaContentBlockParam;

function toBlocks(content: string | AIContentPart[]): string | BetaContent[] {
  if (typeof content === "string") return content;
  return content.map((p): BetaContent => {
    if (p.type === "text") return { type: "text", text: p.text };
    if (p.type === "image") return { type: "image", source: { type: "base64", media_type: p.mime, data: p.data } };
    return { type: "document", source: { type: "base64", media_type: "application/pdf", data: p.data } };
  });
}

function toMessages(messages: AIMessage[]): Anthropic.Beta.BetaMessageParam[] {
  return messages.map((m) => ({ role: m.role, content: toBlocks(m.content) }));
}

function mapError(err: unknown): AIError {
  if (err instanceof AIError) return err;
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError)
    return new AIError("La clave de la API de IA no es válida o no tiene permisos.", "auth");
  if (err instanceof Anthropic.RateLimitError)
    return new AIError("El servicio de IA está saturado. Inténtalo de nuevo en un momento.", "rate_limit");
  if (err instanceof Anthropic.BadRequestError) return new AIError(`Petición rechazada por la IA: ${err.message}`, "upstream");
  if (err instanceof Anthropic.APIError) return new AIError(`Error del servicio de IA (${err.status ?? "red"}).`, "upstream");
  return new AIError(err instanceof Error ? err.message : "Error desconocido de IA.", "upstream");
}

export class AnthropicProvider implements AIProvider {
  readonly id = "anthropic";
  private client: Anthropic;

  constructor(
    apiKey: string,
    readonly model: string,
    private readonly fastModel: string,
  ) {
    this.client = new Anthropic({ apiKey, maxRetries: 2 });
  }

  private system(system: string, context?: string): Anthropic.Beta.BetaTextBlockParam[] {
    const blocks: Anthropic.Beta.BetaTextBlockParam[] = [{ type: "text", text: system, cache_control: { type: "ephemeral" } }];
    if (context) blocks.push({ type: "text", text: context, cache_control: { type: "ephemeral" } });
    return blocks;
  }

  async *stream(opts: StreamOptions): AsyncIterable<StreamEvent> {
    try {
      const stream = this.client.beta.messages.stream(
        {
          model: this.model,
          max_tokens: opts.maxTokens ?? 16000,
          betas: [FALLBACK_BETA],
          fallbacks: "default",
          system: this.system(opts.system, opts.context),
          messages: toMessages(opts.messages),
          output_config: { effort: opts.effort ?? "medium" },
        },
        { signal: opts.signal },
      );
      for await (const event of stream) {
        if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
          yield { type: "text", text: event.delta.text };
        }
      }
      const final = await stream.finalMessage();
      yield { type: "done", stopReason: final.stop_reason ?? null };
    } catch (err) {
      if (opts.signal?.aborted) return;
      throw mapError(err);
    }
  }

  async json<T extends z.ZodType>(opts: JsonOptions<T>): Promise<z.infer<T>> {
    try {
      const res = await this.client.beta.messages.parse({
        model: opts.fast ? this.fastModel : this.model,
        max_tokens: opts.maxTokens ?? 16000,
        betas: [FALLBACK_BETA],
        fallbacks: "default",
        system: this.system(opts.system),
        messages: [{ role: "user", content: toBlocks(opts.prompt) }],
        output_config: { effort: opts.effort ?? "medium", format: betaZodOutputFormat(opts.schema) },
      });
      if (res.stop_reason === "refusal") throw new AIError("La IA no ha podido generar este contenido.", "refusal");
      if (res.stop_reason === "max_tokens") throw new AIError("La respuesta de la IA se cortó por ser demasiado larga.", "invalid_output");
      if (res.parsed_output == null) throw new AIError("La IA devolvió un formato no válido.", "invalid_output");
      return res.parsed_output as z.infer<T>;
    } catch (err) {
      throw mapError(err);
    }
  }

  async text(opts: { system: string; prompt: string | AIContentPart[]; maxTokens?: number; effort?: Effort; fast?: boolean }) {
    try {
      const res = await this.client.beta.messages.create({
        model: opts.fast ? this.fastModel : this.model,
        max_tokens: opts.maxTokens ?? 16000,
        betas: [FALLBACK_BETA],
        fallbacks: "default",
        system: this.system(opts.system),
        messages: [{ role: "user", content: toBlocks(opts.prompt) }],
        output_config: { effort: opts.effort ?? "medium" },
      });
      if (res.stop_reason === "refusal") throw new AIError("La IA no ha podido procesar este contenido.", "refusal");
      return res.content
        .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
        .map((b) => b.text)
        .join("");
    } catch (err) {
      throw mapError(err);
    }
  }
}
