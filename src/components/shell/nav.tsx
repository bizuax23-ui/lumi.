"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpenText,
  CalendarDays,
  FolderOpen,
  GraduationCap,
  Headphones,
  Home,
  Library,
  LineChart,
  Repeat2,
  Sparkles,
  Wrench,
} from "lucide-react";
import { cn } from "@/lib/utils";

export const NAV_MAIN = [
  { href: "/inicio", label: "Inicio", icon: Home },
  { href: "/tutor", label: "Tutor IA", icon: Sparkles, highlight: true },
  { href: "/apuntes", label: "Mis apuntes", icon: FolderOpen },
  { href: "/biblioteca", label: "Biblioteca", icon: Library },
  { href: "/herramientas", label: "Herramientas", icon: Wrench },
];

export const NAV_STUDY = [
  { href: "/repaso", label: "Repaso inteligente", icon: Repeat2 },
  { href: "/planificador", label: "Planificador", icon: CalendarDays },
  { href: "/escuchar", label: "Escuchar", icon: Headphones },
  { href: "/progreso", label: "Mi progreso", icon: LineChart },
];

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + "/");
}

export function SidebarNav() {
  const pathname = usePathname();
  const item = (it: (typeof NAV_MAIN)[number] & { highlight?: boolean }) => {
    const active = isActive(pathname, it.href);
    return (
      <Link
        key={it.href}
        href={it.href}
        className={cn(
          "group flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-[0.95rem] font-semibold transition-all",
          active
            ? it.highlight
              ? "bg-brand-gradient text-white shadow-pop"
              : "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-200"
            : "text-fg-muted hover:bg-surface-2 hover:text-fg",
        )}
        aria-current={active ? "page" : undefined}
      >
        <it.icon
          className={cn(
            "size-5 transition-transform group-hover:scale-110",
            it.highlight && !active && "text-brand-500",
          )}
        />
        {it.label}
        {it.highlight && !active && (
          <span className="ml-auto rounded-full bg-brand-50 px-1.5 py-0.5 text-[0.65rem] font-bold text-brand-600 dark:bg-brand-500/15 dark:text-brand-200">
            IA
          </span>
        )}
      </Link>
    );
  };
  return (
    <nav className="space-y-6" aria-label="Navegación principal">
      <div className="space-y-1">{NAV_MAIN.map(item)}</div>
      <div>
        <p className="mb-1.5 px-3.5 text-[0.7rem] font-bold tracking-wider text-fg-subtle uppercase">Estudiar</p>
        <div className="space-y-1">{NAV_STUDY.map(item)}</div>
      </div>
    </nav>
  );
}

const BOTTOM = [
  { href: "/inicio", label: "Inicio", icon: Home },
  { href: "/biblioteca", label: "Biblioteca", icon: BookOpenText },
  { href: "/tutor", label: "Tutor", icon: Sparkles, center: true },
  { href: "/herramientas", label: "Estudiar", icon: GraduationCap },
  { href: "/apuntes", label: "Apuntes", icon: FolderOpen },
];

export function BottomNav() {
  const pathname = usePathname();
  // Full-screen study views hide the tab bar.
  if (/^\/(tutor\/.+|herramientas\/(flashcards|examenes)\/.+\/(repasar|hacer)|videos\/.+)/.test(pathname)) return null;
  return (
    <nav
      className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/90 backdrop-blur-xl lg:hidden"
      aria-label="Navegación"
    >
      <div className="mx-auto grid h-16 max-w-md grid-cols-5 items-center px-2">
        {BOTTOM.map((it) => {
          const active = isActive(pathname, it.href);
          if (it.center)
            return (
              <Link key={it.href} href={it.href} className="flex justify-center" aria-label={it.label}>
                <span
                  className={cn(
                    "bg-brand-gradient -mt-7 grid size-14 place-items-center rounded-[1.35rem] text-white shadow-pop ring-4 ring-bg transition-transform active:scale-95",
                    !active && "animate-pulse-ring",
                  )}
                >
                  <it.icon className="size-6" />
                </span>
              </Link>
            );
          return (
            <Link
              key={it.href}
              href={it.href}
              className={cn(
                "flex flex-col items-center gap-0.5 py-1 text-[0.68rem] font-semibold transition-colors",
                active ? "text-brand-600 dark:text-brand-300" : "text-fg-subtle",
              )}
              aria-current={active ? "page" : undefined}
            >
              <it.icon className={cn("size-[22px]", active && "scale-110")} strokeWidth={active ? 2.4 : 2} />
              {it.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
