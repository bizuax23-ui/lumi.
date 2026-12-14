import { Suspense } from "react";
import type { Metadata } from "next";
import { SignupForm } from "@/components/auth/auth-forms";
import { RedirectIfAuthed } from "@/components/auth/redirect-if-authed";

export const metadata: Metadata = { title: "Crear cuenta" };

export default function SignupPage() {
  return (
    <div className="animate-fade-up">
      <Suspense>
        <RedirectIfAuthed />
      </Suspense>
      <h1 className="text-3xl font-extrabold">Crea tu cuenta ✨</h1>
      <p className="mt-2 mb-8 text-fg-muted">Gratis. Sin tarjeta. Empieza a entender tus apuntes hoy.</p>
      <SignupForm />
    </div>
  );
}
