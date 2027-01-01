// The offline game is a closed set of public files. Browser sign-ins, app returns,
// reports, API calls and unfamiliar URLs never use this worker's Cache Storage.
/// <reference path="./types.d.ts" />
const scope = /** @type {ServiceWorkerGlobalScope} */ (/** @type {unknown} */ (self));
const CACHE = 'violet-night-v164';
const SHELL = [
  'pip-theme.css', 'pip-evening.webp', 'pip-village.webp', 'pip-sky.webp', 'pip-doors.webp', 'pip-faces.webp', 'pip-animals.webp', 'pip-covers.avif', 'pip-worlds.webp',
  'arcade-polish.css', 'arcade-places.avif', 'arcade-cast.webp', 'jury-reader-look.css',
  'civic-look.css', 'civic-temple.avif', 'civic-chamber.avif', 'civic-library.avif', 'civic-village.avif', 'civic-myths.avif',
  // The real first screen of each game on the shelf cards.
  'game-stars.webp', 'game-rocket.webp', 'game-flight.webp', 'game-ai.webp', 'game-music.webp', 'game-family.webp', 'game-pairs.webp', 'game-falling.webp', 'game-beat.webp', 'game-mail.webp', 'game-comet.webp', 'game-seed.webp', 'game-flappy.webp', 'game-zodiac.webp',
  './', 'index.html', 'boot.css', 'boot.js', 'arrival.js', 'ask-pip.js', 'ask-pip.css', 'faq-match.js',
  'with-pip.html', 'with-pip.js', 'with-pip.css', 'pip-kids.js', 'pip-kids-local.js',
  'ask-chart.html', 'ask-chart.js', 'ask-chart.css',
  'support.html', 'support-page.js', 'support.js', 'support-words.js', 'support-costs.js', 'support-data.js', 'support-gifts.js', 'support.css', 'coffee.svg',
  'journey.js', 'page-turn.js', 'screens.js', 'screens.css', 'reader.js', 'reader.css', 'elements.js', 'language-options.js', 'language-icons.js', 'flags.js', 'board-tools.js', 'board-tools.css', 'shared-world.js', 'shared-world.css', 'world-rules.js', 'world-seed.js', 'planet-map.js', 'planet-atlas.js', 'planet-cube.js', 'planet-room.js', 'saved-planets.js', 'language-picker.js', 'languages.css', 'styles.css', 'lands.css', 'welcome.css', 'practice.css', 'practice.js', 'practice-page.css', 'practice-page.js', 'explainer.js', 'dock.js', 'dock.css',
  'stage.css', 'stage.js', 'ready.css', 'gameplay.css', 'share.js', 'share.css',
  'gallery-order.js', 'game-gallery.js', 'collection.js', 'collection.css', 'world-replay.js', 'world-film.js', 'world-film-planet.js', 'gif.js',
  'governance.js', 'jury.js', 'jury-view.js', 'jury-art.js', 'jury-card.js', 'jury-appeal.js', 'jury.css',
  'dao.html', 'dao.js', 'dao.css', 'rooms.js', 'economy.js', 'tokenomics.html', 'tokenomics.js', 'tokenomics.css', 'page-views.js', 'page-views.css', 'age-door.js', 'age-door.css', 'age-door-open.css', 'dao-pip.svg', 'dao-coast.webp', 'nunito.woff2',
  'project-guides.html', 'project-guides.css', 'project-guides.js', 'project-articles.js',
  'ballot-words.js', 'ballot-view.js', 'ballot.js', 'treasury-pilot.js', 'civic.js', 'consensus.js',
  'dao-dukat.png', 'pilot.js', 'pilot-data.js', 'pilot.css', 'world-block.js', 'world-export.js', 'world-lab.js', 'council.js', 'council.css',
  'dao-words.js', 'membership.js', 'membership-view.js',
  'scene-games.js', 'scene-games.css', 'scene-lights.js', 'scene-lights.css', 'christmas.js', 'christmas.css', 'scene-flight.js', 'scene-flight.css',
  'scene-quiz.js', 'scene-quiz.css', 'family-round.js', 'scene-arcade.js', 'scene-arcade.css', 'game-frame.css', 'fredoka.woff2', 'arcade-types.js',
  'arcade-falling.js', 'arcade-falling.css', 'arcade-beat.js', 'arcade-beat.css', 'arcade-mail.js', 'arcade-mail.css',
  'arcade-comet.js', 'arcade-comet.css', 'arcade-seed.js', 'arcade-seed.css',
  'scene-extra.js', 'device-totals.js', 'game-scores.js', 'score-book.js', 'score-board.js', 'score-board.css', 'flappy.js', 'flappy.css', 'meteor-run.js', 'flight-result.js',
  'zodiac-game.js', 'zodiac-calendar.js', 'zodiac.css',
  'film.js', 'hero-art.js', 'film-art.js', 'film-art.css', 'film.css', 'film-score.js', 'views.js', 'views.css', 'demo.css', 'demo-topics.css', 'flight.svg',
  'app.js', 'app-bridge.js', 'api.js', 'fair-play.js', 'bech32.js', 'book.js', 'config.js', 'faces.js', 'gate.js', 'handle.js',
  'speak.js', 'spoken.js', 'inbox.js', 'security.js', 'life.js', 'nickname.js', 'pip-chat.js', 'pip-the-bot.js', 'pip-proof.js', 'pip-lines.js', 'platform.js',
  'scenes.js', 'snakes.js', 'sound.js', 'store.js', 'popups.js', 'handbook.js', 'wallet.js', 'wallet-quiz.js', 'zoomboard.js',
  'invite.js', 'invite-code.js', 'invite-qr.js', 'duel.js', 'people.css', 'qr.js', 'tags.js', 'traits.js', 'reports.js', 'stations.js', 'sticker-book.js', 'season.js', 'codes.html', 'codes.css',
  'codes.js', 'books.html', 'books.js', 'book-quiz.js', 'dao-book.js', 'book-words.js', 'book-reviews.js', 'adult-books.js', 'book-shelf.css', 'berkshire.woff2', 'pip-help.js', 'pip-help.css', 'wolf.svg', 'community.html', 'community.js',
  // A first visit may be a deep link (#seats, ?slow=0#rooms). Save both public versions
  // on install so a fragment or private URL never needs to become a cached response.
  'forum.html', 'forum.html?slow=1', 'wiki.html', 'wiki.html?slow=1',
  // The chamber and all seats share static English HTML across languages and reading sizes.
  'senate.html', 'senate-page.js', 'senate.js', 'turn.js',
  'senator-mathematics.html', 'senator-physics.html', 'senator-chemistry.html', 'senator-life.html',
  'senator-earth.html', 'senator-medicine.html', 'senator-computing.html', 'senator-engineering.html',
  'senator-economics.html', 'senator-law.html', 'senator-politics.html', 'senator-mind.html',
  'senator-society.html', 'senator-education.html', 'senator-philosophy.html', 'senator-history.html',
  'senator-languages.html', 'senator-beliefs.html', 'senator-literature.html', 'senator-visual.html',
  'senator-music.html', 'senator-stage.html', 'senator-architecture.html', 'senator-games.html',
  'senator-food.html', 'senator-media.html', 'senator-future.html',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-192.png',
  'icons/maskable-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png',
];
// One language is a big file, so only the ones a visitor has used are kept (public/speak.js and with-pip.js fetch them).
const LANGUAGE = /^\/words-(?:talk-)?[a-z]{2}\.js$/;
// The languages an address can start with, as in public/flags.js (test/flags.test.js compares them).
const ADDRESS = /^\/(?:en|de|nl|da|sv|no|cs|sk|pl|uk|ru|es|fr|it|pt|ro|hu|fi|el|tr|ar|he|fa|ur|hi|bn|zh|ja|ko|vi|th|id|ms|tl|sw)(?=\/)/;
const plainPath = (/** @type {string} */ path) => path.replace(ADDRESS, '');
const files = new Set(SHELL.map(file => file === './' ? '/' : '/' + file));

/** @param {Response} response */
function publicFile(response) {
  return response.ok && response.type === 'basic' && !response.redirected && response.status !== 206 &&
    !/\b(?:no-store|private)\b/i.test(response.headers?.get('cache-control') || '');
}

scope.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Keep the installed version running unless every dependency is available for offline use.
    await Promise.all([...files].map(async path => {
      const file = await fetch(path, { cache: 'reload', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' });
      if (!publicFile(file)) throw new Error('Public game asset unavailable.');
      await cache.put(path, file);
    }));
    await scope.skipWaiting();
  })());
});

scope.addEventListener('activate', event => {
  event.waitUntil((async () => {
    // Older versions used both spellings. Do not remove another app's caches.
    const old = (await caches.keys()).filter(key => key !== CACHE && /^violen?t-night-v\d+$/.test(key));
    await Promise.all(old.map(key => caches.delete(key)));
    await scope.clients.claim();
  })());
});

scope.addEventListener('fetch', event => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== scope.location.origin || request.cache === 'no-store' ||
      request.headers?.has('authorization') || request.headers?.has('range')) return;
  // /de/books.html is the same file as /books.html, so both share one saved copy.
  const path = plainPath(url.pathname);
  const demo = path === '/forum.html' || path === '/wiki.html';
  if (!demo && !files.has(path) && !LANGUAGE.test(path)) return;
  // Only the two script-free demos have separate HTML bytes for each reading mode.
  const key = path + (demo && url.searchParams.get('slow') === '1' ? '?slow=1' : '');
  const canonical = request.url === url.origin + key;
  event.respondWith((async () => {
    let fresh;
    try {
      fresh = await fetch(request, { cache: canonical || path !== url.pathname ? 'no-cache' : 'no-store' });
    } catch {
      const cache = await caches.open(CACHE);
      return (await cache.match(key)) || Response.error();
    }
    // A Response also carries its URL. Never write a query-bearing response to a clean key.
    if (canonical && publicFile(fresh) && (!fresh.url || fresh.url === request.url)) {
      try { await (await caches.open(CACHE)).put(key, fresh.clone()); } catch { /* full storage must not block a live page */ }
    }
    return fresh;
  })());
});
