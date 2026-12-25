// The game inside the window of the desktop app. There is no Keplr there: the app's own wallet plays, and the app
// itself shows what is signed and asks for it (docs/DESKTOP-APP.md). No key and no passphrase ever comes to this page.
// dukat-wallet lets nobody but the app show its pages in a frame.

const APP = ['tauri://localhost', 'http://tauri.localhost'];
const app = globalThis.parent;
export const inApp = Boolean(app && app !== globalThis);

let last = 0;
const waiting = new Map();

/** Asks the app: { do: 'account' }, or { do: 'sign', address, body } for a transaction that dukat-wallet wrote. */
export const askApp = (what) => new Promise((resolve, reject) => {
  waiting.set(++last, { resolve, reject });
  app.postMessage({ dukat: last, ...what }, '*'); // nothing in it is secret
});

/**
 * A frame's own store is forgotten when the app closes, so the app keeps it: it hands everything over in the frame's
 * name, before any other script of the page reads it, and hears of each change.
 */
function keepWithTheApp() {
  const real = Object.getPrototypeOf(localStorage);
  const { setItem, removeItem } = real;
  try {
    const kept = JSON.parse(globalThis.name || '{}');
    for (const [key, value] of Object.entries(kept)) if (typeof value === 'string') setItem.call(localStorage, key, value);
  } catch { /* nothing was kept */ }
  globalThis.name = '';
  const tell = (key, value) => app.postMessage({ dukat: 0, do: 'keep', key, value }, '*');
  real.setItem = function (key, value) {
    setItem.call(this, key, value);
    if (this === localStorage) tell(String(key), String(value));
  };
  real.removeItem = function (key) {
    removeItem.call(this, key);
    if (this === localStorage) tell(String(key), null);
  };
}

if (inApp) {
  try { keepWithTheApp(); } catch { /* then the city lasts until the app closes */ }
  addEventListener('message', ({ source, origin, data }) => {
    if (source !== app || !APP.includes(origin) || !data) return;
    // The app has another wallet now. The page listens for the same news from Keplr.
    if (data.dukat === 'account') { dispatchEvent(new Event('keplr_keystorechange')); return; }
    // The person leaves. The pages save when they are closed.
    if (data.dukat === 'leave') { dispatchEvent(new Event('pagehide')); app.postMessage({ dukat: 0, do: 'left' }, '*'); return; }
    const asked = waiting.get(data.dukat);
    if (!asked) return;
    waiting.delete(data.dukat);
    if (data.error) asked.reject(Object.assign(new Error(data.error), { name: data.name || 'Error' }));
    else asked.resolve(data.out);
  });
  document.documentElement.classList.add('in-app');
  for (const b of document.querySelectorAll('button')) if (b.textContent === 'Open Keplr') b.textContent = 'Go on';
  for (const p of document.querySelectorAll('p')) if (p.textContent.startsWith('This browser saves')) p.textContent = p.textContent.replace('This browser', 'The app');
  const [connect, missing] = ['connect', 'missing'].map((id) => document.getElementById(id));
  if (connect) connect.textContent = 'Use your wallet';
  if (missing) missing.textContent = 'There is no wallet in the app yet. Make one there under “Wallet”.';
}
