import "server-only";
import path from "node:path";

function str(name: string, fallback = ""): string {
  const v = process.env[name];
  return v === undefined || v.trim() === "" ? fallback : v.trim();
}

export const env = {
  appUrl: str("APP_URL", "http://localhost:3000"),
  isProd: process.env.NODE_ENV === "production",

  databaseUrl: str("DATABASE_URL"),
  pgliteDir: path.resolve(str("PGLITE_DIR", ".data/pglite")),

  supabaseUrl: str("SUPABASE_URL"),
  supabaseServiceRoleKey: str("SUPABASE_SERVICE_ROLE_KEY"),
  supabaseBucket: str("SUPABASE_STORAGE_BUCKET", "lumi-documents"),
  localStorageDir: path.resolve(str("LOCAL_STORAGE_DIR", ".data/uploads")),

  aiProvider: str("AI_PROVIDER", "anthropic") as "anthropic" | "none",
  anthropicApiKey: str("ANTHROPIC_API_KEY"),
  aiModel: str("AI_MODEL", "claude-opus-5-5"),
  aiModelFast: str("AI_MODEL_FAST", str("AI_MODEL", "claude-opus-5-5")),

  ttsProvider: str("TTS_PROVIDER", "browser") as "openai" | "elevenlabs" | "browser",
  openaiApiKey: str("OPENAI_API_KEY"),
  openaiTtsModel: str("OPENAI_TTS_MODEL", "gpt-4o-mini-tts"),
  openaiVoiceA: str("OPENAI_TTS_VOICE_A", "nova"),
  openaiVoiceB: str("OPENAI_TTS_VOICE_B", "onyx"),
  elevenlabsApiKey: str("ELEVENLABS_API_KEY"),
  elevenlabsVoiceA: str("ELEVENLABS_VOICE_A"),
  elevenlabsVoiceB: str("ELEVENLABS_VOICE_B"),
  elevenlabsModel: str("ELEVENLABS_MODEL", "eleven_multilingual_v2"),

  youtubeApiKey: str("YOUTUBE_API_KEY"),
  ocrMode: str("OCR_MODE", "auto") as "auto" | "tesseract",

  seedToken: str("SEED_TOKEN"),

  adminEmails: str("ADMIN_EMAILS")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
};

export type IntegrationState = {
  key: string;
  name: string;
  configured: boolean;
  provider: string;
  detail: string;
  envVars: string[];
};

export function aiConfigured(): boolean {
  return env.aiProvider === "anthropic" && env.anthropicApiKey.length > 0;
}

export function serverTtsConfigured(): boolean {
  if (env.ttsProvider === "openai") return env.openaiApiKey.length > 0;
  if (env.ttsProvider === "elevenlabs")
    return env.elevenlabsApiKey.length > 0 && env.elevenlabsVoiceA.length > 0;
  return false;
}

export function storageDriver(): "supabase" | "local" {
  return env.supabaseUrl && env.supabaseServiceRoleKey ? "supabase" : "local";
}

export function databaseDriver(): "postgres" | "pglite" {
  return env.databaseUrl ? "postgres" : "pglite";
}

/** Human-readable status of every external integration, shown in Ajustes → Integraciones. */
export function integrationStatus(): IntegrationState[] {
  return [
    {
      key: "database",
      name: "Base de datos",
      configured: databaseDriver() === "postgres",
      provider: databaseDriver() === "postgres" ? "PostgreSQL / Supabase" : "PGlite (embebida, desarrollo)",
      detail:
        databaseDriver() === "postgres"
          ? "Conectada a PostgreSQL."
          : "Usando Postgres embebido en disco. Válido para desarrollo; en producción define DATABASE_URL.",
      envVars: ["DATABASE_URL"],
    },
    {
      key: "storage",
      name: "Almacenamiento de archivos",
      configured: storageDriver() === "supabase",
      provider: storageDriver() === "supabase" ? "Supabase Storage" : "Disco local",
      detail:
        storageDriver() === "supabase"
          ? `Bucket privado «${env.supabaseBucket}».`
          : "Archivos en disco local. En Vercel define SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY.",
      envVars: ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_STORAGE_BUCKET"],
    },
    {
      key: "ai",
      name: "Inteligencia artificial (tutor y materiales)",
      configured: aiConfigured(),
      provider: aiConfigured() ? `Anthropic · ${env.aiModel}` : "Pendiente de integración",
      detail: aiConfigured()
        ? "Tutor, explicaciones, ejercicios, exámenes, guiones de audio y vídeo activos."
        : "Sin clave de IA: el tutor y la generación con IA están desactivados. Funciona el análisis local (sin IA).",
      envVars: ["ANTHROPIC_API_KEY", "AI_MODEL"],
    },
    {
      key: "ocr",
      name: "OCR (fotos y PDF escaneados)",
      configured: true,
      provider:
        env.ocrMode === "auto" && aiConfigured() ? "Visión de la IA + Tesseract" : "Tesseract (local)",
      detail:
        env.ocrMode === "auto" && aiConfigured()
          ? "La IA transcribe manuscritos y PDF escaneados; Tesseract como respaldo."
          : "Tesseract reconoce texto impreso. Para manuscritos y PDF escaneados configura la IA.",
      envVars: ["OCR_MODE"],
    },
    {
      key: "tts",
      name: "Voz (audio-clases y narración)",
      configured: serverTtsConfigured(),
      provider: serverTtsConfigured()
        ? env.ttsProvider === "openai"
          ? `OpenAI · ${env.openaiTtsModel}`
          : "ElevenLabs"
        : "Voz del navegador",
      detail: serverTtsConfigured()
        ? "Audio generado en servidor: reproducción en segundo plano y caché."
        : "Se usa la voz sintética del dispositivo (Web Speech API). Para voces naturales configura OpenAI o ElevenLabs.",
      envVars: ["TTS_PROVIDER", "OPENAI_API_KEY", "ELEVENLABS_API_KEY"],
    },
    {
      key: "youtube",
      name: "Vídeos recomendados",
      configured: env.youtubeApiKey.length > 0,
      provider: env.youtubeApiKey ? "YouTube Data API v3" : "Pendiente de integración",
      detail: env.youtubeApiKey
        ? "Búsqueda y filtrado de vídeos educativos por tema."
        : "Sin clave: se ofrecen enlaces de búsqueda en YouTube, sin resultados inventados.",
      envVars: ["YOUTUBE_API_KEY"],
    },
    {
      key: "video",
      name: "Generación de vídeo con IA",
      configured: false,
      provider: "Lecciones animadas de Lumi",
      detail:
        "No hay servicio de generación de vídeo conectado. Lumi crea vídeo-lecciones con escenas animadas, narración y subtítulos generados a partir de tus apuntes.",
      envVars: [],
    },
  ];
}
