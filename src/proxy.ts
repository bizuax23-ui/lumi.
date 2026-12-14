import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "lumi_session";

const PROTECTED_PREFIXES = [
  "/inicio",
  "/tutor",
  "/apuntes",
  "/biblioteca",
  "/buscar",
  "/herramientas",
  "/repaso",
  "/planificador",
  "/progreso",
  "/perfil",
  "/u/",
  "/ajustes",
  "/moderacion",
  "/escuchar",
  "/videos",
  "/bienvenida",
];

/**
 * Optimistic check only: if there is no session cookie, send the user to the login page
 * before rendering a protected route. Real authorization happens on the server, next to the data.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(p.endsWith("/") ? p : `${p}/`));
  if (isProtected && !request.cookies.has(SESSION_COOKIE)) {
    const url = request.nextUrl.clone();
    url.pathname = "/entrar";
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|sw.js|offline.html|manifest.webmanifest|icons/|.*\\.(?:png|svg|jpg|webp|ico|txt)$).*)"],
};
