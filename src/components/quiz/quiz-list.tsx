import Link from "next/link";
import { GraduationCap, Zap, Dumbbell, ChevronRight } from "lucide-react";
import { timeAgo } from "@/lib/utils";
import { getSubject } from "@/lib/subjects";

export type QuizListItem = { id: string; title: string; kind: string; subject: string; createdAt: Date; questions: unknown[]; last?: { score: number; maxScore: number } };

export function QuizList({ items }: { items: QuizListItem[] }) {
  if (!items.length) return null;
  return (
    <div className="card divide-y divide-line overflow-hidden">
      {items.map((q) => {
        const Icon = q.kind === "exam" ? GraduationCap : q.kind === "exercises" ? Dumbbell : Zap;
        const s = getSubject(q.subject);
        const pct = q.last && q.last.maxScore ? Math.round((q.last.score / q.last.maxScore) * 100) : null;
        return (
          <Link key={q.id} href={`/practicar/${q.id}`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-2">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl" style={{ background: `color-mix(in oklab, ${s.color} 15%, var(--surface))`, color: s.color }}>
              <Icon className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{q.title}</span>
              <span className="text-xs text-fg-subtle" suppressHydrationWarning>
                {q.questions.length} preguntas · {timeAgo(q.createdAt)}
              </span>
            </span>
            {pct !== null && <span className={`text-sm font-bold ${pct >= 60 ? "text-mint-600" : "text-coral-600"}`}>{pct}%</span>}
            <ChevronRight className="size-4 text-fg-subtle" />
          </Link>
        );
      })}
    </div>
  );
}
