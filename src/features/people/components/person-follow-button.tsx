"use client";

import { UserCheck, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

import { togglePersonFollowAction } from "../actions";

export function PersonFollowButton({ personId, name, following, signedIn, size = "default" }: {
  personId: string;
  name: string;
  following: boolean;
  signedIn: boolean;
  size?: "default" | "sm";
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [state, setState] = useOptimistic(following);
  function toggle() {
    if (!signedIn) {
      router.push(`/sign-in?next=${encodeURIComponent(window.location.pathname)}`);
      return;
    }
    startTransition(async () => {
      setState(!state);
      const result = await togglePersonFollowAction(personId, !state);
      if (!result.ok) toast.error(result.error);
      router.refresh();
    });
  }
  return (
    <Button size={size} variant={state ? "soft" : "default"} aria-pressed={state} aria-label={state ? `Unfollow ${name}` : `Follow ${name}`} onClick={toggle} className="rounded-full">
      {state ? <UserCheck aria-hidden /> : <UserPlus aria-hidden />}
      {state ? "Following" : "Follow"}
    </Button>
  );
}
