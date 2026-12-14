import { Suspense } from "react";
import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/auth-forms";
import { RedirectIfAuthed } from "@/components/auth/redirect-if-authed";
import { Skeleton } from "@/components/ui/primitives";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default function LoginPage() {
  return (
    <div className="animate-fade-up">
      <Suspense>
        <RedirectIfAuthed />
      </Suspense>
      <h1 className="text-3xl font-extrabold">¡Hola de nuevo! 👋</h1>
      <p className="mt-2 mb-8 text-fg-muted">Entra para seguir aprendiendo donde lo dejaste.</p>
      <Suspense fallback={<Skeleton className="h-72" />}>
        <LoginForm />
      </Suspense>
    </div>
  );
}
