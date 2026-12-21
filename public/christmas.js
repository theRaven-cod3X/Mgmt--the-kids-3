// Christmas on gameoflife.digital: the night page in pine green, a string of lights, a Santa hat on Pip and snow
// (christmas.css, written by scripts/themes.mjs). It comes on by itself from 24 to 31 December, in the player's own
// calendar, and the tree button in the menu turns it on or off at any time. The choice is kept on this device only,
// with its year, so it lasts until the year ends. Pip's other sites do the same in their shell.js.

const KEY = 'gol.christmas';
const read = () => { try { return globalThis.localStorage?.getItem(KEY) ?? null; } catch { return null; } };
/** @param {string} value an empty value forgets the choice */
const write = (value) => { try { if (value) globalThis.localStorage?.setItem(KEY, value); else globalThis.localStorage?.removeItem(KEY); } catch { /* private mode keeps it for the page */ } };

/** The holidays: 24 to 31 December. @param {Date} d */
export const christmasTime = (d) => d.getMonth() === 11 && d.getDate() >= 24;

/** Whether the page should be in Christmas dress now. @param {Date} [now] */
export function christmasWanted(now = new Date()) {
  const [year, state] = (read() ?? '').split(':');
  return year === String(now.getFullYear()) ? state === 'on' : christmasTime(now);
}

/** Keeps the tree button's choice. Turning it off outside the holidays forgets it, so 24 December brings it back.
 * @param {boolean} on @param {Date} [now] */
export function chooseChristmas(on, now = new Date()) {
  write(on || christmasTime(now) ? `${now.getFullYear()}:${on ? 'on' : 'off'}` : '');
}

/** @type {HTMLElement | null} */
let snow = null;
/** Puts the Christmas dress on the page or takes it off. @param {boolean} on */
export function paintChristmas(on) {
  document.documentElement.toggleAttribute('data-xmas', on);
  if (!on) { snow?.remove(); snow = null; return; }
  if (!document.querySelector('link[data-christmas]')) {
    const sheet = document.createElement('link');
    sheet.rel = 'stylesheet'; sheet.href = new URL('christmas.css', import.meta.url).href; sheet.dataset.christmas = '';
    document.head.append(sheet);
  }
  if (snow) return;
  snow = document.createElement('div');
  snow.className = 'xmas-snow';
  snow.setAttribute('aria-hidden', 'true');
  const count = innerWidth < 700 ? 22 : 40, r = Math.random;
  for (let n = 0; n < count; n++) {
    const big = n % 3 === 0, flake = document.createElement('span');
    flake.className = 'xmas-flake';
    flake.textContent = big ? '❄' : '•';
    flake.style.cssText = `--x:${(r() * 100).toFixed(1)}%;--y:${(8 + r() * 86).toFixed(1)}%;--s:${big ? 12 + r() * 8 : 7 + r() * 6}px;--o:${(0.45 + r() * 0.4).toFixed(2)};`
      + `--d:${(11 + r() * 13).toFixed(1)}s;--w:-${(r() * 24).toFixed(1)}s;--drift:${(r() * 80 - 40).toFixed(0)}px`;
    snow.append(flake);
  }
  document.body.append(snow);
}
