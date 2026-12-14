import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { CalendarDays, FileText, GraduationCap, Headphones, Layers, MonitorPlay, PenLine, Sparkles, type LucideIcon } from "lucide-react";
import { requireUser } from "@/server/auth/session";
import { totalDue } from "@/server/services/flashcards";
import { listVideoLessons } from "@/server/services/video";
import { upcoming } from "@/server/services/planner";
import { aiConfigured, env } from "@/server/env";
import { PageHeader, PageSkeleton } from "@/components/shell/page";
import { SectionHeader } from "@/components/ui/primitives";
import { VideoCreate } from "@/components/video/video-create";
import { VideoRecommendations } from "@/components/video/video-recommendations";
import { getSubject } from "@/lib/subjects";
import { pluralize, timeAgo } from "@/lib/utils";

export const metadata: Metadata = { title: "Herramientas" };

type Tool = { href: string; title: string; desc: string; icon: LucideIcon; color: string; badge?: string; needsAI?: boolean };

async function Tools() {
  const user = await requireUser();
  const [due, videos, exams] = await Promise.all([totalDue(user.id), listVideoLessons(user.id), upcoming(user.id, { types: ["exam"], days: 60, limit: 1 })]);
  const ai = aiConfigured();
  const tools: Tool[] = [
    { href: "/tutor", title: "Tutor IA", desc: "Explicaciones a tu nivel, paso a paso, con ejemplos y preguntas para comprobar que lo entiendes.", icon: Sparkles, color: "#6638F5", needsAI: true },
    { href: "/repaso", title: "Flashcards", desc: "Repetición espaciada (FSRS): repasa justo antes de olvidar.", icon: Layers, color: "#0EA5E9", badge: due ? `${due} para hoy` : undefined },
    { href: "/herramientas/tests", title: "Tests y exámenes", desc: "Tipo test, desarrollo y problemas. Corrección inmediata y simulacros cronometrados.", icon: GraduationCap, color: "#F43F5E" },
    { href: "/herramientas/tests?preset=exercises", title: "Ejercicios", desc: "Ejercicios progresivos con pistas graduadas y solución explicada paso a paso.", icon: PenLine, color: "#7A52FF" },
    { href: "/apuntes", title: "Resúmenes y esquemas", desc: "Elige unos apuntes y genera resumen, esquema, conceptos clave y guía de estudio.", icon: FileText, color: "#10B981" },
    { href: "/escuchar", title: "Clases en audio", desc: "Tus apuntes convertidos en una clase o un podcast a dos voces.", icon: Headphones, color: "#EC4899" },
    { href: "/planificador", title: "Planificador", desc: "Exámenes, tareas y sesiones de estudio repartidas automáticamente.", icon: CalendarDays, color: "#F59E0B", badge: exams[0] ? `Examen: ${Math.max(0, Math.ceil((exams[0].startsAt.getTime() - Date.now()) / 86400_000))} d` : undefined },
    { href: "#videos", title: "Vídeos", desc: "Videolecciones con diapositivas narradas y vídeos recomendados de YouTube.", icon: MonitorPlay, color: "#EF4444" },
  ];

  return (
    <>
      <PageHeader eyebrow="Todo para estudiar" title="Herramientas" subtitle="Elige cómo quieres estudiar hoy. Todas funcionan con tus apuntes." />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {tools.map((t) => (
          <Link key={t.title} href={t.href} className="card card-hover group relative flex flex-col overflow-hidden p-5">
            <span className="absolute -top-10 -right-10 size-28 rounded-full opacity-15 transition-transform duration-500 group-hover:scale-150" style={{ background: t.color }} />
            <span className="relative grid size-12 place-items-center rounded-2xl text-white shadow-md" style={{ background: t.color }}>
              <t.icon className="size-6" />
            </span>
            <span className="relative mt-4 flex items-center gap-2 text-lg font-extrabold">
              {t.title}
              {t.badge && <span className="rounded-full bg-coral-100 px-2 py-0.5 text-xs font-bold whitespace-nowrap text-coral-700 dark:bg-coral-500/15 dark:text-coral-300">{t.badge}</span>}
            </span>
            <span className="relative mt-1 text-sm text-fg-muted">{t.desc}</span>
            {t.needsAI && !ai && <span className="relative mt-3 text-xs font-semibold text-fg-subtle">⏳ IA pendiente de integración</span>}
          </Link>
        ))}
      </div>

      <section id="videos" className="mt-12 scroll-mt-24">
        <SectionHeader title="Videolecciones" subtitle="Diapositivas animadas con narración y subtítulos, generadas a partir de un tema o de tus apuntes." />
        <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
          <div className="card p-5">
            <VideoCreate aiReady={ai} withTopic />
          </div>
          <div className="space-y-2">
            {videos.length === 0 ? (
              <p className="card p-5 text-sm text-fg-muted">Aún no tienes videolecciones. Crea una sobre cualquier tema o desde la pestaña «Vídeo» de tus apuntes.</p>
            ) : (
              videos.slice(0, 8).map((v) => {
                const s = getSubject(v.subject);
                return (
                  <Link key={v.id} href={`/videos/${v.id}`} className="card card-hover flex items-center gap-3 p-3">
                    <span className="grid aspect-video w-24 shrink-0 place-items-center rounded-xl text-2xl" style={{ background: s.soft }}>
                      {s.emoji}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold">{v.title}</span>
                      <span className="block text-xs text-fg-muted">
                        {pluralize(v.scenes.length, "escena", "escenas")} · {v.completed ? "Vista ✓" : v.progressScene > 0 ? `Vas por la ${v.progressScene + 1}` : "Sin empezar"} · {timeAgo(v.createdAt)}
                      </span>
                    </span>
                  </Link>
                );
              })
            )}
          </div>
        </div>
        <div className="mt-8">
          <SectionHeader title="Vídeos recomendados" subtitle="Buscamos en YouTube y ordenamos por calidad y por lo bien que encajan con lo que estudias." />
          <div className="card p-5">
            <VideoRecommendations topic={user.subjects?.[0] ? getSubject(user.subjects[0]).name : undefined} enabled={!!env.youtubeApiKey} />
          </div>
        </div>
      </section>
    </>
  );
}

export default function ToolsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Tools />
    </Suspense>
  );
}
