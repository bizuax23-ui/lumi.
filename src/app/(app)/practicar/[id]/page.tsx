import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { requireUser } from "@/server/auth/session";
import { getOwnedQuiz } from "@/server/services/quizzes";
import { PageSkeleton } from "@/components/shell/page";
import { QuizPlayer } from "@/components/quiz/quiz-player";
import { EngineBadge } from "@/components/ui/misc";
import { getSubject } from "@/lib/subjects";

async function Practice({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const quiz = await getOwnedQuiz(user.id, id);
  if (!quiz) notFound();
  const s = getSubject(quiz.subject);
  const back = quiz.documentId ? `/apuntes/${quiz.documentId}?tab=practicar` : "/herramientas/tests";
  const tutorHref = quiz.documentId ? `/tutor/nuevo?doc=${quiz.documentId}` : `/tutor/nuevo?subject=${quiz.subject}`;
  return (
    <div className="space-y-5">
      <div className="mx-auto flex max-w-3xl items-center gap-3">
        <Link href={back} className="grid size-10 place-items-center rounded-xl hover:bg-surface-2" aria-label="Volver">
          <ChevronLeft className="size-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold" style={{ color: s.color }}>
            {s.emoji} {s.name} · {quiz.kind === "exam" ? "Simulacro de examen" : quiz.kind === "exercises" ? "Ejercicios" : "Práctica"}
          </p>
          <h1 className="truncate text-lg font-extrabold sm:text-xl">{quiz.title}</h1>
        </div>
        <EngineBadge engine={quiz.source === "local" ? "local" : "ai"} className="hidden sm:inline-flex" />
      </div>
      <QuizPlayer
        quiz={{ id: quiz.id, title: quiz.title, kind: quiz.kind, timeLimitSec: quiz.timeLimitSec, questions: quiz.questions, documentId: quiz.documentId, source: quiz.source }}
        tutorHref={tutorHref}
      />
    </div>
  );
}

export default function PracticePage(props: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton variant="detail" />}>
      <Practice params={props.params} />
    </Suspense>
  );
}
