import { PageHeader, Section } from "@/components/shared/page-header";
import { SettingEditor } from "@/features/admin/components/admin-forms";
import { SettingsPanel } from "@/features/admin/components/settings-panel";
import { listSettings } from "@/features/admin/queries";
import { requireAdminPermission } from "@/lib/auth/session";

export const metadata = { title: "Platform settings" };

const FRIENDLY = new Set([
  "community.max_posts_per_day", "community.max_posts_per_hour", "community.max_comments_per_hour", "community.posts_require_approval",
  "uploads.max_avatar_mb", "uploads.max_image_mb", "uploads.max_document_mb",
  "applications.auto_approve", "applications.auto_approve_min_score", "applications.auto_approve_daily_limit", "applications.auto_approve_types",
  "appearance.occasion",
]);

export default async function AdminSettingsPage() {
  await requireAdminPermission("settings.manage");
  const settings = await listSettings();
  const values = Object.fromEntries(settings.map((s) => [s.key, s.value]));
  const advanced = settings.filter((s) => !FRIENDLY.has(s.key));
  return (
    <div className="space-y-6">
      <PageHeader title="Platform settings" description="Every change is saved straight away and recorded in the audit log." />
      <SettingsPanel values={values} />
      <Section title="Other settings">
        <details className="rounded-2xl border bg-card p-4">
          <summary className="cursor-pointer text-sm font-medium">Show advanced settings ({advanced.length})</summary>
          <p className="mt-2 text-xs text-muted-foreground">Values are JSON: numbers (10), true/false or quoted text (&quot;GHS&quot;). A setting&apos;s type cannot change.</p>
          <div className="mt-3 space-y-3">
            {advanced.map((s) => <SettingEditor key={s.key} settingKey={s.key} value={JSON.stringify(s.value)} description={s.description} />)}
          </div>
        </details>
      </Section>
    </div>
  );
}
