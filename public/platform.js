// Where the game runs: a browser tab, an installed web app, or the Android app built with Tauri.
// Installing: browsers that offer it (Chrome, Edge, Samsung Internet) get an Install button; iPhone and iPad
// get the one line that tells how (Share, then Add to Home Screen). Nothing here is sent anywhere.
/// <reference path="./types.d.ts" />
import { IN_APP } from './config.js';
import { addressLanguage } from './flags.js';
import { baseLanguage, t } from './speak.js';

export { IN_APP };
/** @type {BeforeInstallPromptEvent | null} */
let deferred = null;
/** @type {Set<() => void>} */
const listeners = new Set();
const changed = () => listeners.forEach((f) => { try { f(); } catch {} });

export const standalone = () => IN_APP || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
// 'prompt' (a button can install it), 'ios' (explain Share > Add to Home Screen), or null (installed, or not offered).
/** @returns {'prompt' | 'ios' | null} */
export const installKind = () => (standalone() ? null : deferred ? 'prompt' : isIos() ? 'ios' : null);
/** @param {() => void} f @returns {() => boolean} the function that stops listening */
export const onInstallChange = (f) => { listeners.add(f); return () => listeners.delete(f); };
/** @returns {Promise<boolean>} whether the player accepted */
export async function install() {
  if (!deferred) return false;
  const prompt = deferred; deferred = null;
  prompt.prompt();
  const { outcome } = await prompt.userChoice;
  changed();
  return outcome === 'accepted';
}

export function startPlatform() {
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; changed(); });
  addEventListener('appinstalled', () => { deferred = null; changed(); });
  // Offline play for the web version. The app carries its files inside, so it needs none.
  // On /de/ too, the worker is the whole site's.
  const root = addressLanguage() ? '/' : '';
  if (!IN_APP && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    // The game can finish its dynamic import after the browser's load event.
    const register = async () => {
      if (location.hash === '#pip' || document.querySelector('.view-pip')) return;
      try { await navigator.serviceWorker.register(root + 'sw.js', { updateViaCache: 'none' }); }
      catch { /* blocked or full storage does not prevent this visit */ }
    };
    // The worker keeps a language once it has passed through it. The first visit fetched its language before the
    // worker was there, so ask once more when it takes over (the browser answers from its own cache).
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (baseLanguage() !== 'en') fetch(root + 'words-' + baseLanguage() + '.js').catch(() => {});
    });
    if (document.readyState === 'complete') register();
    else addEventListener('load', register, { once: true });
  }
  if (IN_APP) {
    document.documentElement.classList.add('in-app');
    // Links out of the game open in the phone's browser, not inside the app.
    document.addEventListener('click', (e) => {
      const target = /** @type {Element} */ (e.target);
      const a = /** @type {HTMLAnchorElement | null} */ (target.closest && target.closest('a[href^="http"]'));
      if (!a || new URL(a.href).origin === location.origin) return;
      const opener = window.__TAURI__ && window.__TAURI__.opener;
      if (!opener) return;
      e.preventDefault();
      opener.openUrl(a.href).catch(() => {});
    });
  }
  if (standalone()) document.documentElement.classList.add('standalone');
  watchConnection();
}

// Present the browser's connection state without contacting a server, saving a visitor
// preference, moving focus or claiming that any game has been uploaded.
function watchConnection() {
  const view = document.getElementById('view'), intro = document.getElementById('intro');
  const brand = document.querySelector('.top .brand'), live = document.getElementById('announce');
  if (!view || !intro || !brand || !live) return;
  const note = document.createElement('span');
  note.className = 'connection-note';
  note.setAttribute('aria-hidden', 'true');
  let offline = false, timer = 0;
  const update = () => {
    const allowed = !view.classList.contains('view-pip') && location.hash !== '#pip';
    const disconnected = allowed && navigator.onLine === false;
    document.documentElement.classList.toggle('device-offline', disconnected);
    const text = disconnected ? t('Offline. You can still play on this device.') : t('Back online.');
    if (disconnected) {
      brand.setAttribute('title', text);
      brand.setAttribute('aria-description', text);
    } else {
      brand.removeAttribute('title');
      brand.removeAttribute('aria-description');
    }
    if (!allowed || !intro.hidden || document.hidden) {
      if (!allowed && note.textContent === live.textContent) live.textContent = '';
      note.remove(); return;
    }
    if (offline === disconnected) return;
    offline = disconnected;
    live.textContent = text;
    note.textContent = text;
    note.style.setProperty('--connection-top', (brand.closest('header')?.getBoundingClientRect().bottom || 0) + 6 + 'px');
    document.body.append(note);
    clearTimeout(timer);
    timer = window.setTimeout(() => note.remove(), 4800);
  };
  addEventListener('online', update);
  addEventListener('offline', update);
  document.addEventListener('visibilitychange', update);
  const observer = new MutationObserver(update);
  observer.observe(intro, { attributes: true, attributeFilter: ['hidden'] });
  observer.observe(view, { attributes: true, attributeFilter: ['class'] });
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  queueMicrotask(update);
}
