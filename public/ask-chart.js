// Ask AI about your chart, for grown-ups (server/pip-chart.js). The Journey of Life (crossroads/bazi.js) hands the pillars
// over behind the # of the address, which no server receives. They are taken out of the address at once, shown to the
// person, and sent only after a tick and a tap. Nothing of it is kept: closing the page forgets the pillars and the answer.
import { LANGUAGES, RTL_LANGUAGES } from './config.js';
import { el } from './elements.js';
import { addressLanguage, inLanguage } from './flags.js';
import { adultVisit } from './gate.js';
import { turnstile } from './security.js';
import { isAnimal, loadLanguage, plain, setLanguage, t, translateMenus } from './speak.js';
import { applyReadingView } from './views.js';

const door = /** @type {HTMLElement} */ (document.getElementById('ac-door'));
const enter = /** @type {HTMLButtonElement} */ (document.getElementById('ac-enter'));
const place = /** @type {HTMLElement} */ (document.getElementById('ac-visit'));
const STEMS = [...'甲乙丙丁戊己庚辛壬癸'], BRANCHES = [...'子丑寅卯辰巳午未申酉戌亥'];
const JOURNEY = 'https://malign.me/makers/bazi.html';

/** #chart=12-5-33-7: the places of three or four pillars in the cycle of sixty. @param {string} hash @returns {number[] | null} */
export function chartFrom(hash) {
  const found = /^#chart=(\d{1,2}(?:-\d{1,2}){2,3})$/.exec(hash);
  const places = found ? found[1].split('-').map(Number) : [];
  return places.length && places.every((one) => one < 60) ? places : null;
}
let chart = chartFrom(location.hash);
const forget = () => { if (location.hash.startsWith('#chart')) history.replaceState(history.state, '', location.pathname + location.search); };
forget();

/** The address's language, else the one chosen in the game, else the browser's, else English. */
function firstLanguage() {
  let saved = '';
  try { saved = JSON.parse(localStorage.getItem('gol.lang') || '""'); } catch { /* the browser's language will do */ }
  return [addressLanguage(), saved, navigator.language.slice(0, 2).toLowerCase()].find((code) => Object.hasOwn(LANGUAGES, code) && !isAnimal(code)) || 'en';
}
let code = firstLanguage();
if (!await loadLanguage(code).catch(() => false)) code = 'en';
setLanguage(code);
document.documentElement.lang = code;
document.documentElement.dir = RTL_LANGUAGES.includes(code) ? 'rtl' : 'ltr';
for (const node of document.querySelectorAll('[data-say]')) node.textContent = plain(node.textContent || '');
translateMenus('.pip-sites');

/** @param {string} path @param {unknown} [body] @param {AbortSignal} [signal] */
const api = (path, body, signal) => fetch('/api/' + path, { credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal,
  ...(body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) });

/** @param {AbortSignal} signal */
function visit(signal) {
  const title = el('h1', { tabindex: -1, text: t('Ask AI about your chart') });
  const journey = el('a', { class: 'wp-go', href: inLanguage(JOURNEY, code), rel: 'noreferrer', text: t('Open the Journey of Life') });
  if (!chart) {
    place.replaceChildren(title, el('p', { text: t('Your chart is made in the Journey of Life. Make it there first, then come back from your four pillars.') }), journey);
    return title.focus({ preventScroll: true });
  }
  const pillars = chart, heads = [t('Year'), t('Month'), t('Day'), t('Hour')];
  let human = '', busy = false;
  /** @type {string | null} */
  let siteKey = null;
  const agree = /** @type {HTMLInputElement} */ (el('input', { type: 'checkbox', id: 'ac-agree' }));
  /** @type {[string, string][]} */
  const subjects = [['whole', t('The whole chart')], ['elements', t('The five elements')], ['meet', t('How the signs meet')], ['year', t('This year')]];
  const picks = subjects.map(([value, text], i) => el('label', { class: 'ac-line' }, [el('input', { type: 'radio', name: 'ac-subject', value, ...(i ? {} : { checked: true }) }), el('span', { text })]));
  const note = el('p', { role: 'status' }), check = el('div', {}), says = el('div', { class: 'ac-answer' });
  const send = /** @type {HTMLButtonElement} */ (el('button', { type: 'submit', class: 'wp-go', text: t('Ask the AI') }));
  const form = el('form', { class: 'ac-card', novalidate: true }, [
    el('h2', { text: t('This is what the AI would read') }),
    el('dl', { class: 'ac-pillars' }, pillars.map((one, i) => el('div', {}, [el('dt', { text: heads[i] }), el('dd', { lang: 'zh', translate: 'no', text: STEMS[one % 10] + BRANCHES[one % 12] })]))),
    el('p', { text: t('Your four pillars, what you want to hear about, and your language. Your birth date, time and place are not sent, and nobody asks for your name.') }),
    el('p', { class: 'ac-warn', text: t('Careful: the four pillars can reveal your birth date and hour to whoever reads them.') }),
    el('p', { class: 'wp-small', text: t('Pip’s server passes them on to OpenAI in the United States and keeps nothing. OpenAI may keep a copy for up to 30 days to look for misuse.') }),
    el('fieldset', { class: 'ac-pick' }, [el('legend', { text: t('What would you like to hear about?') }), ...picks]),
    el('label', { class: 'ac-line' }, [agree, el('span', { text: t('I understand, and I agree to send my four pillars.') })]),
    check, el('div', { class: 'wp-row' }, [send]), note]);
  place.replaceChildren(title, form, says, el('p', { class: 'wp-small', text: t('When you close this page, your pillars and the answer are gone.') }));
  title.focus({ preventScroll: true });

  // The server may have no AI, or no money for it. Then nobody is asked to agree to anything.
  const resting = () => t('The AI is resting now. Pip’s own explanations in the Journey of Life are always there.');
  void api('config', undefined, signal).then((r) => r.json()).then((config) => {
    if (signal.aborted) return;
    siteKey = config.turnstileSiteKey;
    if (config.pipChart !== true) form.replaceWith(el('p', { text: resting() }), journey);
  }).catch(() => {});
  /** One bot check for the visit. @returns {Promise<boolean>} */
  const prove = () => new Promise((resolve) => {
    if (!siteKey) return resolve(false);
    const frame = el('div', {});
    check.replaceChildren(el('p', { class: 'wp-small', text: t('A quick check that you are a person:') }), frame);
    turnstile(frame, siteKey, async (token) => {
      const result = token ? await api('human/check', { adult: true, token }, signal).then((r) => r.json(), () => null) : null;
      human = result?.verdict === 'possibly-human' ? result.proof : '';
      check.replaceChildren();
      resolve(!!human);
    }, { dark: true }).catch(() => { check.replaceChildren(); resolve(false); });
  });
  /** @param {string} reply */
  function answer(reply) {
    const bubble = el('div', { class: 'wp-bubble' }, [...reply.split('\n').map((text) => el('p', { dir: 'auto', text })),
      el('p', { class: 'wp-new', text: t('Written by an AI and checked by another one. It can still be wrong.') })]);
    const box = el('section', { class: 'wp-says ac-says', tabindex: -1, 'aria-label': t('The AI’s answer') }, [el('img', { src: 'dao-pip.svg', alt: '', width: 400, height: 300 }), bubble]);
    says.replaceChildren(box);
    box.focus({ preventScroll: true });
    box.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.matches('.calm') ? 'auto' : 'smooth', block: 'start' });
  }
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy) return;
    if (!agree.checked) { note.textContent = t('Nothing is sent before you agree. Please tick the box first.'); return agree.focus(); }
    busy = send.disabled = true;
    note.textContent = t('The AI is reading your chart…');
    says.replaceChildren();
    const subject = /** @type {HTMLInputElement} */ (form.querySelector('[name="ac-subject"]:checked')).value;
    const ask = () => api('pip/chart', { adult: true, agreed: agree.checked, pillars, subject, language: code, ...(human ? { human } : {}) }, signal);
    try {
      let response = await ask();
      if (response.status === 403 && (await response.clone().json()).reason === 'human' && await prove()) response = await ask();
      if (!response.ok) throw new Error();
      const said = await response.json();
      if (signal.aborted) return;
      note.textContent = said.kind === 'resting' ? resting() : said.kind === 'answer' ? '' : t('The answer did not pass the check, so I do not show it. You can try again.');
      if (said.kind === 'answer' && typeof said.reply === 'string') answer(said.reply);
    } catch {
      if (!signal.aborted) note.textContent = t('The AI could not be reached. Please try again in a moment.');
    } finally { busy = send.disabled = false; }
  });
}

enter.hidden = false;
applyReadingView();
adultVisit(enter, (signal) => {
  door.hidden = true;
  visit(signal);
}, () => {
  chart = null;
  place.replaceChildren();
  door.hidden = false;
});
