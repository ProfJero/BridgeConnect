"use client";

import { Eye, EyeOff, Pencil, Plus, Trash2 } from "lucide-react";
import Image from "next/image";
import { useState } from "react";

import { controlProps, Field, FormError } from "@/components/forms/field";
import { StatusBadge } from "@/components/shared/status-badge";
import { ImageUpload, type UploadedImage } from "@/components/widgets/image-upload";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Switch } from "@/components/ui/switch";
import { useActionForm } from "@/hooks/use-action-form";
import { useServerAction } from "@/hooks/use-server-action";
import { formatDateTime } from "@/lib/format";
import { publicMediaUrl } from "@/lib/storage";

import { deleteBannerAction, saveBannerAction } from "../actions";
import type { Banner } from "../queries";
import { BANNER_TONE_LABEL, BANNER_TONES, bannerSchema, type BannerTone } from "../schemas";

const toLocal = (iso: string | null) => (iso ? iso.slice(0, 16) : "");

function bannerState(b: Banner, now: number) {
  if (!b.is_active) return { status: "inactive", label: "Hidden" };
  if (b.starts_at && Date.parse(b.starts_at) > now) return { status: "scheduled", label: "Scheduled" };
  if (b.ends_at && Date.parse(b.ends_at) <= now) return { status: "expired", label: "Ended" };
  return { status: "active", label: "Live" };
}

function BannerForm({ userId, banner, onDone }: { userId: string; banner: Banner | null; onDone: () => void }) {
  const [image, setImage] = useState<UploadedImage[]>([]);
  const currentImage = image[0]?.path ?? banner?.image_path ?? null;
  const { form, onSubmit, pending, formError, errorFor } = useActionForm(bannerSchema, saveBannerAction, {
    defaultValues: {
      id: banner?.id,
      eyebrow: banner?.eyebrow ?? "",
      title: banner?.title ?? "",
      body: banner?.body ?? "",
      ctaLabel: banner?.cta_label ?? "",
      href: banner?.href ?? "",
      imagePath: banner?.image_path ?? null,
      tone: (banner?.tone as BannerTone) ?? "brand",
      position: banner?.position ?? 0,
      isActive: banner?.is_active ?? true,
      startsAt: toLocal(banner?.starts_at ?? null),
      endsAt: toLocal(banner?.ends_at ?? null),
    },
    onSuccess: onDone,
  });
  const reg = (name: Parameters<typeof form.register>[0], hint = false) => ({ ...controlProps(name, errorFor(name), hint), ...form.register(name) });
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <FormError message={formError} />
      <Field id="title" label="Title" required error={errorFor("title")}><Input maxLength={80} {...reg("title")} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="eyebrow" label="Small label" hint="e.g. New, Rides & delivery" error={errorFor("eyebrow")}><Input maxLength={40} {...reg("eyebrow", true)} /></Field>
        <Field id="tone" label="Colour" error={errorFor("tone")}>
          <NativeSelect {...reg("tone")}>{BANNER_TONES.map((t) => <option key={t} value={t}>{BANNER_TONE_LABEL[t]}</option>)}</NativeSelect>
        </Field>
      </div>
      <Field id="body" label="Short text" error={errorFor("body")}><Input maxLength={160} {...reg("body")} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="ctaLabel" label="Button text" hint="e.g. Shop now" error={errorFor("ctaLabel")}><Input maxLength={30} {...reg("ctaLabel", true)} /></Field>
        <Field id="href" label="Opens" hint="A page like /marketplace or an https:// link" error={errorFor("href")}><Input {...reg("href", true)} /></Field>
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium">Background photo (optional)</p>
        {currentImage ? (
          <div className="relative h-24 overflow-hidden rounded-xl bg-muted">
            <Image src={publicMediaUrl(currentImage, 800)!} alt="" fill sizes="600px" className="object-cover" />
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <ImageUpload ownerFolder={`users/${userId}`} max={1} value={image} label={currentImage ? "Change photo" : "Add photo"}
            onChange={(i) => { setImage(i); form.setValue("imagePath", i[0]?.path ?? banner?.image_path ?? null); }} />
          {currentImage ? <Button type="button" variant="ghost" size="sm" onClick={() => { setImage([]); form.setValue("imagePath", null); }}>Remove photo</Button> : null}
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field id="startsAt" label="Show from" hint="Leave empty to start now (GMT)" error={errorFor("startsAt")}><Input type="datetime-local" {...reg("startsAt", true)} /></Field>
        <Field id="endsAt" label="Show until" hint="Leave empty to keep it" error={errorFor("endsAt")}><Input type="datetime-local" {...reg("endsAt", true)} /></Field>
        <Field id="position" label="Order" hint="Lower shows first" error={errorFor("position")}><Input type="number" min={0} max={999} inputMode="numeric" {...reg("position", true)} /></Field>
      </div>
      <label className="flex items-center gap-3 text-sm font-medium">
        <Switch defaultChecked={banner?.is_active ?? true} onCheckedChange={(v) => form.setValue("isActive", v)} /> Show this banner
      </label>
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : banner ? "Save banner" : "Add banner"}</Button>
    </form>
  );
}

export function BannerManager({ banners, userId, now }: { banners: Banner[]; userId: string; now: number }) {
  const [editing, setEditing] = useState<Banner | "new" | null>(null);
  const { pending, run } = useServerAction();
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {banners.length ? "Live banners slide on the home page in this order." : "No banners yet — the home page shows the built-in slides."}
        </p>
        <Button onClick={() => setEditing("new")}><Plus aria-hidden /> Add banner</Button>
      </div>
      {banners.length ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {banners.map((b) => {
            const state = bannerState(b, now);
            return (
              <li key={b.id} className="flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-card">
                <div className="relative h-24 bg-gradient-to-br from-hero-1 via-hero-2 to-hero-3 p-3 text-white">
                  {b.image_path ? <Image src={publicMediaUrl(b.image_path, 600)!} alt="" fill sizes="400px" className="object-cover opacity-60" /> : null}
                  <p className="relative line-clamp-2 font-bold break-words">{b.title}</p>
                  {b.body ? <p className="relative line-clamp-1 text-xs opacity-90">{b.body}</p> : null}
                </div>
                <div className="flex flex-1 flex-wrap items-center gap-2 p-3 text-xs text-muted-foreground">
                  <StatusBadge status={state.status} label={state.label} />
                  <span>#{b.position}</span>
                  {b.starts_at ? <span>from {formatDateTime(b.starts_at)}</span> : null}
                  {b.ends_at ? <span>until {formatDateTime(b.ends_at)}</span> : null}
                  <span className="ml-auto flex gap-1">
                    <Button size="icon" variant="ghost" aria-label={`Edit ${b.title}`} onClick={() => setEditing(b)}><Pencil aria-hidden /></Button>
                    <Button size="icon" variant="ghost" disabled={pending} aria-label={b.is_active ? `Hide ${b.title}` : `Show ${b.title}`}
                      onClick={() => run(() => saveBannerAction({ id: b.id, eyebrow: b.eyebrow ?? "", title: b.title, body: b.body ?? "", ctaLabel: b.cta_label ?? "", href: b.href ?? "", imagePath: b.image_path, tone: b.tone, position: b.position, isActive: !b.is_active, startsAt: toLocal(b.starts_at), endsAt: toLocal(b.ends_at) }))}>
                      {b.is_active ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
                    </Button>
                    <Button size="icon" variant="ghost" disabled={pending} aria-label={`Delete ${b.title}`}
                      onClick={() => { if (window.confirm(`Delete the banner “${b.title}”?`)) run(() => deleteBannerAction(b.id)); }}>
                      <Trash2 aria-hidden className="text-destructive" />
                    </Button>
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing === "new" ? "Add a home banner" : "Edit banner"}</DialogTitle>
            <DialogDescription>Banners slide at the top of the home page for everyone.</DialogDescription>
          </DialogHeader>
          {editing !== null ? <BannerForm userId={userId} banner={editing === "new" ? null : editing} onDone={() => setEditing(null)} /> : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
