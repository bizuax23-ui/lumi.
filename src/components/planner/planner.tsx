"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { motion } from "motion/react";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  GraduationCap,
  CheckSquare,
  Clock,
  Target,
  Check,
  Trash2,
  Pencil,
  Sparkles,
  Bell,
  BellOff,
  FileText,
  CalendarDays,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlays";
import { Field, Input, Select, Textarea, Notice } from "@/components/ui/primitives";
import { SUBJECTS, getSubject } from "@/lib/subjects";
import { cn } from "@/lib/utils";
import { deleteEventAction, generatePlanAction, saveEventAction, toggleEventDoneAction } from "@/actions/planner";

export type PlannerEvent = {
  id: string;
  type: "exam" | "task" | "session" | "goal";
  title: string;
  subject: string;
  notes: string;
  startsAt: string;
  endsAt: string | null;
  allDay: boolean;
  done: boolean;
  remindAt: string | null;
  documentId: string | null;
  parentId: string | null;
};

const TYPE_META = {
  exam: { label: "Examen", icon: GraduationCap, color: "#F43F5E" },
  task: { label: "Tarea", icon: CheckSquare, color: "#F59E0B" },
  session: { label: "Sesión de estudio", icon: Clock, color: "#7A52FF" },
  goal: { label: "Meta", icon: Target, color: "#10B981" },
} as const;

const WEEKDAYS = ["L", "M", "X", "J", "V", "S", "D"];
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const timeStr = (d: Date) => d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
const toLocalInput = (d: Date) => `${dayKey(d)}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

export function Planner({ month, events, docs }: { month: string; events: PlannerEvent[]; docs: { id: string; title: string; subject: string }[] }) {
  const router = useRouter();
  const [mounted, setMounted] = React.useState(false);
  const [selected, setSelected] = React.useState<string>("");
  const [editing, setEditing] = React.useState<PlannerEvent | "new" | null>(null);
  const [newType, setNewType] = React.useState<PlannerEvent["type"]>("exam");
  React.useEffect(() => {
    setMounted(true);
    setSelected(dayKey(new Date()));
  }, []);

  const [y, m] = month.split("-").map(Number);
  const first = new Date(y, m - 1, 1);
  const gridStart = new Date(first);
  gridStart.setDate(1 - ((first.getDay() + 6) % 7));
  const cells = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    return d;
  });
  const byDay = React.useMemo(() => {
    const map = new Map<string, PlannerEvent[]>();
    for (const e of events) {
      const k = dayKey(new Date(e.startsAt));
      map.set(k, [...(map.get(k) ?? []), e]);
    }
    return map;
  }, [events]);
  const shift = (delta: number) => {
    const d = new Date(y, m - 1 + delta, 1);
    router.push(`/planificador?mes=${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, { scroll: false });
  };
  const monthLabel = first.toLocaleDateString("es-ES", { month: "long", year: "numeric" });
  const today = mounted ? dayKey(new Date()) : "";
  const dayEvents = byDay.get(selected) ?? [];
  const selectedDate = selected ? new Date(`${selected}T12:00:00`) : null;

  if (!mounted) return <div className="skeleton h-[560px] rounded-3xl" />;

  return (
    <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
      <div className="card p-4 sm:p-5">
        <div className="mb-4 flex items-center gap-2">
          <h2 className="flex-1 text-xl font-extrabold first-letter:uppercase">{monthLabel}</h2>
          <Button variant="ghost" size="icon-sm" onClick={() => shift(-1)} aria-label="Mes anterior">
            <ChevronLeft className="size-5" />
          </Button>
          <Button variant="secondary" size="sm" onClick={() => router.push("/planificador", { scroll: false })}>
            Hoy
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={() => shift(1)} aria-label="Mes siguiente">
            <ChevronRight className="size-5" />
          </Button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold text-fg-subtle">
          {WEEKDAYS.map((w) => (
            <div key={w} className="py-1">
              {w}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {cells.map((d) => {
            const k = dayKey(d);
            const evs = byDay.get(k) ?? [];
            const inMonth = d.getMonth() === m - 1;
            const isSel = k === selected;
            const exam = evs.find((e) => e.type === "exam");
            return (
              <button
                key={k}
                onClick={() => setSelected(k)}
                className={cn(
                  "relative flex aspect-square flex-col items-center rounded-2xl p-1 text-sm transition-all sm:aspect-[1.1] sm:items-start sm:p-1.5",
                  inMonth ? "text-fg" : "text-fg-subtle/60",
                  isSel ? "bg-brand-600 text-white shadow-pop" : "hover:bg-surface-2",
                  exam && !isSel && "bg-coral-100/60 dark:bg-coral-500/10",
                )}
              >
                <span className={cn("grid size-7 place-items-center rounded-full font-bold", k === today && !isSel && "bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-200")}>{d.getDate()}</span>
                <span className="mt-auto flex flex-wrap justify-center gap-0.5 sm:hidden">
                  {evs.slice(0, 3).map((e) => (
                    <span key={e.id} className="size-1.5 rounded-full" style={{ background: isSel ? "white" : TYPE_META[e.type].color, opacity: e.done ? 0.4 : 1 }} />
                  ))}
                </span>
                <span className="mt-0.5 hidden w-full space-y-0.5 sm:block">
                  {evs.slice(0, 2).map((e) => (
                    <span
                      key={e.id}
                      className={cn("block truncate rounded-md px-1 py-px text-left text-[0.68rem] font-semibold", e.done && "line-through opacity-50")}
                      style={isSel ? { background: "rgb(255 255 255 / 0.2)" } : { background: `${TYPE_META[e.type].color}1f`, color: TYPE_META[e.type].color }}
                    >
                      {e.title}
                    </span>
                  ))}
                  {evs.length > 2 && <span className="block px-1 text-[0.65rem] font-semibold opacity-70">+{evs.length - 2} más</span>}
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap gap-3 text-xs text-fg-muted">
          {Object.entries(TYPE_META).map(([k, v]) => (
            <span key={k} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full" style={{ background: v.color }} /> {v.label}
            </span>
          ))}
        </div>
      </div>

      <div className="space-y-4">
        <div className="card p-4 sm:p-5">
          <div className="mb-3 flex items-center gap-2">
            <h3 className="flex-1 text-lg font-extrabold first-letter:uppercase">
              {selectedDate?.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" })}
            </h3>
            <Button
              size="sm"
              variant="gradient"
              onClick={() => {
                setNewType("session");
                setEditing("new");
              }}
            >
              <Plus className="size-4" /> Añadir
            </Button>
          </div>
          {dayEvents.length === 0 ? (
            <p className="rounded-2xl bg-surface-2 p-4 text-sm text-fg-muted">Nada planificado este día. ¿Una sesión corta de repaso? 15 minutos al día valen más que 3 horas la víspera.</p>
          ) : (
            <div className="space-y-2">
              {dayEvents.map((e) => (
                <EventRow key={e.id} e={e} onEdit={() => setEditing(e)} />
              ))}
            </div>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2">
          {(["exam", "task", "session", "goal"] as const).map((t) => {
            const M = TYPE_META[t];
            return (
              <button
                key={t}
                onClick={() => {
                  setNewType(t);
                  setEditing("new");
                }}
                className="card card-hover flex items-center gap-2.5 p-3 text-left text-sm font-bold"
              >
                <span className="grid size-9 place-items-center rounded-xl" style={{ background: `${M.color}1f`, color: M.color }}>
                  <M.icon className="size-5" />
                </span>
                {t === "exam" ? "Nuevo examen" : t === "task" ? "Nueva tarea" : t === "session" ? "Sesión de estudio" : "Nueva meta"}
              </button>
            );
          })}
        </div>
        <BrowserReminders events={events} />
      </div>

      <EventDialog
        key={editing === "new" ? `new-${newType}-${selected}` : editing?.id ?? "none"}
        open={!!editing}
        onClose={() => setEditing(null)}
        event={editing === "new" ? null : editing}
        defaultType={newType}
        defaultDay={selected}
        docs={docs}
      />
    </div>
  );
}

function EventRow({ e, onEdit }: { e: PlannerEvent; onEdit: () => void }) {
  const M = TYPE_META[e.type];
  const [busy, setBusy] = React.useState(false);
  const start = new Date(e.startsAt);
  const s = getSubject(e.subject);
  const daysLeft = Math.ceil((start.getTime() - Date.now()) / 86400_000);
  return (
    <motion.div layout className={cn("group rounded-2xl border border-line p-3", e.done && "opacity-60")}>
      <div className="flex items-start gap-3">
        <button
          onClick={async () => {
            setBusy(true);
            const r = await toggleEventDoneAction(e.id);
            setBusy(false);
            if ("error" in r) toast.error(r.error);
            else if (r.done && e.type === "session") toast.success("¡Sesión completada! +20 XP 🎉");
          }}
          disabled={busy}
          className={cn("mt-0.5 grid size-6 shrink-0 place-items-center rounded-lg border-2 transition-colors", e.done ? "border-transparent text-white" : "border-line hover:border-brand-400")}
          style={e.done ? { background: M.color } : undefined}
          aria-label={e.done ? "Marcar como pendiente" : "Marcar como hecho"}
        >
          {e.done && <Check className="size-4" />}
        </button>
        <div className="min-w-0 flex-1">
          <p className={cn("font-bold", e.done && "line-through")}>{e.title}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-fg-muted">
            <span className="font-semibold" style={{ color: M.color }}>
              {M.label}
            </span>
            {!e.allDay && (
              <span>
                {timeStr(start)}
                {e.endsAt ? `–${timeStr(new Date(e.endsAt))}` : ""}
              </span>
            )}
            {e.subject && (
              <span>
                {s.emoji} {s.name}
              </span>
            )}
            {e.remindAt && <Bell className="size-3" />}
          </p>
          {e.notes && <p className="mt-1.5 text-sm whitespace-pre-line text-fg-muted">{e.notes}</p>}
          <div className="mt-2 flex flex-wrap gap-1.5">
            {e.documentId && (
              <Link href={`/apuntes/${e.documentId}`} className="flex items-center gap-1 rounded-full bg-surface-2 px-2.5 py-1 text-xs font-semibold hover:bg-line">
                <FileText className="size-3.5" /> Apuntes
              </Link>
            )}
            {e.type === "session" && !e.done && (
              <Link
                href={e.documentId ? `/tutor/nuevo?doc=${e.documentId}&mode=repaso` : `/tutor/nuevo?mode=repaso&subject=${e.subject}`}
                className="flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-100 dark:bg-brand-500/10 dark:text-brand-200"
              >
                <Sparkles className="size-3.5" /> Empezar con el tutor
              </Link>
            )}
            {e.type === "exam" && !e.done && daysLeft > 0 && (
              <button
                onClick={async () => {
                  const r = await generatePlanAction(e.id);
                  if ("error" in r) toast.error(r.error);
                  else toast.success(r.planned ? `Plan creado: ${r.planned} sesiones antes del examen` : "No queda tiempo para sesiones antes del examen.");
                }}
                className="flex items-center gap-1 rounded-full bg-coral-100 px-2.5 py-1 text-xs font-semibold text-coral-700 hover:brightness-95 dark:bg-coral-500/15 dark:text-coral-300"
              >
                <CalendarDays className="size-3.5" /> {`Plan de estudio (${daysLeft} ${daysLeft === 1 ? "día" : "días"})`}
              </button>
            )}
          </div>
        </div>
        <div className="flex shrink-0 gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
          <button onClick={onEdit} className="rounded-lg p-1.5 text-fg-subtle hover:bg-surface-2 hover:text-fg" aria-label="Editar">
            <Pencil className="size-4" />
          </button>
          <button
            onClick={async () => {
              if (!confirm(e.type === "exam" ? "¿Borrar el examen y sus sesiones pendientes?" : "¿Borrar?")) return;
              await deleteEventAction(e.id);
            }}
            className="rounded-lg p-1.5 text-fg-subtle hover:bg-coral-100 hover:text-coral-600 dark:hover:bg-coral-500/15"
            aria-label="Borrar"
          >
            <Trash2 className="size-4" />
          </button>
        </div>
      </div>
    </motion.div>
  );
}

function EventDialog({
  open,
  onClose,
  event,
  defaultType,
  defaultDay,
  docs,
}: {
  open: boolean;
  onClose: () => void;
  event: PlannerEvent | null;
  defaultType: PlannerEvent["type"];
  defaultDay: string;
  docs: { id: string; title: string; subject: string }[];
}) {
  const initialStart = event ? new Date(event.startsAt) : new Date(`${defaultDay || dayKey(new Date())}T${defaultType === "exam" ? "09:00" : "17:00"}:00`);
  const [type, setType] = React.useState<PlannerEvent["type"]>(event?.type ?? defaultType);
  const [title, setTitle] = React.useState(event?.title ?? "");
  const [subject, setSubject] = React.useState(event?.subject ?? "");
  const [notes, setNotes] = React.useState(event?.notes ?? "");
  const [start, setStart] = React.useState(toLocalInput(initialStart));
  const [duration, setDuration] = React.useState(event?.endsAt ? Math.round((new Date(event.endsAt).getTime() - initialStart.getTime()) / 60000) : type === "exam" ? 60 : 45);
  const [remind, setRemind] = React.useState<string>(event?.remindAt ? String(Math.round((initialStart.getTime() - new Date(event.remindAt).getTime()) / 60000)) : type === "exam" ? "1440" : "15");
  const [documentId, setDocumentId] = React.useState(event?.documentId ?? "");
  const [autoPlan, setAutoPlan] = React.useState(!event);
  const [busy, setBusy] = React.useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const startsAt = new Date(start);
    const r = await saveEventAction(
      {
        type,
        title,
        subject,
        notes,
        startsAt: startsAt.toISOString(),
        endsAt: type === "goal" ? null : new Date(startsAt.getTime() + duration * 60000).toISOString(),
        allDay: type === "goal",
        remindMinutes: remind === "" ? null : Number(remind),
        documentId: documentId || null,
        autoPlan: type === "exam" && autoPlan,
      },
      event?.id,
    );
    setBusy(false);
    if ("error" in r) return toast.error(r.error);
    toast.success(r.planned ? `Guardado. He planificado ${r.planned} sesiones de estudio antes del examen 📅` : "Guardado");
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={event ? "Editar" : "Añadir al planificador"}>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-4 gap-1 rounded-2xl bg-surface-2 p-1">
            {(Object.keys(TYPE_META) as PlannerEvent["type"][]).map((t) => {
              const M = TYPE_META[t];
              return (
                <button
                  type="button"
                  key={t}
                  onClick={() => setType(t)}
                  className={cn("flex flex-col items-center gap-0.5 rounded-xl py-2 text-xs font-bold transition-all", type === t ? "bg-surface shadow-sm" : "text-fg-muted")}
                  style={type === t ? { color: M.color } : undefined}
                >
                  <M.icon className="size-4" /> {M.label.split(" ")[0]}
                </button>
              );
            })}
          </div>
          <Field label="Título">
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={type === "exam" ? "Ej.: Examen de Biología · Tema 3" : type === "goal" ? "Ej.: Terminar los temas 1-4" : "Ej.: Repasar la célula"}
              required
              autoFocus
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Asignatura">
              <Select value={subject} onChange={(e) => setSubject(e.target.value)}>
                <option value="">—</option>
                {SUBJECTS.map((s) => (
                  <option key={s.slug} value={s.slug}>
                    {s.emoji} {s.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={type === "goal" ? "Fecha límite" : "Fecha y hora"}>
              <Input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} required />
            </Field>
            {type !== "goal" && (
              <Field label="Duración">
                <Select value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
                  {[15, 25, 30, 45, 60, 90, 120, 180].map((n) => (
                    <option key={n} value={n}>
                      {n < 60 ? `${n} min` : `${n / 60} h`}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <Field label="Recordatorio">
              <Select value={remind} onChange={(e) => setRemind(e.target.value)}>
                <option value="">Sin recordatorio</option>
                <option value="0">A la hora</option>
                <option value="15">15 min antes</option>
                <option value="60">1 hora antes</option>
                <option value="1440">1 día antes</option>
                <option value="4320">3 días antes</option>
              </Select>
            </Field>
          </div>
          <Field label="Apuntes relacionados (opcional)">
            <Select value={documentId} onChange={(e) => setDocumentId(e.target.value)}>
              <option value="">—</option>
              {docs.map((d) => (
                <option key={d.id} value={d.id}>
                  {getSubject(d.subject).emoji} {d.title}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Notas">
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Temas que entran, qué llevar…" />
          </Field>
          {type === "exam" && (
            <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-brand-50 p-3 text-sm dark:bg-brand-500/10">
              <input type="checkbox" checked={autoPlan} onChange={(e) => setAutoPlan(e.target.checked)} className="mt-0.5 size-4 accent-brand-600" />
              <span>
                <span className="font-bold">Crear plan de estudio automático</span>
                <span className="block text-fg-muted">Sesiones espaciadas antes del examen: comprensión → recuerdo activo → práctica mezclada → simulacro.</span>
              </span>
            </label>
          )}
          <Button type="submit" className="w-full" loading={busy}>
            Guardar
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** In-browser reminders while Lumi is open. Push/email reminders need a server integration (pending). */
function BrowserReminders({ events }: { events: PlannerEvent[] }) {
  const [perm, setPerm] = React.useState<NotificationPermission | "unsupported">("default");
  React.useEffect(() => {
    setPerm(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
  }, []);
  React.useEffect(() => {
    if (perm !== "granted") return;
    const now = Date.now();
    const timers = events
      .filter((e) => e.remindAt && !e.done)
      .map((e) => ({ e, at: new Date(e.remindAt!).getTime() }))
      .filter(({ at }) => at > now && at - now < 24 * 3600_000)
      .map(({ e, at }) =>
        window.setTimeout(() => {
          new Notification(`Lumi · ${TYPE_META[e.type].label}`, { body: `${e.title} — ${timeStr(new Date(e.startsAt))}`, icon: "/icon.svg" });
        }, at - now),
      );
    return () => timers.forEach(clearTimeout);
  }, [perm, events]);
  if (perm === "unsupported") return null;
  return (
    <Notice
      tone={perm === "granted" ? "success" : "info"}
      icon={perm === "granted" ? <Bell className="size-4" /> : <BellOff className="size-4" />}
      title={perm === "granted" ? "Avisos activados en este navegador" : "Recordatorios"}
      action={
        perm === "default" ? (
          <Button size="sm" variant="secondary" onClick={async () => setPerm(await Notification.requestPermission())}>
            Activar
          </Button>
        ) : undefined
      }
    >
      {perm === "granted"
        ? "Te avisaré mientras tengas Lumi abierto. Los avisos por correo o push con la app cerrada están pendientes de integración."
        : perm === "denied"
          ? "Has bloqueado las notificaciones. Los recordatorios aparecerán en tu Inicio."
          : "Los recordatorios aparecen en tu Inicio. Activa los avisos del navegador para recibirlos mientras tengas Lumi abierto."}
    </Notice>
  );
}
