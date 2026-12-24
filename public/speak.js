// The game's voice: t() and plain() say an English sentence in the current language, and a missing entry falls back
// to English. Only the visitor's own language is downloaded (words-<code>.js, written by scripts/language-files.mjs
// from i18n.js, the whole catalogue). English and the animals need no file.
import { LANGUAGES } from './config.js';

/** @type {Record<string, Record<string, string>>} the languages this page has, keyed by the English sentence */
const known = {};

// Cat and Dog are English with a wag in it: a few swapped words, a sound now and then,
// and some hand-written lines. Everything stays readable to the human holding the phone.
/** @typedef {{ sounds: string[], words: [RegExp, string][], lines: Record<string, string> }} Animal */
/** @type {Record<string, Animal>} */
const ANIMALS = {
  cat: {
    sounds: ['Meow.', 'Purr.', 'Mrrp.', 'Prrt.'],
    words: [[/\bplayers\b/g, 'cats'], [/\bPlayers\b/g, 'Cats'], [/\bplayer\b/g, 'cat'], [/\bPlayer\b/g, 'Cat'], [/\bfriend\b/g, 'fellow cat'], [/\bchildren\b/g, 'kittens'], [/\bkids\b/g, 'kittens']],
    lines: {
      'PIP the Bot LLM': 'PIP the Bot LLM, Nine Lives Edition',
      'Draw two patterns. Make your prophecy. Pip always bets against you.': 'Paw two patterns. Make your prophecy. Pip always bets against you. Typical.',
      'Yes, you’re right.': 'Yes, you’re right. As always.',
      'No, you lose.': 'No, you lose. Go knock something off a table.',
      'Long live Cosmos.': 'Long live Cosmos. And naps.',
      'Click cells to bring them to life. 8 by 8, anything you like.': 'Tap cells with a paw to bring them to life. 8 by 8, anything you like.',
      'The world is bringing gifts to children.': 'The world is bringing gifts to kittens. And to their humans, if it must.',
      'Wake it up': 'Wake it up (gently)',
    },
  },
  dog: {
    sounds: ['Woof.', 'Arf.', 'Wuf.', 'Awoo.'],
    words: [[/\bplayers\b/g, 'dogs'], [/\bPlayers\b/g, 'Dogs'], [/\bplayer\b/g, 'dog'], [/\bPlayer\b/g, 'Dog'], [/\bfriend\b/g, 'pack mate'], [/\bchildren\b/g, 'puppies'], [/\bkids\b/g, 'puppies']],
    lines: {
      'PIP the Bot LLM': 'PIP the Bot LLM, Fetch Edition',
      'Draw two patterns. Make your prophecy. Pip always bets against you.': 'Draw two patterns. Make your prophecy. Pip always bets against you. Pip is still a friend.',
      'Yes, you’re right.': 'Yes, you’re right. Good dog!',
      'No, you lose.': 'No, you lose. Still a good dog.',
      'Long live Cosmos.': 'Long live Cosmos. And walks.',
      'Click cells to bring them to life. 8 by 8, anything you like.': 'Boop cells with your nose to bring them to life. 8 by 8, anything you like.',
      'The world is bringing gifts to children.': 'The world is bringing gifts to puppies! And humans! Everyone!',
      'Wake it up': 'Wake it up! Wake it up!',
    },
  },
  snake: {
    sounds: ['Hiss.', 'Sss.', 'Hsss.', 'Ssss.'],
    words: [[/\bplayers\b/g, 'snakes'], [/\bPlayers\b/g, 'Snakes'], [/\bplayer\b/g, 'snake'], [/\bPlayer\b/g, 'Snake'], [/\bfriend\b/g, 'fellow snake'], [/\bchildren\b/g, 'hatchlings'], [/\bkids\b/g, 'hatchlings']],
    lines: {
      'PIP the Bot LLM': 'PIP the Bot LLM, Sssilent Edition',
      'Draw two patterns. Make your prophecy. Pip always bets against you.': 'Draw two patterns. Make your prophesssy. Pip always bets against you.',
      'Yes, you’re right.': 'Yesss, you’re right.',
      'No, you lose.': 'No, you lossse.',
      'Long live Cosmos.': 'Long live Cosmos. And warm rocks.',
      'Click cells to bring them to life. 8 by 8, anything you like.': 'Nudge cells with your nose to bring them to life. 8 by 8, anything you like.',
      'The world is bringing gifts to children.': 'The world is bringing gifts to hatchlings. Mostly warm rocks.',
      'Wake it up': 'Wake it up (ssslowly)',
    },
  },
  mouse: {
    sounds: ['Squeak.', 'Eep.', 'Squee.', 'Eek.'],
    words: [[/\bplayers\b/g, 'mice'], [/\bPlayers\b/g, 'Mice'], [/\bplayer\b/g, 'mouse'], [/\bPlayer\b/g, 'Mouse'], [/\bfriend\b/g, 'fellow mouse'], [/\bchildren\b/g, 'little mice'], [/\bkids\b/g, 'little mice']],
    lines: {
      'PIP the Bot LLM': 'PIP the Bot LLM, Very Quiet Edition',
      'Draw two patterns. Make your prophecy. Pip always bets against you.': 'Draw two tiny patterns. Make your prophecy. Pip always bets against you.',
      'Yes, you’re right.': 'Yes, you’re right. Have some cheese.',
      'No, you lose.': 'No, you lose. No cheese this time.',
      'Long live Cosmos.': 'Long live Cosmos. And cheese.',
      'Click cells to bring them to life. 8 by 8, anything you like.': 'Tap cells with a tiny paw to bring them to life. 8 by 8, anything you like.',
      'The world is bringing gifts to children.': 'The world is bringing gifts to little mice. It is mostly cheese.',
      'Wake it up': 'Wake it up (quietly)',
    },
  },
};
/** @param {string} text @param {Animal} animal @returns {string} */
function animalise(text, animal) {
  if (animal.lines[text]) return animal.lines[text];
  let out = text;
  for (const [from, to] of animal.words) out = out.replace(from, to);
  let hash = 0;
  for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  if (text.length >= 30 && /[.!?]$/.test(text) && hash % 3) out += ' ' + animal.sounds[hash % animal.sounds.length];
  return out;
}

/** @param {string} code @param {Record<string, string>} words */
export function knowWords(code, words) { known[code] = words; }
/** @param {string} code */
const needsWords = (code) => Object.hasOwn(LANGUAGES, code) && !(code in ANIMALS) && code !== 'en' && !known[code];

/**
 * Fetches one language before setLanguage() turns to it. Without a connection the page still opens, in English.
 * @param {string} code
 * @returns {Promise<boolean>} whether the language is ready to be spoken
 */
export async function loadLanguage(code) {
  if (!needsWords(code)) return true;
  try {
    knowWords(code, (await import('./words-' + code + '.js')).words);
    return true;
  } catch (error) {
    if (navigator.onLine === false) return false;
    throw error;
  }
}

let current = 'en';
/** @returns {string} */
export const language = () => current;
// The real language behind the current choice: Cat and Dog are spoken in English.
/** @returns {string} */
export const baseLanguage = () => (current in ANIMALS ? 'en' : current);
/** The language for dates. English dates read day first, as in the project's own texts: 24 December 2026. */
export const dateLanguage = () => (baseLanguage() === 'en' ? 'en-GB' : baseLanguage());
/** @param {string} code @returns {boolean} */
export const isAnimal = (code) => code in ANIMALS;
// Speak a language that loadLanguage() has brought; anything else is English.
/** @param {string} code */
export function setLanguage(code) { current = known[code] || code in ANIMALS ? code : 'en'; }
let asked = 0;
/**
 * For a language menu: brings the language, then speaks it. When it cannot be fetched, or the visitor has already
 * picked another one, nothing changes.
 * @param {string} code
 * @returns {Promise<'spoken' | 'failed' | 'replaced'>}
 */
export async function switchLanguage(code) {
  const turn = ++asked;
  const ready = await loadLanguage(code).catch(() => false);
  if (turn !== asked) return 'replaced';
  if (!ready) return 'failed';
  setLanguage(code);
  return 'spoken';
}
/** @typedef {Record<string, unknown>} Values what fills the {name} gaps, each written as text */
/** @param {string} text @param {Values} values */
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, name) => String(values[name]));
/** @param {string} text @param {Values} [values] @returns {string} */
export function t(text, values = {}) {
  if (current in ANIMALS) return fill(animalise(text, ANIMALS[current]), values);
  return fill((known[current]?.[text]) || text, values);
}
// For text that must stay exact, such as the privacy and licence pages: translated, but never animalised.
/** @param {string} text @param {Values} [values] @returns {string} */
export function plain(text, values = {}) {
  return fill((known[current]?.[text]) || text, values);
}

/** English text of each menu label, read once from the static page so that every change starts from English. */
const english = new WeakMap();
/** Draw the shared header, the places and their whole list and the reading-size menu in the chosen language. Emoji and the brand stay as they are;
 * a label without a translation keeps its English. Links, focus and the open state of each menu
 * are untouched. @param {string} roots Which menus, as a selector */
export function translateMenus(roots) {
  for (const root of document.querySelectorAll(roots)) {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = /** @type {Text | null} */ (walk.nextNode()); node; node = /** @type {Text | null} */ (walk.nextNode())) {
      if (!english.has(node)) english.set(node, node.data);
      const source = english.get(node);
      // Keep a leading emoji or mark and the spacing as they are; translate only the words.
      const [, lead, words, tail] = /^([^\p{L}\p{N}]*)([\s\S]*?)(\s*)$/u.exec(source || '') || [];
      if (!words) continue;
      node.data = lead + plain(words) + tail;
    }
    for (const labelled of root.querySelectorAll('[aria-label]')) {
      if (!english.has(labelled)) english.set(labelled, labelled.getAttribute('aria-label'));
      labelled.setAttribute('aria-label', plain(english.get(labelled)));
    }
  }
}
