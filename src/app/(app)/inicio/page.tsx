import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import {
  ArrowRight,
  Bell,
  BookOpenCheck,
  CalendarDays,
  Flame,
  Headphones,
  Layers,
  MessageCircle,
  PenLine,
  Sparkles,
  Star,
  Target,
  Upload,
  Zap,
} from "lucide-react";
import { requireUser, type SessionUser } from "@/server/auth/session";
import { getStreak, getTodayActivity, recentEvents } from "@/server/services/events";
import { listMyDocuments } from "@/server/services/documents";
import { listConversations } from "@/server/services/tutor";
import { totalDue, listDecks } from "@/server/services/flashcards";
import { listTracks } from "@/server/services/audio";
import { listVideoLessons } from "@/server/services/video";
import { weakConcepts, masteryOverview, MASTERED } from "@/server/services/mastery";
import { recommendedFor } from "@/server/services/library";
import { upcoming, dueReminders } from "@/server/services/planner";
import { PageSkeleton } from "@/components/shell/page";
import { SearchBox } from "@/components/shell/search-box";
import { DocumentCard } from "@/components/documents/document-card";
import { ProgressRing, SectionHeader, Skeleton } from "@/components/ui/primitives";
import { Mascot } from "@/components/brand/logo";
import { buttonClasses } from "@/components/ui/button";
import { getSubject } from "@/lib/subjects";
import { cn, greeting, pluralize, timeAgo, truncate } from "@/lib/utils";

export const metadata: Metadata = { title: "Inicio" };

const TZ = process.env.APP_TIMEZONE || "Europe/Madrid";

const EVENT_LABEL: Record<string, { label: string; icon: typeof Zap; color: string }> = {
  quiz_answer: { label: "Respondiste una pregunta", icon: PenLine, color: "#7A52FF" },
  flashcard_review: { label: "Repasaste flashcards", icon: Layers, color: "#0EA5E9" },
  exercise: { label: "Hiciste un ejercicio", icon: PenLine, color: "#7A52FF" },
  exam: { label: "Completaste un examen", icon: BookOpenCheck, color: "#F43F5E" },
  tutor_message: { label: "Hablaste con el tutor", icon: MessageCircle, color: "#6638F5" },
  document_upload: { label: "Subiste apuntes", icon: Upload, color: "#10B981" },
  material_generated: { label: "Generaste material", icon: Sparkles, color: "#F59E0B" },
  audio_listen: { label: "Escuchaste una clase", icon: Headphones, color: "#EC4899" },
  video_watch: { label: "Viste una videolección", icon: Sparkles, color: "#EF4444" },
  study_session: { label: "Completaste una sesión", icon: CalendarDays, color: "#7A52FF" },
  publish: { label: "Publicaste apuntes", icon: Star, color: "#F59E0B" },
};

/* ── Hero: greeting, streak, daily goal ─────────────────────────────────── */

async function Hero({ user }: { user: SessionUser }) {
  const [streak, today, due, reminders] = await Promise.all([getStreak(user.id), getTodayActivity(user.id), totalDue(user.id), dueReminders(user.id)]);
  const goal = user.dailyGoalMinutes || 20;
  const pct = Math.min(100, Math.round((today.minutes / goal) * 100));
  const hour = Number(new Intl.DateTimeFormat("es-ES", { hour: "numeric", hour12: false, timeZone: TZ }).format(new Date()));
  const hello = greeting(new Date(new Date().toLocaleString("en-US", { timeZone: TZ })));
  const message =
    pct >= 100
      ? "¡Objetivo de hoy cumplido! Lo que hagas ahora es extra 🌟"
      : due > 0
        ? `Tienes ${pluralize(due, "tarjeta", "tarjetas")} esperando repaso. Son unos ${Math.max(2, Math.round(due * 0.4))} minutos.`
        : hour < 14
          ? "Buen momento para aprender algo nuevo."
          : "Un repaso corto hoy vale más que una maratón mañana.";

  return (
    <section className="relative overflow-hidden rounded-[32px] bg-brand-gradient p-6 text-white shadow-pop sm:p-8">
      <div className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-white/10 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-28 left-1/3 size-72 rounded-full bg-sun-400/20 blur-3xl" />
      <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-white/80 first-letter:uppercase">
            {new Date().toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long", timeZone: TZ })}
          </p>
          <h1 className="mt-1 text-3xl leading-tight font-extrabold sm:text-4xl">
            {hello}, {user.name.split(" ")[0]} 👋
          </h1>
          <p className="mt-2 max-w-md text-white/85">{message}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            {due > 0 ? (
              <Link href="/repaso/todo/estudiar" className="inline-flex h-11 items-center gap-2 rounded-2xl bg-white px-5 font-bold text-brand-700 shadow-lg transition-transform hover:scale-[1.02] active:scale-95">
                <Layers className="size-4" /> Repasar ahora
              </Link>
            ) : (
              <Link href="/tutor" className="inline-flex h-11 items-center gap-2 rounded-2xl bg-white px-5 font-bold text-brand-700 shadow-lg transition-transform hover:scale-[1.02] active:scale-95">
                <Sparkles className="size-4" /> Aprender con el tutor
              </Link>
            )}
            <Link href="/apuntes/nuevo" className="inline-flex h-11 items-center gap-2 rounded-2xl bg-white/15 px-5 font-bold backdrop-blur transition-colors hover:bg-white/25">
              <Upload className="size-4" /> Subir apuntes
            </Link>
          </div>
        </div>
        <div className="flex items-center gap-4 sm:flex-col sm:items-end">
          <ProgressRing value={pct} size={112} stroke={10} color="#FFCF33">
            <div className="text-center">
              <div className="text-2xl leading-none font-extrabold">{today.minutes}</div>
              <div className="text-[0.65rem] font-semibold text-white/80">de {goal} min</div>
            </div>
          </ProgressRing>
          <div className="flex gap-2">
            <span className="flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-sm font-bold backdrop-blur">
              <Flame className={cn("size-4", streak.activeToday ? "text-sun-300" : "text-white/60")} /> {streak.current}
            </span>
            <span className="flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-sm font-bold backdrop-blur">
              <Zap className="size-4 text-sun-300" /> {user.xp} XP
            </span>
          </div>
        </div>
      </div>
      {reminders.length > 0 && (
        <div className="relative mt-5 space-y-2">
          {reminders.map((r) => (
            <Link key={r.id} href="/planificador" className="flex items-center gap-3 rounded-2xl bg-white/15 px-4 py-2.5 text-sm backdrop-blur hover:bg-white/20">
              <Bell className="size-4 shrink-0 text-sun-300" />
              <span className="min-w-0 flex-1 truncate">
                <b>{r.title}</b> · {r.startsAt.toLocaleString("es-ES", { weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: TZ })}
              </span>
              <ArrowRight className="size-4" />
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

/* ── Tutor CTA ───────────────────────────────────────────────────────────── */

async function TutorCard({ user }: { user: SessionUser }) {
  const [convs, weak] = await Promise.all([listConversations(user.id, 1), weakConcepts(user.id, 3)]);
  const last = convs[0];
  const chips = weak.length
    ? weak.map((w) => ({ label: `Refuerza: ${w.label}`, href: `/tutor/nuevo?mode=repaso&q=${encodeURIComponent(`Ayúdame a entender bien: ${w.label}`)}` }))
    : [
        { label: "Explícame algo desde cero", href: "/tutor/nuevo?mode=cero" },
        { label: "Corrige mi ejercicio", href: "/tutor/nuevo?mode=pasos" },
        { label: "Hazme un examen", href: "/tutor/nuevo?mode=examen" },
      ];
  return (
    <section className="card relative overflow-hidden p-5 sm:p-6">
      <div className="pointer-events-none absolute -right-6 -bottom-8 opacity-90">
        <Mascot size={120} mood="thinking" />
      </div>
      <div className="relative max-w-[78%] sm:max-w-[70%]">
        <p className="flex items-center gap-1.5 text-sm font-bold text-brand-600 dark:text-brand-300">
          <Sparkles className="size-4" /> Tutor IA
        </p>
        <h2 className="mt-1 text-xl font-extrabold">¿Algo que no entiendes? Pregúntame.</h2>
        <p className="mt-1 text-sm text-fg-muted">Te lo explico a tu nivel, paso a paso y comprobando que lo entiendes.</p>
        <Link href="/tutor" className="mt-4 flex h-12 items-center gap-3 rounded-2xl border border-line bg-surface-2 px-4 text-fg-subtle transition-colors hover:border-brand-300">
          <MessageCircle className="size-5 text-brand-500" /> Escribe tu pregunta…
        </Link>
        <div className="mt-3 flex flex-wrap gap-2">
          {chips.map((c) => (
            <Link key={c.label} href={c.href} className="rounded-full bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-700 transition-colors hover:bg-brand-100 dark:bg-brand-500/10 dark:text-brand-200">
              {truncate(c.label, 40)}
            </Link>
          ))}
        </div>
        {last && last.messages > 0 && (
          <Link href={`/tutor/${last.id}`} className="mt-4 flex items-center gap-1.5 text-sm font-semibold text-fg-muted hover:text-fg">
            Continuar «{truncate(last.title, 40)}» <ArrowRight className="size-4" />
          </Link>
        )}
      </div>
    </section>
  );
}

/* ── Upcoming: exams & today's sessions ──────────────────────────────────── */

async function Agenda({ user }: { user: SessionUser }) {
  const items = await upcoming(user.id, { days: 30, limit: 6 });
  return (
    <section className="card p-5">
      <SectionHeader
        title="Próximamente"
        icon={<CalendarDays className="size-5 text-coral-500" />}
        action={
          <Link href="/planificador" className="text-sm font-semibold text-brand-600 hover:underline dark:text-brand-300">
            Planificador
          </Link>
        }
      />
      {items.length === 0 ? (
        <div className="rounded-2xl bg-surface-2 p-4 text-sm text-fg-muted">
          <p>Sin exámenes ni sesiones a la vista.</p>
          <Link href="/planificador" className="mt-2 inline-flex items-center gap-1 font-bold text-brand-600 dark:text-brand-300">
            Apunta tu próximo examen <ArrowRight className="size-4" />
          </Link>
        </div>
      ) : (
        <ul className="space-y-2">
          {items.map((e) => {
            const days = Math.ceil((e.startsAt.getTime() - Date.now()) / 86400_000);
            const s = getSubject(e.subject);
            const isExam = e.type === "exam";
            return (
              <li key={e.id}>
                <Link href="/planificador" className="flex items-center gap-3 rounded-2xl p-2 transition-colors hover:bg-surface-2">
                  <span className={cn("grid size-11 shrink-0 place-items-center rounded-2xl text-center", isExam ? "bg-coral-100 text-coral-600 dark:bg-coral-500/15" : "bg-brand-50 text-brand-600 dark:bg-brand-500/10")}>
                    <span className="text-base leading-none font-extrabold">{days <= 0 ? "Hoy" : days}</span>
                    {days > 0 && <span className="-mt-2.5 text-[0.55rem] font-bold uppercase">{days === 1 ? "día" : "días"}</span>}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold">{e.title}</span>
                    <span className="block text-xs text-fg-muted">
                      {isExam ? "Examen" : e.type === "session" ? "Sesión de estudio" : e.type === "task" ? "Tarea" : "Meta"} · {e.subject ? `${s.emoji} ${s.name} · ` : ""}
                      {e.startsAt.toLocaleString("es-ES", { weekday: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: TZ })}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/* ── Continue learning ───────────────────────────────────────────────────── */

async function ContinueLearning({ user }: { user: SessionUser }) {
  const [docs, decks, tracks, videos] = await Promise.all([listMyDocuments(user.id, 6), listDecks(user.id), listTracks(user.id, { limit: 6 }), listVideoLessons(user.id)]);
  const lastDoc = docs.find((d) => d.status === "ready");
  const dueDeck = decks.find((d) => d.due > 0) ?? decks[0];
  const pendingAudio = tracks.find((t) => !t.completed && t.status === "ready");
  const pendingVideo = videos.find((v) => !v.completed);
  const cards = [
    lastDoc && {
      href: `/apuntes/${lastDoc.id}`,
      icon: getSubject(lastDoc.subject).emoji,
      bg: getSubject(lastDoc.subject).soft,
      kicker: "Tus últimos apuntes",
      title: lastDoc.title,
      meta: timeAgo(lastDoc.updatedAt),
    },
    dueDeck && {
      href: dueDeck.due > 0 ? `/repaso/${dueDeck.id}/estudiar` : `/repaso/${dueDeck.id}`,
      icon: "🃏",
      bg: "#DAF1FC",
      kicker: dueDeck.due > 0 ? "Toca repasar" : "Flashcards",
      title: dueDeck.title,
      meta: dueDeck.due > 0 ? `${pluralize(dueDeck.due, "tarjeta pendiente", "tarjetas pendientes")}` : `${pluralize(dueDeck.total, "tarjeta", "tarjetas")}`,
      progress: dueDeck.total ? dueDeck.mastered / dueDeck.total : 0,
    },
    pendingAudio && {
      href: "/escuchar",
      icon: "🎧",
      bg: "#FDE2F0",
      kicker: "Audio a medias",
      title: pendingAudio.title,
      meta: pendingAudio.segments.length ? `Parte ${pendingAudio.progressSegment + 1} de ${pendingAudio.segments.length}` : "Clase en audio",
      progress: pendingAudio.segments.length ? pendingAudio.progressSegment / pendingAudio.segments.length : 0,
    },
    pendingVideo && {
      href: `/videos/${pendingVideo.id}`,
      icon: "🎬",
      bg: "#FFE3E3",
      kicker: "Videolección",
      title: pendingVideo.title,
      meta: `Escena ${pendingVideo.progressScene + 1} de ${pendingVideo.scenes.length}`,
      progress: pendingVideo.scenes.length ? pendingVideo.progressScene / pendingVideo.scenes.length : 0,
    },
  ].filter(Boolean) as { href: string; icon: string; bg: string; kicker: string; title: string; meta: string; progress?: number }[];

  if (!cards.length)
    return (
      <section className="card flex flex-col items-center gap-4 p-6 text-center sm:flex-row sm:text-left">
        <Mascot size={88} mood="wow" />
        <div className="flex-1">
          <h2 className="text-xl font-extrabold">Empieza subiendo tus primeros apuntes</h2>
          <p className="mt-1 text-fg-muted">Un PDF, unas fotos de tu libreta o un texto. Lumi los convierte en resúmenes, esquemas, preguntas, flashcards y clases en audio.</p>
        </div>
        <Link href="/apuntes/nuevo" className={buttonClasses("gradient", "lg")}>
          <Upload className="size-4" /> Subir apuntes
        </Link>
      </section>
    );

  return (
    <section>
      <SectionHeader title="Continuar aprendiendo" />
      <div className="scrollbar-none -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:px-0 xl:grid-cols-4">
        {cards.map((c) => (
          <Link key={c.href + c.kicker} href={c.href} className="card card-hover flex w-64 shrink-0 snap-start flex-col p-4 sm:w-auto">
            <span className="grid size-12 place-items-center rounded-2xl text-2xl" style={{ background: c.bg }}>
              {c.icon}
            </span>
            <span className="mt-3 text-xs font-bold tracking-wide text-fg-subtle uppercase">{c.kicker}</span>
            <span className="mt-0.5 line-clamp-2 font-bold">{c.title}</span>
            <span className="mt-auto pt-2 text-xs text-fg-muted">{c.meta}</span>
            {c.progress !== undefined && (
              <span className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2">
                <span className="block h-full rounded-full bg-brand-500" style={{ width: `${Math.round(c.progress * 100)}%` }} />
              </span>
            )}
          </Link>
        ))}
      </div>
    </section>
  );
}

/* ── Subjects ────────────────────────────────────────────────────────────── */

async function Subjects({ user }: { user: SessionUser }) {
  const [docs, mastery] = await Promise.all([listMyDocuments(user.id, 200), masteryOverview(user.id)]);
  const slugs = [...new Set([...(user.subjects ?? []), ...docs.map((d) => d.subject)])].slice(0, 10);
  if (!slugs.length) return null;
  return (
    <section>
      <SectionHeader title="Tus asignaturas" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {slugs.map((slug) => {
          const s = getSubject(slug);
          const n = docs.filter((d) => d.subject === slug).length;
          const m = mastery.bySubject.get(slug);
          return (
            <Link key={slug} href={`/apuntes?asignatura=${slug}`} className="card card-hover group relative overflow-hidden p-4">
              <span className="absolute -top-6 -right-6 size-20 rounded-full opacity-60 transition-transform group-hover:scale-125" style={{ background: s.soft }} />
              <span className="relative text-3xl">{s.emoji}</span>
              <span className="relative mt-2 block truncate font-bold">{s.name}</span>
              <span className="relative block text-xs text-fg-muted">
                {pluralize(n, "apunte", "apuntes")}
                {m ? ` · ${Math.round(m.avg * 100)}% dominio` : ""}
              </span>
              {m && (
                <span className="relative mt-2 block h-1.5 overflow-hidden rounded-full bg-surface-2">
                  <span className="block h-full rounded-full" style={{ width: `${Math.round(m.avg * 100)}%`, background: s.color }} />
                </span>
              )}
            </Link>
          );
        })}
      </div>
    </section>
  );
}

/* ── Documents & recommendations ─────────────────────────────────────────── */

async function RecentDocs({ user }: { user: SessionUser }) {
  const docs = await listMyDocuments(user.id, 4);
  if (!docs.length) return null;
  return (
    <section>
      <SectionHeader
        title="Mis apuntes"
        action={
          <Link href="/apuntes" className="text-sm font-semibold text-brand-600 hover:underline dark:text-brand-300">
            Ver todos
          </Link>
        }
      />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {docs.map((d) => (
          <DocumentCard key={d.id} doc={d} />
        ))}
      </div>
    </section>
  );
}

async function Recommended({ user }: { user: SessionUser }) {
  const docs = await recommendedFor(user, 4);
  return (
    <section>
      <SectionHeader
        title="Recomendado para ti"
        subtitle="Apuntes de la comunidad para tu nivel y asignaturas"
        action={
          <Link href="/biblioteca" className="text-sm font-semibold text-brand-600 hover:underline dark:text-brand-300">
            Biblioteca
          </Link>
        }
      />
      {docs.length === 0 ? (
        <div className="card flex items-center gap-4 p-5 text-sm text-fg-muted">
          <span className="text-3xl">📚</span>
          <p>
            Todavía no hay apuntes públicos de tus asignaturas. ¡Sé de los primeros en compartir los tuyos!{" "}
            <Link href="/apuntes" className="font-bold text-brand-600 dark:text-brand-300">
              Publicar apuntes
            </Link>
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {docs.map((d) => (
            <DocumentCard key={d.id} doc={d} />
          ))}
        </div>
      )}
    </section>
  );
}

/* ── Progress & activity ─────────────────────────────────────────────────── */

async function ProgressCard({ user }: { user: SessionUser }) {
  const [mastery, weak] = await Promise.all([masteryOverview(user.id), weakConcepts(user.id, 4)]);
  const total = mastery.rows.length;
  const mastered = mastery.rows.filter((r) => r.pKnown >= MASTERED).length;
  return (
    <section className="card p-5">
      <SectionHeader
        title="Tu progreso"
        icon={<Target className="size-5 text-mint-500" />}
        action={
          <Link href="/progreso" className="text-sm font-semibold text-brand-600 hover:underline dark:text-brand-300">
            Detalle
          </Link>
        }
      />
      {total === 0 ? (
        <p className="rounded-2xl bg-surface-2 p-4 text-sm text-fg-muted">Responde preguntas, haz tests o repasa flashcards y aquí verás qué conceptos dominas y cuáles conviene reforzar.</p>
      ) : (
        <>
          <div className="flex items-center gap-4">
            <ProgressRing value={(mastered / total) * 100} size={76} stroke={8} color="#10B981">
              <span className="text-lg font-extrabold">{mastered}</span>
            </ProgressRing>
            <p className="text-sm text-fg-muted">
              Dominas <b className="text-fg">{pluralize(mastered, "concepto", "conceptos")}</b> de {total} que has practicado.
            </p>
          </div>
          {weak.length > 0 && (
            <div className="mt-4">
              <p className="mb-2 text-xs font-bold tracking-wide text-fg-subtle uppercase">Para reforzar</p>
              <div className="flex flex-wrap gap-1.5">
                {weak.map((w) => (
                  <Link
                    key={w.conceptKey}
                    href={`/tutor/nuevo?mode=repaso&q=${encodeURIComponent(`Ayúdame a entender bien: ${w.label}`)}`}
                    className="rounded-full bg-coral-100 px-2.5 py-1 text-xs font-semibold text-coral-700 hover:brightness-95 dark:bg-coral-500/15 dark:text-coral-300"
                  >
                    {truncate(w.label, 32)}
                  </Link>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

async function Activity({ user }: { user: SessionUser }) {
  const events = await recentEvents(user.id, 8);
  if (!events.length) return null;
  // Collapse consecutive events of the same type for a cleaner feed.
  const feed: { type: string; n: number; at: Date; xp: number }[] = [];
  for (const e of events) {
    const last = feed[feed.length - 1];
    if (last && last.type === e.type) {
      last.n++;
      last.xp += e.xp;
    } else feed.push({ type: e.type, n: 1, at: e.createdAt, xp: e.xp });
  }
  return (
    <section className="card p-5">
      <SectionHeader title="Actividad reciente" />
      <ul className="space-y-3">
        {feed.slice(0, 6).map((f, i) => {
          const meta = EVENT_LABEL[f.type] ?? { label: f.type, icon: Zap, color: "#7A52FF" };
          return (
            <li key={i} className="flex items-center gap-3 text-sm">
              <span className="grid size-8 shrink-0 place-items-center rounded-xl" style={{ background: `${meta.color}1a`, color: meta.color }}>
                <meta.icon className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="font-semibold">{meta.label}</span>
                {f.n > 1 && <span className="text-fg-muted"> ×{f.n}</span>}
                <span className="block text-xs text-fg-subtle">{timeAgo(f.at)}</span>
              </span>
              {f.xp > 0 && <span className="text-xs font-bold text-sun-600">+{f.xp} XP</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ── Page ────────────────────────────────────────────────────────────────── */

function Block({ h = "h-40" }: { h?: string }) {
  return <Skeleton className={cn("rounded-3xl", h)} />;
}

async function Home() {
  const user = await requireUser();
  return (
    <div className="space-y-8">
      <div className="md:hidden">
        <SearchBox />
      </div>
      <Suspense fallback={<Block h="h-64" />}>
        <Hero user={user} />
      </Suspense>
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Suspense fallback={<Block h="h-56" />}>
          <TutorCard user={user} />
        </Suspense>
        <Suspense fallback={<Block h="h-56" />}>
          <Agenda user={user} />
        </Suspense>
      </div>
      <Suspense fallback={<Block />}>
        <ContinueLearning user={user} />
      </Suspense>
      <Suspense fallback={<Block h="h-32" />}>
        <Subjects user={user} />
      </Suspense>
      <Suspense fallback={<Block h="h-48" />}>
        <RecentDocs user={user} />
      </Suspense>
      <div className="grid gap-5 lg:grid-cols-2">
        <Suspense fallback={<Block h="h-56" />}>
          <ProgressCard user={user} />
        </Suspense>
        <Suspense fallback={<Block h="h-56" />}>
          <Activity user={user} />
        </Suspense>
      </div>
      <Suspense fallback={<Block h="h-48" />}>
        <Recommended user={user} />
      </Suspense>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Home />
    </Suspense>
  );
}
