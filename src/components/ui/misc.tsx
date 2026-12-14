import * as React from "react";
import { cn, initials } from "@/lib/utils";
import { getSubject } from "@/lib/subjects";

export function Avatar({
  name,
  color = "#7A52FF",
  size = 40,
  className,
  ring,
}: {
  name: string;
  color?: string;
  size?: number;
  className?: string;
  ring?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-grid shrink-0 place-items-center rounded-full font-display font-bold text-white select-none",
        ring && "ring-4 ring-surface",
        className,
      )}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(11, size * 0.38),
        background: `linear-gradient(140deg, ${color} 0%, color-mix(in oklab, ${color} 70%, #17152a) 100%)`,
      }}
      aria-hidden
    >
      {initials(name)}
    </span>
  );
}

export function SubjectIcon({
  subject,
  size = 44,
  className,
}: {
  subject: string;
  size?: number;
  className?: string;
}) {
  const s = getSubject(subject);
  return (
    <span
      className={cn("inline-grid shrink-0 place-items-center rounded-2xl", className)}
      style={{ width: size, height: size, background: s.soft, fontSize: size * 0.48 }}
      aria-hidden
    >
      {s.emoji}
    </span>
  );
}

export function SubjectChip({
  subject,
  className,
  size = "sm",
}: {
  subject: string;
  className?: string;
  size?: "xs" | "sm";
}) {
  const s = getSubject(subject);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full font-semibold whitespace-nowrap",
        size === "xs" ? "px-2 py-0.5 text-[0.7rem]" : "px-2.5 py-1 text-xs",
        className,
      )}
      style={{ background: s.soft, color: s.color }}
    >
      <span aria-hidden>{s.emoji}</span>
      {s.name}
    </span>
  );
}

export function StatPill({
  icon,
  value,
  label,
  className,
}: {
  icon: React.ReactNode;
  value: React.ReactNode;
  label: string;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-2 rounded-2xl bg-surface-2 px-3 py-2", className)}>
      <span className="text-lg" aria-hidden>
        {icon}
      </span>
      <div className="leading-tight">
        <div className="text-sm font-bold">{value}</div>
        <div className="text-[0.7rem] text-fg-subtle">{label}</div>
      </div>
    </div>
  );
}

/** Small honest label that tells the student which engine produced a piece of content. */
export function EngineBadge({ engine, className }: { engine: string; className?: string }) {
  const isLocal = engine === "local";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.68rem] font-semibold",
        isLocal
          ? "bg-surface-2 text-fg-muted"
          : "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-200",
        className,
      )}
      title={isLocal ? "Generado por el motor local de Lumi, sin IA" : `Generado con IA (${engine})`}
    >
      {isLocal ? "⚙️ Análisis local (sin IA)" : "✨ Generado con IA"}
    </span>
  );
}
