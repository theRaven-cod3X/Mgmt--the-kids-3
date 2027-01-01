// Pip's doorstep, the first screen on Mars: Pip is at home, says one hello in the visitor's own language, and one big
// button starts the game in it. The other languages wait behind one flag (owner's card, 31 Dec 2026). Choosing one marks it. The words live here and not in the word files, because they are said in each
// language before the page speaks it. This file keeps nothing: shell.js keeps the choice (pip.language).
import { FLAG_NAMES, languageFlag } from './flags.js';
import { answerTo } from './door-words.js';
import { pipDoor } from './pip-door.js';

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
/** The button and the line above the list, as the game and the shell say them. @type {Readonly<Record<string, string>>} */
export const PLAY = Object.freeze({
  en: 'Play', de: 'Spielen', nl: 'Spelen', da: 'Spil', sv: 'Spela', no: 'Spill', cs: 'Hrát', sk: 'Hrať', pl: 'Graj',
  uk: 'Грати', ru: 'Играть', es: 'Jugar', fr: 'Jouer', it: 'Gioca', pt: 'Jogar', ro: 'Joacă', hu: 'Játék',
  fi: 'Pelaa', el: 'Παίξε', tr: 'Oyna', ar: 'العب', he: 'לשחק', fa: 'بازی', ur: 'کھیلیں', hi: 'खेलें', bn: 'খেলুন',
  zh: '开始玩', ja: 'あそぶ', ko: '플레이', vi: 'Chơi', th: 'เล่น', id: 'Main', ms: 'Main', tl: 'Maglaro', sw: 'Cheza',
});
/** @type {Readonly<Record<string, string>>} */
export const CHOOSE = Object.freeze({
  en: 'Choose your language', de: 'Wähle deine Sprache', nl: 'Kies je taal', da: 'Vælg dit sprog',
  sv: 'Välj ditt språk', no: 'Velg språk', cs: 'Vyber si jazyk', sk: 'Vyber si jazyk', pl: 'Wybierz język',
  uk: 'Оберіть мову', ru: 'Выберите язык', es: 'Elige tu idioma', fr: 'Choisis ta langue', it: 'Scegli la tua lingua',
  pt: 'Escolhe a tua língua', ro: 'Alege-ți limba', hu: 'Válaszd ki a nyelvedet', fi: 'Valitse kielesi',
  el: 'Διάλεξε τη γλώσσα σου', tr: 'Dilini seç', ar: 'اختر لغتك', he: 'בחירת שפה', fa: 'زبان خود را انتخاب کنید',
  ur: 'اپنی زبان چنیں', hi: 'अपनी भाषा चुनें', bn: 'আপনার ভাষা বেছে নিন', zh: '选择你的语言', ja: '言語を選ぶ', ko: '언어를 고르세요',
  vi: 'Chọn ngôn ngữ của bạn', th: 'เลือกภาษาของคุณ', id: 'Pilih bahasamu', ms: 'Pilih bahasa anda',
  tl: 'Piliin ang iyong wika', sw: 'Chagua lugha yako',
});
const RTL = ['ar', 'he', 'fa', 'ur'];

/** The visitor's likely languages first, then the usual order. @param {string} now @param {readonly string[]} asked */
export function doorstepOrder(now, asked) {
  const likely = asked.map(tag => String(tag).toLowerCase().split('-')[0]).map(code => ({ nb: 'no', nn: 'no', fil: 'tl', iw: 'he', in: 'id' })[code] ?? code);
  return [...new Set([now, ...likely, 'en', ...Object.keys(FLAG_NAMES)])].filter(code => Object.hasOwn(FLAG_NAMES, code));
}

/** Pip says something in one language. @param {HTMLElement} where @param {string} text @param {string} code */
export function write(where, text, code) {
  where.textContent = text;
  where.lang = code;
  where.dir = RTL.includes(code) ? 'rtl' : 'ltr';
}

/** Fills the doorstep. Choosing a language only marks it, and Pip says hello in it. Play is what starts the journey.
 * Returns what to call when Pip's door closes.
 * @param {{ question: HTMLElement, row: HTMLElement, line: HTMLElement, flag: HTMLElement, more: HTMLElement, list: HTMLElement, play: HTMLButtonElement, now: string, still: () => boolean }} door */
export function doorstep({ question, row, line, flag, more, list, play, now, still }) {
  const order = doorstepOrder(now, navigator.languages ?? [navigator.language]);
  let chosen = now;
  /** What the visitor told Pip last; his words then answer it. @type {Parameters<typeof answerTo>[1] | null} */
  let told = null;
  const rest = () => { write(question, told ? answerTo(chosen, told) : GREETINGS[chosen], chosen); };
  const door = pipDoor({ row, language: now, still, say: what => { told = what; question.setAttribute('aria-live', 'polite'); rest(); } });
  /** @param {string} code */
  const choose = code => {
    chosen = code;
    rest();
    write(line, CHOOSE[code], code);
    write(play, PLAY[code], code);
    flag.innerHTML = `<span class="vn-flag-picture" aria-hidden="true">${languageFlag(code)}</span><bdi></bdi>`;
    /** @type {HTMLElement} */ (flag.lastElementChild).textContent = FLAG_NAMES[code];
    flag.setAttribute('aria-label', `${CHOOSE[code]}: ${FLAG_NAMES[code]}`);
    flag.lang = code;
    door.speak(code);
  };
  /** @param {boolean} on */
  function open(on) {
    more.hidden = !on;
    flag.setAttribute('aria-expanded', String(on));
    if (on) { list.querySelector('input:checked')?.scrollIntoView({ block: 'nearest' }); more.scrollIntoView({ block: 'nearest', behavior: still() ? 'instant' : 'smooth' }); }
    else flag.focus({ preventScroll: true });
  }
  more.hidden = true;
  flag.setAttribute('aria-expanded', 'false');
  flag.onclick = () => open(!!more.hidden);
  list.replaceChildren(...order.map(code => {
    const item = Object.assign(document.createElement('li'), { role: 'none' }), label = document.createElement('label'), pick = document.createElement('input');
    const picture = document.createElement('span'), name = document.createElement('bdi');
    pick.type = 'radio';
    pick.name = 'doorstep-language';
    pick.value = code;
    pick.checked = code === now;
    pick.autocomplete = 'off'; // a way back here marks what the page speaks, not an older choice
    pick.addEventListener('change', () => choose(code));
    // A tap chooses and folds the list away; the arrow keys go through it, and Enter folds it.
    pick.addEventListener('click', ({ detail }) => { if (detail) { choose(code); open(false); } });
    pick.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === 'Escape') { event.preventDefault(); open(false); } });
    label.lang = code;
    label.dataset.language = code;
    picture.className = 'vn-flag-picture';
    picture.setAttribute('aria-hidden', 'true');
    picture.innerHTML = languageFlag(code);
    name.textContent = FLAG_NAMES[code];
    label.append(pick, picture, name);
    item.append(label);
    return item;
  }));
  play.onclick = () => {
    rest();
    document.dispatchEvent(new CustomEvent('pip-language', { detail: chosen }));
  };
  choose(now);
  return () => { rest(); door.close(); };
}
