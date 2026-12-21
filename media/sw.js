/* Lightweight subpath-safe Service Worker: caches App Shell + WebP/JPG covers only; streams bypass SW. */
const SHELL_CACHE = 'videosite-shell-__RELEASE__';
const COVER_CACHE = 'videosite-covers-v1';
const MAX_COVERS = 400;

const SHELL_PATHS = [
  './',
  './index.html',
  './manifest.webmanifest'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then(cache => cache.addAll(SHELL_PATHS.map(p => new Request(p, {cache: 'reload'}))))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(k => k.startsWith('videosite-shell-') && k !== SHELL_CACHE)
          .map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

async function trimCoverCache(cache) {
  const keys = await cache.keys();
  if (keys.length <= MAX_COVERS) return;
  for (const req of keys.slice(0, keys.length - MAX_COVERS)) {
    await cache.delete(req);
  }
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never cache video streams or playlists in SW storage.
  if (/\.(m3u8|ts|mp4|bin)(\?|$)/i.test(url.pathname)) return;

  // Covers & preview sprites: cache-first with LRU cap.
  if (/\/(cover(_s|_hd)?\.(webp|jpg)|preview\.(webp|jpg))$/i.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(COVER_CACHE);
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res && res.ok) {
        cache.put(req, res.clone()).then(() => trimCoverCache(cache)).catch(() => {});
      }
      return res;
    })());
    return;
  }

  // Navigation / index.html: network-first with shell cache fallback.
  if (req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html')) {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res && res.ok) {
          const cache = await caches.open(SHELL_CACHE);
          cache.put('./index.html', res.clone()).catch(() => {});
        }
        return res;
      } catch {
        const cache = await caches.open(SHELL_CACHE);
        return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
      }
    })());
    return;
  }

  // Static app shell assets (CSS, JS, manifest): stale-while-revalidate.
  if (/\.(css|js|webmanifest)$/i.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(SHELL_CACHE);
      const hit = await cache.match(req);
      const net = fetch(req).then(res => {
        if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
        return res;
      }).catch(() => hit);
      return hit || net;
    })());
  }
});
