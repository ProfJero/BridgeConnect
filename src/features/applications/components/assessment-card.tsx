"use client";

import { CheckCircle2, Circle, Loader2, RefreshCw, ShieldAlert } from "lucide-react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useServerAction } from "@/hooks/use-server-action";

import { recheckApplicationAction } from "../actions";

type Check = { key: string; ok: boolean; points: number; max: number; tip: string | null };
type Assessment = { score: number; min_score: number; checks: Check[]; blockers: { key: string; message: string }[] };

const CHECK_LABEL: Record<string, string> = {
  email: "Email confirmed",
  description: "Clear description",
  phone: "Phone number",
  reach: "Another way to reach you",
  address: "Address or landmark",
  location: "Map location",
  profile: "Home community set",
  history: "Good history",
};

/** Shows the automatic check: the score, what counted, and how to improve. */
export function AssessmentCard({ applicationId, assessment, canRecheck }: { applicationId: string; assessment: Assessment; canRecheck: boolean }) {
  const router = useRouter();
  const { pending, run } = useServerAction();
  const pct = Math.max(0, Math.min(100, assessment.score));
  const blockers = assessment.blockers.filter((b) => b.key !== "score");
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><ShieldAlert aria-hidden className="size-5 text-warning" /> Waiting for a quick check</CardTitle>
        <CardDescription>
          {blockers.length
            ? blockers.map((b) => b.message).join(" ")
            : `Your application scored ${assessment.score} out of ${assessment.min_score} needed for instant approval. Complete the items below, then tap “Check again”.`}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <div className="mb-1 flex justify-between text-xs font-medium"><span>Score</span><span>{assessment.score} / 100</span></div>
          <div className="relative h-3 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Application score">
            <div className="h-full rounded-full bg-gradient-to-r from-hero-2 to-brand-green transition-[width] duration-700" style={{ width: `${pct}%` }} />
            <span aria-hidden className="absolute inset-y-0 w-0.5 bg-foreground/60" style={{ left: `${assessment.min_score}%` }} />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">The line marks the score needed for instant approval.</p>
        </div>
        <ul className="grid gap-2 sm:grid-cols-2">
          {assessment.checks.map((c) => (
            <li key={c.key} className="flex min-w-0 items-start gap-2 rounded-xl border p-2.5 text-sm">
              {c.ok ? <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0 text-price" /> : <Circle aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
              <span className="min-w-0">
                <span className="font-medium">{CHECK_LABEL[c.key] ?? c.key}</span>
                <span className="sr-only">{c.ok ? " — done" : " — to do"}</span>
                {!c.ok && c.tip ? <span className="block text-xs text-muted-foreground">{c.tip}</span> : null}
              </span>
              <span className="ml-auto shrink-0 text-xs text-muted-foreground">{c.points}/{c.max}</span>
            </li>
          ))}
        </ul>
        {canRecheck ? (
          <Button
            disabled={pending}
            onClick={() => run(() => recheckApplicationAction(applicationId), { onSuccess: (d) => d?.entityId && router.push(`/workspace/${d.entityId}`) })}
          >
            {pending ? <Loader2 aria-hidden className="animate-spin" /> : <RefreshCw aria-hidden />} Check again
          </Button>
        ) : null}
        <p className="text-xs text-muted-foreground">If it still can&apos;t be approved automatically, our team reviews it — usually within two working days.</p>
      </CardContent>
    </Card>
  );
}
