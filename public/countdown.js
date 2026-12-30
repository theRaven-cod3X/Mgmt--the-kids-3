// The page in front of gameoflife.digital until the crypto game opens (SITE_COUNTDOWN in docs/MANUAL.md). It counts to
// midnight in Prague on 25 April 2028. It keeps nothing and sends nothing. The server opens the site, never this page:
// at zero it only says that the day has come.
export const OPENS = Date.UTC(2028, 3, 24, 22);

/** The sentences in countdown.html are the English ones. The other languages stand here once the English is settled.
 * @type {Record<string, Record<'community' | 'lead' | 'story' | 'home' | 'roadmap' | 'note' | 'privacy' | 'ready', string>>} */
export const WORDS = {};
const READY = 'The day has come. Pip is opening the door.';

/** What is left, in whole days, hours, minutes and seconds. @param {number} now @returns {[number, number, number, number]} */
export function left(now) {
  const seconds = Math.max(0, Math.ceil((OPENS - now) / 1000));
  return [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60];
}

// Each digit is a board of three by five squares: a living square is a lit lantern.
export const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001010010010', '111101111101111', '111101111001111'];
const UNITS = /** @type {const} */ (['day', 'hour', 'minute', 'second']);

/** @param {string} language @param {string} unit @param {number} count the name of the unit beside this number */
function unitName(language, unit, count) {
  const parts = new Intl.NumberFormat(language, { style: 'unit', unit, unitDisplay: 'long' }).formatToParts(count);
  return parts.filter((part) => part.type === 'unit').map((part) => part.value).join(' ').trim();
}

/** @param {HTMLElement} box @param {string} language @param {() => number} [clock] */
export function mountClock(box, language, clock = Date.now) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const parts = UNITS.map((unit) => {
    const part = document.createElement('div'), digits = document.createElement('span'), name = document.createElement('small');
    part.className = 'part ' + unit;
    digits.className = 'digits';
    part.setAttribute('aria-hidden', 'true');
    part.append(digits, name);
    return { part, digits, name, shown: -1 };
  });
  const spoken = document.createElement('span');
  spoken.className = 'spoken';
  box.replaceChildren(...parts.map(({ part }) => part), spoken);
  box.hidden = false;

  function draw() {
    const rest = left(clock());
    if (!rest.some(Boolean)) {
      box.textContent = WORDS[language]?.ready || READY;
      box.classList.add('ready');
      return;
    }
    parts.forEach((at, i) => {
      if (at.shown === rest[i]) return;
      at.shown = rest[i];
      at.name.textContent = unitName(language, UNITS[i], rest[i]);
      const signs = [...String(rest[i]).padStart(2, '0')];
      while (at.digits.children.length > signs.length) at.digits.lastChild?.remove();
      signs.forEach((sign, k) => {
        let digit = at.digits.children[k];
        if (!digit) {
          digit = document.createElement('i');
          digit.append(...Array.from({ length: 15 }, () => document.createElement('b')));
          at.digits.append(digit);
        }
        [...DIGITS[Number(sign)]].forEach((lit, cell) => digit.children[cell].classList.toggle('lit', lit === '1'));
      });
    });
    const say = UNITS.slice(0, 3).map((unit, i) => new Intl.NumberFormat(language, { style: 'unit', unit, unitDisplay: 'long' }).format(rest[i])).join(', ');
    if (spoken.textContent !== say) spoken.textContent = say;
    // Whoever asked for less motion sees the minutes change, not the seconds.
    parts[3].part.hidden = calm.matches;
    setTimeout(draw, calm.matches ? 60_000 - (clock() % 60_000) : 1000 - (clock() % 1000));
  }
  draw();
}

/** The language of the address (/de/), then the game's own choice, then the browser's. @returns {string} */
function language() {
  const known = (/** @type {string | undefined} */ code) => !!code && Object.hasOwn(WORDS, code);
  let kept = '';
  try { kept = (localStorage.getItem('gol.lang') || '').replace(/"/g, ''); } catch { /* private mode */ }
  const asked = [/^\/([a-z]{2})(?=\/)/.exec(location.pathname)?.[1], kept, ...navigator.languages.map((tag) => tag.toLowerCase().split('-')[0])];
  return asked.map((code) => ({ nb: 'no', nn: 'no', fil: 'tl', iw: 'he', in: 'id' })[code || ''] || code).find((code) => code === 'en' || known(code)) || 'en';
}

if (typeof document !== 'undefined') {
  const code = language(), words = WORDS[code], box = document.getElementById('clock'), day = document.querySelector('time');
  document.documentElement.lang = code;
  document.documentElement.dir = ['ar', 'he', 'fa', 'ur'].includes(code) ? 'rtl' : 'ltr';
  if (words) for (const at of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('[data-say]'))) at.textContent = words[/** @type {keyof typeof words} */ (at.dataset.say)] || at.textContent;
  // The same day for everybody, whatever the clock of the visitor says.
  if (day) day.textContent = new Intl.DateTimeFormat(code === 'en' ? 'en-GB' : code, { dateStyle: 'long', timeZone: 'Europe/Prague' }).format(OPENS);
  if (box) mountClock(box, code);
}
