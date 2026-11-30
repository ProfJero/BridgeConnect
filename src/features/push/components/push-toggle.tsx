"use client";

import { BellOff, BellRing, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Switch } from "@/components/ui/switch";
import { env } from "@/lib/env";

import { removePushSubscriptionAction, savePushSubscriptionAction } from "../actions";

type State = "loading" | "unsupported" | "blocked" | "off" | "on";

function keyBytes(base64url: string) {
  const b64 = base64url.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((base64url.length + 3) % 4);
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

/** Turn phone/computer notifications on or off for this device (Web Push). */
export function PushToggle() {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const vapid = env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!vapid || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        if (!cancelled) setState("unsupported");
        return;
      }
      if (Notification.permission === "denied") {
        if (!cancelled) setState("blocked");
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (!cancelled) setState(sub ? "on" : "off");
    })().catch(() => !cancelled && setState("unsupported"));
    return () => {
      cancelled = true;
    };
  }, [vapid]);

  async function turnOn() {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      setState(permission === "denied" ? "blocked" : "off");
      return;
    }
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(vapid!) });
    const json = sub.toJSON();
    const result = await savePushSubscriptionAction({ endpoint: json.endpoint, keys: json.keys, userAgent: navigator.userAgent.slice(0, 300) });
    if (!result.ok) {
      await sub.unsubscribe();
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "Notifications on.");
    setState("on");
  }

  async function turnOff() {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      await removePushSubscriptionAction(sub.endpoint);
      await sub.unsubscribe();
    }
    toast.success("Notifications are off for this device.");
    setState("off");
  }

  async function toggle(next: boolean) {
    setBusy(true);
    try {
      await (next ? turnOn() : turnOff());
    } catch {
      toast.error("We couldn't change notifications on this device.");
    } finally {
      setBusy(false);
    }
  }

  const description = {
    loading: "Checking this device…",
    unsupported: "This browser can't receive notifications. On iPhone, add BridgeConnect to your Home Screen first.",
    blocked: "Notifications are blocked for BridgeConnect. Allow them in your browser's site settings, then come back.",
    off: "Get a notification for messages, orders, rides and alerts — even when the app is closed.",
    on: "You'll be notified on this device. Turn off to stop.",
  }[state];

  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex min-w-0 gap-3">
        {state === "on" ? <BellRing aria-hidden className="mt-0.5 size-5 shrink-0 text-price" /> : <BellOff aria-hidden className="mt-0.5 size-5 shrink-0 text-muted-foreground" />}
        <div className="min-w-0">
          <label htmlFor="push-toggle" className="font-medium">Push notifications on this device</label>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
      </div>
      {state === "loading" || busy ? (
        <Loader2 aria-label="Working" className="size-5 shrink-0 animate-spin text-muted-foreground" />
      ) : (
        <Switch id="push-toggle" checked={state === "on"} disabled={state === "unsupported" || state === "blocked"} onCheckedChange={(v) => void toggle(v)} />
      )}
    </div>
  );
}
