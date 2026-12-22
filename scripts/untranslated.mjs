// Lists the sentences of the game that still wait for a translation, so translators know where to start.
//   node scripts/untranslated.mjs            every sentence with the number of languages that lack it
//   node scripts/untranslated.mjs --check    fail if any language lacks a sentence
//   node scripts/untranslated.mjs cs         only what Czech lacks (any language code works)
// It reads every t('…') in public/*.js, the handbook's words (the button tips) and Pip's own chat lines (pip-chat.js). The little book itself is kept
// in English on purpose for now (plain('…')), so it is not listed.
import { readFileSync, readdirSync } from 'node:fs';
import { inEveryLanguage } from '../public/i18n.js';
import { HANDBOOK } from '../public/handbook.js';
import { SUPPORT_WORDS } from '../public/support-words.js';
import { PIP_SENTENCES } from '../public/pip-chat.js';
import { WALLET_QUESTIONS, WALLET_WORDS } from '../public/wallet-quiz.js';
import { MEMBERSHIP_WORDS } from '../public/membership.js';
import { BALLOT_WORDS } from '../public/ballot-view.js';
import { CARD_WORDS } from '../public/jury-card.js';
import { BOOK_WORDS } from '../public/book-words.js';
import { APPEAL_WORDS } from '../public/jury-appeal.js';
import { REPLAY_WORDS } from '../public/world-replay.js';
import { WORLD_EXPORT_WORDS } from '../public/world-export.js';
import { BADGES } from '../public/traits.js';
import { SENATE_WORDS } from '../public/senate.js';
import { SEATS } from '../public/governance.js';

const dir = new URL('../public/', import.meta.url);
const source = readdirSync(dir).filter((f) => f.endsWith('.js') && !/^(?:i18n|spoken|words-[a-z]+)\.js$/.test(f)).map((f) => readFileSync(new URL(f, dir), 'utf8')).join('\n');
const sentences = new Set([...HANDBOOK.flatMap((c) => c.items.map((i) => i.text)), ...PIP_SENTENCES, ...Object.values(SUPPORT_WORDS),
  ...Object.values(WORLD_EXPORT_WORDS),
  ...Object.values(BADGES), ...WALLET_QUESTIONS.flat(), ...Object.values(WALLET_WORDS), ...Object.values(BALLOT_WORDS),
  ...Object.values(MEMBERSHIP_WORDS), ...Object.values(CARD_WORDS), ...Object.values(REPLAY_WORDS), ...Object.values(APPEAL_WORDS),
  ...Object.values(BOOK_WORDS), ...Object.values(SENATE_WORDS), ...SEATS.map((seat) => seat.name)]);
const call = /\bt\(\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|`((?:[^`\\$]|\\.)*)`)/g;
for (let m; (m = call.exec(source));) sentences.add((m[1] ?? m[2] ?? m[3]).replace(/\\(['"`])/g, '$1').replace(/\\n/g, '\n'));

const languages = Object.keys(inEveryLanguage('Play')).filter((code) => code !== 'en');
const check = process.argv[2] === '--check';
const only = check ? undefined : process.argv[2];
if (only && !languages.includes(only)) { console.error(`Unknown language "${only}". Known: ${languages.join(' ')}`); process.exit(1); }

let waiting = 0;
for (const sentence of sentences) {
  const have = /** @type {Record<string, string>} */ (inEveryLanguage(sentence));
  const lacking = languages.filter((code) => !have[code]);
  if (only ? !lacking.includes(only) : !lacking.length) continue;
  waiting++;
  console.log(only ? sentence : `[${lacking.length}/${languages.length}] ${sentence}`);
}
console.log(`\n${sentences.size} sentences, ${waiting} waiting${only ? ` in ${only}` : ' in at least one language'}.`);
if (check && waiting) process.exitCode = 1;
