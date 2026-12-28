/* BONK THE VOID Version 1.1 service worker — root/self-hosted build only.
   Portal packages exclude this file and game.js never registers it on a
   portal hostname/marker. Network-first app shell, offline fallback. */
const CACHE_VERSION = 'bonk-the-void-1.1-fullscreen';
const APP_SHELL = [
  './',
  './index.html',
  './style.css?v=1.1-fullscreen',
  './game.js?v=1.1-fullscreen',
  './manifest.webmanifest',
  './icon.svg',
  './privacy.html',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith('bonk-the-void-') && k !== CACHE_VERSION)
          .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  // Never cache cross-origin calls (Firebase leaderboard, portal SDKs).
  if (url.origin !== self.location.origin) return;
  // Only handle this app's scope.
  const scope = new URL(self.registration.scope);
  if (!url.pathname.startsWith(scope.pathname)) return;
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request, { ignoreSearch: true })
        .then((cached) => cached || caches.match('./index.html')))
  );
});
