import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { cookies } from "next/headers";

import { ACCENT_COOKIE, parseAccent, parseTheme, THEME_COOKIE } from "@/components/theme/theme";
import { InstallPrompt } from "@/components/pwa/install-prompt";
import { OccasionEffects, FX_COOKIE } from "@/components/occasion/occasion-effects";
import { LimitsProvider } from "@/components/providers/limits-provider";
import { ServiceWorker } from "@/components/pwa/service-worker";
import { Toaster } from "@/components/ui/sonner";
import { env } from "@/lib/env";
import { activeOccasion, ghanaToday } from "@/lib/occasions";
import { getPublicSettings } from "@/lib/public-settings";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE } from "@/lib/seo";

import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(env.NEXT_PUBLIC_SITE_URL),
  manifest: "/manifest.webmanifest",
  title: {
    default: `${SITE_NAME} — ${SITE_TAGLINE}`,
    template: `%s · ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    "Ghana community platform",
    "Central Region",
    "Abura-Asebu-Kwamankese",
    "local businesses Ghana",
    "jobs in Ghana",
    "community events",
    "emergency alerts Ghana",
    "houses for rent Ghana",
    "rooms for rent Cape Coast",
    "okada and taxi booking Ghana",
    "dispatch rider delivery Ghana",
    "buy and sell Ghana",
    "Kwamankese",
    "BridgeConnect",
    "Digital Bridge Initiative",
  ],
  authors: [{ name: "Digital Bridge Initiative" }],
  creator: "Digital Bridge Initiative",
  publisher: "Digital Bridge Initiative",
  category: "community",
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    locale: "en_GH",
    title: `${SITE_NAME} — ${SITE_TAGLINE}`,
    description: SITE_DESCRIPTION,
  },
  twitter: { card: "summary_large_image", title: `${SITE_NAME} — ${SITE_TAGLINE}`, description: SITE_DESCRIPTION },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } },
  appleWebApp: { capable: true, title: SITE_NAME, statusBarStyle: "default" },
  formatDetection: { telephone: false },
  verification: env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION ? { google: env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION } : undefined,
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#131a2b" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const jar = await cookies();
  const theme = parseTheme(jar.get(THEME_COOKIE)?.value);
  const accent = parseAccent(jar.get(ACCENT_COOKIE)?.value);
  const settings = await getPublicSettings();
  const occasion = activeOccasion(settings.occasion, ghanaToday());
  const effectsOn = jar.get(FX_COOKIE)?.value !== "off";
  return (
    <html
      lang="en-GH"
      className={`${inter.variable} h-full${theme === "system" ? "" : ` ${theme}`}`}
      data-accent={accent}
      data-occasion={occasion?.key}
      data-occasion-decor={occasion?.decoration}
      suppressHydrationWarning
    >
      <body className="min-h-full font-sans">
        <a
          href="#main"
          className="sr-only z-[100] rounded-md bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Skip to main content
        </a>
        <LimitsProvider value={settings.limits}>{children}</LimitsProvider>
        {occasion && effectsOn ? <OccasionEffects effect={occasion.effect} occasionKey={occasion.key} /> : null}
        <Toaster />
        <InstallPrompt />
        <ServiceWorker />
      </body>
    </html>
  );
}
