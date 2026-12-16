// The garden's worlds, kept on this device only, and only when the child taps "Keep this world". The one file of
// Pip's places that uses the browser's storage (a test checks): no account, no name, nothing sent. What is kept is a
// world on paper (world.js, toPaper): the board, the mosaic, the step, the friends' animals and the stickers.
// "Forget" takes a world away; clearing the browser's data takes them all.

const KEY = 'pip.garden.worlds';
/** At most this many worlds on one device: the oldest kept goes first. */
export const MAX_KEPT = 6;

/** @typedef {{ id: string, paper: unknown }} Kept */

/** @returns {Kept[]} */
export function keptWorlds() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(list) ? list.filter((k) => k && typeof k.id === 'string' && /^[a-z0-9]{8}$/.test(k.id)) : [];
  } catch { return []; }
}

/** @param {Kept[]} list @returns {boolean} */
function write(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch { return false; }
}

/**
 * Keeps a world: a new one (no id) goes first in the list, a kept one is updated where it is.
 * @param {string | null} id @param {unknown} paper @returns {string | null} the world's id, or null when the device would not keep it
 */
export function keepWorld(id, paper) {
  const list = keptWorlds();
  const at = id ? list.findIndex((k) => k.id === id) : -1;
  if (at >= 0) { list[at] = { id: list[at].id, paper }; return write(list) ? list[at].id : null; }
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const fresh = Array.from(bytes, (b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
  return write([{ id: fresh, paper }, ...list].slice(0, MAX_KEPT)) ? fresh : null;
}

/** @param {string} id */
export function forgetWorld(id) {
  const list = keptWorlds().filter((k) => k.id !== id);
  if (list.length) write(list);
  else try { localStorage.removeItem(KEY); } catch { /* nothing kept */ }
}
