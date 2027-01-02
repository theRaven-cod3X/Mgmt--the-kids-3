// Pip's passport without a connection: starts the worker (sw.js) that keeps a copy of the site's own pages in this
// browser. Only for somebody who opens the passport page, has a passport here, put Pip on the home screen or asks for a
// copy on the classroom's page: for a visitor who is just passing by no copy is kept. The passport itself stays where
// it was (passport-store.js); the worker is told one word, the page's language, so that it can
// keep that language too. Nothing is sent about anybody.
import { isGames, isMakers } from './navigation.js';
import { keptPassport } from './passport-store.js';

/** The one word a page tells the worker. */
async function tellLanguage() {
  const { active } = await navigator.serviceWorker.ready, language = document.documentElement.lang;
  if (language !== 'en') active?.postMessage(language);
}

/** @returns {Promise<boolean>} whether the worker runs */
async function start() {
  if (!('serviceWorker' in navigator)) return false;
  try {
    // malign.me/makers/ has a worker of its own. It answers for /de/makers/ too, so its reach is the site; the garden's pages pass it by.
    if (isMakers(location.hostname, location.pathname)) await navigator.serviceWorker.register('/makers/sw.js', { scope: '/', updateViaCache: 'none' });
    // malign.tech/games/ as well, for its own pages.
    else if (isGames(location.hostname, location.pathname)) await navigator.serviceWorker.register('/games/sw.js', { scope: '/', updateViaCache: 'none' });
    else await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
    await tellLanguage();
    return true;
  } catch { return false; /* a browser that keeps nothing still shows the page */ }
}

// In the games' folder the shell loads this file only for a pilot who came with a passport.
if (isGames(location.hostname, location.pathname) || location.pathname.endsWith('/passport.html') || keptPassport() || matchMedia('(display-mode: standalone)').matches) void start();
// A passport made on Mars, during Pip's introduction.
else document.addEventListener('pip-passport', (event) => { if (/** @type {CustomEvent<unknown>} */ (event).detail === 'made') void start(); });
/** Start the worker and wait until this very page is in its copy: an older worker may answer before today's list has arrived.
 * @returns {Promise<boolean>} */
async function keepThisPage() {
  if (!await start()) return false;
  try {
    const home = await navigator.serviceWorker.ready;
    await home.update().catch(() => {}); // without a connection, what is kept already decides
    const coming = home.installing || home.waiting;
    if (coming) await new Promise((done) => {
      const look = () => { if (coming.state === 'activated' || coming.state === 'redundant') done(null); };
      coming.addEventListener('statechange', look);
      look();
    });
    const language = document.documentElement.lang, page = location.pathname.replace(/^\/[a-z]{2}(?=\/)/, '');
    if (!await caches.match(page)) return false;
    if (language === 'en') return true;
    const words = page.replace(/[^/]*$/, `words-${language}.js`);
    await tellLanguage(); // the new worker has not heard it yet
    for (let tries = 0; tries < 40; tries++) {
      if (await caches.match(words)) return true;
      await new Promise((done) => setTimeout(done, 250));
    }
    return false;
  } catch { return false; }
}
// A teacher who asks for it on the classroom's page (classroom.js) keeps a copy too, with or without a passport.
document.addEventListener('pip-keep', () => { void keepThisPage().then((kept) => document.dispatchEvent(new CustomEvent('pip-offline', { detail: kept }))); });
