# Instalar Lumi en tu móvil (sin conocimientos técnicos)

Lumi tiene que estar en internet para funcionar en el móvil. Todo es gratis y solo hay que pulsar botones.

1. **GitHub** (github.com): crea una cuenta y un repositorio vacío llamado `lumi`, y sube ahí este
   proyecto (o pídele a Claude que lo suba por ti diciéndole el nombre del repositorio).
2. **Vercel** (vercel.com): entra con tu cuenta de GitHub → **Add New → Project** → elige `lumi` →
   **Deploy**. (El primer despliegue mostrará un error de base de datos: es normal.)
3. En el proyecto de Vercel: pestaña **Storage** → **Create Database** → **Supabase** → acepta.
   Vercel crea la base de datos y conecta todo sola.
4. Pestaña **Deployments** → en el último, menú **⋯** → **Redeploy**. Las tablas se crean solas.
5. Abre en el móvil la dirección que te da Vercel (algo como `https://lumi-tunombre.vercel.app`):
   - **Android (Chrome):** menú ⋮ → **Instalar aplicación**.
   - **iPhone (Safari):** botón **Compartir** → **Añadir a pantalla de inicio**.
6. Abre Lumi desde el icono, crea tu cuenta y, en **Ajustes → Notificaciones**, pulsa **Activar**.

**Opcional — tutor con IA:** en Vercel → **Settings → Environment Variables** añade
`ANTHROPIC_API_KEY` (de console.anthropic.com) y haz **Redeploy**. Sin ella todo lo demás funciona.
