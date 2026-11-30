import { z } from "zod";

/**
 * Public runtime configuration, validated once at module load. Only
 * NEXT_PUBLIC_* values live here — this module is safe to import anywhere.
 * Data access needs no server secret: it all runs as the signed-in user under
 * RLS. The only server-side secret is the optional Cloudinary API secret, read
 * in lib/cloudinary.server.ts. See docs/environment.md.
 */
const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(20),
  NEXT_PUBLIC_SITE_URL: z.url().default("http://localhost:3000"),
  NEXT_PUBLIC_SENTRY_DSN: z.union([z.url(), z.literal("")]).optional(),
  /** Cloudinary cloud name. When set, public images are uploaded to and served from Cloudinary. */
  NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME: z
    .string()
    .regex(/^[a-z0-9_-]+$/i)
    .optional(),
  /** Google Search Console HTML-tag verification token (the `content` value only). */
  NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION: z.string().optional(),
  /** VAPID public key (base64url, 65 bytes) for web push. Push is hidden when unset. */
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: z.string().regex(/^[A-Za-z0-9_-]{80,100}$/).optional(),
});

export const env = publicEnvSchema.parse({
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
  NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME: process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME || undefined,
  NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || undefined,
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || undefined,
});
