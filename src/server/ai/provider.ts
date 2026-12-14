import "server-only";
import type { z } from "zod";

export type Effort = "low" | "medium" | "high";

export type AIContentPart =
  | { type: "text"; text: string }
  | { type: "image"; mime: "image/jpeg" | "image/png" | "image/webp" | "image/gif"; data: string }
  | { type: "pdf"; data: string };

export type AIMessage = { role: "user" | "assistant"; content: string | AIContentPart[] };

export type StreamEvent = { type: "text"; text: string } | { type: "done"; stopReason: string | null };

export type StreamOptions = {
  /** Stable instructions (cached). */
  system: string;
  /** Per-conversation context such as documents and learner profile (cached separately). */
  context?: string;
  messages: AIMessage[];
  maxTokens?: number;
  effort?: Effort;
  signal?: AbortSignal;
};

export type JsonOptions<T extends z.ZodType> = {
  system: string;
  prompt: string | AIContentPart[];
  schema: T;
  maxTokens?: number;
  effort?: Effort;
  fast?: boolean;
};

/**
 * Provider-agnostic interface. Every AI feature in Lumi goes through this, so swapping
 * Anthropic for another vendor means writing one adapter file (see anthropic.ts).
 */
export interface AIProvider {
  readonly id: string;
  readonly model: string;
  stream(opts: StreamOptions): AsyncIterable<StreamEvent>;
  json<T extends z.ZodType>(opts: JsonOptions<T>): Promise<z.infer<T>>;
  text(opts: { system: string; prompt: string | AIContentPart[]; maxTokens?: number; effort?: Effort; fast?: boolean }): Promise<string>;
}

export class AIError extends Error {
  constructor(
    message: string,
    public readonly code: "unavailable" | "auth" | "rate_limit" | "refusal" | "invalid_output" | "upstream" = "upstream",
  ) {
    super(message);
  }
}
