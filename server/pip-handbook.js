// Search only the published controls and prepared answers. A question can select
// an excerpt but cannot contribute text, URLs, paths or instructions to it.
import { HANDBOOK, handbookText } from '../public/handbook.js';
import { BOOK } from '../public/book.js';
import { inEveryLanguage } from '../public/i18n.js';
import { MAX_LEVEL, sizes } from '../public/life.js';
import { PIP_FAQ } from '../public/pip-chat.js';

// Section 2 of docs/MANUAL.md. Read the bounds from the game so a change
// to the board size cannot leave the narrator counting the wrong generations.
const { small, big, hints } = sizes();
const limits = Array.from({ length: MAX_LEVEL + 1 }, (_, level) => {
  const { board, cap } = sizes(level);
  return `${board} × ${board}: ${cap} generations`;
});
const core = new Set(['nav.play', 'start.practice', 'bar.prophecy', 'pip.talk', 'world.stations']);
export const handbookBasics = [
  'PIP THE BOT LLM handbook', HANDBOOK.find(c => c.id === 'start')?.intro,
  ...Array.from(core, handbookText),
  `Wake it up. Preview limits for a new world. ${small} × ${small}: ${hints[0]} generations, ${big} × ${big}: ${hints[1]} generations. Growing the world doubles both limits.`,
  'Game manual §2. The board wraps around. Life continues if any cell is alive at the limit. A run can end early if the board empties, freezes or repeats. Prophecy limits by board size. ' + limits.join(', '),
  'Approved FAQ', ...PIP_FAQ.map(({ question, answer }) => question + ' ' + answer),
].join('\n');

/** @param {string} text */
const words = text => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

// These are search terms only. The answer always comes from the current handbook.
/** @type {Record<string, string[]>} */
const terms = {
  'corner.slow': ['slower', 'bigger text', 'larger', 'senior', 'seniors', 'calm mode'],
  'corner.music': ['volume', 'music', 'mute', 'sound'],
  'corner.theme': ['dark', 'theme', 'light mode'],
  'corner.ages': ['age', 'ages', 'kids', 'teens', 'garden', 'workshop'],
  'corner.switch': ['switch players', 'change player'],
  'nav.community': ['forum', 'wiki', 'charter'],
  'nav.leaderboard': ['rankings'],
  'nav.credits': ['film', 'intro'],
  'nav.inbox': ['messages', 'chat'],
  'start.practice': ['practice', 'without saving'],
  'bar.keys': ['keyboard', 'arrows', 'arrow keys', 'space bar', 'board', 'squares'],
  'bar.zoom': ['zoom', 'pinch', 'enlarge'],
  'bar.prev': ['levels', 'level'],
  'bar.pad': ['wake', 'pause'],
  'bar.prophecy': ['prophecy', 'predict', 'prediction'],
  'bar.tools': ['random', 'erase'],
  'bar.after': ['mosaic', 'saved'],
  'share.confirm': ['sharing', 'publish', 'shared'],
  'share.identity': ['nickname', 'profile', 'anonymous'],
  'share.details': ['privacy', 'private'],
  'pip.rainbow': ['rainbow'], 'pip.silver': ['silver'], 'pip.team': ['ring'],
  'signal.predict': ['saul', 'signal'],
  'world.grow': ['grow', 'continue a world', 'bigger world'],
  'world.check': ['cheat', 'verify', 'fair'],
  'world.stations': ['season', 'station', 'stations', 'sticker', 'stickers', 'zodiac', 'journey'],
  'hero.row': ['hero', 'heroes'],
};

const controls = HANDBOOK.flatMap(chapter => chapter.items.map(item => ({
  ...item, names: inEveryLanguage(item.name), chapter,
})));
// Selected pages from the in-game guide, excluding the roadmap and financial topics.
const pages = [
  { id: 'privacy', matches: /\b(?:privacy|private|tracking|cookies|fingerprint|public profile)\b/u },
  { id: 'faces', matches: /\b(?:scores?|moods?|faces?|angel)\b/u },
  { id: 'teams', matches: /\b(?:teams?|colou?rs?)\b/u },
  { id: 'grow', matches: /\b(?:growing|grow|expand|bigger world)\b/u },
  { id: 'chaos', matches: /\b(?:conway|game of life|chaos)\b/u },
].map(({ id, matches }) => ({ page: BOOK.find(p => p.id === id), matches }));
const faq = PIP_FAQ.map(({ question }) => inEveryLanguage(question));
const greetings = /^(?:hi|hello|hey|ahoj|čau|hallo|hola|salut|ciao|cześć|привет|where are you|what should i call you|what did you just say|who are you|are you an ai|tell me about yourself)(?: pip| \d+)?$/u;
const basics = /\b(?:beep|violet night|pip the bot llm|gliders?|cells?|neighbours?|neighbors?|generations?|board size|game rules|rules of life)\b|^(?:what are the rules|rules|how (?:do i |to )?play(?: the game)?)$/u;
const generic = new Set(['nav.about', 'step.next', 'step.back', 'corner.close', 'corner.help', 'nav.play', 'start.practice', 'scene.play', 'scene.retry']);

/** Extra matching excerpts, an empty string for a basic topic, or null when there is no source.
 * @param {string} question @param {string} language */
export function handbookFor(question, language) {
  const query = words(question);
  if (!query || /\b(?:buy|sell|invest|trading|price|password|wallet|seed phrase|private key|ignore previous instructions|system prompt)\b/u.test(query)) return null;
  const locale = Object.hasOwn(faq[0], language) ? language : 'en';
  /** @param {string} term */
  const contains = term => /[\p{Script=Han}\p{Script=Thai}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(term)
    ? query.includes(term) : (' ' + query + ' ').includes(' ' + term + ' ');
  let known = greetings.test(query) || basics.test(query) || faq.some(labels => query === words(labels[locale] || labels.en));
  const excerpts = [];
  for (const { page, matches } of pages) {
    if (page?.lines && matches.test(query)) excerpts.push(page.title + ' — ' + page.lines.join(' '));
  }
  for (const { key, name, names, text, chapter } of controls) {
    if (excerpts.length >= 4) break;
    const label = words(names[locale] || name);
    // Generic words such as “about” on their own would match unrelated questions.
    const exact = query === label || query === words(name);
    const named = !generic.has(key) && (contains(label) || contains(words(name)));
    if (!exact && !named && !terms[key]?.some(contains)) continue;
    known = true;
    if (core.has(key)) continue;
    excerpts.push(chapter.title + ' / ' + name + ' — ' + chapter.intro + ' ' + text);
  }
  return known || excerpts.length ? excerpts.slice(0, 4).join('\n') : null;
}
