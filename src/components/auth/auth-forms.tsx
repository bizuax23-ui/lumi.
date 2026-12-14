"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { loginAction, signupAction, type FormState } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Field, Input, Notice } from "@/components/ui/primitives";

function PasswordInput({ name, autoComplete, id }: { name: string; autoComplete: string; id: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input id={id} name={name} type={show ? "text" : "password"} autoComplete={autoComplete} required className="pr-12" />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute top-1/2 right-2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-fg-subtle hover:bg-surface-2"
        aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"}
      >
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

export function LoginForm() {
  const next = useSearchParams().get("next") ?? "/inicio";
  const [state, action, pending] = useActionState<FormState, FormData>(loginAction, undefined);
  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="next" value={next} />
      {state?.error && <Notice tone="danger">{state.error}</Notice>}
      <Field label="Email" htmlFor="email" error={state?.fieldErrors?.email}>
        <Input id="email" name="email" type="email" autoComplete="email" required placeholder="tu@email.com" />
      </Field>
      <Field label="Contraseña" htmlFor="password" error={state?.fieldErrors?.password}>
        <PasswordInput id="password" name="password" autoComplete="current-password" />
      </Field>
      <Button type="submit" className="w-full" size="lg" loading={pending}>
        Entrar
      </Button>
      <p className="text-center text-sm text-fg-muted">
        ¿No tienes cuenta?{" "}
        <Link href="/registro" className="font-semibold text-brand-600 hover:underline">
          Regístrate gratis
        </Link>
      </p>
    </form>
  );
}

export function SignupForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(signupAction, undefined);
  return (
    <form action={action} className="space-y-4" noValidate>
      {state?.error && <Notice tone="danger">{state.error}</Notice>}
      <Field label="¿Cómo te llamas?" htmlFor="name" error={state?.fieldErrors?.name}>
        <Input id="name" name="name" autoComplete="given-name" required placeholder="Tu nombre" />
      </Field>
      <Field label="Email" htmlFor="email" error={state?.fieldErrors?.email}>
        <Input id="email" name="email" type="email" autoComplete="email" required placeholder="tu@email.com" />
      </Field>
      <Field
        label="Contraseña"
        htmlFor="password"
        error={state?.fieldErrors?.password}
        hint="Mínimo 8 caracteres, con letras y números."
      >
        <PasswordInput id="password" name="password" autoComplete="new-password" />
      </Field>
      <label className="flex items-start gap-3 text-sm text-fg-muted">
        <input type="checkbox" name="terms" className="mt-0.5 size-4 accent-brand-600" required />
        <span>
          Acepto las condiciones de uso y la política de privacidad. Si tengo menos de 14 años, cuento con el permiso de mi
          madre, padre o tutor legal.
        </span>
      </label>
      {state?.fieldErrors?.terms && <p className="text-sm font-medium text-coral-600">{state.fieldErrors.terms}</p>}
      <Button type="submit" className="w-full" size="lg" loading={pending}>
        Crear cuenta
      </Button>
      <p className="text-center text-sm text-fg-muted">
        ¿Ya tienes cuenta?{" "}
        <Link href="/entrar" className="font-semibold text-brand-600 hover:underline">
          Inicia sesión
        </Link>
      </p>
    </form>
  );
}
