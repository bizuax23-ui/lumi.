import { NextResponse, type NextRequest } from "next/server";
import { destroySession } from "@/server/auth/session";

/** Clears a stale/invalid session cookie and continues to `next` (used by requireUser). */
export async function GET(request: NextRequest) {
  await destroySession();
  const next = request.nextUrl.searchParams.get("next") ?? "/entrar";
  const safe = next.startsWith("/") && !next.startsWith("//") ? next : "/entrar";
  return NextResponse.redirect(new URL(safe, request.url));
}
