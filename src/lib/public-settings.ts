import "server-only";

import { env } from "@/lib/env";
import { DEFAULT_LIMITS, readLimit, type PublicLimits } from "@/lib/limits";
import { parseOccasionSetting, type OccasionSetting } from "@/lib/occasions";

export type PublicSettings = { limits: PublicLimits; occasion: OccasionSetting };

const KEYS = ["uploads.max_avatar_mb", "uploads.max_image_mb", "uploads.max_document_mb", "community.max_posts_per_day", "appearance.occasion"];
const TTL_MS = 60_000;
let memo: { at: number; value: PublicSettings } | null = null;

const FALLBACK: PublicSettings = { limits: DEFAULT_LIMITS, occasion: { mode: "auto", message: null } };

/**
 * Public platform settings (upload limits, posts per day, occasion). These are the same for everyone, so they
 * are read anonymously and kept in memory for a minute per Worker instance — most requests cost nothing.
 * The database enforces every limit itself; these values only drive what forms show.
 */
export async function getPublicSettings(): Promise<PublicSettings> {
  if (memo && Date.now() - memo.at < TTL_MS) return memo.value;
  try {
    const url = `${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/platform_settings?select=key,value&key=in.(${KEYS.map((k) => `"${k}"`).join(",")})`;
    const res = await fetch(url, {
      headers: { apikey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, accept: "application/json" },
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) throw new Error(String(res.status));
    const rows = (await res.json()) as { key: string; value: unknown }[];
    const get = (k: string) => rows.find((r) => r.key === k)?.value;
    const value: PublicSettings = {
      limits: {
        avatarMb: readLimit(get("uploads.max_avatar_mb"), DEFAULT_LIMITS.avatarMb),
        imageMb: readLimit(get("uploads.max_image_mb"), DEFAULT_LIMITS.imageMb),
        documentMb: readLimit(get("uploads.max_document_mb"), DEFAULT_LIMITS.documentMb),
        postsPerDay: readLimit(get("community.max_posts_per_day"), DEFAULT_LIMITS.postsPerDay, 500),
      },
      occasion: parseOccasionSetting(get("appearance.occasion")),
    };
    memo = { at: Date.now(), value };
    return value;
  } catch {
    return memo?.value ?? FALLBACK;
  }
}

/** Forget the memo after an administrator changes a setting (same instance). */
export function forgetPublicSettings() {
  memo = null;
}
