import "server-only";
import path from "node:path";

function str(name: string, fallback = ""): string {
  const v = process.env[name];
  return v === undefined || v.trim() === "" ? fallback : v.trim();
}

/**
 * Server configuration. Values are read from process.env on every access (getters), so keys saved
 * from the desktop app's settings take effect without a restart.
 */
export const env = {
  get appUrl() {
    // On Vercel the production domain is known automatically.
    const vercel = str("VERCEL_PROJECT_PRODUCTION_URL");
    return str("APP_URL", vercel ? `https://${vercel}` : "http://localhost:3000");
  },
  isProd: process.env.NODE_ENV === "production",
  /** Local installation started by the Lumi launcher (single machine, owner manages keys from the UI). */
  get desktop() {
    return process.env.LUMI_DESKTOP === "1";
  },

  /** DATABASE_URL, or POSTGRES_URL as set automatically by Vercel's Supabase integration. */
  get databaseUrl() {
    return str("DATABASE_URL", str("POSTGRES_URL"));
  },
  get pgliteDir() {
    return path.resolve(str("PGLITE_DIR", ".data/pglite"));
  },

  get supabaseUrl() {
    return str("SUPABASE_URL", str("NEXT_PUBLIC_SUPABASE_URL"));
  },
  get supabaseServiceRoleKey() {
    return str("SUPABASE_SERVICE_ROLE_KEY");
  },
  get supabaseBucket() {
    return str("SUPABASE_STORAGE_BUCKET", "lumi-documents");
  },
  get localStorageDir() {
    return path.resolve(str("LOCAL_STORAGE_DIR", ".data/uploads"));
  },

  get aiProvider() {
    return str("AI_PROVIDER", "anthropic") as "anthropic" | "none";
  },
  get anthropicApiKey() {
    return str("ANTHROPIC_API_KEY");
  },
  get aiModel() {
    return str("AI_MODEL", "claude-opus-5-5");
  },
  get aiModelFast() {
    return str("AI_MODEL_FAST", str("AI_MODEL", "claude-opus-5-5"));
  },

  get ttsProvider() {
    return str("TTS_PROVIDER", "browser") as "openai" | "elevenlabs" | "browser";
  },
  get openaiApiKey() {
    return str("OPENAI_API_KEY");
  },
  get openaiTtsModel() {
    return str("OPENAI_TTS_MODEL", "gpt-4o-mini-tts");
  },
  get openaiVoiceA() {
    return str("OPENAI_TTS_VOICE_A", "nova");
  },
  get openaiVoiceB() {
    return str("OPENAI_TTS_VOICE_B", "onyx");
  },
  get elevenlabsApiKey() {
    return str("ELEVENLABS_API_KEY");
  },
  get elevenlabsVoiceA() {
    return str("ELEVENLABS_VOICE_A");
  },
  get elevenlabsVoiceB() {
    return str("ELEVENLABS_VOICE_B");
  },
  get elevenlabsModel() {
    return str("ELEVENLABS_MODEL", "eleven_multilingual_v2");
  },

  get youtubeApiKey() {
    return str("YOUTUBE_API_KEY");
  },
  get ocrMode() {
    return str("OCR_MODE", "auto") as "auto" | "tesseract";
  },

  get resendApiKey() {
    return str("RESEND_API_KEY");
  },
  get emailFrom() {
    return str("EMAIL_FROM");
  },
  get vapidPublicKey() {
    return str("VAPID_PUBLIC_KEY");
  },
  get vapidPrivateKey() {
    return str("VAPID_PRIVATE_KEY");
  },
  get vapidSubject() {
    return str("VAPID_SUBJECT", "mailto:soporte@lumi.invalid");
  },
  get cronSecret() {
    return str("CRON_SECRET");
  },
  get seedToken() {
    return str("SEED_TOKEN");
  },

  get adminEmails() {
    return str("ADMIN_EMAILS")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
  },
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

export function emailConfigured(): boolean {
  return env.resendApiKey.length > 0 && env.emailFrom.length > 0;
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
      key: "push",
      name: "Notificaciones push",
      configured: true,
      provider: "Web Push (VAPID)",
      detail: "Recordatorios en el móvil y el ordenador aunque Lumi esté cerrado. Las claves VAPID se generan solas la primera vez.",
      envVars: ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT"],
    },
    {
      key: "email",
      name: "Recordatorios por email",
      configured: emailConfigured(),
      provider: emailConfigured() ? "Resend" : "Pendiente de integración",
      detail: emailConfigured()
        ? "Los recordatorios del planificador también se envían por correo a quien lo active."
        : "Sin proveedor de email: los recordatorios llegan como notificación push y en Inicio.",
      envVars: ["RESEND_API_KEY", "EMAIL_FROM"],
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
