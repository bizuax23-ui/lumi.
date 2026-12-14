# Lumi ✦ — aprende de verdad con tus apuntes

Lumi es una plataforma de estudio con IA: subes tus apuntes (PDF, fotos de la libreta, Word,
presentaciones o texto) y se convierten en resúmenes, esquemas, preguntas, flashcards, exámenes,
clases en audio y videolecciones. Un **tutor IA** te explica cualquier cosa a tu nivel, paso a paso,
comprueba que lo entiendes y se basa en tus apuntes citando la página. Además hay una **biblioteca
social** para compartir y descubrir apuntes de otros estudiantes.

- **Stack:** Next.js 16 (App Router, Cache Components) · React 19 · TypeScript · Tailwind CSS v4 ·
  Drizzle ORM + PostgreSQL (Supabase) · Supabase Storage · Claude (Anthropic) · FSRS · Vercel.
- **Arquitectura y decisiones:** [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).
- **Despliegue paso a paso:** [`docs/DEPLOY.md`](docs/DEPLOY.md).

## Puesta en marcha (desarrollo)

Requisitos: Node.js 20.9+ (recomendado 22).

```bash
npm install
```

```bash
cp .env.example .env.local
```

```bash
npm run dev
```

Abre <http://localhost:3000> y crea una cuenta. **No hace falta configurar nada**: sin variables de
entorno la app usa Postgres embebido (PGlite en `.data/pglite`, con migraciones automáticas),
almacenamiento en disco (`.data/uploads`) y el motor local de análisis. Las funciones que necesitan
un servicio externo lo indican en la interfaz como «pendiente de integración» y ofrecen la
alternativa real disponible; nunca se simulan resultados.

Contenido de ejemplo (opcional): define `SEED_TOKEN` en `.env.local`, reinicia y ejecuta

```bash
curl -X POST -H "Authorization: Bearer $SEED_TOKEN" http://localhost:3000/api/admin/seed
```

Publica seis apuntes originales del «Equipo Lumi» (Biología, Matemáticas, Historia, Física, Inglés y
Lengua) para que la biblioteca no esté vacía. Es idempotente.

## Qué funciona con y sin claves

| Función | Sin claves | Con claves |
|---|---|---|
| Cuentas, sesiones, perfil, ajustes, exportar/borrar datos | ✅ | ✅ |
| Subida de PDF, Word, PowerPoint, texto | ✅ extracción local | ✅ |
| Fotos y apuntes escaneados | ✅ OCR Tesseract (texto impreso) | ✅ visión de Claude (también manuscritos) |
| Análisis de apuntes | ✅ motor local etiquetado «sin IA» (resumen extractivo, palabras clave, definiciones, esquema, preguntas y flashcards de definición) | ✅ + paquete completo con IA |
| Tutor IA (8 modos, citas de página, preguntas de comprobación) | ⏳ muestra los fragmentos relevantes de tus apuntes, sin interpretar | ✅ `ANTHROPIC_API_KEY` |
| Tests, ejercicios con pistas, simulacros cronometrados | ✅ preguntas locales (test, V/F, completar) | ✅ todos los tipos + corrección de desarrollo y problemas con diagnóstico del error |
| Flashcards con repetición espaciada (FSRS), repaso mezclado | ✅ | ✅ |
| Planificador con plan de estudio automático | ✅ | ✅ |
| Progreso: dominio por concepto (BKT), errores frecuentes, constancia | ✅ | ✅ |
| Clases en audio | ✅ lectura de apuntes con la voz del dispositivo | ✅ guion de clase/podcast con IA · voces naturales con `OPENAI_API_KEY` o `ELEVENLABS_API_KEY` |
| Videolecciones (diapositivas animadas + narración + subtítulos) | ⏳ | ✅ `ANTHROPIC_API_KEY` |
| Vídeos recomendados de YouTube | ⏳ | ✅ `YOUTUBE_API_KEY` |
| Biblioteca, búsqueda, seguir, guardar, valorar, comentar, denunciar | ✅ | ✅ |
| Moderación (lenguaje, datos personales, plagio MinHash, cola de moderación) | ✅ local | ✅ + revisión con IA |

Lumi no genera vídeo realista (no hay ningún servicio de vídeo conectado): las videolecciones son
presentaciones animadas narradas, y así se indica.

## Variables de entorno

Todas se leen **solo en el servidor** (`src/server/env.ts`); ninguna usa el prefijo `NEXT_PUBLIC_`.
El estado de cada integración se ve en **Ajustes → Integraciones**.

| Variable | Para qué | Por defecto |
|---|---|---|
| `APP_URL` | URL pública (cookies `Secure`, enlaces) | `http://localhost:3000` |
| `APP_TIMEZONE` | Zona horaria de rachas, saludo y calendario | `Europe/Madrid` |
| `DATABASE_URL` | Postgres de producción (Supabase, *transaction pooler*, puerto 6543) | vacío → PGlite |
| `DIRECT_DATABASE_URL` | Conexión directa (puerto 5432) solo para `npm run db:migrate` | usa `DATABASE_URL` |
| `PGLITE_DIR` | Carpeta de la base embebida | `.data/pglite` |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Supabase Storage (bucket privado, subida directa con URL firmada) | vacío → disco local |
| `SUPABASE_STORAGE_BUCKET` | Nombre del bucket (se crea si no existe) | `lumi-documents` |
| `LOCAL_STORAGE_DIR` | Carpeta de archivos en local | `.data/uploads` |
| `AI_PROVIDER` | `anthropic` o `none` | `anthropic` |
| `ANTHROPIC_API_KEY` | Tutor, materiales, corrección, OCR por visión, guiones de audio y vídeo | — |
| `AI_MODEL`, `AI_MODEL_FAST` | Modelos de Claude | `claude-opus-5-5` |
| `TTS_PROVIDER` | `openai`, `elevenlabs` o `browser` | `browser` |
| `OPENAI_API_KEY`, `OPENAI_TTS_MODEL`, `OPENAI_TTS_VOICE_A/B` | Voces de OpenAI | `gpt-4o-mini-tts`, `nova`/`onyx` |
| `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_A/B`, `ELEVENLABS_MODEL` | Voces de ElevenLabs | `eleven_multilingual_v2` |
| `YOUTUBE_API_KEY` | Recomendador de vídeos (YouTube Data API v3) | — |
| `OCR_MODE` | `auto` (visión IA si hay clave, si no Tesseract) o `tesseract` | `auto` |
| `ADMIN_EMAILS` | Emails que reciben rol de moderador/admin al registrarse | — |
| `SEED_TOKEN` | Habilita `POST /api/admin/seed` | — (ruta desactivada) |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Notificaciones push | se generan solas |
| `RESEND_API_KEY`, `EMAIL_FROM` | Recordatorios por email (Resend) | — |
| `CRON_SECRET` | Habilita `GET /api/cron/reminders` (hosting serverless) | — |

## APIs externas

| Servicio | Uso | Dónde |
|---|---|---|
| **Anthropic Claude** (`@anthropic-ai/sdk`) | Tutor en *streaming*, salidas estructuradas (Zod) para materiales, tests, corrección y guiones; visión para OCR | `src/server/ai/` |
| **OpenAI TTS** / **ElevenLabs** | Síntesis de voz en servidor (mp3 cacheado en Storage) | `src/server/tts/` |
| **YouTube Data API v3** | `search.list` + `videos.list`, ordenación local por calidad/encaje y, con IA, motivo de la recomendación (caché 7 días) | `src/server/services/video.ts` |
| **Supabase** | Postgres + Storage privado | `src/server/db/`, `src/server/storage/` |

Para añadir otro proveedor de IA basta con implementar la interfaz `AIProvider`
(`src/server/ai/provider.ts`: `stream`, `json`, `text`) y registrarlo en `src/server/ai/index.ts`.

## API interna (Route Handlers)

Todas exigen sesión (cookie `HttpOnly`) y comprueban la propiedad del recurso; las de IA tienen
límite de peticiones.

| Ruta | Descripción |
|---|---|
| `POST /api/uploads` · `PUT /api/uploads/:id/:i` | Crear documento y destino de subida (firmado o servidor) · subir el archivo |
| `POST /api/documents/:id/process` | Extraer, OCR, trocear y analizar |
| `GET /api/documents/:id/file/:i` | Archivo original (solo si puedes leer el documento) |
| `POST /api/documents/:id/materials` | Generar un material con IA (`summary`, `sections`, `concepts`, `outline`, `questions`, `flashcards`, `examples`, `study_guide`) |
| `POST /api/tutor/:conversationId` | Turno del tutor en NDJSON (`{"t":"text"}` … `{"t":"done"}` / `{"t":"error"}`) |
| `POST /api/quizzes` · `POST /api/quizzes/:id/check` · `POST /api/quizzes/:id/submit` | Generar test · corregir una respuesta (práctica) · entregar examen |
| `POST /api/audio` · `GET /api/audio/:id/:seg` · `POST /api/audio/:id/progress` | Crear clase en audio · audio de un fragmento · guardar por dónde vas |
| `POST /api/videos` · `GET /api/videos/:id/:scene` · `POST /api/videos/recommend` | Crear videolección · narración de una escena · recomendaciones |
| `GET /api/me/export` | Exportación de todos tus datos (JSON) |
| `POST /api/admin/seed` | Contenido de ejemplo (requiere `SEED_TOKEN`) |

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Desarrollo |
| `npm run build` · `npm start` | Compilar y servir en producción |
| `npm run typecheck` | TypeScript |
| `npm run lint` | ESLint |
| `npm test` | Tests unitarios (Vitest): motor local, extracción, moderación, plagio, BKT, plan de estudio, dificultad adaptativa |
| `npm run test:e2e` | Tests de humo con Playwright contra `localhost:3000` (registro → subir apuntes → tutor → planificador → inicio…) |
| `npm run db:generate` | Generar una migración tras cambiar `src/server/db/schema.ts` |
| `npm run db:migrate` | Aplicar migraciones a `DATABASE_URL` (producción) |

## Estructura

```
src/app/            rutas (landing, auth, onboarding, (app)/…, api/…)
src/actions/        Server Actions por dominio
src/components/     UI kit y componentes de producto
src/server/         solo servidor: env, db, auth, storage, ai, ingest, nlp, tts, moderation, services
src/lib/            utilidades compartidas
drizzle/            migraciones SQL (incluye políticas RLS)
tests/              unit (Vitest) y e2e (Playwright)
```

## Instalar en el móvil

Lumi es una PWA: una vez desplegada (ver [`docs/DEPLOY.md`](docs/DEPLOY.md)), abre la web en el
móvil y elige **Instalar aplicación** (Android) o **Compartir → Añadir a pantalla de inicio**
(iPhone). Tiene icono propio, pantalla completa, página sin conexión y notificaciones push
(recordatorios de exámenes, sesiones y repaso diario, activables en Ajustes).

## Limitaciones conocidas

- Los recordatorios por email necesitan `RESEND_API_KEY`; sin él llegan como notificación push y
  en Inicio. En Vercel, los recordatorios con la app cerrada requieren llamar a
  `/api/cron/reminders` periódicamente (ver DEPLOY).
- El límite de peticiones es en memoria por instancia; con varias instancias conviene moverlo a
  Redis/Upstash.
- Sin IA, el tutor no explica: muestra los fragmentos de tus apuntes relacionados con la pregunta
  (etiquetado como tal).
