import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { requireUser } from "@/server/auth/session";
import { OnboardingForm } from "@/components/auth/onboarding-form";
import { Logo } from "@/components/brand/logo";
import { Skeleton } from "@/components/ui/primitives";

export const metadata: Metadata = { title: "Bienvenida" };

async function Onboarding() {
  const user = await requireUser({ onboarded: false });
  if (user.onboarded) redirect("/inicio");
  return <OnboardingForm name={user.name} />;
}

export default function WelcomePage() {
  return (
    <div className="min-h-dvh px-5 py-8">
      <Logo />
      <div className="mx-auto mt-10 max-w-xl">
        <Suspense fallback={<Skeleton className="h-96" />}>
          <Onboarding />
        </Suspense>
      </div>
    </div>
  );
}
