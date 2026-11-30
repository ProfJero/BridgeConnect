"use client";

import { FileUp, MessageSquareText, ShieldCheck } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ENTITY_TYPE_LABEL } from "@/features/directory/constants";
import { useServerAction } from "@/hooks/use-server-action";

import { updateSettingAction } from "../actions";

type Values = Record<string, unknown>;

function NumberSetting({ k, label, hint, unit, min, max, step = 1, values }: {
  k: string; label: string; hint: string; unit?: string; min: number; max: number; step?: number; values: Values;
}) {
  const initial = String(values[k] ?? "");
  const [draft, setDraft] = useState(initial);
  const { pending, run } = useServerAction();
  const n = Number(draft);
  const valid = draft !== "" && Number.isFinite(n) && n >= min && n <= max;
  const id = `s-${k}`;
  return (
    <div className="grid gap-2 border-b py-3 last:border-0 sm:grid-cols-[1fr_auto] sm:items-center">
      <div className="min-w-0">
        <Label htmlFor={id}>{label}</Label>
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">{hint} ({min}–{max}{unit ? ` ${unit}` : ""})</p>
      </div>
      <div className="flex items-center gap-2">
        <div className="relative w-32">
          <Input id={id} type="number" inputMode="decimal" min={min} max={max} step={step} value={draft} aria-describedby={`${id}-hint`} aria-invalid={!valid || undefined}
            onChange={(e) => setDraft(e.target.value)} className={unit ? "pr-12" : undefined} />
          {unit ? <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">{unit}</span> : null}
        </div>
        <Button size="sm" disabled={pending || !valid || draft === initial} onClick={() => run(() => updateSettingAction({ key: k, value: JSON.stringify(n) }))}>Save</Button>
      </div>
    </div>
  );
}

function ToggleSetting({ k, label, hint, values }: { k: string; label: string; hint: string; values: Values }) {
  const { pending, run } = useServerAction();
  const id = `s-${k}`;
  return (
    <div className="flex items-start justify-between gap-4 border-b py-3 last:border-0">
      <div className="min-w-0">
        <Label htmlFor={id}>{label}</Label>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
      <Switch id={id} disabled={pending} defaultChecked={values[k] === true} onCheckedChange={(v) => run(() => updateSettingAction({ key: k, value: JSON.stringify(v) }))} />
    </div>
  );
}

function TypesSetting({ values }: { values: Values }) {
  const initial = Array.isArray(values["applications.auto_approve_types"]) ? (values["applications.auto_approve_types"] as string[]) : [];
  const [types, setTypes] = useState<string[]>(initial);
  const { pending, run } = useServerAction();
  const changed = [...types].sort().join() !== [...initial].sort().join();
  return (
    <fieldset className="space-y-2 py-3">
      <legend className="text-sm font-medium">Types that can be approved automatically</legend>
      <p className="text-xs text-muted-foreground">Schools, clinics and government agencies are safest kept for a person to check.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {Object.entries(ENTITY_TYPE_LABEL).map(([key, label]) => (
          <label key={key} className="flex items-center gap-2 rounded-lg border p-2 text-sm">
            <Checkbox checked={types.includes(key)} onCheckedChange={(v) => setTypes((t) => (v === true ? [...t, key] : t.filter((x) => x !== key)))} />
            {label}
          </label>
        ))}
      </div>
      <Button size="sm" disabled={pending || !changed} onClick={() => run(() => updateSettingAction({ key: "applications.auto_approve_types", value: JSON.stringify(types) }))}>Save types</Button>
    </fieldset>
  );
}

/** Friendly controls for the settings administrators change most. */
export function SettingsPanel({ values }: { values: Values }) {
  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><MessageSquareText aria-hidden className="size-5 text-link" /> Posting limits</CardTitle>
          <CardDescription>Stops spam while letting people take part. Limits apply per person and per organisation.</CardDescription>
        </CardHeader>
        <CardContent>
          <NumberSetting k="community.max_posts_per_day" label="Posts per day" hint="Community posts one account can publish in 24 hours" min={1} max={500} values={values} />
          <NumberSetting k="community.max_posts_per_hour" label="Posts per hour" hint="Short-term burst limit" min={1} max={200} values={values} />
          <NumberSetting k="community.max_comments_per_hour" label="Comments per hour" hint="Comments one account can write per hour" min={1} max={500} values={values} />
          <ToggleSetting k="community.posts_require_approval" label="Approve posts before they appear" hint="Residents' posts wait for a moderator." values={values} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><FileUp aria-hidden className="size-5 text-link" /> Upload size limits</CardTitle>
          <CardDescription>Smaller files load faster on mobile data. The system maximum is 10 MB.</CardDescription>
        </CardHeader>
        <CardContent>
          <NumberSetting k="uploads.max_avatar_mb" label="Profile photos & logos" hint="Largest profile picture or logo" unit="MB" min={0.5} max={10} step={0.5} values={values} />
          <NumberSetting k="uploads.max_image_mb" label="Post & listing photos" hint="Largest photo on posts, products, rentals and banners" unit="MB" min={0.5} max={10} step={0.5} values={values} />
          <NumberSetting k="uploads.max_document_mb" label="Verification documents" hint="Largest PDF or photo of a certificate" unit="MB" min={1} max={10} step={0.5} values={values} />
        </CardContent>
      </Card>
      <Card className="xl:col-span-2">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><ShieldCheck aria-hidden className="size-5 text-link" /> Automatic approval</CardTitle>
          <CardDescription>
            Each new business or organisation gets a score out of 100: confirmed email, a clear description, contact details,
            address, map pin, home community and a clean history. If it scores enough, is of an allowed type, has no
            similar name nearby and uses no reserved words (ministry, police, assembly…), it is approved at once. Everything
            else waits in the Verification queue with the reasons. Automatic approvals are labelled so staff can spot-check them.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-x-8 lg:grid-cols-2">
          <div>
            <ToggleSetting k="applications.auto_approve" label="Approve low-risk applications automatically" hint="Turn off to review every application by hand." values={values} />
            <NumberSetting k="applications.auto_approve_min_score" label="Score needed" hint="Higher is stricter" min={0} max={100} values={values} />
            <NumberSetting k="applications.auto_approve_daily_limit" label="Automatic approvals per person per day" hint="Stops one account creating many listings" min={1} max={20} values={values} />
          </div>
          <TypesSetting values={values} />
        </CardContent>
      </Card>
    </div>
  );
}
