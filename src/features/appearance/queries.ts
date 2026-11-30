import "server-only";

import { createClient } from "@/lib/supabase/server";

export type Banner = {
  id: string;
  eyebrow: string | null;
  title: string;
  body: string | null;
  cta_label: string | null;
  href: string | null;
  image_path: string | null;
  tone: string;
  position: number;
  is_active: boolean;
  starts_at: string | null;
  ends_at: string | null;
};

const COLUMNS = "id, eyebrow, title, body, cta_label, href, image_path, tone, position, is_active, starts_at, ends_at";

/** Banners live right now (RLS returns only active ones inside their schedule to the public). */
export async function listLiveBanners(): Promise<Banner[]> {
  const supabase = await createClient();
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("home_banners")
    .select(COLUMNS)
    .eq("is_active", true)
    .or(`starts_at.is.null,starts_at.lte.${now}`)
    .or(`ends_at.is.null,ends_at.gt.${now}`)
    .order("position")
    .limit(8);
  if (error) return [];
  return data;
}

/** Every banner, for Administration → Appearance (RLS: appearance.manage). */
export async function listAllBanners(): Promise<Banner[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("home_banners").select(COLUMNS).order("position").order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}
