import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";

/** Server component: if a valid session exists, skip the auth page. Render inside <Suspense>. */
export async function RedirectIfAuthed() {
  const user = await getCurrentUser();
  if (user) redirect(user.onboarded ? "/inicio" : "/bienvenida");
  return null;
}
