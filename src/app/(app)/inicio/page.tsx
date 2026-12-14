import { Suspense } from "react";
import { requireUser } from "@/server/auth/session";
import { PageHeader, PageSkeleton } from "@/components/shell/page";

async function Home() {
  const user = await requireUser();
  return <PageHeader title={`Hola, ${user.name.split(" ")[0]} 👋`} subtitle="Inicio en construcción." />;
}

export default function HomePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Home />
    </Suspense>
  );
}
