import { z } from "zod";

import { OCCASION_KEYS } from "@/lib/occasions";

export const BANNER_TONES = ["brand", "green", "sunset", "royal", "ocean", "festive"] as const;
export type BannerTone = (typeof BANNER_TONES)[number];
export const BANNER_TONE_LABEL: Record<BannerTone, string> = {
  brand: "Theme colour",
  green: "Green",
  sunset: "Sunset (orange)",
  royal: "Royal (purple)",
  ocean: "Ocean (blue-green)",
  festive: "Occasion colours",
};

const optional = (max: number) => z.string().trim().max(max).optional().or(z.literal(""));
const optionalDateTime = z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Choose a date and time.")]).optional();

export const bannerSchema = z
  .object({
    id: z.uuid().optional(),
    eyebrow: optional(40),
    title: z.string().trim().min(3, "Add a short title (3+ characters).").max(80),
    body: optional(160),
    ctaLabel: optional(30),
    href: z
      .string()
      .trim()
      .max(500)
      .refine((v) => v === "" || /^\/[A-Za-z0-9/_\-?=&.%]*$/.test(v) || /^https:\/\/[A-Za-z0-9.-]+(\/\S*)?$/.test(v), "Use a page path like /marketplace or an https:// link.")
      .optional(),
    imagePath: z.string().regex(/^(users|entities)\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$/).nullable().optional(),
    tone: z.enum(BANNER_TONES),
    position: z.coerce.number().int().min(0).max(999),
    isActive: z.boolean(),
    startsAt: optionalDateTime,
    endsAt: optionalDateTime,
  })
  .refine((v) => !v.startsAt || !v.endsAt || v.endsAt > v.startsAt, { path: ["endsAt"], message: "The end must be after the start." });

export const occasionSchema = z.object({
  mode: z.enum(["auto", "off", ...OCCASION_KEYS]),
  message: z.string().trim().max(120).optional().or(z.literal("")),
});
