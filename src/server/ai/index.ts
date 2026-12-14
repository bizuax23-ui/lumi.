import "server-only";
import { aiConfigured, env } from "@/server/env";
import { AnthropicProvider } from "./anthropic";
import { AIError, type AIProvider } from "./provider";

export * from "./provider";

let instance: AIProvider | null = null;

/** The configured AI provider, or null when no provider is configured (features show "pendiente"). */
export function getAI(): AIProvider | null {
  if (!aiConfigured()) return null;
  if (!instance) {
    // Add new providers here (e.g. an OpenAI or Gemini adapter implementing AIProvider).
    instance = new AnthropicProvider(env.anthropicApiKey, env.aiModel, env.aiModelFast);
  }
  return instance;
}

export function requireAI(): AIProvider {
  const ai = getAI();
  if (!ai) throw new AIError("La IA no está configurada en este servidor (falta ANTHROPIC_API_KEY).", "unavailable");
  return ai;
}

export function engineLabel(ai: AIProvider) {
  return `${ai.id}:${ai.model}`;
}
