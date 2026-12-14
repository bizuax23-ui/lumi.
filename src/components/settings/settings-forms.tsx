"use client";
import * as React from "react";
import { toast } from "sonner";
import { Download, LogOut, Moon, Sun, Monitor, Trash2, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { Dialog, DialogContent } from "@/components/ui/overlays";
import { SUBJECTS, LEVELS } from "@/lib/subjects";
import { cn } from "@/lib/utils";
import { changePasswordAction, deleteAccountAction, logoutEverywhereAction, updatePrefsAction, updateProfileAction } from "@/actions/account";
import type { UserPrefs } from "@/lib/types";

const COLORS = ["#7A52FF", "#3B82F6", "#10B981", "#F59E0B", "#EF4444", "#EC4899", "#14B8A6", "#6366F1", "#F97316", "#0F766E"];

export type ProfileData = {
  name: string;
  username: string;
  bio: string;
  level: string;
  grade: string;
  school: string;
  subjects: string[];
  dailyGoalMinutes: number;
  avatarColor: string;
};

export function ProfileForm({ initial }: { initial: ProfileData }) {
  const [d, setD] = React.useState(initial);
  const [busy, setBusy] = React.useState(false);
  const set = <K extends keyof ProfileData>(k: K, v: ProfileData[K]) => setD((x) => ({ ...x, [k]: v }));
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const r = await updateProfileAction(d);
        setBusy(false);
        if ("error" in r) toast.error(r.error);
        else toast.success("Perfil actualizado");
      }}
    >
      <div className="flex items-center gap-4">
        <span className="grid size-16 shrink-0 place-items-center rounded-full text-xl font-extrabold text-white" style={{ background: d.avatarColor }}>
          {d.name
            .split(" ")
            .map((p) => p[0])
            .slice(0, 2)
            .join("")
            .toUpperCase()}
        </span>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Color del avatar">
          {COLORS.map((c) => (
            <button
              type="button"
              key={c}
              role="radio"
              aria-checked={d.avatarColor === c}
              aria-label={c}
              onClick={() => set("avatarColor", c)}
              className={cn("grid size-8 place-items-center rounded-full transition-transform hover:scale-110", d.avatarColor === c && "ring-2 ring-fg ring-offset-2 ring-offset-surface")}
              style={{ background: c }}
            >
              {d.avatarColor === c && <Check className="size-4 text-white" />}
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nombre">
          <Input value={d.name} onChange={(e) => set("name", e.target.value)} required />
        </Field>
        <Field label="Usuario" hint="Tu perfil público: /u/usuario">
          <Input value={d.username} onChange={(e) => set("username", e.target.value)} required />
        </Field>
        <Field label="Nivel">
          <Select value={d.level} onChange={(e) => set("level", e.target.value)}>
            {LEVELS.map((l) => (
              <option key={l.slug} value={l.slug}>
                {l.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Curso">
          <Input value={d.grade} onChange={(e) => set("grade", e.target.value)} placeholder="Ej.: 2º Bachillerato" />
        </Field>
        <Field label="Centro (opcional)" className="sm:col-span-2">
          <Input value={d.school} onChange={(e) => set("school", e.target.value)} />
        </Field>
      </div>
      <Field label="Sobre ti">
        <Textarea value={d.bio} onChange={(e) => set("bio", e.target.value)} rows={2} maxLength={240} placeholder="Lo que estudias, lo que te gusta…" />
      </Field>
      <Field label="Asignaturas">
        <div className="flex flex-wrap gap-1.5">
          {SUBJECTS.map((s) => {
            const on = d.subjects.includes(s.slug);
            return (
              <button
                type="button"
                key={s.slug}
                aria-pressed={on}
                onClick={() => set("subjects", on ? d.subjects.filter((x) => x !== s.slug) : [...d.subjects, s.slug].slice(0, 12))}
                className={cn("rounded-full border px-3 py-1.5 text-sm font-semibold transition-all", on ? "border-transparent text-white" : "border-line hover:bg-surface-2")}
                style={on ? { background: s.color } : undefined}
              >
                {s.emoji} {s.name}
              </button>
            );
          })}
        </div>
      </Field>
      <Field label={`Objetivo diario: ${d.dailyGoalMinutes} minutos`}>
        <input type="range" min={5} max={120} step={5} value={d.dailyGoalMinutes} onChange={(e) => set("dailyGoalMinutes", Number(e.target.value))} className="w-full accent-brand-600" />
      </Field>
      <Button type="submit" loading={busy}>
        Guardar perfil
      </Button>
    </form>
  );
}

export function PrefsForm({ initial }: { initial: UserPrefs }) {
  const [theme, setTheme] = React.useState<NonNullable<UserPrefs["theme"]>>("system");
  const [style, setStyle] = React.useState(initial.explanationStyle ?? "equilibrado");
  const [rate, setRate] = React.useState(initial.voiceRate ?? 1);
  const [readable, setReadable] = React.useState(false);
  React.useEffect(() => {
    setTheme((localStorage.getItem("lumi-theme") as UserPrefs["theme"]) ?? "system");
    setReadable(localStorage.getItem("lumi-readable") === "1");
    const r = Number(localStorage.getItem("lumi-audio-rate"));
    if (r >= 0.5 && r <= 2) setRate(r);
  }, []);

  const save = async (p: UserPrefs) => {
    const r = await updatePrefsAction(p);
    if ("error" in r) toast.error(r.error);
  };
  const applyTheme = (t: NonNullable<UserPrefs["theme"]>) => {
    setTheme(t);
    localStorage.setItem("lumi-theme", t);
    const dark = t === "dark" || (t === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.classList.toggle("dark", dark);
    void save({ theme: t });
  };

  return (
    <div className="space-y-5">
      <Field label="Tema">
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ["light", "Claro", Sun],
              ["dark", "Oscuro", Moon],
              ["system", "Sistema", Monitor],
            ] as const
          ).map(([v, label, Icon]) => (
            <button
              key={v}
              type="button"
              onClick={() => applyTheme(v)}
              className={cn("flex items-center justify-center gap-2 rounded-2xl border-2 py-3 text-sm font-bold transition-colors", theme === v ? "border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-200" : "border-line hover:bg-surface-2")}
            >
              <Icon className="size-4" /> {label}
            </button>
          ))}
        </div>
      </Field>
      <Field label="Cómo prefieres que te expliquen" hint="El tutor y los materiales se adaptan a esto.">
        <Select
          value={style}
          onChange={(e) => {
            const v = e.target.value as NonNullable<UserPrefs["explanationStyle"]>;
            setStyle(v);
            void save({ explanationStyle: v });
          }}
        >
          <option value="equilibrado">Equilibrado</option>
          <option value="visual">Visual (esquemas y tablas)</option>
          <option value="ejemplos">Con muchos ejemplos</option>
          <option value="pasos">Paso a paso, muy despacio</option>
        </Select>
      </Field>
      <Field label={`Velocidad de voz por defecto: ${rate.toFixed(2).replace(/\.?0+$/, "")}×`}>
        <input
          type="range"
          min={0.5}
          max={2}
          step={0.25}
          value={rate}
          onChange={(e) => setRate(Number(e.target.value))}
          onPointerUp={() => {
            localStorage.setItem("lumi-audio-rate", String(rate));
            void save({ voiceRate: rate });
          }}
          className="w-full accent-brand-600"
        />
      </Field>
      <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-line p-3">
        <input
          type="checkbox"
          checked={readable}
          onChange={(e) => {
            setReadable(e.target.checked);
            localStorage.setItem("lumi-readable", e.target.checked ? "1" : "0");
            document.documentElement.classList.toggle("readable", e.target.checked);
            void save({ readableFont: e.target.checked });
          }}
          className="mt-1 size-4 accent-brand-600"
        />
        <span>
          <span className="font-bold">Modo lectura fácil</span>
          <span className="block text-sm text-fg-muted">Letra más grande, más interlineado y espaciado entre letras. Ayuda con la dislexia y la fatiga visual.</span>
        </span>
      </label>
    </div>
  );
}

export function SecurityForms() {
  const [cur, setCur] = React.useState("");
  const [next, setNext] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [del, setDel] = React.useState(false);
  return (
    <div className="space-y-6">
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const r = await changePasswordAction(cur, next);
          setBusy(false);
          if ("error" in r) return toast.error(r.error);
          toast.success("Contraseña cambiada. Hemos cerrado la sesión en tus otros dispositivos.");
          setCur("");
          setNext("");
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Contraseña actual">
            <Input type="password" value={cur} onChange={(e) => setCur(e.target.value)} autoComplete="current-password" required />
          </Field>
          <Field label="Nueva contraseña" hint="Mínimo 8 caracteres, con letras y números.">
            <Input type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" required />
          </Field>
        </div>
        <Button type="submit" variant="secondary" loading={busy}>
          Cambiar contraseña
        </Button>
      </form>
      <div className="flex flex-wrap gap-2 border-t border-line pt-5">
        <a href="/api/me/export" className="inline-flex h-10 items-center gap-2 rounded-xl border border-line px-4 text-sm font-semibold hover:bg-surface-2">
          <Download className="size-4" /> Descargar mis datos (JSON)
        </a>
        <form action={logoutEverywhereAction}>
          <Button type="submit" variant="secondary">
            <LogOut className="size-4" /> Cerrar sesión en todos los dispositivos
          </Button>
        </form>
        <Button variant="danger" onClick={() => setDel(true)}>
          <Trash2 className="size-4" /> Borrar mi cuenta
        </Button>
      </div>
      <DeleteDialog open={del} onOpenChange={setDel} />
    </div>
  );
}

function DeleteDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [pw, setPw] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Borrar tu cuenta" description="Se borrarán para siempre tus apuntes, archivos, conversaciones, flashcards, tests, progreso y publicaciones. No se puede deshacer.">
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            const r = await deleteAccountAction(pw, confirm);
            setBusy(false);
            if (r && "error" in r) toast.error(r.error);
          }}
        >
          <Field label="Tu contraseña">
            <Input type="password" value={pw} onChange={(e) => setPw(e.target.value)} required autoComplete="current-password" />
          </Field>
          <Field label="Escribe BORRAR para confirmar">
            <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
          </Field>
          <Button type="submit" variant="danger" className="w-full" loading={busy} disabled={confirm.trim().toUpperCase() !== "BORRAR"}>
            Borrar definitivamente
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ReminderPrefs({ initial, emailReady }: { initial: UserPrefs; emailReady: boolean }) {
  const [daily, setDaily] = React.useState(initial.dailyReminder ?? false);
  const [hour, setHour] = React.useState(initial.reminderHour ?? 18);
  const [email, setEmail] = React.useState(initial.emailReminders ?? false);
  const save = async (p: UserPrefs) => {
    const r = await updatePrefsAction(p);
    if ("error" in r) toast.error(r.error);
    else toast.success("Guardado");
  };
  return (
    <div className="space-y-3">
      <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-line p-3">
        <input
          type="checkbox"
          checked={daily}
          onChange={(e) => {
            setDaily(e.target.checked);
            void save({ dailyReminder: e.target.checked, reminderHour: hour });
          }}
          className="size-4 accent-brand-600"
        />
        <span className="flex-1">
          <span className="font-bold">Recordatorio diario de estudio</span>
          <span className="block text-sm text-fg-muted">Solo si tienes repaso pendiente o aún no has estudiado ese día.</span>
        </span>
        <Select
          value={hour}
          disabled={!daily}
          onChange={(e) => {
            const h = Number(e.target.value);
            setHour(h);
            void save({ reminderHour: h });
          }}
          className="w-28"
          aria-label="Hora del recordatorio"
        >
          {Array.from({ length: 24 }, (_, h) => (
            <option key={h} value={h}>
              {String(h).padStart(2, "0")}:00
            </option>
          ))}
        </Select>
      </label>
      <label className={cn("flex items-center gap-3 rounded-2xl border border-line p-3", emailReady ? "cursor-pointer" : "opacity-60")}>
        <input
          type="checkbox"
          checked={email}
          disabled={!emailReady}
          onChange={(e) => {
            setEmail(e.target.checked);
            void save({ emailReminders: e.target.checked });
          }}
          className="size-4 accent-brand-600"
        />
        <span>
          <span className="font-bold">También por email</span>
          <span className="block text-sm text-fg-muted">
            {emailReady ? "Recibe los recordatorios del planificador en tu correo." : "Pendiente de integración: el servidor no tiene proveedor de email (RESEND_API_KEY)."}
          </span>
        </span>
      </label>
    </div>
  );
}
