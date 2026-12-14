# Lumi — Arquitectura

> Plataforma de aprendizaje con IA: biblioteca social de apuntes + tutor particular que enseña,
> no solo contesta. Este documento describe cómo está construido el producto y por qué.

## 1. Principios

1. **El estudiante aprende de verdad.** Cada pantalla empuja hacia práctica activa (active recall,
   repetición espaciada, práctica intercalada) y no hacia el consumo pasivo.
2. **Honestidad técnica.** Ninguna función simula resultados. Si una integración externa (IA, TTS,
   YouTube, OCR avanzado) no está configurada, la interfaz lo dice y ofrece la alternativa real
   disponible (motor local extractivo, voz del navegador, enlaces de búsqueda…).
3. **Proveedores intercambiables.** IA, voz, almacenamiento y base de datos están detrás de
   interfaces. Cambiar de proveedor = añadir un adaptador, no reescribir el producto.
4. **Claves solo en el servidor.** Ningún secreto llega al navegador. Toda llamada a IA/TTS/YouTube
   pasa por Route Handlers o Server Actions que verifican la sesión.
5. **Ejecutable siempre.** Sin credenciales el proyecto arranca con Postgres embebido (PGlite) y
   almacenamiento local; con credenciales usa Supabase (Postgres + Storage) y los proveedores de IA.

## 2. Stack

| Capa | Tecnología |
|---|---|
| Framework | Next.js 16 (App Router, Cache Components, Server Actions, Route Handlers, `proxy.ts`) |
| UI | React 19, TypeScript, Tailwind CSS v4, Radix UI (accesibilidad), Motion (animaciones), Lucide |
| Base de datos | PostgreSQL vía Drizzle ORM — Supabase/Postgres en producción, PGlite en desarrollo |
| Búsqueda | Full-text search de Postgres (`spanish`) sobre texto normalizado sin acentos |
| Almacenamiento | Supabase Storage (subida directa con URL firmada) o disco local en desarrollo |
| IA | Anthropic Claude (SDK oficial) detrás de la interfaz `AIProvider` |
| OCR | Visión del modelo de IA (manuscritos) → Tesseract.js local (texto impreso) |
| Voz | OpenAI TTS / ElevenLabs en servidor → Web Speech API del navegador como alternativa |
| Vídeo | Lecciones animadas propias (escenas + narración + subtítulos) · recomendador con YouTube Data API |
| Repetición espaciada | FSRS (`ts-fsrs`) |
| Dominio de conceptos | Bayesian Knowledge Tracing por concepto + registro de errores conceptuales |
| Tests | Vitest (unidad) + Playwright (e2e de humo) |
| Despliegue | Vercel + Supabase |

## 3. Módulos

```
src/
  app/                      Rutas (App Router)
    page.tsx                Landing pública
    (auth)/entrar|registro  Autenticación
    bienvenida/             Onboarding (nivel, curso, asignaturas, objetivos)
    (app)/                  Aplicación autenticada (AppShell: sidebar + bottom nav)
      inicio/               Pantalla de inicio
      tutor/                Tutor IA (8 modos) + historial
      apuntes/              Mis apuntes, subida y espacio de estudio por documento
      biblioteca/           Descubrimiento y comunidad
      buscar/               Buscador global con filtros
      herramientas/         Flashcards, exámenes, resúmenes, ejercicios
      repaso/               Repaso inteligente intercalado
      planificador/         Calendario, exámenes, tareas, sesiones, objetivos
      escuchar/ videos/     Audio-clases y vídeo-lecciones
      progreso/             Dominio por concepto, lagunas, racha
      perfil/ u/[username]  Perfil propio y público
      ajustes/              Preferencias, privacidad, estado de integraciones
      moderacion/           Cola de moderación (moderadores)
    api/                    Route Handlers (streaming del tutor, subidas, generación, TTS…)
  server/                   Código exclusivo de servidor ("server-only")
    env.ts                  Variables de entorno + estado de integraciones
    db/                     Esquema Drizzle, conexión (Postgres | PGlite), migraciones
    auth/                   Contraseñas (scrypt), sesiones en BD, usuario actual, rate limit
    http/                   Utilidades de Route Handlers (guardas de sesión, errores de IA)
    storage/                Adaptadores local | Supabase
    ai/                     AIProvider, adaptador Anthropic, prompts pedagógicos
    ingest/                 Extracción PDF/DOCX/PPTX/imagen/texto, OCR
    nlp/                    Motor local sin IA: frases, palabras clave, resumen extractivo,
                            definiciones, esquema por encabezados
    tts/                    OpenAI / ElevenLabs
    moderation/             Filtro de texto local y MinHash (plagio)
    seed/                   Apuntes de ejemplo del «Equipo Lumi»
    services/               Lógica de dominio: documents, materials, tutor, quizzes,
                            flashcards (FSRS), mastery (BKT), planner, audio, video, library,
                            events (XP, rachas)
  actions/                  Server Actions por dominio
  components/               UI kit + componentes de producto
  lib/                      Utilidades compartidas cliente/servidor
```

## 4. Flujo «sube tus apuntes → experiencia completa»

1. **Subida.** El cliente pide un destino (`/api/uploads`). Con Supabase recibe una URL firmada y
   sube directamente al bucket privado; en local, el archivo se envía al Route Handler.
2. **Extracción** (`server/ingest`). PDF → texto por página (pdf.js). DOCX → HTML con encabezados
   (mammoth). PPTX → texto por diapositiva. Imagen → OCR (visión IA o Tesseract). PDF escaneado sin
   texto → visión IA; si no hay IA configurada se marca `needs_ocr` y se explica al usuario.
3. **Troceado** por página/encabezado en `document_chunks` con índice full-text: permite citar
   «p. 4» y recuperar fragmentos relevantes para documentos largos.
4. **Análisis local inmediato** (sin IA, etiquetado como tal): estructura, palabras clave, resumen
   extractivo, definiciones detectadas, preguntas y flashcards de tipo «definición».
5. **Paquete de estudio con IA** (si hay proveedor): cada material (`materials.kind`) se genera en
   una petición independiente (cabe en los límites de tiempo serverless) y se guarda con su motor:
   resumen, explicaciones por apartado, conceptos y definiciones literales con página, ejemplos,
   esquema/mapa conceptual, preguntas de comprensión, flashcards, examen, guía de estudio,
   guion de audio y guion de vídeo.
6. **Tutor anclado al documento.** Documentos ≤ ~30k tokens se envían completos con marcadores de
   página; los mayores se recuperan por full-text. El tutor distingue `:::apuntes` (lo que dicen
   los apuntes, con cita de página) de `:::extra` (ampliación de la IA).

## 5. Tutor IA

- Modos: explicación, desde cero, paso a paso, ejemplos, visual, examen, profesor particular, repaso.
- El *system prompt* es estable (cacheable) y el contexto variable (perfil del alumno, conceptos
  débiles, documentos) va después del punto de caché.
- Bloques interactivos en la respuesta: ```` ```quiz ```` (pregunta de comprobación con opciones),
  `:::apuntes` / `:::extra`, LaTeX (KaTeX), diagramas Mermaid y tablas.
- Las respuestas a los quizzes alimentan el modelo de dominio (BKT) del concepto.
- Diagnóstico de errores: en ejercicios, la IA localiza el primer paso incorrecto, clasifica el
  error y lo guarda como *misconception* del concepto; el repaso y los ejercicios siguientes lo
  atacan explícitamente.

## 6. Aprendizaje adaptativo

- **FSRS** programa cada flashcard (Otra vez / Difícil / Bien / Fácil).
- **BKT** estima P(dominio) por concepto a partir de quizzes, exámenes, ejercicios y flashcards.
- **Repaso mezclado** (`/repaso/todo/estudiar`): reparte las tarjetas vencidas de todos los mazos
  por turnos (práctica intercalada: las asignaturas se alternan en lugar de ir en bloques).
- **Conceptos débiles**: los tests con «priorizar lo que fallo» y el tutor reciben los conceptos con
  menor dominio y sus errores frecuentes.
- **Dificultad adaptativa**: con ≥ 8 respuestas recientes en la asignatura, ≥ 80 % de aciertos sube
  un nivel la dificultad pedida y < 50 % la baja (`adaptDifficulty`). Los ejercicios son además
  progresivos dentro de cada serie.
- **Plan de estudio**: al crear un examen se generan sesiones hacia atrás con intervalos que se
  acortan al acercarse la fecha (comprensión → recuerdo activo → práctica mezclada → simulacro) e
  incluyen los conceptos con menor dominio de la asignatura.

## 7. Seguridad y privacidad

- Contraseñas con scrypt + sal; sesiones opacas (token aleatorio, en BD solo su SHA-256),
  cookie `HttpOnly`, `SameSite=Lax`, `Secure` en producción.
- Autorización en cada Server Action / Route Handler (nunca solo en la UI). `proxy.ts` solo hace
  comprobaciones optimistas de redirección.
- Rate limiting en login, registro, tutor y generación.
- Las respuestas a las preguntas del tutor se corrigen en el servidor a partir del mensaje guardado
  (el cliente solo envía la opción elegida) y cada pregunta cuenta una vez.
- Cabeceras: CSP (`default-src 'self'`, sin `object-src`, `frame-ancestors 'self'`), HSTS en
  producción, `nosniff`, `Referrer-Policy`, `Permissions-Policy`.
- El Markdown de la IA se renderiza sin HTML crudo; Mermaid con `securityLevel: "strict"`.
- Documentos privados por defecto; publicar exige confirmación de autoría. Archivos servidos solo
  tras comprobar permisos (bucket privado / ruta autenticada).
- Moderación: filtro de lenguaje, detección de datos personales, detección de plagio (MinHash
  sobre *shingles*) frente a materiales públicos, denuncias y cola de moderación.
- RGPD: exportación de datos y borrado de cuenta desde Ajustes.

## 8. Despliegue

Ver [`DEPLOY.md`](DEPLOY.md), el README y `.env.example`.
