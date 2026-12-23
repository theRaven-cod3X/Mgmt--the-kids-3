// Pip's doorstep, the first screen on Mars: Pip is at home, says hello and asks how you are, with every language
// below. Choosing one is the answer. The greeting lives here and not in the word files, because it is said in each
// language before one is chosen. This file keeps nothing: shell.js keeps the choice (pip.language).
import { FLAG_NAMES, languageFlag } from './flags.js';

/** @type {Readonly<Record<string, string>>} */
export const GREETINGS = Object.freeze({
  en: 'Hello! How are you?', de: 'Hallo! Wie geht’s dir?', nl: 'Hallo! Hoe gaat het met je?', da: 'Hej! Hvordan har du det?',
  sv: 'Hej! Hur mår du?', no: 'Hei! Hvordan har du det?', cs: 'Ahoj! Jak se máš?', sk: 'Ahoj! Ako sa máš?',
  pl: 'Cześć! Jak się masz?', uk: 'Привіт! Як справи?', ru: 'Привет! Как дела?', es: '¡Hola! ¿Cómo estás?',
  fr: 'Bonjour ! Comment vas-tu ?', it: 'Ciao! Come stai?', pt: 'Olá! Como estás?', ro: 'Bună! Ce mai faci?',
  hu: 'Szia! Hogy vagy?', fi: 'Hei! Mitä kuuluu?', el: 'Γεια σου! Τι κάνεις;', tr: 'Merhaba! Nasılsın?',
  ar: 'مرحبًا! كيف الحال؟', he: 'שלום! מה שלומך?', fa: 'سلام! حالت چطوره؟', ur: 'ہیلو! کیا حال ہے؟',
  hi: 'नमस्ते! क्या हाल है?', bn: 'হ্যালো! কেমন আছ?', zh: '你好！你好吗？', ja: 'こんにちは！元気？',
  ko: '안녕! 잘 지내?', vi: 'Xin chào! Bạn khỏe không?', th: 'สวัสดี! สบายดีไหม', id: 'Halo! Apa kabar?',
  ms: 'Helo! Apa khabar?', tl: 'Kumusta! Kumusta ka?', sw: 'Habari! Hujambo?',
});
const RTL = ['ar', 'he', 'fa', 'ur'];

/** The visitor's likely languages first, then the usual order. @param {string} now @param {readonly string[]} asked */
export function doorstepOrder(now, asked) {
  const likely = asked.map(tag => String(tag).toLowerCase().split('-')[0]).map(code => ({ nb: 'no', nn: 'no', fil: 'tl', iw: 'he', in: 'id' })[code] ?? code);
  return [...new Set([now, ...likely, 'en', ...Object.keys(FLAG_NAMES)])].filter(code => Object.hasOwn(FLAG_NAMES, code));
}

/** Fills the doorstep. Returns what to call when Pip's door closes.
 * @param {{ question: HTMLElement, list: HTMLElement, now: string, still: () => boolean }} door */
export function doorstep({ question, list, now, still }) {
  const order = doorstepOrder(now, navigator.languages ?? [navigator.language]);
  /** @param {string} code */
  const say = code => {
    question.textContent = GREETINGS[code];
    question.lang = code;
    question.dir = RTL.includes(code) ? 'rtl' : 'ltr';
  };
  let timer = 0;
  const rest = () => { clearTimeout(timer); say(now); };
  list.replaceChildren(...order.map(code => {
    const item = document.createElement('li'), pick = document.createElement('button'), flag = document.createElement('span'), name = document.createElement('bdi');
    pick.type = 'button';
    pick.lang = code;
    pick.dataset.language = code;
    if (code === now) pick.setAttribute('aria-current', 'true');
    flag.className = 'vn-flag-picture';
    flag.setAttribute('aria-hidden', 'true');
    flag.innerHTML = languageFlag(code);
    name.textContent = FLAG_NAMES[code];
    pick.append(flag, name);
    for (const event of ['pointerenter', 'focus']) pick.addEventListener(event, () => { clearTimeout(timer); say(code); });
    for (const event of ['pointerleave', 'blur']) pick.addEventListener(event, rest);
    pick.addEventListener('click', () => {
      rest();
      document.dispatchEvent(new CustomEvent('pip-language', { detail: code }));
    });
    item.append(pick);
    return item;
  }));
  // Hello in a few languages, under five seconds in all, and then the visitor's own again.
  const round = still() ? [] : order.slice(1, 4);
  const next = () => {
    const code = round.shift();
    say(code ?? now);
    if (code) timer = window.setTimeout(next, 1100);
  };
  say(now);
  if (round.length) timer = window.setTimeout(next, 1400);
  return rest;
}
