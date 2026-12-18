// The inbox: messages between the player and Pip the Bot, kept on this device only, one thread per player
// (and one for the device while nobody is playing). Nothing here is sent anywhere; the chat sends the last few
// messages to the server only when the player writes to Pip.
const KEY = 'gol.inbox', NAME_KEY = 'gol.pipName', MAX = 120;
/**
 * One message in a thread. `key` marks a message Pip leaves only once.
 * @typedef {{ id: string, from: 'pip' | 'you', text: string, at: string, read: boolean, key?: string, [extra: string]: unknown }} Message
 */
/** @typedef {Record<string, Message[]>} Threads every thread on this device, by owner */
/** @returns {Threads} what this file wrote to localStorage */
const read = () => { try { return JSON.parse(/** @type {string} */ (localStorage.getItem(KEY))) || {}; } catch { return {}; } };
/** @param {Threads} all */
const write = (all) => { try { localStorage.setItem(KEY, JSON.stringify(all)); } catch {} };
/** @type {Set<() => void>} */
const listeners = new Set();
const changed = () => listeners.forEach((f) => { try { f(); } catch {} });

// Pip's name on this device: "Pip #7K3Q". Four random characters made here once. It is not a device fingerprint:
// nothing about the device goes into it, and it is for display here only.
/** @returns {string} */
export function pipName() {
  try {
    let name = localStorage.getItem(NAME_KEY);
    if (!/^Pip #[0-9A-Z]{4}$/.test(name || '')) {
      const abc = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', r = crypto.getRandomValues(new Uint8Array(4));
      name = 'Pip #' + [...r].map((b) => abc[b % 32]).join('');
      localStorage.setItem(NAME_KEY, name);
    }
    return /** @type {string} */ (name); // it passed the test above, so it is text
  } catch { return 'Pip'; }
}

export const inbox = {
  /** @type {(owner: string) => Message[]} */
  thread: (owner) => read()[owner] || [],
  /** @type {(owner: string) => number} */
  unread: (owner) => (read()[owner] || []).filter((m) => m.from === 'pip' && !m.read).length,
  /**
   * @param {string} owner
   * @param {'pip' | 'you'} from
   * @param {unknown} text
   * @param {Record<string, unknown>} [extra]
   * @returns {Message}
   */
  add(owner, from, text, extra = {}) {
    const all = read(), list = all[owner] || [];
    /** @type {Message} */
    const message = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), from, text: String(text).slice(0, 600), at: new Date().toISOString(), read: from === 'you', ...extra };
    list.push(message);
    all[owner] = list.slice(-MAX);
    write(all); changed();
    return message;
  },
  // Pip leaves a message only once for each key, so a welcome is not repeated.
  /** @param {string} owner @param {string} key @param {string} text */
  once(owner, key, text) {
    const all = read(), prior = all[owner]?.find(m => m.key === key);
    if (!prior) this.add(owner, 'pip', text, { key });
    // Retire outdated privacy wording in an existing welcome, without changing its read state.
    else if (key === 'welcome' && prior.text !== text) { prior.text = text; write(all); changed(); }
  },
  /** @param {string} owner */
  markRead(owner) { const all = read(); if (!all[owner]) return; let any = false; all[owner].forEach((m) => { if (!m.read) { m.read = true; any = true; } }); if (any) { write(all); changed(); } },
  /** @param {string} owner */
  clear(owner) { const all = read(); delete all[owner]; write(all); changed(); },
  /** @type {(f: () => void) => () => boolean} */
  onChange: (f) => { listeners.add(f); return () => listeners.delete(f); },
};
