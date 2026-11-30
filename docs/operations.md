# Operations runbook

How BridgeConnect runs in production and what to do when something goes wrong.

## Topology

```
Browser ──► dbibridgeconnect.pages.dev  (Cloudflare Pages "front door", cloudflare-pages/public/_worker.js)
                 │  service binding APP          KV PAGE_CACHE (stale copies of public pages)
                 ▼
            bridgeconnect Worker  (OpenNext build of the Next.js app, worker-entry.js)
                 │  fetch            │ cron "* * * * *" → push dispatcher
                 ▼                   ▼
            Supabase dcixvvjgdnldcrrpojuy (Postgres + Auth + Storage)     Web Push services (FCM, Mozilla, Apple)
```

## The front door (Pages)
`cloudflare-pages/public/_worker.js` forwards every request to the app Worker and adds resilience:

1. **Retry** — if the app Worker throws (for example "Error 1101 Worker threw exception" when it runs out of CPU
   time), GET/HEAD requests are retried once. Form posts and server actions are never retried.
2. **Stale copy** — full-page HTML for signed-out visitors is stored in KV `bridgeconnect-page-cache`
   (binding `PAGE_CACHE`) for 3 days, refreshed at most every 5 minutes per URL, and served fresh for 60 s.
   Pages with a session cookie or that set cookies are never stored. Theme cookies are part of the key.
   Response header `x-bc-copy: fresh|stale` shows when a copy was served.
3. **Fallback** — otherwise a small branded page retries automatically (header `x-bc-fallback: 1`); the service
   worker shows a saved copy of the page instead when it has one.

Pages deploys from Git; its **production branch** is set to the working branch (`claude/relaxed-ride-xydg5b`)
so the front door and the Worker come from the same code. Change it back to `main` in the Pages project
settings once work is merged.

## CPU limit (Error 1101)
The Workers **Free** plan allows about 10 ms of CPU per request. Next.js server rendering needs a median of
~10 ms and 60 ms at the 90th percentile, so some requests (especially the first one on a new Worker instance)
are cut off. The front door hides most of these, but the only complete fix is the **Workers Paid plan
($5/month)**, which allows up to 30 s of CPU per request. Check: Workers & Pages → bridgeconnect → Metrics →
"Exceeded CPU" or telemetry `$workers.outcome = exceededCpu`.

## Push notifications
- Database: `push_subscriptions` (per device, RLS), `private.push_outbox` (filled by a trigger on
  `notifications`), `private.push_dispatch` (SHA-256 of the dispatch token).
- Worker: `scheduled` handler in `worker-entry.js` runs every minute and calls `push_claim` / `push_report`
  with the token; payloads are encrypted (RFC 8291) and signed with VAPID (RFC 8292) in `src/lib/push`.
- Secrets on the `bridgeconnect` Worker: `PUSH_DISPATCH_TOKEN`, `VAPID_PRIVATE_JWK`. Public: build variable
  `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (in `.env.production`).
- Rotate the dispatch token: generate a new random token, set it as the Worker secret, and update
  `private.push_dispatch.token_sha256` with its SHA-256 (SQL editor). Rotating VAPID keys invalidates every
  device subscription; people must turn push on again.
- Failed sends are retried up to 3 times; dead subscriptions (404/410) are deleted automatically.

## Releasing
1. `npm run check`, `npm run test:db`, `npm run test:integration`, `npm run test:e2e` against a reset local stack.
2. Push to the branch. Workers Builds uploads a new **version** (not live yet); Pages deploys the front door.
3. Apply new migrations to production (in order, verified by SHA-256 against the pushed commit) and record them
   in `supabase_migrations.schema_migrations`.
4. Promote the Worker version to 100% (Workers → Deployments, or the API).
5. Check the site, sign in, and look at Workers telemetry for errors.
Rollback: promote the previous Worker version. Migrations are additive; never edit an applied one.

## Daily / weekly checks
- Workers telemetry: errors and `exceededCpu`.
- Supabase advisors (security and performance).
- Administration: verification queue, automatic approvals spot check, reports, support desk.

## Incident: site shows errors
1. Open `https://dbibridgeconnect.pages.dev/` — if the branded "Just a moment" page appears, the app Worker is
   failing. Check Workers telemetry for the reason.
2. `exceededCpu` → see "CPU limit". `Error` with a message → roll back to the previous version.
3. Supabase down → check status.supabase.com; signed-out visitors still get stale copies from KV.
