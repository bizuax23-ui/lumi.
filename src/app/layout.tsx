import type { Metadata, Viewport } from "next";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/bricolage-grotesque";
import "./globals.css";
import { Toaster } from "sonner";
import { BrandDefs } from "@/components/brand/logo";
import { ServiceWorkerRegister } from "@/components/pwa/pwa";

export const metadata: Metadata = {
  title: {
    default: "Lumi — Entiende cualquier cosa",
    template: "%s · Lumi",
  },
  description:
    "Sube tus apuntes y Lumi los convierte en explicaciones sencillas, esquemas, audio-clases, vídeos, flashcards y exámenes. Con un tutor de IA que se adapta a ti.",
  applicationName: "Lumi",
  appleWebApp: { capable: true, title: "Lumi", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f6fb" },
    { media: "(prefers-color-scheme: dark)", color: "#0e0c1b" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

// Applies the saved theme before first paint (no flash of the wrong theme).
const themeScript = `(function(){try{var t=localStorage.getItem('lumi-theme')||'system';var d=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);if(d)document.documentElement.classList.add('dark');if(localStorage.getItem('lumi-readable')==='1')document.documentElement.classList.add('readable');}catch(e){}})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh">
        <BrandDefs />
        <ServiceWorkerRegister />
        {children}
        <Toaster
          position="top-center"
          toastOptions={{
            classNames: {
              toast: "!rounded-2xl !border-line !bg-surface !text-fg !shadow-float !font-sans",
              description: "!text-fg-muted",
            },
          }}
        />
      </body>
    </html>
  );
}
