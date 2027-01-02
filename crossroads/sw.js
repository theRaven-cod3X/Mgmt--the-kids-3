// Pip's passport without a connection. This worker keeps a closed set of its own site's public files, the same for
// everybody, in this browser: on malign.io the pages of Mars, on malign.me/makers/ the passport and its neighbours, and on
// malign.tech/games/ the full games. It never reads the passport, and it only asks its own site for those files: nothing about the visitor is sent. offline.js starts it, and only for somebody who opens or has a passport.
// The network comes first, so a visitor who is online always sees today's pages.
/// <reference path="../public/types.d.ts" />
const scope = /** @type {ServiceWorkerGlobalScope} */ (/** @type {unknown} */ (self));
// Written by scripts/passport-offline.mjs. A change to any of the files, or to this one, gives a new version and with it
// a new copy.
const VERSION = '49b7be4c326679d1';
const SHELL = [
  'alignment.js', 'arcade.css', 'arcade.js', 'bazi-app.js', 'bazi-art.js', 'bazi-badges.js', 'bazi-chart.js',
  'bazi-find.js', 'bazi-keep.js', 'bazi-places.js', 'bazi-poster.js', 'bazi-roadmap.js', 'bazi-signs.js',
  'bazi-sun.js', 'bazi-time.js', 'bazi.css', 'bazi.html', 'bazi.js', 'beat.js', 'bedtime.js', 'berkshire.woff2',
  'cabin.css', 'cabin.js', 'christmas.css', 'classroom.css', 'classroom.html', 'classroom.js', 'cream.css',
  'crossroads.css', 'crossroads.js', 'door-words.js', 'doorstep.js', 'family-balance.js', 'family-round.js',
  'family.css', 'family.html', 'family.js', 'film-art.css', 'film-art.js', 'flags.js', 'flight.svg',
  'fredoka.woff2', 'game-night.css', 'game-night.html', 'game-night.js', 'games.html', 'games.js', 'goat-year.css',
  'goat-year.js', 'goodbye.css', 'goodbye.js', 'heart-post.js', 'heroes.css', 'heroes.html', 'heroes.js',
  'home-print.css', 'home-print.js', 'homecoming-art.js', 'homecoming.css', 'homecoming.js', 'index.html',
  'install.js', 'journey-now.js', 'journey.css', 'journey.js', 'knock.js', 'launchpad.js', 'map-lights.js',
  'map.css', 'map.html', 'map.js', 'meteor-run.js', 'music.css', 'music.html', 'music.js', 'navigation.js',
  'next-animal.js', 'night-games.js', 'nunito.woff2', 'offline.js', 'party-cake.js', 'party-day.js', 'party.css',
  'party.html', 'party.js', 'passport-badges.js', 'passport-core.js', 'passport-desk.js', 'passport-menu.js',
  'passport-move.js', 'passport-pattern.js', 'passport-steps.css', 'passport-steps.js', 'passport-store.js',
  'passport-trip-page.js', 'passport-trip.html', 'passport-trip.js', 'passport.css', 'passport.html',
  'passport.js', 'picture.js', 'pip-door.css', 'pip-door.js', 'pip-help.css', 'pip-help.js', 'questions.js',
  'read-aloud.js', 'ring.svg', 'roadmap.html', 'roadmap.js', 'rocket-paint.js', 'screens.js', 'season.js',
  'shell.css', 'shell.js', 'site-words.js', 'star-animal.js', 'tour-games.js', 'tour-kit.js', 'tour-toys.js',
  'tour.css', 'tour.js', 'wolf.svg', 'zodiac-calendar.js', 'zodiac-game.js', 'zodiac-wheel.js', 'zodiac.css',
];
const HOME = [
  'artists.css', 'artists.html', 'artists.js', 'bazi-app.js', 'bazi-art.js', 'bazi-badges.js', 'bazi-chart.js',
  'bazi-find.js', 'bazi-keep.js', 'bazi-places.js', 'bazi-poster.js', 'bazi-roadmap.js', 'bazi-signs.js',
  'bazi-sun.js', 'bazi-time.js', 'bazi.css', 'bazi.html', 'bazi.js', 'beat.js', 'bedtime.js', 'berkshire.woff2',
  'cabin.css', 'cabin.js', 'christmas.css', 'cream.css', 'film-art.js', 'flags.js', 'flight.svg', 'fredoka.woff2',
  'heart-post.js', 'heroes.css', 'heroes.html', 'heroes.js', 'home-print.css', 'home-print.js', 'install.js',
  'journey.css', 'knock.js', 'music.css', 'music.html', 'music.js', 'navigation.js', 'nunito.woff2', 'offline.js',
  'passport-badges.js', 'passport-core.js', 'passport-desk.js', 'passport-menu.js', 'passport-move.js',
  'passport-pattern.js', 'passport-steps.css', 'passport-steps.js', 'passport-store.js', 'passport-trip-page.js',
  'passport-trip.html', 'passport-trip.js', 'passport.css', 'passport.html', 'passport.js', 'picture.js',
  'pip-help.js', 'read-aloud.js', 'ring.svg', 'screens.js', 'season.js', 'shell.css', 'shell.js', 'site-words.js',
  'star-animal.js', 'tour-kit.js', 'wolf.svg', 'zodiac-calendar.js', 'zodiac-wheel.js',
];
const ROOM = [
  'berkshire.woff2', 'christmas.css', 'cream.css', 'family-balance.js', 'family.css', 'family.html', 'family.js',
  'film-art.css', 'film-art.js', 'flags.js', 'flight.svg', 'fredoka.woff2', 'game-night.css', 'game-night.html',
  'game-night.js', 'games.html', 'games.js', 'homecoming-art.js', 'install.js', 'journey.css', 'map.css',
  'navigation.js', 'night-games.js', 'nunito.woff2', 'offline.js', 'party-cake.js', 'party.css', 'party.html',
  'party.js', 'passport-badges.js', 'passport-core.js', 'passport-menu.js', 'passport-store.js',
  'passport-trip.js', 'picture.js', 'pip-help.js', 'read-aloud.js', 'ring.svg', 'rocket-paint.js', 'screens.js',
  'shell.css', 'shell.js', 'site-words.js', 'tour-kit.js', 'wolf.svg', 'zodiac-calendar.js',
];
// The passport and its neighbours moved to malign.me/makers/. malign.io forwards their addresses there, and then it keeps no copy.
// The full games moved to malign.tech/games/ in the same way.
const MOVED = /^\/(?:passport|music|heroes)\.html$/, AWAY = 'https://malign.me/makers';
const PLAY = /^\/(?:games|family|game-night|party)\.html$/, PLAY_AWAY = 'https://malign.tech/games';
const BASE = /^\/(?:makers|games)(?=\/)/.exec(scope.location.pathname)?.[0] || '';
const NAME = 'pip-passport-', CACHE = NAME + VERSION;
// One language is a big file, so only the ones used on this device are kept.
const LANGUAGE = BASE ? /^\/(?:makers|games)\/words-[a-z]{2}\.js$/ : /^\/words-[a-z]{2}\.js$/;
// The languages an address can start with, as in flags.js. /de/passport.html is the same file as /passport.html.
const ADDRESS = /^\/(?:en|de|nl|da|sv|no|cs|sk|pl|uk|ru|es|fr|it|pt|ro|hu|fi|el|tr|ar|he|fa|ur|hi|bn|zh|ja|ko|vi|th|id|ms|tl|sw)(?=\/)/;
const files = new Set(BASE ? (BASE === '/games' ? ROOM : HOME).map((file) => BASE + '/' + (file === 'games.html' ? '' : file)) : ['/', ...SHELL.map((file) => '/' + file)]);

/** @param {Response} response */
const publicFile = (response) => response.ok && response.type === 'basic' && !response.redirected && response.status !== 206 &&
  !/\b(?:no-store|private)\b/i.test(response.headers.get('cache-control') || '');

/** Ask the site for one of its files and keep it. @param {Cache} cache @param {string} path */
async function keep(cache, path) {
  const file = await fetch(path, { cache: 'reload', credentials: 'omit', redirect: 'manual', referrerPolicy: 'no-referrer' });
  if (!BASE && file.type === 'opaqueredirect' && (MOVED.test(path) || PLAY.test(path))) return;
  if (!publicFile(file)) throw new Error('A public file of the passport is unavailable.');
  await cache.put(path, file);
}

scope.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    /** @type {Set<string>} */
    const languages = new Set();
    for (const key of await caches.keys()) {
      if (key === CACHE || !key.startsWith(NAME)) continue;
      for (const { url } of await (await caches.open(key)).keys()) {
        const path = new URL(url).pathname;
        if (LANGUAGE.test(path)) languages.add(path);
      }
    }
    const cache = await caches.open(CACHE);
    // The copy from before stays in use unless every file of the new one has arrived.
    const arrived = await Promise.allSettled([...files].map((path) => keep(cache, path)));
    if (arrived.some((one) => one.status === 'rejected')) {
      await caches.delete(CACHE); // half a copy only takes up room; the browser tries again on a later visit
      throw new Error('The passport’s copy did not arrive whole.');
    }
    // The languages used here come along. One that cannot be had now is kept again when it is next used.
    await Promise.allSettled([...languages].map((path) => keep(cache, path)));
    await scope.skipWaiting();
  })());
});

scope.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter((key) => key !== CACHE && key.startsWith(NAME));
    await Promise.all(old.map((key) => caches.delete(key)));
    await scope.clients.claim();
  })());
});

// A first visit loaded its language before this worker was there, so the page names it once (offline.js).
scope.addEventListener('message', (event) => {
  const path = `${BASE}/words-${event.data}.js`;
  if (typeof event.data !== 'string' || !LANGUAGE.test(path)) return;
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    if (!await cache.match(path)) await keep(cache, path).catch(() => {});
  })());
});

scope.addEventListener('fetch', (event) => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== scope.location.origin || request.headers.has('range')) return;
  const path = url.pathname.replace(ADDRESS, ''), language = LANGUAGE.test(path);
  if (!language && !files.has(path)) return;
  event.respondWith((async () => {
    let fresh;
    try {
      // Checked with the server every time, so that a file changed today is not taken from the browser's own cache.
      fresh = await fetch(request, { cache: 'no-cache' });
    } catch {
      return (await (await caches.open(CACHE)).match(path)) || (!BASE && MOVED.test(path) ? Response.redirect(AWAY + path + url.search)
        : !BASE && PLAY.test(path) ? Response.redirect(PLAY_AWAY + path.replace('games.html', '') + url.search) : Response.error());
    }
    // The files of the list are kept together, once for each version, so an offline page never mixes two versions.
    if (language && !url.search && path === url.pathname && publicFile(fresh)) {
      try { await (await caches.open(CACHE)).put(path, fresh.clone()); } catch { /* full storage must not stop a live page */ }
    }
    return fresh;
  })());
});
