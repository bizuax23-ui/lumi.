import { Suspense } from "react";
import { redirect } from "next/navigation";
import { requireUser } from "@/server/auth/session";
import { PageSkeleton } from "@/components/shell/page";

async function Me() {
  const user = await requireUser();
  redirect(`/u/${user.username}`);
  return null;
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<PageSkeleton variant="detail" />}>
      <Me />
    </Suspense>
  );
}
