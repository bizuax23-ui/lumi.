import { requireUser } from "@/server/auth/session";
import { lastAttempts, listQuizzes } from "@/server/services/quizzes";
import { aiConfigured } from "@/server/env";
import { SectionHeader } from "@/components/ui/primitives";
import { QuizGenerator } from "./quiz-generator";
import { QuizList } from "./quiz-list";

export async function PracticePanel({ documentId, subject }: { documentId: string; subject: string }) {
  const user = await requireUser();
  const quizzes = await listQuizzes(user.id, { documentId, limit: 15 });
  const last = await lastAttempts(user.id, quizzes.map((q) => q.id));
  return (
    <div className="space-y-8">
      <section>
        <SectionHeader title="Practicar con estos apuntes" subtitle="Lumi detecta qué fallas, te explica por qué y adapta las siguientes preguntas." />
        <QuizGenerator documentId={documentId} defaultSubject={subject} aiReady={aiConfigured()} compact />
      </section>
      {quizzes.length > 0 && (
        <section>
          <SectionHeader title="Tus prácticas" />
          <QuizList items={quizzes.map((q) => ({ ...q, last: last.get(q.id) }))} />
        </section>
      )}
    </div>
  );
}
