// Pip's portable zodiac game. The calendar input lives only in the open picker.
// Wearing a badge sends two small indices to its owner. Finishing the wheel reports only its score.
import { leave } from './screens.js';
import { animalIndex, lunarNewYear, signIndex, validDate } from './zodiac-calendar.js';

/** @typedef {{ animal: number, sign: number | null }} ZodiacBadge */
/** @typedef {{ name: string, emoji: string }} Animal */
/** @typedef {(s: string, values?: Record<string, unknown>) => string} Translate */
/** @typedef {{ animals: Animal[], pip: string, t?: Translate, locale?: string, current?: ZodiacBadge | null,
 * persistent?: boolean, wear?: (badge: ZodiacBadge | null) => void, onScore?: (game: string, score: number) => void }} Options */

/** @param {unknown} value @returns {ZodiacBadge | null} */
export function safeBadge(value) {
  if (!value || typeof value !== 'object' || !('animal' in value) || !('sign' in value)) return null;
  const { animal, sign } = value;
  /** @param {unknown} n @returns {n is number} */
  const index = n => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < 12;
  return index(animal) && (sign === null || index(sign)) ? { animal, sign } : null;
}

/** @type {Translate} */
const english = (text, values = {}) => text.replace(/\{(\w+)\}/g, (_, key) => String(values[key]));
/** @param {Translate} t */
const signs = t => [t('Aries'), t('Taurus'), t('Gemini'), t('Cancer'), t('Leo'), t('Virgo'),
  t('Libra'), t('Scorpio'), t('Sagittarius'), t('Capricorn'), t('Aquarius'), t('Pisces')];
const symbols = ['♈','♉','♊','♋','♌','♍','♎','♏','♐','♑','♒','♓'];

/** @template {keyof HTMLElementTagNameMap} K
 * @param {K} tag @param {string} cls @param {string} [text] */
function el(tag, cls, text = '') {
  const node = document.createElement(tag);
  node.className = cls;
  node.textContent = text;
  return node;
}
/** @param {string} text */
function icon(text) {
  const node = el('span', 'z-icon', text);
  node.setAttribute('aria-hidden', 'true');
  return node;
}
/** @param {string} cls @param {string} title @param {() => void} click */
function button(cls, title, click) {
  const node = el('button', cls, title);
  node.type = 'button';
  node.dataset.tip = title;
  node.addEventListener('click', click);
  return node;
}

/** @param {ZodiacBadge} badge @param {Animal[]} animals @param {Translate} [t] */
export function zodiacMark(badge, animals, t = english) {
  const { animal, sign } = badge, name = animals[animal].name + (sign === null ? '' : ' · ' + signs(t)[sign]);
  const mark = el('span', 'z-mark');
  mark.setAttribute('role', 'img');
  mark.title = t('Your badge') + ' · ' + name;
  mark.setAttribute('aria-label', mark.title);
  mark.append(icon(animals[animal].emoji));
  if (sign !== null) mark.append(icon(symbols[sign]));
  return mark;
}

let dismiss = () => {};
export function closeZodiac() { dismiss(); }

/** @param {Options} options */
export function zodiacCard({ animals, pip, t = english, locale = 'en', current, persistent, wear, onScore }) {
  const title = t('Which zodiac animal are you?');
  let badge = safeBadge(current);
  const card = button('z-card', title, open);
  card.setAttribute('aria-haspopup', 'dialog');
  const paint = () => {
    const seal = el('span', 'z-seal');
    if (badge) seal.append(zodiacMark(badge, animals, t));
    else {
      seal.setAttribute('aria-hidden', 'true');
      seal.innerHTML = pip;
    }
    const label = el('span', 'z-label');
    label.append(el('strong', '', title));
    label.append(el('span', '', badge ? animals[badge.animal].name +
      (badge.sign === null ? '' : ' · ' + signs(t)[badge.sign]) : t('Chinese zodiac') + ' · ' + t('Star sign')));
    card.replaceChildren(seal, label, icon('▶︎'));
  };
  paint();
  // A restored history entry must not show the previous visitor's badge.
  // The permanent journey card has no external owner. The game app clears its own cards on lock.
  if (!wear) window.addEventListener('pagehide', () => { badge = null; paint(); });
  function open() {
    closeZodiac();
    const modal = el('dialog', 'z-game');
    modal.setAttribute('aria-labelledby', 'z-title');
    const end = () => {
      if (!modal.open) return;
      dismiss = () => {};
      window.removeEventListener('pagehide', end);
      modal.close();
      leave(modal);
    };
    dismiss = end;
    window.addEventListener('pagehide', end);
    modal.addEventListener('cancel', e => { e.preventDefault(); end(); });
    const close = button('z-close', t('Close'), end);
    close.setAttribute('aria-label', t('Close'));
    close.replaceChildren(icon('×'));
    const heading = el('h2', 'z-title', title);
    heading.id = 'z-title';
    heading.tabIndex = -1;
    const sky = el('div', 'z-sky');
    sky.setAttribute('aria-hidden', 'true');
    const pilot = el('span', 'z-pip');
    pilot.innerHTML = pip;
    sky.append(pilot, ...animals.map(a => icon(a.emoji)));
    const panel = el('div', 'z-panel');
    modal.append(close, sky, heading, panel);
    document.body.append(modal);
    modal.showModal();
    /** @param {HTMLElement} target */
    function focus(target) {
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
      modal.scrollTop = 0;
    }
    function picker() {
      modal.classList.remove('z-revealed');
      const year = el('input', 'z-year');
      year.type = 'text';
      year.inputMode = 'numeric';
      year.autocomplete = 'off';
      year.maxLength = 4;
      year.placeholder = 'YYYY';
      year.dir = 'ltr';
      const month = el('select', 'z-month'), day = el('select', 'z-day');
      month.add(new Option('—', ''));
      day.add(new Option('—', ''));
      const calendar = { calendar: 'gregory', timeZone: 'UTC' };
      const months = new Intl.DateTimeFormat(locale, { ...calendar, month: 'long' });
      const numbers = new Intl.NumberFormat(locale, { useGrouping: false });
      for (let m = 1; m <= 12; m++) month.add(new Option(months.format(Date.UTC(2000, m - 1, 1)), String(m)));
      for (let d = 1; d <= 31; d++) day.add(new Option(numbers.format(d), String(d)));
      const fields = el('div', 'z-fields');
      for (const [i, field] of [year, month, day].entries()) {
        const label = el('label', '', [t('Year'), t('Month'), t('Day')][i]);
        field.autocomplete = 'off';
        label.append(field);
        fields.append(label);
      }
      const error = el('p', 'z-error');
      error.setAttribute('role', 'alert');
      const last = Math.min(2100, new Date().getFullYear());
      const clear = () => { year.value = month.value = day.value = ''; };
      /** @param {HTMLElement} field @param {string} message */
      function invalid(field, message) {
        field.focus();
        error.textContent = message;
      }
      function find() {
        // Also allow local numeric keyboards. Never interpret exponent or hex notation as a year.
        const localDigits = '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹०१२३४५६७८९০১২৩৪৫৬৭৮৯๐๑๒๓๔๕๖๗๘๙';
        const digits = year.value.trim().normalize('NFKC').replace(/[٠-٩۰-۹०-९০-৯๐-๙]/g, c => String(localDigits.indexOf(c) % 10));
        const y = /^\d{4}$/.test(digits) ? Number(digits) : NaN;
        const boundary = lunarNewYear(y);
        if (!boundary || y > last) return invalid(year, t('Choose a year from 1900 to {year}.', { year: last }));
        const m = Number(month.value), d = Number(day.value);
        if (!!m !== !!d) return invalid(m ? day : month, t('Choose both a month and a day, or leave both blank.'));
        if (m && d) {
          const animal = animalIndex(y, m, d), sign = signIndex(m, d);
          if (!validDate(y, m, d) || animal === null || sign === null || new Date(y, m - 1, d) > new Date()) {
            return invalid(day, t('Choose a real date up to today.'));
          }
          clear();
          return show({ animal, sign });
        }
        // A year alone spans two animals. The choice carries only an animal index forward.
        const date = new Intl.DateTimeFormat(locale, { ...calendar, month: 'long', day: 'numeric' })
          .format(Date.UTC(y, boundary.month - 1, boundary.day));
        const first = animalIndex(y, 1, 1), second = animalIndex(y, 12, 31);
        if (first === null || second === null) return;
        clear();
        choose(date, first, second);
      }
      const random = button('z-random', t('Pick a random year'), () => {
        clear();
        year.value = String(1900 + Math.floor(Math.random() * (last - 1899)));
        error.textContent = '';
        year.focus();
      });
      year.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); find(); } });
      const intro = wear ? t('Try any year. Add a month and day for your star sign.') :
        'Make up a flight date for Pip or pick a random year.';
      panel.replaceChildren(el('p', 'z-intro', intro), fields, error,
        button('z-find z-primary', t('Next'), find), random, el('small', 'z-private', t('Pip forgets the date.')));
      focus(heading);
    }

    /** @param {string} date @param {number} first @param {number} second */
    function choose(date, first, second) {
      const question = el('h3', 'z-question', t('Lunar New Year') + ' · ' + date);
      const choices = el('div', 'z-choices');
      [first, second].forEach((animal, i) => {
        const name = animals[animal].name;
        const choice = button('z-choice', name, () => show({ animal, sign: null }));
        choice.replaceChildren(icon(animals[animal].emoji), el('strong', '', name),
          el('span', '', i ? t('On or after {date}', { date }) : t('Before {date}', { date })));
        choices.append(choice);
      });
      panel.replaceChildren(question, choices, button('z-restart', t('Back'), picker));
      focus(question);
    }

    /** @param {ZodiacBadge} pick */
    function show(pick) {
      modal.classList.add('z-revealed');
      const result = el('div', 'z-result');
      result.setAttribute('role', 'group');
      result.setAttribute('aria-label', t('Your badge'));
      const { animal, sign } = pick;
      // The passport's sticker album hears which animal was met: its number only, never the made-up date.
      document.dispatchEvent(new CustomEvent('pip-met', { detail: animal }));
      const name = animals[animal].name + (sign === null ? '' : ' · ' + signs(t)[sign]);
      const reveal = el('h3', 'z-name', name);
      result.append(zodiacMark(pick, animals, t), reveal);
      const isWorn = () => badge?.animal === animal && badge.sign === sign;
      const toggle = button('z-wear z-primary', '', () => {
        badge = isWorn() ? null : pick;
        paint();
        paintToggle();
        wear?.(badge);
      });
      const paintToggle = () => {
        toggle.textContent = toggle.dataset.tip = isWorn() ? t('Remove badge') : t('Wear this badge');
        toggle.classList.toggle('z-worn', isWorn());
      };
      paintToggle();
      const challenge = el('div', 'z-challenge');
      panel.replaceChildren(result, toggle, el('small', 'z-private', persistent ? t('Only on this device') : t('Only for this visit')),
        challenge, button('z-restart', t('Try again'), picker), button('z-done', t('Done'), end));
      play(challenge, animals, animal, t, onScore);
      focus(reveal);
    }
    if (badge) show(badge);
    else picker();
  }
  return card;
}

/** Walk three steps around the wheel, starting with the player's own animal.
 * @param {HTMLElement} host @param {Animal[]} animals @param {number} start @param {Translate} t
 * @param {Options['onScore']} [onScore] */
function play(host, animals, start, t, onScore) {
  let wins = 0, mistakes = 0;
  const progress = el('div', 'z-progress');
  const question = el('p', 'z-prompt');
  const answers = el('div', 'z-answers');
  const status = el('div', 'z-feedback');
  status.setAttribute('role', 'status');
  host.replaceChildren(progress, question, answers, status);
  function round(moveFocus = true) {
    progress.replaceChildren(...[0, 1, 2].map(n => icon(n < wins ? '★' : '☆')));
    const from = (start + wins) % 12;
    if (wins === 3) {
      const score = Math.max(10, 100 - mistakes * 10);
      question.textContent = t('You won') + ' · ' + t('Score') + ' ' + score;
      answers.replaceChildren(button('z-replay', t('Replay'), () => { wins = mistakes = 0; round(); }));
      onScore?.('zodiac', score);
    } else {
      const current = animals[from];
      question.textContent = current.emoji + ' ' + current.name + ' · ' + t('Which animal comes next?');
      const next = (from + 1) % 12;
      const options = [next, (next + 3) % 12, (next + 8) % 12];
      for (let i = options.length - 1; i > 0; i--) {
        const other = Math.floor(Math.random() * (i + 1));
        [options[other], options[i]] = [options[i], options[other]];
      }
      answers.replaceChildren(...options.map(i => {
        const choice = button('z-animal', animals[i].name, () => {
          if (!choice.isConnected || wins === 3) return;
          if (i !== next) {
            mistakes++;
            const hint = animals[next];
            status.textContent = t('Try again') + ' · ' + hint.emoji + ' ' + hint.name;
            choice.classList.add('z-miss');
            return;
          }
          wins++;
          round();
          status.textContent = t('Yes, you’re right.') + ' ' + wins + ' / 3';
        });
        choice.prepend(icon(animals[i].emoji));
        return choice;
      }));
    }
    status.textContent = '';
    if (moveFocus) {
      question.tabIndex = -1;
      question.focus();
    }
  }
  round(false);
}
