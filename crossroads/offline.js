// Pip's passport without a connection: starts the worker (sw.js) that keeps a copy of the site's own pages in this
// browser. Only for somebody who opens the passport page, has a passport here or put Pip on the home screen: for a visitor who is just passing by
// no copy is kept. The passport itself stays where it was (passport-store.js); the worker is told one word, the page's
// language, so that it can keep that language too. Nothing is sent about anybody.
import { isMakers } from './navigation.js';
import { keptPassport } from './passport-store.js';

async function start() {
  if (!('serviceWorker' in navigator)) return;
  try {
    // malign.me/makers/ has a worker of its own. It answers for /de/makers/ too, so its reach is the site; the garden's pages pass it by.
    if (isMakers(location.hostname, location.pathname)) await navigator.serviceWorker.register('/makers/sw.js', { scope: '/', updateViaCache: 'none' });
    else await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
    const { active } = await navigator.serviceWorker.ready, language = document.documentElement.lang;
    if (language !== 'en') active?.postMessage(language);
  } catch { /* a browser that keeps nothing still shows the page */ }
}

if (location.pathname.endsWith('/passport.html') || keptPassport() || matchMedia('(display-mode: standalone)').matches) void start();
// A passport made on Mars, during Pip's introduction.
else document.addEventListener('pip-passport', (event) => { if (/** @type {CustomEvent<unknown>} */ (event).detail === 'made') void start(); });
