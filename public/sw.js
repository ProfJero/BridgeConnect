/* BridgeConnect service worker (v4): offline pages, cached assets, push notifications.
 *
 * Offline: pages people open are kept on THEIR device (max 40) so they can read them again without data.
 * Navigations always try the network first; the saved copy is only used offline or when the server is busy.
 * Back-office, account, messages and sign-in pages are never saved, and all saved pages are deleted when the
 * person signs out (the page tells the worker via postMessage).
 * Push: shows notifications sent by the Worker's scheduled dispatcher and opens the right page on tap.
 */
const VERSION = "v4";
const STATIC_CACHE = `bc-static-${VERSION}`;
const MEDIA_CACHE = `bc-media-${VERSION}`;
const PAGE_CACHE = `bc-pages-${VERSION}`;
const INDEX_URL = "/__bc-saved-pages.json";
const OFFLINE_URL = "/offline";
const PRECACHE = [OFFLINE_URL, "/icon.png", "/brand/emblem.webp", "/icons/icon-192.png", "/icons/icon-512.png", "/manifest.webmanifest"];
const MEDIA_LIMIT = 80;
const PAGE_LIMIT = 40;
const NETWORK_TIMEOUT_MS = 8000;
const NEVER_SAVE = ["/admin", "/auth", "/sign-in", "/sign-up", "/sign-out", "/forgot-password", "/reset-password", "/account", "/messages", "/support", "/workspace", "/rider", "/settings", "/api", "/go/", "/cart", "/offline"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([STATIC_CACHE, MEDIA_CACHE, PAGE_CACHE]);
      for (const key of await caches.keys()) {
        if (key.startsWith("bc-") && !keep.has(key)) await caches.delete(key);
      }
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
      await self.clients.claim();
    })(),
  );
});

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = (await cache.keys()).filter((r) => !r.url.endsWith(INDEX_URL));
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) (await caches.open(STATIC_CACHE)).put(request, response.clone());
  return response;
}

async function staleWhileRevalidate(event) {
  const cache = await caches.open(MEDIA_CACHE);
  const cached = await cache.match(event.request);
  const network = fetch(event.request)
    .then((response) => {
      if (response.ok || response.type === "opaque") {
        cache.put(event.request, response.clone()).then(() => trim(MEDIA_CACHE, MEDIA_LIMIT));
      }
      return response;
    })
    .catch(() => cached);
  if (cached) {
    event.waitUntil(network);
    return cached;
  }
  return network;
}

function shouldSave(url, response) {
  if (NEVER_SAVE.some((p) => url.pathname === p || url.pathname.startsWith(p.endsWith("/") ? p : `${p}/`) || url.pathname === p.replace(/\/$/, ""))) return false;
  if (url.search.length > 120) return false;
  return response.ok && (response.headers.get("content-type") || "").includes("text/html") && !response.headers.has("x-bc-fallback");
}

async function readIndex(cache) {
  try {
    const res = await cache.match(INDEX_URL);
    return res ? await res.json() : {};
  } catch {
    return {};
  }
}

async function savePage(url, response) {
  const cache = await caches.open(PAGE_CACHE);
  const key = url.pathname + url.search;
  const text = await response.clone().text();
  const title = (text.match(/<title>([^<]{1,140})<\/title>/) || [])[1] || key;
  await cache.put(key, new Response(text, { headers: { "content-type": "text/html; charset=utf-8", "x-bc-saved": String(Date.now()) } }));
  const index = await readIndex(cache);
  index[key] = { title: title.replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"'), savedAt: Date.now() };
  const entries = Object.entries(index).sort((a, b) => b[1].savedAt - a[1].savedAt).slice(0, PAGE_LIMIT);
  await cache.put(INDEX_URL, new Response(JSON.stringify(Object.fromEntries(entries)), { headers: { "content-type": "application/json" } }));
  await trim(PAGE_CACHE, PAGE_LIMIT);
}

async function savedPage(url) {
  const cache = await caches.open(PAGE_CACHE);
  return cache.match(url.pathname + url.search);
}

function withTimeout(promise, ms) {
  return Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms))]);
}

async function handleNavigation(event, url) {
  try {
    const preloaded = await event.preloadResponse;
    const response = preloaded || (await withTimeout(fetch(event.request), NETWORK_TIMEOUT_MS));
    if (response.status >= 500) {
      const saved = await savedPage(url);
      if (saved) return saved;
      return response;
    }
    if (shouldSave(url, response)) event.waitUntil(savePage(url, response.clone()).catch(() => {}));
    return response;
  } catch {
    const saved = await savedPage(url);
    if (saved) return saved;
    return (await caches.match(OFFLINE_URL)) || Response.error();
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (url.origin === self.location.origin) {
    if (url.pathname === INDEX_URL) {
      event.respondWith(caches.open(PAGE_CACHE).then((c) => c.match(INDEX_URL)).then((r) => r || new Response("{}", { headers: { "content-type": "application/json" } })));
      return;
    }
    if (request.mode === "navigate") {
      event.respondWith(handleNavigation(event, url));
      return;
    }
    if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || url.pathname.startsWith("/brand/")) {
      event.respondWith(cacheFirst(request));
    }
    return;
  }

  // Public images: Cloudinary delivery URLs and public Supabase Storage objects. Private buckets use signed
  // URLs and are skipped.
  if (url.hostname === "res.cloudinary.com" || url.pathname.includes("/storage/v1/object/public/")) {
    event.respondWith(staleWhileRevalidate(event));
  }
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "clear-saved-pages") {
    event.waitUntil(caches.delete(PAGE_CACHE));
  }
});

// ---------------------------------------------------------------------------
// Push notifications
// ---------------------------------------------------------------------------
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "BridgeConnect", body: event.data ? event.data.text() : "" };
  }
  const url = typeof data.url === "string" && data.url.startsWith("/") ? data.url : "/notifications";
  event.waitUntil(
    self.registration.showNotification(String(data.title || "BridgeConnect").slice(0, 140), {
      body: String(data.body || "").slice(0, 300),
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: data.tag ? String(data.tag).slice(0, 60) : undefined,
      renotify: Boolean(data.tag),
      data: { url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = (event.notification.data && event.notification.data.url) || "/notifications";
  const target = new URL(path, self.location.origin);
  if (target.origin !== self.location.origin) return;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        if (new URL(client.url).origin === self.location.origin && "focus" in client) {
          await client.focus();
          if ("navigate" in client) await client.navigate(target.href);
          return;
        }
      }
      await self.clients.openWindow(target.href);
    })(),
  );
});
