/* Bloom 21 service worker, v7 (v7: the emergency page has accident signs, so phones save the new page; v6: the manifest's icon addresses carry ?v=2, so installed apps fetch the new icons; v5: the new mark in icon.svg and the offline page; v4: the offline page speaks English or Urdu only, light by default). It makes the app installable and keeps working when the connection drops.
   Works offline:
   - /emergency (danger signs, 1122) and the breathing count: public, saved for everyone;
   - Sage (its emergency check runs on the phone; other questions wait for internet), for a signed-in family;
   - community groups the parent has opened before.
   Never cached:
   - live data (/api);
   - personal records and account pages (/child..., /doctors, /settings, /admin, /join, /welcome).
   Signing in or out replaces the cached pages, so the next person on a shared phone never sees them. */
const VERSION = "v7";
const STATIC = `bloom21-static-${VERSION}`; // build files: their names change with every build, so they never go stale
const PAGES = `bloom21-pages-${VERSION}`;
const OFFLINE_URL = "/offline.html";
const PRECACHE_FILES = [OFFLINE_URL, "/manifest.webmanifest", "/icon.svg"];
// Signed out, /sage and /community redirect to sign-in and are simply not saved.
const PRECACHE_PAGES = ["/emergency", "/breathing", "/sage", "/community"];
const CACHEABLE_PAGE = /^\/(sage|emergency|breathing|community(\/[\w-]+)?|voice-check)$/;
// Addresses that open another saved page offline: the start page, and the start page of the app before the rename.
const ALIAS = { "/": "/sage", "/assistant": "/sage" };
const NETWORK_TIMEOUT_MS = 8000; // on a very slow connection, show the saved copy instead of a blank screen

/**
 * Cache the scripts, styles and fonts a page needs, found in its HTML (including chunk names inside the inline page data).
 * Chunk paths contain route groups and dynamic segments, e.g. static/chunks/app/(app)/emergency/page-….js and
 * …/community/[groupId]/page-….js, so parentheses and brackets must match too.
 */
async function cacheAssetsFromHtml(html) {
  const urls = new Set();
  for (const m of html.matchAll(/(?:\/_next\/)?(static\/(?:chunks|css|media)\/[\w\-.~/%()[\]]+?\.(?:js|css|woff2?|ttf))/g)) urls.add(`/_next/${m[1]}`);
  const cache = await caches.open(STATIC);
  await Promise.allSettled([...urls].map(async (u) => {
    if (await cache.match(u)) return;
    const res = await fetch(u);
    if (res.ok) await cache.put(u, res);
  }));
}

async function precachePages() {
  const pages = await caches.open(PAGES);
  await Promise.allSettled(PRECACHE_PAGES.map(async (p) => {
    const res = await fetch(p, { credentials: "same-origin" });
    if (!res.ok || res.redirected) return;
    const html = await res.clone().text();
    await pages.put(p, res);
    await cacheAssetsFromHtml(html);
  }));
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    await (await caches.open(STATIC)).addAll(PRECACHE_FILES);
    await precachePages();
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    // Old caches, including the umeed-* ones from before the rename, may hold the previous person's pages.
    for (const k of await caches.keys()) if (k !== STATIC && k !== PAGES) await caches.delete(k);
    await self.clients.claim();
  })());
});

async function cacheFirst(req) {
  const hit = await caches.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) { const copy = res.clone(); caches.open(STATIC).then((c) => c.put(req, copy)); }
  return res;
}

async function offlinePage() {
  return (await caches.match(OFFLINE_URL)) ||
    new Response("You are offline. In an emergency call 1122.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
}

/** Pages: network first, so parents see fresh messages. When offline or very slow, use the saved copy, else the offline page. */
async function page(req, url) {
  const key = CACHEABLE_PAGE.test(url.pathname) ? url.pathname : ALIAS[url.pathname] || null;
  const pages = await caches.open(PAGES);
  const saved = key ? await pages.match(key) : undefined;
  const network = fetch(req).then(async (res) => {
    // Save only the page itself (not an alias), with no query, when it really loaded (not a redirect to sign-in).
    if (key === url.pathname && !url.search && res.ok && res.type === "basic" && !res.redirected) await pages.put(url.pathname, res.clone());
    return res;
  });
  if (!saved) return network.catch(offlinePage);
  const slow = new Promise((resolve) => setTimeout(() => resolve(saved), NETWORK_TIMEOUT_MS));
  return Promise.race([network.catch(() => saved), slow]);
}

/** Sign in or out: let the request through, then replace the cached pages, which hold the previous person's name and children. */
async function authChange(event, shouldReset) {
  const res = await fetch(event.request);
  const succeeded = res.ok || res.type === "opaqueredirect" || res.redirected;
  if (succeeded && (await shouldReset)) event.waitUntil(caches.delete(PAGES).then(precachePages).catch(() => {}));
  return res;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.method === "POST" && url.pathname === "/api/auth/logout") { event.respondWith(authChange(event, true)); return; }
  // Deleting the account signs out too: drop the saved pages that show the deleted person's name and children.
  if (req.method === "DELETE" && url.pathname === "/api/me") { event.respondWith(authChange(event, true)); return; }
  // Signing in (number + PIN), or creating an account (not its "is this number free?" check), changes who is
  // signed in: drop the saved pages that show the previous person.
  if (req.method === "POST" && url.pathname === "/api/auth/signin") { event.respondWith(authChange(event, true)); return; }
  // Setting a new PIN from a recovery link or code signs this phone in too.
  if (req.method === "POST" && url.pathname === "/api/auth/reset-pin") { event.respondWith(authChange(event, true)); return; }
  if (req.method === "POST" && url.pathname === "/api/auth/signup") {
    const creates = req.clone().json().then((b) => !!b && b.step !== "check").catch(() => false);
    event.respondWith(authChange(event, creates));
    return;
  }
  if (req.method !== "GET" || url.pathname.startsWith("/api/")) return;
  if (url.pathname.startsWith("/_next/static/") || PRECACHE_FILES.includes(url.pathname)) { event.respondWith(cacheFirst(req)); return; }
  if (req.mode === "navigate") event.respondWith(page(req, url));
  // Other requests (e.g. Next.js data for in-app navigation) go to the network. If that fails, Next.js falls back
  // to a full page load, which the cache above can answer.
});
