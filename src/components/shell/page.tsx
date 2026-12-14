import * as React from "react";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/primitives";

export function PageHeader({
  title,
  subtitle,
  actions,
  eyebrow,
  className,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  eyebrow?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="min-w-0">
        {eyebrow && <div className="mb-1.5 text-sm font-semibold text-brand-600 dark:text-brand-300">{eyebrow}</div>}
        <h1 className="text-[1.75rem] leading-tight font-extrabold sm:text-[2.1rem]">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-2xl text-fg-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function PageSkeleton({ variant = "grid" }: { variant?: "grid" | "list" | "detail" | "chat" }) {
  return (
    <div className="animate-fade-in space-y-6" aria-busy aria-label="Cargando">
      <div className="space-y-2">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-9 w-72 max-w-full" />
      </div>
      {variant === "grid" && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-40 rounded-3xl" />
          ))}
        </div>
      )}
      {variant === "list" && (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-20 rounded-3xl" />
          ))}
        </div>
      )}
      {variant === "detail" && (
        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <Skeleton className="h-[420px] rounded-3xl" />
          <Skeleton className="h-64 rounded-3xl" />
        </div>
      )}
      {variant === "chat" && (
        <div className="space-y-4">
          <Skeleton className="ml-auto h-14 w-2/3 rounded-3xl" />
          <Skeleton className="h-32 w-5/6 rounded-3xl" />
        </div>
      )}
    </div>
  );
}
