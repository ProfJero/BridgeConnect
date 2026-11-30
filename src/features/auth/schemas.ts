import { z } from "zod";

/** Passwords that are guessed first. Kept short: the rule is simply "8 or more characters, not one of these". */
const COMMON_PASSWORDS = new Set([
  "12345678", "123456789", "1234567890", "87654321", "11111111", "00000000", "password", "password1",
  "qwertyui", "qwerty123", "abcd1234", "iloveyou", "letmein1", "welcome1", "bridgeconnect", "ghana123",
  "ghana1234", "11223344", "12341234", "asdfghjk",
]);

/**
 * Simple on purpose: many BridgeConnect users are new to smartphones. Length is what matters most for
 * strength (NIST SP 800-63B), so there are no upper/lower/number rules — only a minimum length and a short
 * block-list of the most common passwords.
 */
export const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters.")
  .max(72, "Use 72 characters or fewer.")
  .refine((v) => !COMMON_PASSWORDS.has(v.toLowerCase()), "This password is too easy to guess. Try a short phrase.")
  .refine((v) => !/^(.)\1+$/.test(v), "Don't repeat the same character.");

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Enter a valid email address.").max(254));

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password.").max(72),
  next: z.string().max(512).optional(),
});

export const signUpSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, "Enter your name (at least 2 characters).")
    .max(80, "Use 80 characters or fewer."),
  email: emailSchema,
  password: passwordSchema,
  homeCommunityId: z.union([z.uuid("Choose a community."), z.literal("")]).optional(),
  acceptTerms: z.literal(true, { error: "You must accept the community guidelines." }),
});

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z
  .object({ password: passwordSchema, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export type SignInInput = z.input<typeof signInSchema>;
export type SignUpInput = z.input<typeof signUpSchema>;
