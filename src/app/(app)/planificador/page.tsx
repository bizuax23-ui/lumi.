import { Suspense } from "react";
import type { Metadata } from "next";
import { requireUser } from "@/server/auth/session";
import { listEvents, upcoming } from "@/server/services/planner";
import { listMyDocuments } from "@/server/services/documents";
import { PageHeader, PageSkeleton } from "@/components/shell/page";
import { Planner, type PlannerEvent } from "@/components/planner/planner";
import { getSubject } from "@/lib/subjects";

export const metadata: Metadata = { title: "Planificador" };

function serialize(e: Awaited<ReturnType<typeof listEvents>>[number]): PlannerEvent {
  return {
    id: e.id,
    type: e.type,
    title: e.title,
    subject: e.subject,
    notes: e.notes,
    startsAt: e.startsAt.toISOString(),
    endsAt: e.endsAt?.toISOString() ?? null,
    allDay: e.allDay,
    done: e.done,
    remindAt: e.remindAt?.toISOString() ?? null,
    documentId: e.documentId,
    parentId: e.parentId,
  };
}

async function PlannerView({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const user = await requireUser();
  const { mes } = await searchParams;
  const now = new Date();
  const month = mes && /^\d{4}-\d{2}$/.test(mes) ? mes : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const [y, m] = month.split("-").map(Number);
  // Fetch a generous window (grid shows up to 6 weeks; timezone-safe margins).
  const from = new Date(Date.UTC(y, m - 1, 1) - 10 * 86400_000);
  const to = new Date(Date.UTC(y, m, 1) + 16 * 86400_000);
  const [events, exams, docs] = await Promise.all([listEvents(user.id, from, to), upcoming(user.id, { types: ["exam"], days: 120, limit: 4 }), listMyDocuments(user.id, 100)]);

  return (
    <>
      <PageHeader
        eyebrow="Organízate sin agobios"
        title="Planificador"
        subtitle="Apunta tus exámenes y Lumi reparte el estudio en sesiones espaciadas. Así llegas al examen habiendo repasado varias veces, no solo la víspera."
      />
      {exams.length > 0 && (
        <div className="scrollbar-none -mx-4 mb-5 flex gap-3 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          {exams.map((e) => {
            const days = Math.ceil((e.startsAt.getTime() - Date.now()) / 86400_000);
            const s = getSubject(e.subject);
            return (
              <div key={e.id} className="card flex min-w-60 items-center gap-3 p-3.5">
                <div className="grid size-14 shrink-0 place-items-center rounded-2xl text-center" style={{ background: s.soft, color: s.color }}>
                  <span className="text-xl leading-none font-extrabold">{Math.max(0, days)}</span>
                  <span className="-mt-2 text-[0.6rem] font-bold uppercase">{days === 1 ? "día" : "días"}</span>
                </div>
                <div className="min-w-0">
                  <p className="truncate font-bold">{e.title}</p>
                  <p className="text-xs text-fg-muted">
                    {e.subject ? `${s.emoji} ` : ""}
                    {e.startsAt.toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short", timeZone: process.env.APP_TIMEZONE || "Europe/Madrid" })}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <Planner
        month={month}
        events={events.map(serialize)}
        docs={docs.filter((d) => d.status === "ready").map((d) => ({ id: d.id, title: d.title, subject: d.subject }))}
      />
    </>
  );
}

export default function PlannerPage(props: { searchParams: Promise<{ mes?: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton variant="detail" />}>
      <PlannerView {...props} />
    </Suspense>
  );
}
