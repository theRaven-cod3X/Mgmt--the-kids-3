// Where the game runs: a browser tab, an installed web app, or the Android app built with Tauri.
// Installing: browsers that offer it (Chrome, Edge, Samsung Internet) get an Install button; iPhone and iPad
// get the one line that tells how (Share, then Add to Home Screen). Nothing here is sent anywhere.
/// <reference path="./types.d.ts" />
import { IN_APP } from './config.js';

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
  if (!IN_APP && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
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
}
