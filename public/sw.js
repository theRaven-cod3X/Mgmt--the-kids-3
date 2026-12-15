// The service worker: the game keeps working offline once it has been opened.
// Every file is fetched fresh when the network is there (so an update is never stuck behind an old copy),
// and the last copy is used when it is not. The API is never cached: games, the gallery and the boards come live,
// and the game already falls back to this device when the server cannot be reached.
/// <reference path="./types.d.ts" />
/** The worker's own global scope (`self` here is not a window). */
const scope = /** @type {ServiceWorkerGlobalScope} */ (/** @type {unknown} */ (self));
const CACHE = 'violent-night-v10';
const SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'api.js', 'bech32.js', 'book.js', 'config.js', 'faces.js', 'gate.js', 'handle.js',
  'i18n.js', 'inbox.js', 'security.js', 'life.js', 'nickname.js', 'pip-chat.js', 'pip-lines.js', 'platform.js', 'scenes.js', 'snakes.js', 'sound.js', 'store.js', 'popups.js', 'handbook.js', 'wallet.js',
  'zoomboard.js', 'qr.js', 'tags.js', 'traits.js', 'reports.js', 'stations.js', 'season.js', 'codes.html', 'codes.css', 'codes.js', 'books.html', 'books.js', 'pip-help.js', 'pip-help.css', 'wolf.svg', 'community.html', 'community.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/favicon-32.png'];

scope.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => scope.skipWaiting()));
});
scope.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => scope.clients.claim()));
});
scope.addEventListener('fetch', (event) => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== scope.location.origin || url.pathname.startsWith('/api/')) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const fresh = await fetch(request);
      if (fresh.ok && fresh.type === 'basic') cache.put(request, fresh.clone());
      return fresh;
    } catch {
      return (await cache.match(request, { ignoreSearch: true })) || (request.mode === 'navigate' && (await cache.match('index.html'))) || Response.error();
    }
  })());
});
