/**
 * Upload and posting limits that administrators set in Administration → Platform settings.
 * The database and Storage enforce them too (the 10 MB hard cap cannot be raised from the app).
 */
export type PublicLimits = {
  avatarMb: number;
  imageMb: number;
  documentMb: number;
  postsPerDay: number;
};

export const DEFAULT_LIMITS: PublicLimits = { avatarMb: 2, imageMb: 5, documentMb: 10, postsPerDay: 20 };
export const HARD_CAP_MB = 10;

export const mb = (value: number) => Math.round(value * 1024 * 1024);

export function readLimit(value: unknown, fallback: number, max = HARD_CAP_MB): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(n, max);
}

export function formatMb(value: number): string {
  return value >= 1 ? `${Number.isInteger(value) ? value : value.toFixed(1)} MB` : `${Math.round(value * 1024)} KB`;
}
