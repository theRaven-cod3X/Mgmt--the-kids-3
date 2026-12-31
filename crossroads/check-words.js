// The speakers' page: somebody who speaks one of Pip's languages reads the newest sentences and marks the odd ones.
// Nothing is sent and nothing is kept: the notes are a text the speaker copies and hands on by themselves. The sentences
// are a snapshot, one round at a time (scripts/check-words.mjs), so a number always means the same sentence.
import { FLAG_NAMES } from './flags.js';
import { PARTS, ROUND } from './check-words-list.js';

/** @typedef {{ n: number, english: string, said: string, better: string }} Note */
const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const language = /** @type {HTMLSelectElement} */ ($('language')), part = /** @type {HTMLSelectElement} */ ($('part'));
const report = /** @type {HTMLTextAreaElement} */ ($('report')), list = $('sentences');
/** @type {string[]} */
let words = [];
/** One language's sentences: a plain script from this same site, as the shell loads its words. @param {string} code @returns {Promise<string[]>} */
const load = (code) => new Promise((done, failed) => {
  const script = document.createElement('script');
  script.src = `check-words-${code}.js`;
  script.addEventListener('load', () => { script.remove(); done(/** @type {any} */ (globalThis).PIP_CHECK_WORDS); });
  script.addEventListener('error', () => { script.remove(); failed(new Error('not there')); });
  document.head.append(script);
});
/** The odd sentences of one language, by number. @type {Map<string, Map<number, Note>>} */
const marked = new Map();
const mine = () => { const kept = marked.get(language.value) || new Map(); marked.set(language.value, kept); return /** @type {Map<number, Note>} */ (kept); };

/** What the speaker copies: short, with the numbers of this round. @param {string} round @param {string} name @param {Note[]} notes */
export const reportOf = (round, name, notes) => [`Pip’s words in ${name}. ${round}.`, ...[...notes].sort((a, b) => a.n - b.n)
  .map(({ n, english, said, better }) => `${n}. ${english}\n   Now: ${said}\n   ${better.trim() ? `Better: ${better.trim()}` : 'Sounds odd'}`)].join('\n\n');

function count() {
  const notes = [...mine().values()];
  $('notes').hidden = $('bar').hidden = !notes.length;
  $('count').textContent = `${notes.length} marked. Go to your notes`;
  report.value = notes.length ? reportOf(ROUND, `${FLAG_NAMES[/** @type {keyof typeof FLAG_NAMES} */ (language.value)]} (${language.value})`, notes) : '';
  $('copied').textContent = '';
}

/** @param {number} n @param {string} english @param {string} said */
function sentence(n, english, said) {
  const item = document.createElement('li'), button = document.createElement('button'), from = document.createElement('small'), to = document.createElement('b');
  const box = document.createElement('label'), field = document.createElement('textarea');
  button.type = 'button';
  from.textContent = `${n}. ${english}`;
  from.lang = 'en';
  to.textContent = said;
  to.lang = field.lang = language.value;
  to.dir = field.dir = 'auto';
  button.append(from, to);
  field.id = `better-${n}`;
  field.rows = 2;
  field.maxLength = 600;
  box.append('How would you say it? (optional)', field);
  const paint = () => {
    const note = mine().get(n);
    item.classList.toggle('odd', !!note);
    button.setAttribute('aria-pressed', String(!!note));
    box.hidden = !note;
    field.value = note?.better ?? '';
  };
  button.addEventListener('click', () => {
    if (mine().has(n)) mine().delete(n); else mine().set(n, { n, english, said, better: '' });
    paint();
    count();
  });
  field.addEventListener('input', () => { const note = mine().get(n); if (note) note.better = field.value; count(); });
  paint();
  item.append(button, box);
  return item;
}

function show() {
  const at = Number(part.value), before = PARTS.slice(0, at).reduce((sum, one) => sum + one.sentences.length, 0), { sentences } = PARTS[at];
  list.replaceChildren(...sentences.map((english, i) => sentence(before + i + 1, english, words[before + i])));
  $('says').textContent = `${sentences.length} sentences. Tap the ones that sound odd.`;
  count();
}

if (language) {
  language.append(...Object.entries(FLAG_NAMES).filter(([code]) => code !== 'en').map(([code, name]) => new Option(name, code)));
  part.append(...PARTS.map((one, i) => new Option(`${one.title} (${one.sentences.length})`, String(i))));
  language.addEventListener('change', async () => {
    const code = language.value;
    part.disabled = $('notes').hidden = $('bar').hidden = true; // no parts to choose until this language's own words are here
    list.replaceChildren();
    $('says').textContent = '';
    if (!code) return;
    try {
      const said = await load(code);
      if (language.value !== code) return; // another language was chosen meanwhile
      words = said;
      part.disabled = false;
      show();
    } catch { if (language.value === code) $('says').textContent = 'This language did not load. Please choose it again.'; }
  });
  part.addEventListener('change', show);
  $('copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(report.value); $('copied').textContent = 'Copied. Now paste them into a message.'; }
    catch { report.focus(); report.select(); $('copied').textContent = 'Please copy the marked text by hand.'; }
  });
}
