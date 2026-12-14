import "server-only";
import { cache } from "react";
import { getCurrentUser } from "@/server/auth/session";
import { getStreak } from "@/server/services/events";
import type { ShellUser } from "@/components/shell/user-menu";

/** Data the AppShell needs about the signed-in user (deduplicated per request). */
export const getShellUser = cache(async (): Promise<ShellUser | null> => {
  const user = await getCurrentUser();
  if (!user) return null;
  const streak = await getStreak(user.id);
  return {
    name: user.name,
    username: user.username,
    avatarColor: user.avatarColor,
    role: user.role,
    xp: user.xp,
    streak: streak.current,
    activeToday: streak.activeToday,
  };
});
