/*
 * KisanAI service worker. Lets the app open without a connection and shows the farmer's
 * saved plans and history from the last time they were online.
 *
 *   App pages        network first, fall back to the cached app shell
 *   Built assets     cache first (file names change with every build)
 *   Saved plans,     network first, fall back to the last copy. This is the farmer's own
 *   history, farm    data, so the page deletes this cache on sign-in and sign-out.
 *   Everything else  network only (new recommendations, admin, writes)
 */
const VERSION = 'v1';
const SHELL = `kisan-shell-${VERSION}`;
const USER = 'kisan-user-data';
const SHELL_FILES = ['/', '/index.html', '/manifest.webmanifest', '/favicon.svg', '/icons/icon-192.png'];
const READABLE_OFFLINE = [/^\/api\/auth\/me$/, /^\/api\/profile$/, /^\/api\/predict\/history$/, /^\/api\/predict\/[a-f0-9]{24}$/, /^\/api\/predict\/meta$/];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('kisan-shell-') && k !== SHELL).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function networkFirst(request, cacheName, fallbackUrl) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(request);
    if (res.ok) cache.put(request, res.clone());
    // A signed-out or expired session must not leave the previous farmer's data behind.
    if (res.status === 401) caches.delete(USER);
    return res;
  } catch (err) {
    const hit = (await cache.match(request)) ?? (fallbackUrl && (await caches.match(fallbackUrl)));
    if (hit) return hit;
    throw err;
  }
}

async function cacheFirst(request) {
  const hit = await caches.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) (await caches.open(SHELL)).put(request, res.clone());
  return res;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (url.origin === self.location.origin) {
    if (request.mode === 'navigate') return event.respondWith(networkFirst(request, SHELL, '/index.html'));
    if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/') || url.pathname.startsWith('/img/')) return event.respondWith(cacheFirst(request));
    if (READABLE_OFFLINE.some((re) => re.test(url.pathname))) return event.respondWith(networkFirst(request, USER));
    return;
  }
  // Web font files and their stylesheet.
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') event.respondWith(cacheFirst(request));
});
