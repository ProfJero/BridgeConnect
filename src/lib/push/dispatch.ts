/**
 * Scheduled push dispatcher (runs from the Worker's cron trigger, not inside Next.js).
 * Claims queued notifications from Supabase with the dispatch token, sends them, and reports back.
 * Only the token-guarded RPCs push_claim / push_report are used — no service-role key.
 */
import { loadVapid, sendPush } from "./web-push";

export type PushEnv = {
  PUSH_DISPATCH_TOKEN?: string;
  VAPID_PRIVATE_JWK?: string;
  PUSH_SUPABASE_URL?: string;
  PUSH_SUPABASE_KEY?: string;
  PUSH_CONTACT?: string;
};

type Job = { outbox_id: string; endpoint: string; p256dh: string; auth: string; title: string; body: string | null; link: string; tag: string };

async function rpc<T>(env: PushEnv, name: string, args: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${env.PUSH_SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: env.PUSH_SUPABASE_KEY!, "content-type": "application/json" },
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`${name} failed: ${res.status}`);
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

export async function dispatchPush(env: PushEnv, batch = 25): Promise<{ sent: number; failed: number; gone: number } | null> {
  if (!env.PUSH_DISPATCH_TOKEN || !env.VAPID_PRIVATE_JWK || !env.PUSH_SUPABASE_URL || !env.PUSH_SUPABASE_KEY) return null;
  const jobs = await rpc<Job[]>(env, "push_claim", { p_token: env.PUSH_DISPATCH_TOKEN, p_limit: batch });
  if (!jobs?.length) return { sent: 0, failed: 0, gone: 0 };
  const vapid = await loadVapid(env.VAPID_PRIVATE_JWK, env.PUSH_CONTACT || "mailto:support@digitalbridge.example");

  const delivered = new Set<string>();
  const okEndpoints: string[] = [];
  const gone: string[] = [];
  let failed = 0;
  await Promise.all(
    jobs.map(async (job) => {
      try {
        const result = await sendPush(
          { endpoint: job.endpoint, p256dh: job.p256dh, auth: job.auth },
          { title: job.title, body: job.body ?? "", url: job.link, tag: job.tag },
          vapid,
        );
        if (result.ok) {
          delivered.add(job.outbox_id);
          okEndpoints.push(job.endpoint);
        } else if (result.gone) {
          gone.push(job.endpoint);
          delivered.add(job.outbox_id);
        } else failed++;
      } catch {
        failed++;
      }
    }),
  );
  await rpc(env, "push_report", { p_token: env.PUSH_DISPATCH_TOKEN, p_delivered: [...delivered], p_gone: gone, p_ok: okEndpoints });
  return { sent: okEndpoints.length, failed, gone: gone.length };
}
