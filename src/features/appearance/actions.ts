"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { failure, success, validationFailure, type ActionResult } from "@/lib/action-result";
import { guardActiveViewer } from "@/lib/auth/action-guard";
import { canAnywhere } from "@/lib/auth/permissions";
import { dbFailure } from "@/lib/errors";
import { forgetPublicSettings } from "@/lib/public-settings";
import { createClient } from "@/lib/supabase/server";

import { bannerSchema, occasionSchema } from "./schemas";

async function guardAppearance() {
  const auth = await guardActiveViewer();
  if (!auth.ok) return auth;
  if (!canAnywhere(auth.viewer.grants, "appearance.manage")) {
    return { ok: false as const, result: failure("You don't have permission to change the home page.") };
  }
  return auth;
}

/** Ghana is GMT all year, so the admin's "local" time is UTC. */
const toIso = (v?: string) => (v ? new Date(`${v}:00Z`).toISOString() : null);

export async function saveBannerAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = bannerSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);
  const guard = await guardAppearance();
  if (!guard.ok) return guard.result;
  const v = parsed.data;
  if (v.imagePath && !v.imagePath.startsWith(`users/${guard.viewer.id}/`) && !v.id) return failure("Invalid image.");
  const row = {
    eyebrow: v.eyebrow || null,
    title: v.title,
    body: v.body || null,
    cta_label: v.ctaLabel || null,
    href: v.href || null,
    image_path: v.imagePath ?? null,
    tone: v.tone,
    position: v.position,
    is_active: v.isActive,
    starts_at: toIso(v.startsAt),
    ends_at: toIso(v.endsAt),
  };
  const supabase = await createClient();
  const { data, error } = v.id
    ? await supabase.from("home_banners").update(row).eq("id", v.id).select("id").single()
    : await supabase.from("home_banners").insert(row).select("id").single();
  if (error) return dbFailure(error, "appearance.saveBanner");
  revalidatePath("/");
  revalidatePath("/admin/appearance");
  return success(v.id ? "Banner updated." : "Banner added.", { id: data.id });
}

export async function deleteBannerAction(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return failure("Invalid banner.");
  const guard = await guardAppearance();
  if (!guard.ok) return guard.result;
  const supabase = await createClient();
  const { error } = await supabase.from("home_banners").delete().eq("id", id);
  if (error) return dbFailure(error, "appearance.deleteBanner");
  revalidatePath("/");
  revalidatePath("/admin/appearance");
  return success("Banner removed.");
}

export async function setOccasionAction(input: unknown): Promise<ActionResult> {
  const parsed = occasionSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);
  const guard = await guardAppearance();
  if (!guard.ok) return guard.result;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("platform_settings")
    .update({ value: { mode: parsed.data.mode, message: parsed.data.message || null } })
    .eq("key", "appearance.occasion")
    .select("key");
  if (error) return dbFailure(error, "appearance.setOccasion");
  if (!data?.length) return failure("You don't have permission to change the occasion.");
  forgetPublicSettings();
  revalidatePath("/", "layout");
  return success("Occasion updated. It can take up to a minute to appear everywhere.");
}
