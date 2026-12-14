"use client";

import Link from "next/link";
import { LogOut, Moon, Settings, Shield, Sun, User as UserIcon, LineChart } from "lucide-react";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/ui/misc";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/overlays";
import { logoutAction } from "@/actions/auth";
import { cn } from "@/lib/utils";

export type ShellUser = {
  name: string;
  username: string;
  avatarColor: string;
  role: string;
  xp: number;
  streak: number;
  activeToday: boolean;
};

export function useTheme() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);
  const toggle = () => {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("lumi-theme", next ? "dark" : "light");
    setDark(next);
  };
  return { dark, toggle };
}

export function StreakPill({ streak, activeToday, className }: { streak: number; activeToday: boolean; className?: string }) {
  return (
    <Link
      href="/progreso"
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold transition-colors",
        activeToday ? "bg-sun-100 text-sun-600 dark:bg-sun-500/15 dark:text-sun-300" : "bg-surface-2 text-fg-muted",
        className,
      )}
      title={activeToday ? "Racha activa hoy" : "Estudia hoy para mantener tu racha"}
    >
      <span className={cn(!activeToday && "grayscale")}>🔥</span>
      {streak}
    </Link>
  );
}

export function UserMenu({ user, compact }: { user: ShellUser; compact?: boolean }) {
  const { dark, toggle } = useTheme();
  return (
    <Menu>
      <MenuTrigger
        className={cn(
          "flex items-center gap-3 rounded-2xl text-left outline-none transition-colors",
          compact ? "p-0.5" : "w-full p-2 hover:bg-surface-2",
        )}
        aria-label="Menú de usuario"
      >
        <Avatar name={user.name} color={user.avatarColor} size={compact ? 36 : 40} />
        {!compact && (
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-bold">{user.name}</span>
            <span className="block truncate text-xs text-fg-subtle">
              ⭐ {user.xp.toLocaleString("es-ES")} XP · @{user.username}
            </span>
          </span>
        )}
      </MenuTrigger>
      <MenuContent align={compact ? "end" : "start"}>
        <MenuItem asChild>
          <Link href="/perfil" className="flex items-center gap-2.5">
            <UserIcon className="size-4 text-fg-subtle" /> Mi perfil
          </Link>
        </MenuItem>
        <MenuItem asChild>
          <Link href="/progreso" className="flex items-center gap-2.5">
            <LineChart className="size-4 text-fg-subtle" /> Mi progreso
          </Link>
        </MenuItem>
        <MenuItem asChild>
          <Link href="/ajustes" className="flex items-center gap-2.5">
            <Settings className="size-4 text-fg-subtle" /> Ajustes
          </Link>
        </MenuItem>
        {(user.role === "moderator" || user.role === "admin") && (
          <MenuItem asChild>
            <Link href="/moderacion" className="flex items-center gap-2.5">
              <Shield className="size-4 text-fg-subtle" /> Moderación
            </Link>
          </MenuItem>
        )}
        <MenuItem onSelect={(e) => { e.preventDefault(); toggle(); }} icon={dark ? <Sun /> : <Moon />}>
          {dark ? "Modo claro" : "Modo oscuro"}
        </MenuItem>
        <MenuSeparator />
        <MenuItem danger onSelect={() => void logoutAction()} icon={<LogOut className="text-coral-500" />}>
          Cerrar sesión
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
