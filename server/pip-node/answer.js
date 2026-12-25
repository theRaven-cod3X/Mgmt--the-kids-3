// Pip on a validator's own computer: which reviewed answer fits a question (docs/PIP-NODE.md). A small local model may
// point at one of the reviewed answers. It never writes a word that anybody reads, and no question is kept.
import { inEveryLanguage } from '../../public/i18n.js';
import { needsCare, rudeText } from '../../public/nickname.js';
import { chainPrepared, chainSimilar, chainTopic, CHAIN_FAQ } from './chain-faq.js';
import { pipAnswer, pipTopic, preparedQuestion, similarQuestion, PIP_CARE, PIP_FAQ, PIP_UNKIND } from '../../public/pip-chat.js';

export const QUESTION_MAX = 300;
export const TOPICS = Object.freeze([...PIP_FAQ, ...CHAIN_FAQ].map(({ id }) => id));
/** What the model says when no reviewed answer fits. */
export const NONE = 'none';
// What Pip says when no topic fits, in the game too.
const PIP_RESTING = pipAnswer('');

/** by: how the answer was found. "prepared" is a match without the model, "model" its choice, "nothing" its choice that
 * nothing fits, "unsure" its choice that it took back when it looked again, "resting" the keyword search used while there is no model, "care" and "unkind" the two fixed replies.
 * @typedef {{ answer: string, topic: string | null, by: 'prepared' | 'model' | 'nothing' | 'unsure' | 'resting' | 'care' | 'unkind' }} Answer */
/** Picks a topic, or NONE, and says whether it still thinks so on a second look. It throws when the model rests, is busy
 * or is not there. @typedef {(question: string) => Promise<{ id: string, sure: boolean }>} Pick */

// The game's own list (nickname.js) lacks these Slovak and Czech words. A model must not answer them with a rule of the game.
export const CARE_TOO = /nechcem (?:u[zž] )?[zž]i[tť]|nechci u[zž] [zž][ií]t|ubl[ií][zž]i[tť] si|skonco(?:va[tť]|val|vala) so [zž]ivotom|skoncovat se [zž]ivotem|chcem (?:u[zž] )?(?:zo)?mrie[tť]|chci (?:u[zž] )?um[rř][ií]t/i;

// Whoever asks about handing over the secret words gets the warning, whatever the model thinks. Tests with fresh questions
// showed that a small model may take "support wants my recovery phrase" for a question about supporting the project.
// Reading them out to a caller counts too. "Read me the words" is a wish to Pip, and he has none.
const WORDS = /(?:recovery|seed|secret|backup)[ -](?:phrase|words?)|\b(?:12|24|twelve|twenty-four) (?:secret )?words|obnovovac\p{L}* fráz|tajn\p{L}* (?:slov|fráz)|slov\p{L}* (?:na obnov|k obnov)|(?:12|24|dvanás[tť]\p{L}*|dvanáct\p{L}*|dvadsa[tť]\s?štyri|dvacet\s?čtyři) (?:tajn\p{L}* )?slov/iu;
const HAND_OVER = /\b(?:read(?! me\b)|say|speak|spell|dictate|repeat|reveal|send|give|tell|type|share|show|enter|e-?mail|paste|upload|wants?|needs?|asks?|asking|asked)\b|po[sš]l|posiela|pos[ií]lá|(?<!\p{L})(?:da[tťl]|dám|dáš|dá|daj|dej)(?!\p{L})|poveda|povied|povedz|(?<!\p{L})(?:říc|řík|řek)|p[ií][sš]|napísa|napsa|ukáza|ukaž|zadá|zdie[lľ]|sd[ií]l|chce|chcú|chtěj|chtít|pýta|ptá|žiada|žádá|č[ií]ta(?!j mi(?!\p{L}))|(?<!\p{L})(?:pře)?(?:číst|čt[uiě](?! mi(?!\p{L})))|dikt[ou]|hláskuj|hláskova|vyslov|hovoriť|mluvit|prezrad|prozrad|sdělit|zopak/iu;
const LOST = /\b(?:lost|lose|forgot|forget|forgotten|gone|deleted|never wrote)\b|strat[ií]|ztrat[ií]|zabud|zapom|vymaza|smaza|nemám|nenaps|nenapís/iu;
/** @param {string} question */
export const handsOverWords = question => WORDS.test(question) && HAND_OVER.test(question) && !LOST.test(question);

// An unsure choice is never given as an answer. Pip asks back with the reviewed question instead.
const UNSURE = {
  en: 'I’m not sure. Did you mean: “{question}”', sk: 'Nie som si istý. Myslíš toto: „{question}“', cs: 'Nejsem si jistý. Myslíš tohle: „{question}“',
};

// When the model is awake and nothing fits. "My big brain is resting" (pip-chat.js) would not be true then.
const NOTHING = {
  en: 'I have no ready answer for that. Ask me about the game, wallets, staking or voting.',
  sk: 'Na to nemám pripravenú odpoveď. Opýtaj sa ma na hru, peňaženky, staking alebo hlasovanie.',
  cs: 'Na to nemám připravenou odpověď. Zeptej se mě na hru, peněženky, staking nebo hlasování.',
};

/** @param {unknown} text */
export const cleanQuestion = text => typeof text === 'string'
  ? text.normalize('NFC').replace(/\p{C}/gu, ' ').replace(/\s+/gu, ' ').trim() : '';

/** @param {string} line @param {string} language */
export function say(line, language) {
  const all = inEveryLanguage(line);
  return Object.hasOwn(all, language) ? all[language] : line;
}

/** @param {string} question @param {string} language @param {Pick} pick @returns {Promise<Answer>} */
export async function answerFrom(question, language, pick) {
  /** @param {string} line @param {Answer['by']} by @param {string | null} [topic] */
  const give = (line, by, topic = null) => ({ answer: say(line, language), topic, by });
  if (needsCare(question) || CARE_TOO.test(question)) return give(PIP_CARE, 'care');
  /** @param {typeof CHAIN_FAQ[number]} found @param {Answer['by']} by @returns {Answer} */
  const chain = (found, by) => ({
    answer: found.answer[/** @type {'en'} */ (Object.hasOwn(found.answer, language) ? language : 'en')], topic: found.id, by,
  });
  // The same order as in the game (pip-the-bot.js): a whole reviewed question may hold a word the filter misreads.
  const fixed = preparedQuestion(question);
  if (fixed) return give(fixed.answer, 'prepared', fixed.id);
  const fixedChain = chainPrepared(question);
  if (fixedChain) return chain(fixedChain, 'prepared');
  if (rudeText(question)) return give(PIP_UNKIND, 'unkind');
  const near = similarQuestion(question);
  if (near) return give(near.answer, 'prepared', near.id);
  const nearChain = chainSimilar(question);
  if (nearChain) return chain(nearChain, 'prepared');
  if (handsOverWords(question)) return chain(/** @type {NonNullable<ReturnType<typeof chainTopic>>} */ (chainTopic('wallet-words')), 'prepared');
  let id, sure;
  try { ({ id, sure } = await pick(question)); } catch {
    // The keyword search may give a line with a gap that only the game can fill.
    const line = pipAnswer(question);
    return give(line.includes('{') ? PIP_RESTING : line, 'resting');
  }
  const found = chainTopic(id);
  const topic = pipTopic(id);
  if (!sure && (found || topic)) {
    const spoken = /** @type {'en'} */ (Object.hasOwn(UNSURE, language) ? language : 'en');
    const meant = found ? found.question[spoken] : say(/** @type {NonNullable<typeof topic>} */ (topic).question, spoken);
    return { answer: UNSURE[spoken].replace('{question}', () => meant), topic: id, by: 'unsure' };
  }
  if (found) return chain(found, 'model');
  return topic ? give(topic.answer, 'model', topic.id) : { answer: NOTHING[/** @type {'en'} */ (Object.hasOwn(NOTHING, language) ? language : 'en')], topic: null, by: 'nothing' };
}
