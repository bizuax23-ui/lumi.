import { Suspense } from "react";
import type { Metadata } from "next";
import { requireUser } from "@/server/auth/session";
import { listMyDocuments } from "@/server/services/documents";
import { lastAttempts, listQuizzes } from "@/server/services/quizzes";
import { aiConfigured } from "@/server/env";
import { PageHeader, PageSkeleton } from "@/components/shell/page";
import { QuizGenerator } from "@/components/quiz/quiz-generator";
import { QuizList } from "@/components/quiz/quiz-list";
import { SectionHeader } from "@/components/ui/primitives";

export const metadata: Metadata = { title: "Exámenes y ejercicios" };

async function Tests({ searchParams }: { searchParams: Promise<{ doc?: string; preset?: string }> }) {
  const user = await requireUser();
  const { doc, preset } = await searchParams;
  const [docs, quizzes] = await Promise.all([listMyDocuments(user.id, 100), listQuizzes(user.id, { limit: 20 })]);
  const last = await lastAttempts(user.id, quizzes.map((q) => q.id));
  return (
    <>
      <PageHeader eyebrow="Herramientas" title="Exámenes y ejercicios" subtitle="Tests con corrección inmediata, ejercicios con pistas graduadas y simulacros cronometrados. Lumi detecta tus errores y adapta las preguntas." />
      <QuizGenerator
        key={`${doc}-${preset}`}
        preset={preset === "exercises" || preset === "exam" ? preset : "practice"}
        documentId={doc}
        documents={docs.filter((d) => d.status === "ready").map((d) => ({ id: d.id, title: d.title, subject: d.subject }))}
        defaultSubject={user.subjects?.[0] ?? "otros"}
        aiReady={aiConfigured()}
      />
      {quizzes.length > 0 && (
        <section className="mt-10">
          <SectionHeader title="Tus últimos tests" />
          <QuizList items={quizzes.map((q) => ({ ...q, last: last.get(q.id) }))} />
        </section>
      )}
    </>
  );
}

export default function TestsPage(props: { searchParams: Promise<{ doc?: string; preset?: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Tests searchParams={props.searchParams} />
    </Suspense>
  );
}
