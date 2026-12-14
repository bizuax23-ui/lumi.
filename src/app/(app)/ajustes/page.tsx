import { Suspense } from "react";
import type { Metadata } from "next";
import { Bell, CheckCircle2, CircleDashed, Plug, Shield, SlidersHorizontal, Smartphone, User } from "lucide-react";
import { eq } from "drizzle-orm";
import { requireUser } from "@/server/auth/session";
import { getDb, schema } from "@/server/db";
import { emailConfigured, integrationStatus } from "@/server/env";
import { PageHeader, PageSkeleton } from "@/components/shell/page";
import { SectionHeader } from "@/components/ui/primitives";
import { PrefsForm, ProfileForm, ReminderPrefs, SecurityForms } from "@/components/settings/settings-forms";
import { InstallAppButton, PushToggle } from "@/components/pwa/pwa";

export const metadata: Metadata = { title: "Ajustes" };

async function Settings() {
  const user = await requireUser();
  const db = await getDb();
  const [row] = await db.select({ school: schema.users.school }).from(schema.users).where(eq(schema.users.id, user.id));
  const integrations = integrationStatus();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Ajustes" subtitle="Tu perfil, cómo aprendes, privacidad y estado de los servicios." />

      <section className="card p-5 sm:p-6">
        <SectionHeader title="Perfil" icon={<User className="size-5 text-brand-500" />} />
        <ProfileForm
          initial={{
            name: user.name,
            username: user.username,
            bio: user.bio,
            level: user.level,
            grade: user.grade,
            school: row?.school ?? "",
            subjects: user.subjects,
            dailyGoalMinutes: user.dailyGoalMinutes,
            avatarColor: user.avatarColor,
          }}
        />
      </section>

      <section className="card p-5 sm:p-6">
        <SectionHeader title="Preferencias de aprendizaje" icon={<SlidersHorizontal className="size-5 text-sky-500" />} />
        <PrefsForm initial={user.prefs} />
      </section>

      <section className="card p-5 sm:p-6">
        <SectionHeader title="Notificaciones y recordatorios" icon={<Bell className="size-5 text-coral-500" />} subtitle="Avisos de exámenes, tareas y sesiones del planificador, aunque Lumi esté cerrado." />
        <div className="space-y-4">
          <PushToggle />
          <ReminderPrefs initial={user.prefs} emailReady={emailConfigured()} />
        </div>
      </section>

      <section className="card p-5 sm:p-6">
        <SectionHeader title="Instalar la app" icon={<Smartphone className="size-5 text-brand-500" />} subtitle="Lumi se instala en el móvil o el ordenador como una app: icono propio, pantalla completa y notificaciones." />
        <InstallAppButton />
      </section>

      <section className="card p-5 sm:p-6">
        <SectionHeader title="Privacidad y seguridad" icon={<Shield className="size-5 text-mint-500" />} subtitle="Tus apuntes son privados salvo que tú los publiques. Puedes llevarte tus datos o borrarlo todo cuando quieras." />
        <SecurityForms />
      </section>

      <section className="card p-5 sm:p-6">
        <SectionHeader
          title="Integraciones"
          icon={<Plug className="size-5 text-sun-500" />}
          subtitle="Qué servicios externos están conectados en este servidor. Las claves se guardan solo en el servidor; nunca llegan a tu navegador."
        />
        <ul className="divide-y divide-line">
          {integrations.map((i) => (
            <li key={i.key} className="flex gap-3 py-3">
              {i.configured ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-mint-500" /> : <CircleDashed className="mt-0.5 size-5 shrink-0 text-fg-subtle" />}
              <div className="min-w-0 flex-1">
                <p className="font-bold">
                  {i.name} <span className="font-normal text-fg-muted">· {i.provider}</span>
                </p>
                <p className="text-sm text-fg-muted">{i.detail}</p>
                {!i.configured && <p className="mt-1 font-mono text-xs text-fg-subtle">{i.envVars.join(", ")}</p>}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<PageSkeleton variant="detail" />}>
      <Settings />
    </Suspense>
  );
}
