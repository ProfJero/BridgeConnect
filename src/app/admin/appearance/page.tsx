import { CalendarHeart, Images } from "lucide-react";

import { PageHeader, Section } from "@/components/shared/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { listAllBanners } from "@/features/appearance/queries";
import { BannerManager } from "@/features/appearance/components/banner-manager";
import { OccasionForm } from "@/features/appearance/components/occasion-form";
import { requireAdminPermission } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { activeOccasion, ghanaToday, upcomingOccasions } from "@/lib/occasions";
import { getPublicSettings } from "@/lib/public-settings";

export const metadata = { title: "Appearance" };

export default async function AdminAppearancePage() {
  const viewer = await requireAdminPermission("appearance.manage");
  const [banners, settings] = await Promise.all([listAllBanners(), getPublicSettings()]);
  const today = ghanaToday();
  const current = activeOccasion(settings.occasion, today);
  const upcoming = upcomingOccasions(today, 8);
  // eslint-disable-next-line react-hooks/purity -- server component: one timestamp per request
  const now = Date.now();

  return (
    <div className="space-y-6">
      <PageHeader title="Appearance" description="Choose what slides on the home page and turn on festive decorations for holidays." />

      <Section title="Home page banners">
        <BannerManager banners={banners} userId={viewer.id} now={now} />
      </Section>

      <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><CalendarHeart aria-hidden className="size-5 text-link" /> Occasions & holidays</CardTitle>
            <CardDescription>
              {current ? <>Showing now: <strong className="text-foreground">{current.name}</strong> — a decoration on the logo, a greeting on the home page and a short animation.</> : "No occasion is showing right now."}
            </CardDescription>
          </CardHeader>
          <CardContent><OccasionForm initial={settings.occasion} /></CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Images aria-hidden className="size-5 text-link" /> Holiday calendar</CardTitle>
            <CardDescription>With “Automatic”, these switch on and off by themselves (Ghana time).</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y text-sm">
              {upcoming.map(({ occasion, start, end }) => (
                <li key={`${occasion.key}-${start.toISOString()}`} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="font-medium">{occasion.name}</span>
                  <span className="text-muted-foreground">{formatDate(start)}{end.getTime() !== start.getTime() ? ` – ${formatDate(end)}` : ""}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">Eid dates follow the moon sighting; use “Show now” if the announced date differs.</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
