"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { failure, success, type ActionResult } from "@/lib/action-result";
import { guardActiveViewer } from "@/lib/auth/action-guard";
import { dbFailure } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

export async function togglePersonFollowAction(personId: string, follow: boolean): Promise<ActionResult> {
  if (!z.uuid().safeParse(personId).success || typeof follow !== "boolean") return failure("Invalid person.");
  const auth = await guardActiveViewer();
  if (!auth.ok) return auth.result;
  if (personId === auth.viewer.id) return failure("You can't follow yourself.");
  const supabase = await createClient();
  const { error } = follow
    ? await supabase.from("user_follows").insert({ followee_id: personId })
    : await supabase.from("user_follows").delete().eq("follower_id", auth.viewer.id).eq("followee_id", personId);
  if (error && error.code !== "23505") return dbFailure(error, "people.follow");
  revalidatePath(`/people/${personId}`);
  revalidatePath("/profile");
  return success(follow ? "Following." : "Unfollowed.");
}
