// Keep the game and Tauri shell independent of the UI compiler. Load the
// checked-in panel on demand, even on a disconnected service-worker visit.
import { t } from './i18n.js';
import { IN_APP } from './config.js';
import { privateInvitations } from './api.js';

/** @typedef {Omit<import('./invite-view.js').InviteOptions, 'client'> & {
 *   session: () => string | null
 * }} Options */

/** @param {Options} options */
export function invitePage({ session, ...options }) {
  const root = document.createElement('section');
  root.className = 'iv-panel';
  let disposed = false;
  /** @type {(() => void) | undefined} */
  let unmount;

  /** @param {AbortSignal} signal */
  function client(signal) {
    return !IN_APP && options.unlocked && options.playerNumber && session()
      ? privateInvitations(session, signal) : null;
  }

  async function load() {
    root.setAttribute('aria-busy', 'true');
    root.textContent = t('Loading…');
    try {
      const { mountPanel } = await import('./invite-view.js');
      if (disposed) return;
      root.replaceChildren();
      root.setAttribute('aria-labelledby', 'iv-heading');
      unmount = mountPanel(root, { ...options, client });
    } catch {
      if (disposed) return;
      root.removeAttribute('aria-labelledby');
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'iv-btn';
      retry.textContent = t('Try again');
      retry.addEventListener('click', load, { once: true });
      root.replaceChildren(t('That did not work. Try again.'), retry);
    } finally {
      root.removeAttribute('aria-busy');
    }
  }

  void load();
  return { root, dispose() {
    disposed = true;
    unmount?.();
    unmount = undefined;
    root.replaceChildren();
  } };
}
