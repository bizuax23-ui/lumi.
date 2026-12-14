import "server-only";
import { env, serverTtsConfigured } from "@/server/env";

/**
 * Server-side text-to-speech (natural voices). Two voices: A (teacher/host) and B (student/co-host).
 * Providers: OpenAI (gpt-4o-mini-tts) or ElevenLabs. Without a provider the client uses the
 * device's Web Speech voices instead (clearly labelled in the UI).
 */
export function ttsEngineName(): "openai" | "elevenlabs" | "browser" {
  return serverTtsConfigured() ? env.ttsProvider : "browser";
}

export async function synthesize(text: string, speaker: "A" | "B"): Promise<Buffer> {
  const input = text.slice(0, 4000);
  if (env.ttsProvider === "openai" && env.openaiApiKey) {
    const res = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.openaiApiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: env.openaiTtsModel,
        voice: speaker === "A" ? env.openaiVoiceA : env.openaiVoiceB,
        input,
        response_format: "mp3",
        instructions:
          speaker === "A"
            ? "Habla en español de España como un profesor cercano y entusiasta: ritmo tranquilo, pausas naturales, entonación expresiva."
            : "Habla en español de España como un estudiante curioso y simpático que hace preguntas: tono natural y cercano.",
      }),
    });
    if (!res.ok) throw new Error(`TTS OpenAI ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return Buffer.from(await res.arrayBuffer());
  }
  if (env.ttsProvider === "elevenlabs" && env.elevenlabsApiKey) {
    const voice = speaker === "A" ? env.elevenlabsVoiceA : env.elevenlabsVoiceB || env.elevenlabsVoiceA;
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "xi-api-key": env.elevenlabsApiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ text: input, model_id: env.elevenlabsModel }),
    });
    if (!res.ok) throw new Error(`TTS ElevenLabs ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return Buffer.from(await res.arrayBuffer());
  }
  throw new Error("No hay un servicio de voz configurado en el servidor.");
}
