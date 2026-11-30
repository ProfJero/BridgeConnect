"use server";

import { z } from "zod";

import { failure, success, type ActionResult } from "@/lib/action-result";
import { guardActiveViewer } from "@/lib/auth/action-guard";
import { dbFailure } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

const subscriptionSchema = z.object({
  endpoint: z.url().startsWith("https://").max(1000),
  keys: z.object({
    p256dh: z.string().regex(/^[A-Za-z0-9_-]{80,100}$/),
    auth: z.string().regex(/^[A-Za-z0-9_-]{16,32}$/),
  }),
  userAgent: z.string().max(300).optional(),
});

export async function savePushSubscriptionAction(input: unknown): Promise<ActionResult> {
  const parsed = subscriptionSchema.safeParse(input);
  if (!parsed.success) return failure("This browser sent an invalid subscription.");
  const auth = await guardActiveViewer();
  if (!auth.ok) return auth.result;
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_push_subscription", {
    p_endpoint: parsed.data.endpoint,
    p_p256dh: parsed.data.keys.p256dh,
    p_auth: parsed.data.keys.auth,
    p_user_agent: parsed.data.userAgent ?? "",
  });
  if (error) return dbFailure(error, "push.subscribe");
  return success("Notifications are on for this device.");
}

export async function removePushSubscriptionAction(endpoint: string): Promise<ActionResult> {
  if (!z.url().safeParse(endpoint).success) return failure("Invalid device.");
  const auth = await guardActiveViewer();
  if (!auth.ok) return auth.result;
  const supabase = await createClient();
  const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint).eq("user_id", auth.viewer.id);
  if (error) return dbFailure(error, "push.unsubscribe");
  return success("Notifications are off for this device.");
}
