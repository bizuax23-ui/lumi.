"use client";
import * as React from "react";
import { UserPlus, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { followAction } from "@/actions/library";

export function FollowButton({ userId, initial }: { userId: string; initial: boolean }) {
  const [on, setOn] = React.useState(initial);
  const [busy, setBusy] = React.useState(false);
  return (
    <Button
      variant={on ? "secondary" : "gradient"}
      size="sm"
      loading={busy}
      onClick={async () => {
        setBusy(true);
        const r = await followAction(userId);
        setBusy(false);
        if ("error" in r) return toast.error(r.error);
        setOn(!!r.value);
      }}
    >
      {on ? <UserCheck className="size-4" /> : <UserPlus className="size-4" />} {on ? "Siguiendo" : "Seguir"}
    </Button>
  );
}
