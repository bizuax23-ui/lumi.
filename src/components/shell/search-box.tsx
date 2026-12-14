"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { Kbd } from "@/components/ui/primitives";

export function SearchBox({
  className,
  placeholder = "Busca apuntes, temas, asignaturas o personas…",
  defaultValue = "",
  autoFocus,
  size = "md",
}: {
  className?: string;
  placeholder?: string;
  defaultValue?: string;
  autoFocus?: boolean;
  size?: "md" | "lg";
}) {
  const router = useRouter();
  const [q, setQ] = useState(defaultValue);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        ref.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <form
      role="search"
      className={cn("relative", className)}
      onSubmit={(e) => {
        e.preventDefault();
        router.push(`/buscar?q=${encodeURIComponent(q.trim())}`);
      }}
    >
      <Search
        className={cn(
          "pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-fg-subtle",
          size === "lg" ? "size-5" : "size-[18px]",
        )}
      />
      <input
        ref={ref}
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={placeholder}
        autoFocus={autoFocus}
        aria-label="Buscar"
        className={cn(
          "w-full rounded-full border border-line bg-surface pr-16 text-fg shadow-[0_1px_2px_rgb(23_21_42/0.04)] outline-none placeholder:text-fg-subtle",
          "transition-[border-color,box-shadow] focus:border-brand-400 focus:ring-4 focus:ring-brand-500/15",
          size === "lg" ? "h-14 pl-12 text-base" : "h-11 pl-11 text-[0.95rem]",
        )}
      />
      <span className="pointer-events-none absolute top-1/2 right-4 hidden -translate-y-1/2 sm:block">
        <Kbd>⌘K</Kbd>
      </span>
    </form>
  );
}
