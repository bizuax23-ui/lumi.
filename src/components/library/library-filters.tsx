"use client";
import * as React from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { Search, SlidersHorizontal } from "lucide-react";
import { SUBJECTS, LEVELS } from "@/lib/subjects";
import { cn } from "@/lib/utils";

export function LibraryFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [q, setQ] = React.useState(sp.get("q") ?? "");
  const set = (k: string, v: string | null) => {
    const n = new URLSearchParams(sp.toString());
    if (v) n.set(k, v);
    else n.delete(k);
    router.push(`${pathname}?${n.toString()}`, { scroll: false });
  };
  const subject = sp.get("asignatura");
  return (
    <div className="mb-6 space-y-3">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          set("q", q.trim() || null);
        }}
        className="flex gap-2"
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-fg-subtle" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Busca apuntes: «fotosíntesis», «derivadas», «Revolución francesa»…"
            className="h-13 w-full rounded-2xl border border-line bg-surface pr-4 pl-12 text-base shadow-card transition-shadow outline-none focus:border-brand-400 focus:shadow-pop"
            aria-label="Buscar en la biblioteca"
          />
        </div>
        <div className="flex items-center gap-1.5">
          <SlidersHorizontal className="hidden size-4 text-fg-subtle sm:block" />
          <select value={sp.get("nivel") ?? ""} onChange={(e) => set("nivel", e.target.value || null)} className="h-13 rounded-2xl border border-line bg-surface px-3 text-sm font-semibold" aria-label="Nivel">
            <option value="">Todos los niveles</option>
            {LEVELS.map((l) => (
              <option key={l.slug} value={l.slug}>
                {l.name}
              </option>
            ))}
          </select>
          <select value={sp.get("orden") ?? ""} onChange={(e) => set("orden", e.target.value || null)} className="hidden h-13 rounded-2xl border border-line bg-surface px-3 text-sm font-semibold sm:block" aria-label="Ordenar">
            <option value="">Más relevantes</option>
            <option value="rating">Mejor valorados</option>
            <option value="popular">Más guardados</option>
            <option value="recent">Más recientes</option>
          </select>
        </div>
      </form>
      <div className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        <button onClick={() => set("asignatura", null)} className={cn("shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-semibold", !subject ? "border-transparent bg-ink-900 text-white dark:bg-white dark:text-ink-900" : "border-line bg-surface hover:bg-surface-2")}>
          Todas
        </button>
        {SUBJECTS.map((s) => (
          <button
            key={s.slug}
            onClick={() => set("asignatura", subject === s.slug ? null : s.slug)}
            className={cn("shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors", subject === s.slug ? "border-transparent text-white" : "border-line bg-surface hover:bg-surface-2")}
            style={subject === s.slug ? { background: s.color } : undefined}
          >
            {s.emoji} {s.name}
          </button>
        ))}
      </div>
    </div>
  );
}
