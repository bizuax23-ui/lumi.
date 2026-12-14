import { Suspense } from "react";
import Link from "next/link";
import { Plus, Upload } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { SidebarNav, BottomNav } from "@/components/shell/nav";
import { SearchBox } from "@/components/shell/search-box";
import { StreakPill, UserMenu } from "@/components/shell/user-menu";
import { buttonClasses } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/primitives";
import { getShellUser } from "@/server/services/shell";
import { AudioPlayerProvider } from "@/components/audio/player-provider";
import { MiniPlayer } from "@/components/audio/mini-player";

async function SidebarUser() {
  const user = await getShellUser();
  if (!user) return null;
  return <UserMenu user={user} />;
}

async function TopbarUser() {
  const user = await getShellUser();
  if (!user) return null;
  return (
    <div className="flex items-center gap-2">
      <StreakPill streak={user.streak} activeToday={user.activeToday} />
      <span className="lg:hidden">
        <UserMenu user={user} compact />
      </span>
    </div>
  );
}

function NavSkeleton() {
  return (
    <div className="space-y-2 px-1">
      {Array.from({ length: 9 }).map((_, i) => (
        <Skeleton key={i} className="h-10 rounded-xl" />
      ))}
    </div>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AudioPlayerProvider>
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[272px] flex-col border-r border-line bg-surface/80 px-4 py-5 backdrop-blur-xl lg:flex">
        <Link href="/inicio" className="px-2" aria-label="Lumi, inicio">
          <Logo />
        </Link>
        <Link href="/apuntes/nuevo" className={buttonClasses("gradient", "md", "mt-6 w-full")}>
          <Upload className="size-4" /> Subir apuntes
        </Link>
        <div className="scrollbar-none mt-6 flex-1 overflow-y-auto">
          <Suspense fallback={<NavSkeleton />}>
            <SidebarNav />
          </Suspense>
        </div>
        <div className="mt-4 border-t border-line pt-3">
          <Suspense fallback={<Skeleton className="h-14 rounded-2xl" />}>
            <SidebarUser />
          </Suspense>
        </div>
      </aside>

      <div className="lg:pl-[272px]">
        {/* Top bar */}
        <header className="sticky top-0 z-20 border-b border-line/60 bg-bg/80 backdrop-blur-xl">
          <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6 lg:px-8">
            <Link href="/inicio" className="lg:hidden" aria-label="Lumi, inicio">
              <Logo size={30} />
            </Link>
            <Suspense fallback={<div className="hidden h-11 flex-1 rounded-full border border-line bg-surface md:block md:max-w-xl" />}>
              <SearchBox className="hidden flex-1 md:block md:max-w-xl" />
            </Suspense>
            <div className="ml-auto flex items-center gap-2">
              <Link
                href="/buscar"
                className={buttonClasses("ghost", "icon", "md:hidden")}
                aria-label="Buscar"
              >
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" />
                </svg>
              </Link>
              <Link href="/apuntes/nuevo" className={buttonClasses("soft", "icon", "lg:hidden")} aria-label="Subir apuntes">
                <Plus className="size-5" />
              </Link>
              <Suspense fallback={<Skeleton className="h-9 w-24 rounded-full" />}>
                <TopbarUser />
              </Suspense>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 pt-5 pb-36 sm:px-6 lg:px-8 lg:pt-8 lg:pb-24">{children}</main>
      </div>

      <MiniPlayer />
      <Suspense fallback={null}>
        <BottomNav />
      </Suspense>
    </AudioPlayerProvider>
  );
}
