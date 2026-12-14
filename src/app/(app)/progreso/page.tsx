import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { and, eq, gte, sql } from "drizzle-orm";
import { AlertTriangle, Flame, Target, Trophy, Zap } from "lucide-react";
import { requireUser } from "@/server/auth/session";
import { getDb, schema } from "@/server/db";
import { APP_TZ, getStreak } from "@/server/services/events";
import { masteryOverview, MASTERED, WEAK } from "@/server/services/mastery";
import { planStats } from "@/server/services/planner";
import { PageHeader, PageSkeleton } from "@/components/shell/page";
import { ProgressRing, SectionHeader } from "@/components/ui/primitives";
import { getSubject } from "@/lib/subjects";
import { cn, pluralize, timeAgo } from "@/lib/utils";

export const metadata: Metadata = { title: "Mi progreso" };

async function weeklyStats(userId: string) {
  const db = await getDb();
  const since = new Date(Date.now() - 84 * 86400_000);
  const days = await db
    .select({
      day: sql<string>`to_char(${schema.learningEvents.createdAt} AT TIME ZONE ${APP_TZ}, 'YYYY-MM-DD')`,
      n: sql<number>`count(*)::int`,
      xp: sql<number>`coalesce(sum(${schema.learningEvents.xp}),0)::int`,
    })
    .from(schema.learningEvents)
    .where(and(eq(schema.learningEvents.userId, userId), gte(schema.learningEvents.createdAt, since)))
    .groupBy(sql`1`);
  const [acc] = await db
    .select({
      answered: sql<number>`count(*) filter (where ${schema.learningEvents.correct} is not null)::int`,
      correct: sql<number>`count(*) filter (where ${schema.learningEvents.correct})::int`,
    })
    .from(schema.learningEvents)
    .where(and(eq(schema.learningEvents.userId, userId), gte(schema.learningEvents.createdAt, new Date(Date.now() - 30 * 86400_000))));
  return { days: new Map(days.map((d) => [d.day, d])), acc };
}

async function Progress() {
  const user = await requireUser();
  const [streak, mastery, stats, plan] = await Promise.all([getStreak(user.id), masteryOverview(user.id), weeklyStats(user.id), planStats(user.id)]);
  const total = mastery.rows.length;
  const mastered = mastery.rows.filter((r) => r.pKnown >= MASTERED).length;
  const weak = mastery.rows.filter((r) => r.pKnown < WEAK).sort((a, b) => a.pKnown - b.pKnown);
  const misconceptions = mastery.rows
    .flatMap((r) => r.misconceptions.filter((m) => !m.resolved).map((m) => ({ ...m, concept: r.label, subject: r.subject })))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);
  const accuracy = stats.acc.answered ? Math.round((stats.acc.correct / stats.acc.answered) * 100) : null;

  // 12-week heatmap (Mon→Sun columns)
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: APP_TZ, year: "numeric", month: "2-digit", day: "2-digit" });
  const today = new Date();
  const end = new Date(today);
  const dow = (today.getDay() + 6) % 7;
  const start = new Date(end.getTime() - (11 * 7 + dow) * 86400_000);
  const cells = Array.from({ length: 12 * 7 }, (_, i) => {
    const d = new Date(start.getTime() + i * 86400_000);
    const k = fmt.format(d);
    return { k, d, n: stats.days.get(k)?.n ?? 0, future: d > today };
  });
  const level = (n: number) => (n === 0 ? 0 : n < 5 ? 1 : n < 15 ? 2 : n < 30 ? 3 : 4);
  const COLORS = ["var(--color-surface-2)", "#D9CCFF", "#AE94FF", "#7A52FF", "#4F27D4"];

  const subjects = [...mastery.bySubject.entries()].sort((a, b) => b[1].total - a[1].total);

  return (
    <>
      <PageHeader eyebrow="Así vas" title="Mi progreso" subtitle="Lumi estima qué conceptos dominas a partir de tus respuestas (modelo de conocimiento bayesiano) y detecta los errores que se repiten." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { icon: Flame, label: "Racha", value: pluralize(streak.current, "día", "días"), color: "#F59E0B" },
          { icon: Zap, label: "Experiencia", value: `${user.xp} XP`, color: "#7A52FF" },
          { icon: Target, label: "Aciertos (30 días)", value: accuracy === null ? "—" : `${accuracy}%`, color: "#10B981" },
          { icon: Trophy, label: "Sesiones cumplidas (7 días)", value: plan.total ? `${plan.done}/${plan.total}` : "—", color: "#0EA5E9" },
        ].map((s) => (
          <div key={s.label} className="card p-4">
            <span className="grid size-10 place-items-center rounded-xl" style={{ background: `${s.color}1f`, color: s.color }}>
              <s.icon className="size-5" />
            </span>
            <p className="mt-3 text-2xl font-extrabold">{s.value}</p>
            <p className="text-xs font-semibold text-fg-muted">{s.label}</p>
          </div>
        ))}
      </div>

      <section className="card mt-6 p-5">
        <SectionHeader title="Constancia" subtitle="Últimas 12 semanas" />
        <div className="scrollbar-none overflow-x-auto">
          <div className="grid w-max grid-flow-col grid-rows-7 gap-1">
            {cells.map((c) => (
              <span
                key={c.k}
                title={`${c.d.toLocaleDateString("es-ES", { day: "numeric", month: "short", timeZone: APP_TZ })}: ${c.n} actividades`}
                className={cn("size-4 rounded-[5px] sm:size-5", c.future && "opacity-0")}
                style={{ background: COLORS[level(c.n)] }}
              />
            ))}
          </div>
        </div>
      </section>

      <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_1.3fr]">
        <section className="card p-5">
          <SectionHeader title="Dominio" />
          {total === 0 ? (
            <p className="rounded-2xl bg-surface-2 p-4 text-sm text-fg-muted">Aún no hay datos. Responde preguntas en el tutor, haz tests o repasa flashcards.</p>
          ) : (
            <>
              <div className="flex items-center gap-5">
                <ProgressRing value={(mastered / total) * 100} size={110} stroke={11} color="#10B981">
                  <div className="text-center">
                    <div className="text-2xl font-extrabold">{Math.round((mastered / total) * 100)}%</div>
                    <div className="text-[0.65rem] text-fg-muted">dominado</div>
                  </div>
                </ProgressRing>
                <div className="space-y-1.5 text-sm">
                  <p>
                    <span className="mr-2 inline-block size-2.5 rounded-full bg-mint-500" />
                    {pluralize(mastered, "concepto dominado", "conceptos dominados")}
                  </p>
                  <p>
                    <span className="mr-2 inline-block size-2.5 rounded-full bg-sun-400" />
                    {pluralize(total - mastered - weak.length, "en progreso", "en progreso")}
                  </p>
                  <p>
                    <span className="mr-2 inline-block size-2.5 rounded-full bg-coral-500" />
                    {pluralize(weak.length, "por reforzar", "por reforzar")}
                  </p>
                </div>
              </div>
              <div className="mt-5 space-y-3">
                {subjects.map(([slug, s]) => {
                  const sub = getSubject(slug);
                  return (
                    <div key={slug}>
                      <div className="mb-1 flex justify-between text-sm">
                        <span className="font-semibold">
                          {sub.emoji} {sub.name}
                        </span>
                        <span className="text-fg-muted">{Math.round(s.avg * 100)}%</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                        <div className="h-full rounded-full" style={{ width: `${Math.round(s.avg * 100)}%`, background: sub.color }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>

        <section className="card p-5">
          <SectionHeader title="Conceptos" subtitle="Ordenados de menos a más dominados" />
          {total === 0 ? (
            <p className="text-sm text-fg-muted">—</p>
          ) : (
            <ul className="max-h-[420px] space-y-1.5 overflow-y-auto pr-1">
              {[...mastery.rows]
                .sort((a, b) => a.pKnown - b.pKnown)
                .map((r) => {
                  const p = Math.round(r.pKnown * 100);
                  const tone = r.pKnown >= MASTERED ? "bg-mint-500" : r.pKnown < WEAK ? "bg-coral-500" : "bg-sun-400";
                  return (
                    <li key={r.conceptKey} className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-surface-2">
                      <span className="text-lg">{getSubject(r.subject).emoji}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{r.label}</span>
                        <span className="block text-xs text-fg-subtle">
                          {r.correct}/{r.attempts} aciertos · {timeAgo(r.lastSeen)}
                        </span>
                      </span>
                      <span className="h-1.5 w-16 overflow-hidden rounded-full bg-surface-2">
                        <span className={cn("block h-full rounded-full", tone)} style={{ width: `${p}%` }} />
                      </span>
                      {r.pKnown < MASTERED && (
                        <Link
                          href={`/tutor/nuevo?mode=repaso&q=${encodeURIComponent(`Ayúdame a entender bien: ${r.label}`)}`}
                          className="rounded-full bg-brand-50 px-2 py-1 text-xs font-bold text-brand-700 hover:bg-brand-100 dark:bg-brand-500/10 dark:text-brand-200"
                        >
                          Repasar
                        </Link>
                      )}
                    </li>
                  );
                })}
            </ul>
          )}
        </section>
      </div>

      {misconceptions.length > 0 && (
        <section className="card mt-6 p-5">
          <SectionHeader title="Errores que se repiten" icon={<AlertTriangle className="size-5 text-coral-500" />} subtitle="Detectados al corregir tus respuestas. Trabajarlos con el tutor es lo que más rápido sube tu nota." />
          <div className="grid gap-3 sm:grid-cols-2">
            {misconceptions.map((m, i) => (
              <div key={i} className="rounded-2xl border border-coral-200 bg-coral-100/30 p-3 dark:border-coral-500/30 dark:bg-coral-500/10">
                <p className="text-xs font-bold text-coral-700 dark:text-coral-300">
                  {getSubject(m.subject).emoji} {m.concept}
                </p>
                <p className="mt-1 text-sm">{m.description}</p>
                {m.count > 1 && <p className="mt-1 text-xs text-fg-subtle">Visto {m.count} veces</p>}
                <Link
                  href={`/tutor/nuevo?mode=repaso&q=${encodeURIComponent(`Sobre «${m.concept}» suelo cometer este error: ${m.description}. Ayúdame a corregirlo.`)}`}
                  className="mt-2 inline-block text-xs font-bold text-brand-600 dark:text-brand-300"
                >
                  Trabajarlo con el tutor →
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

export default function ProgressPage() {
  return (
    <Suspense fallback={<PageSkeleton variant="detail" />}>
      <Progress />
    </Suspense>
  );
}
