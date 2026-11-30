// Pages "advanced mode" entry: the public front door for BridgeConnect.
//
// Every request is forwarded inside Cloudflare's network to the `bridgeconnect` Worker through the APP service
// binding. The request keeps its dbibridgeconnect.pages.dev URL, so redirects, cookies and canonical URLs stay on
// Pages. On top of plain forwarding this file adds resilience:
//
//  1. Retry: if the app Worker throws (for example it ran out of CPU time on a cold start), safe requests
//     (GET/HEAD) are retried once. Form posts and server actions are never retried.
//  2. Stale copy: public pages for signed-out visitors are copied into KV (PAGE_CACHE). If the app is briefly
//     unavailable, the last good copy is served instead of an error. Pages for signed-in users are personal and
//     are never stored. A copy is only stored when the response sets no cookies.
//  3. Friendly fallback: if nothing else works, a small branded page retries automatically instead of showing
//     Cloudflare's "Error 1101".

const FRESH_MS = 60_000; // serve the KV copy without asking the app for this long
const REWRITE_MS = 5 * 60_000; // refresh a stored copy at most this often (KV free tier: 1,000 writes/day)
const KEEP_SECONDS = 3 * 24 * 3600; // keep stale copies for outages
const MAX_BYTES = 1_500_000;
const PREF_COOKIES = ["bc-theme", "bc-accent", "bc-rail"];
const NO_STORE_PREFIXES = ["/api/", "/auth/", "/sign-", "/forgot-password", "/reset-password", "/_next/", "/go/"];

function cookieMap(request) {
  const out = {};
  for (const part of (request.headers.get("cookie") || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

function hasSession(cookies) {
  return Object.keys(cookies).some((name) => name.startsWith("sb-") && name.includes("-auth-token"));
}

/** Only full-page HTML navigations of signed-out visitors are shared. */
function cacheKeyFor(request, cookies) {
  if (request.method !== "GET") return null;
  if (hasSession(cookies)) return null;
  if (request.headers.get("rsc") || request.headers.get("next-action") || request.headers.get("next-router-prefetch")) return null;
  if (!(request.headers.get("accept") || "").includes("text/html")) return null;
  const url = new URL(request.url);
  if (NO_STORE_PREFIXES.some((p) => url.pathname.startsWith(p))) return null;
  if (url.search.length > 200) return null;
  const prefs = PREF_COOKIES.map((name) => `${name}=${cookies[name] || ""}`).join("&");
  return `page:v1:${url.pathname}${url.search}|${prefs}`;
}

function fallbackPage() {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>BridgeConnect</title><meta name="robots" content="noindex"><meta name="theme-color" content="#0b55b8">
<style>
:root{color-scheme:light dark;--bg:#f4f7fb;--card:#fff;--fg:#0f1f3d;--muted:#55627a;--brand:#0b55b8;--green:#1f9d55}
@media (prefers-color-scheme:dark){:root{--bg:#0b1220;--card:#121b2e;--fg:#e8eefb;--muted:#a3b1cc;--brand:#6ea8ff;--green:#4ade80}}
*{box-sizing:border-box}body{margin:0;min-height:100dvh;display:grid;place-items:center;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;padding:16px}
main{max-width:380px;width:100%;background:var(--card);border-radius:24px;padding:28px 24px;text-align:center;box-shadow:0 10px 30px -12px rgb(0 0 0/.25)}
img{width:72px;height:72px;border-radius:18px}h1{font-size:1.25rem;margin:16px 0 6px;color:var(--brand)}p{margin:0 0 18px;color:var(--muted)}
.bar{height:6px;border-radius:99px;background:color-mix(in srgb,var(--brand) 15%,transparent);overflow:hidden;margin-bottom:18px}
.bar span{display:block;height:100%;width:40%;border-radius:99px;background:var(--green);animation:s 1.2s ease-in-out infinite}
@keyframes s{0%{transform:translateX(-100%)}100%{transform:translateX(250%)}}
@media (prefers-reduced-motion:reduce){.bar span{animation:none;width:100%}}
button{width:100%;border:0;border-radius:999px;padding:14px;font:600 1rem system-ui,sans-serif;background:var(--brand);color:#fff;cursor:pointer}
</style></head><body><main>
<img src="/icons/icon-192.png" alt="BridgeConnect">
<h1>Just a moment…</h1>
<p id="msg">BridgeConnect is busy. We'll try again for you automatically.</p>
<div class="bar" aria-hidden="true"><span></span></div>
<button type="button" onclick="location.reload()">Try again now</button>
</main><script>
(function(){var k="bc-retry",n=+(sessionStorage.getItem(k)||0);if(n<4){sessionStorage.setItem(k,n+1);setTimeout(function(){location.reload()},1500*Math.pow(2,n));}
else{sessionStorage.removeItem(k);document.getElementById("msg").textContent="Still busy. Check your connection, then tap Try again.";}})();
</script></body></html>`;
  return new Response(html, {
    status: 503,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "retry-after": "5",
      "x-bc-fallback": "1",
    },
  });
}

async function callApp(env, request, retries) {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await env.APP.fetch(attempt === 0 ? request : request.clone());
      // Cloudflare reports a crashed Worker as 5xx with an HTML error page; treat it like a throw.
      if (response.status >= 520 && response.status <= 530 && attempt < retries) continue;
      return response;
    } catch (error) {
      if (attempt >= retries) throw error;
    }
  }
}

async function readStored(env, key) {
  if (!env.PAGE_CACHE || !key) return null;
  try {
    const { value, metadata } = await env.PAGE_CACHE.getWithMetadata(key, { type: "text" });
    if (value == null || !metadata) return null;
    return { body: value, savedAt: metadata.savedAt || 0, status: metadata.status || 200, type: metadata.type };
  } catch {
    return null;
  }
}

function fromStored(stored, label) {
  return new Response(stored.body, {
    status: stored.status,
    headers: {
      "content-type": stored.type || "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-bc-copy": label,
    },
  });
}

const forwarder = {
  async fetch(request, env, ctx) {
    if (!env.APP) {
      return new Response("BridgeConnect is being configured. (Service binding APP → bridgeconnect is missing.)", {
        status: 503,
        headers: { "content-type": "text/plain; charset=utf-8", "retry-after": "60" },
      });
    }

    const cookies = cookieMap(request);
    const key = cacheKeyFor(request, cookies);
    const stored = key ? await readStored(env, key) : null;
    if (stored && Date.now() - stored.savedAt < FRESH_MS) return fromStored(stored, "fresh");

    const safe = request.method === "GET" || request.method === "HEAD";
    let response;
    try {
      response = await callApp(env, request, safe ? 1 : 0);
    } catch {
      if (stored) return fromStored(stored, "stale");
      return safe ? fallbackPage() : new Response("BridgeConnect is busy. Please try again.", { status: 503, headers: { "retry-after": "5" } });
    }

    if (response.status >= 500 && stored) return fromStored(stored, "stale");

    const type = response.headers.get("content-type") || "";
    const storable =
      key &&
      response.status === 200 &&
      type.includes("text/html") &&
      !response.headers.has("set-cookie") &&
      (!stored || Date.now() - stored.savedAt > REWRITE_MS);
    if (storable) {
      const [forClient, forStore] = response.body ? response.body.tee() : [null, null];
      const out = new Response(forClient, response);
      ctx.waitUntil(
        (async () => {
          const body = await new Response(forStore).text();
          if (body.length > MAX_BYTES) return;
          await env.PAGE_CACHE.put(key, body, { expirationTtl: KEEP_SECONDS, metadata: { savedAt: Date.now(), status: 200, type } });
        })().catch(() => {}),
      );
      return out;
    }
    return response;
  },
};

export default forwarder;
