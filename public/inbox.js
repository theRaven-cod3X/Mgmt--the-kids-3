// The inbox: messages between the player and Pip the Bot, kept on this device only, one thread per player
// (and one for the device while nobody is playing). Nothing here is sent anywhere; the chat sends the last few
// messages to the server only when the player writes to Pip.
const KEY = 'gol.inbox', NAME_KEY = 'gol.pipName', MAX = 120;
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const write = (all) => { try { localStorage.setItem(KEY, JSON.stringify(all)); } catch {} };
const listeners = new Set();
const changed = () => listeners.forEach((f) => { try { f(); } catch {} });

// Pip's name on this device: "Pip #7K3Q". Four random characters made here once. It is not a device fingerprint:
// nothing about the device goes into it, and it never leaves the device except as the name Pip uses in the chat.
export function pipName() {
  try {
    let name = localStorage.getItem(NAME_KEY);
    if (!/^Pip #[0-9A-Z]{4}$/.test(name || '')) {
      const abc = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', r = crypto.getRandomValues(new Uint8Array(4));
      name = 'Pip #' + [...r].map((b) => abc[b % 32]).join('');
      localStorage.setItem(NAME_KEY, name);
    }
    return name;
  } catch { return 'Pip'; }
}

export const inbox = {
  thread: (owner) => read()[owner] || [],
  unread: (owner) => (read()[owner] || []).filter((m) => m.from === 'pip' && !m.read).length,
  add(owner, from, text, extra = {}) {
    const all = read(), list = all[owner] || [];
    const message = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), from, text: String(text).slice(0, 600), at: new Date().toISOString(), read: from === 'you', ...extra };
    list.push(message);
    all[owner] = list.slice(-MAX);
    write(all); changed();
    return message;
  },
  // Pip leaves a message only once for each key, so a welcome is not repeated.
  once(owner, key, text) { if (!(read()[owner] || []).some((m) => m.key === key)) this.add(owner, 'pip', text, { key }); },
  markRead(owner) { const all = read(); if (!all[owner]) return; let any = false; all[owner].forEach((m) => { if (!m.read) { m.read = true; any = true; } }); if (any) { write(all); changed(); } },
  clear(owner) { const all = read(); delete all[owner]; write(all); changed(); },
  onChange: (f) => { listeners.add(f); return () => listeners.delete(f); },
};
