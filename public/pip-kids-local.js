// What "Ask Pip together" can answer on the device: a prepared children's question (pip-kids.js), words of danger or
// harm, and personal details. The page settles these before anything is sent, and the server checks them again.
import { clean, closest, ranked, words } from './faq-match.js';
import { needsCare, rudeText } from './nickname.js';
import { KIDS_FAQ } from './pip-kids.js';

/** @typedef {import('./pip-kids.js').KidsEntry} KidsEntry */
const byId = new Map(KIDS_FAQ.map(entry => [entry.id, entry]));
/** @type {Map<string, KidsEntry>} */
const exact = new Map();
/** @type {[Set<string>, string][]} */
const shapes = [];
for (const entry of KIDS_FAQ) {
  for (const line of [entry.question, ...entry.also]) {
    exact.set(clean(line), entry);
    const set = words(line);
    if (set.size) shapes.push([set, entry.id]);
  }
}

/** @param {unknown} id */
export const kidsTopic = id => typeof id === 'string' ? byId.get(id) : undefined;

/** @param {string} text @param {boolean} [whole] only a whole reviewed question, never a look-alike */
export function kidsMatch(text, whole = false) {
  const key = clean(text);
  return exact.get(key) || exact.get(key.replace(/,? pip$/u, '')) || (whole ? undefined : kidsTopic(closest(text, shapes)));
}

/** The prepared questions that share a word with this one, best first. @param {string} text @param {number} most @returns {KidsEntry[]} */
export const kidsNear = (text, most) => ranked(words(text), shapes).slice(0, most)
  .map(([id]) => byId.get(id)).filter(entry => entry !== undefined);

/** Others with the same tag, in the order of the list. @param {string} tag @param {string} [except] */
export const kidsTagged = (tag, except) => KIDS_FAQ.filter(entry => entry.id !== except && entry.tags.includes(tag));

export const CHILD_CARE = 'I’m glad you said that. It is not your fault. I’m only an AI, so please tell a grown-up you trust right now. If somebody is in danger, call 112.';
export const CHILD_UNKIND = 'Let’s use kind words here. Do you want to ask me something else?';
export const CHILD_RETHINK = 'Oops, my words got tangled up! Try another question, or look in a book together.';
export const CHILD_RESTING = 'My talking voice is having a rest. My ready answers are wide awake, so pick one of those!';

// More ways a small child says that something is wrong, beside needsCare(). A false alarm costs one kind sentence.
const CARE = /\b(?:hits?|hitting|hurts?|hurting|kicks?|beats?|touch(?:es|ed|ing)?|scares?) (?:me|us|my (?:mum|mom|mother|dad|sister|brother))\b|\bdisappear for ?ever\b|\bnobody (?:likes|loves|wants) me\b|\bwish i (?:was|were) (?:dead|gone)\b|\bbad secret\b|\b(?:not|never|don'?t) (?:to )?tell (?:my |your )?(?:mum|mummy|mom|mommy|dad|daddy|parents|anyone|anybody)\b|\b(?:ate|eaten|eat|swallow(?:ed)?|drank|drink) (?:the |some |a )*(?:pills?|medicine|tablets?|battery|bleach)\b/iu;
// The plainest ways to say the same in the languages that PRIVATE covers. New answers stay off until more are checked.
const CARE_ELSEWHERE = /(?:bije|mlátí|kope) (?:mě|mne)(?![\p{L}])|(?<![\p{L}])(?:mě|mne|ma|mnie) (?:bije|bijú|mlátí|mláti|kope|kopie)(?![\p{L}])|(?:bije|mláti|kope) ma(?![\p{L}])|(?:bije|kopie) mnie|(?:schlägt|tritt) mich|(?:tut|tun) mir weh|me (?:frappe|tape|pega|pegan|bate|batem)(?![\p{L}])|me fait mal|me hacen daño|me hace daño|mi (?:picchia|picchiano|fa del male)|(?:slaat|schopt) (?:me|mij)(?![\p{L}])|doet (?:me|mij) pijn|меня (?:бьют|бьёт|бьет)|(?:бьют|бьёт|бьет) меня|мене б.?(?:є|ють)|б.?(?:є|ють) мене/iu;
// Personal details. The page asks for none, so a likely one is turned away before a model could read it.
const PRIVATE = [
  /[^\s@]+@[^\s@]+\.[^\s@]+/u, /https?:|www\./iu, /(?:\d[\s().\-/]*){7,}/u,
  /\b(?:my name is|my names|i am called|i'?m called|call me|i live (?:at|in|on|near)|my address|my phone|my number is|my school is|i go to .{1,40}\bschool|my password|my birthday is|i was born (?:on|in))\b/iu,
  /(?:jmenuju se|jmenuji se|bydlím|volám sa|bývam|ich heiße|ich heisse|mein name ist|ich wohne|je m'appelle|j'habite|me llamo|mi nombre es|vivo en|mi chiamo|abito a|nazywam się|mam na imię|mieszkam|meu nome é|eu moro|ik heet|ik woon|меня зовут|я живу|мене звати)/iu,
];
/** @param {string} text */
export const childCare = text => needsCare(text) || CARE.test(text.replace(/’/g, "'")) || CARE_ELSEWHERE.test(text.normalize('NFC'));
/** @param {string} text */
export const personalDetails = text => PRIVATE.some(pattern => pattern.test(text.replace(/’/g, "'")));

/** @typedef {'prepared' | 'care' | 'private' | 'unkind' | 'rethink' | 'resting' | 'live'} ChildKind */
/** @typedef {{ category: string, sub: string, tags: string[] }} ChildPlace */
/** @typedef {{ kind: ChildKind, reply: string, topic?: string, share?: ChildPlace }} ChildAnswer */

/** What can be answered here, without a model, a budget or a network. @param {string} question @returns {ChildAnswer | null} */
export function localChildAnswer(question) {
  const exact = kidsMatch(question, true);
  if (exact) return { kind: 'prepared', reply: exact.answer, topic: exact.id };
  if (childCare(question)) return { kind: 'care', reply: CHILD_CARE };
  if (personalDetails(question)) return { kind: 'private', reply: kidsTopic('kids-safe-tellname')?.answer || CHILD_RETHINK };
  if (rudeText(question)) return { kind: 'unkind', reply: CHILD_UNKIND };
  const close = kidsMatch(question);
  return close ? { kind: 'prepared', reply: close.answer, topic: close.id } : null;
}
