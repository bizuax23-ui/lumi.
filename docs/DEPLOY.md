# Desplegar Lumi en Vercel + Supabase

Tiempo estimado: 15 minutos. Necesitas una cuenta de Supabase y otra de Vercel; las claves de IA,
voz y YouTube son opcionales y se pueden añadir después.

## 1. Supabase (base de datos y archivos)

1. Crea un proyecto en <https://supabase.com> (región cercana a tus usuarios, p. ej. `eu-west`).
2. **Project Settings → Database → Connection string**:
   - Copia la de **Transaction pooler** (puerto `6543`) → será `DATABASE_URL`.
   - Copia la **Direct connection** (puerto `5432`) → será `DIRECT_DATABASE_URL` (solo para migrar).
3. **Project Settings → API**: copia `Project URL` (`SUPABASE_URL`) y la clave `service_role`
   (`SUPABASE_SERVICE_ROLE_KEY`). Esta clave es secreta: va solo en variables del servidor.
4. El bucket privado `lumi-documents` se crea automáticamente en la primera subida (o créalo tú en
   **Storage** como *private*).

### Migraciones

Desde tu máquina, con las dos cadenas de conexión:

```bash
DATABASE_URL="postgres://…:6543/postgres" DIRECT_DATABASE_URL="postgres://…:5432/postgres" npm run db:migrate
```

Crea las tablas, índices de búsqueda en español y activa **Row Level Security** en todas las tablas
sin políticas públicas: la app accede con su propia conexión de servidor y la API REST pública de
Supabase no puede leer ni escribir nada.

## 2. Vercel

1. Importa el repositorio en <https://vercel.com/new> (framework detectado: Next.js).
2. En **Settings → Environment Variables** añade como mínimo:

   | Variable | Valor |
   |---|---|
   | `APP_URL` | `https://tu-dominio` |
   | `DATABASE_URL` | cadena del *transaction pooler* |
   | `SUPABASE_URL` | URL del proyecto |
   | `SUPABASE_SERVICE_ROLE_KEY` | clave `service_role` |

   Y las opcionales que quieras activar: `ANTHROPIC_API_KEY`, `TTS_PROVIDER` + `OPENAI_API_KEY` o
   `ELEVENLABS_API_KEY`, `YOUTUBE_API_KEY`, `ADMIN_EMAILS`, `APP_TIMEZONE`, `SEED_TOKEN`.
   Lista completa y descripción en el [README](../README.md#variables-de-entorno).
3. **Despliega.** En Vercel la app se niega a arrancar sin `DATABASE_URL` o sin Supabase Storage,
   porque el disco de las funciones no es persistente y se perderían datos.
4. Las rutas largas (generación con IA, procesado de documentos, audio) declaran `maxDuration`
   de hasta 300 s; en el plan Hobby Vercel las limita a 60 s. Para documentos grandes y generación
   completa se recomienda el plan Pro (o «Fluid compute»).

## 3. Después del primer despliegue

- Regístrate con uno de los emails de `ADMIN_EMAILS` para tener acceso a **Moderación**.
- Opcional: publica el contenido de ejemplo:

  ```bash
  curl -X POST -H "Authorization: Bearer $SEED_TOKEN" https://tu-dominio/api/admin/seed
  ```

  y después elimina `SEED_TOKEN` de las variables para desactivar la ruta.
- Comprueba **Ajustes → Integraciones**: muestra qué servicios están conectados.

## 4. Claves de servicios externos

| Servicio | Dónde se obtiene | Variable |
|---|---|---|
| Claude (Anthropic) | <https://console.anthropic.com> → API keys | `ANTHROPIC_API_KEY` |
| OpenAI (voz) | <https://platform.openai.com/api-keys> | `OPENAI_API_KEY` + `TTS_PROVIDER=openai` |
| ElevenLabs (voz) | <https://elevenlabs.io> → Profile → API key; IDs de voz en Voice Library | `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_A/B` + `TTS_PROVIDER=elevenlabs` |
| YouTube Data API v3 | Google Cloud Console → APIs & Services → habilitar «YouTube Data API v3» → Credentials → API key (restríngela a esa API) | `YOUTUBE_API_KEY` |

## 5. Checklist de producción

- [ ] `npm run typecheck && npm run lint && npm test` en verde.
- [ ] Migraciones aplicadas (`npm run db:migrate`).
- [ ] `APP_URL` con `https://` (activa cookies `Secure` y HSTS).
- [ ] La clave `service_role` y las de IA solo como variables de servidor (nunca `NEXT_PUBLIC_`).
- [ ] Copias de seguridad de Supabase activadas (Point-in-time recovery en planes de pago).
- [ ] Si escalas a varias instancias, mueve el *rate limit* en memoria a Redis/Upstash.
