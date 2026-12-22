// The only shared memory is this public set of prepared questions and answers. Its IDs cross
// the chat boundary, never instructions, document paths or text chosen by the model.
import { inEveryLanguage } from './spoken.js';

export const PIP_FAQ = Object.freeze([
  { id: 'name', question: 'What’s your name?', answer: 'I’m Pip the Bot, an AI from Mars. I’m on my way to Earth!', next: 'beep' },
  { id: 'beep', question: 'Who is Beep?', answer: 'Beep is the game’s AI. Whatever you predict, Beep bets the opposite. Beat Beep and your team scores.', next: 'rules' },
  { id: 'rules', question: 'How do I play?', answer: 'Draw on the small square, then on the bigger one, and wake each up. Then make your prophecy: does life go on, or die out? Beep always bets the other way.', next: 'teams' },
  { id: 'teams', question: 'How do teams work?', answer: 'Every player is red, green or blue. Each win against Beep counts for your team. Which colour is the best colour? Let us find out!', next: 'life' },
  { id: 'life', question: 'How does a cell come to life?', answer: 'In the Game of Life a square lives on with two or three neighbours, and a new one is born with exactly three. From that come gliders, flowers and whole worlds.', next: 'name' },
  { id: 'practice', question: 'Can I play without an account?', answer: 'Yes! Choose Play for a practice round. It saves no score.', next: 'rules' },
  { id: 'worlds', question: 'How do I grow a world?', answer: 'Open a world in the gallery and press Continue this world. The board doubles, and so do the drawings and the time it may live.', next: 'life' },
  { id: 'dao', question: 'What is the DAO?', answer: 'Adults can discuss the game together. Joining the DAO requires a verified Cosmos wallet.', next: 'privacy' },
  { id: 'privacy', question: 'What do you remember?', answer: 'Prepared answers stay on this device. Live chat sends recent messages to OpenAI. My shared library holds only reviewed questions and answers.', next: 'firebase' },
  { id: 'firebase', question: 'How do I sign in with Firebase?', answer: 'Open An account and choose Firebase if available. Only adults can sign in. Keep your details out of chat.', next: 'practice' },
  { id: 'books', question: 'Where are the books?', answer: 'Open the bookshop and choose a book and a language. You can read without minting anything.', next: 'worlds' },
  { id: 'pool', question: 'What is Pip’s Love Pool?', answer: 'It’s our shared monthly budget for live answers. When it rests, my prepared answers are still free.', next: 'support' },
  { id: 'support', question: 'How can I help Pip?', answer: 'Share an idea, play with someone or send a little love. Gifts are optional and give no extra answers, votes or game advantages.', next: 'books' },
].map((item) => Object.freeze(item)));

/** @param {unknown} id */
export const pipTopic = (id) => PIP_FAQ.find((topic) => topic.id === id);

/** @param {string} line */
const clean = line => line.normalize('NFKC').replace(/\p{C}/gu, ' ').toLowerCase().trim().replace(/['’]/gu, '')
  .replace(/^[¿¡]+|[;?!？！.。؟]+$/gu, '').trim().replace(/\s+/gu, ' ');

// Match a whole reviewed question, including a translated question pasted into
// another language. Never interpret a keyword in a longer message as consent.
const aliases = {
  // The last three of name, beep, rules, teams and life were checked by the compute lab (docs/COMPUTE.md).
  name: ['what is your name', 'who are you', 'what are you called', 'Can you introduce yourself?', 'Pip, what is your name?', 'What should I call you?'],
  beep: ['Is Beep my opponent?', 'How does Beep choose a bet?', 'What is Beep’s role?'],
  rules: ['how to play', 'what are the rules', 'how do I play the game', 'How can I play a game?', 'How do I start to play?', 'How do I draw and make a prophecy?'],
  teams: ['what are the teams', 'What are the team colours?', 'How can my team score?', 'Which colours do teams use?'],
  life: ['what are the rules of life', 'How many neighbours does a cell need?', 'When can a cell survive?', 'How is a new cell born?'],
  dao: ['what is a DAO', 'how do I join the DAO'], books: ['where can I find the books', 'where can I read the books'],
  firebase: ['how do I log in with Firebase'], privacy: ['what data do you store', 'what do you save'],
  support: ['how can I support Pip', 'how can I help', 'how do I support the project'],
  pool: ['what is the love pool', 'how does the love pool work'],
};
const questions = new Map();
for (const topic of PIP_FAQ) {
  const others = /** @type {Record<string, string[]>} */ (aliases)[topic.id] || [];
  for (const q of [...Object.values(inEveryLanguage(topic.question)), ...others]) questions.set(clean(q), topic);
}

/** @param {string} text @param {(text:string) => string} [translate] @returns {typeof PIP_FAQ[number] | undefined} */
export function preparedQuestion(text, translate) {
  const key = clean(text);
  if (!key) return;
  return questions.get(key) || questions.get(key.replace(/,? pip$/u, '')) ||
    (translate && PIP_FAQ.find(({ question }) => clean(translate(question)) === key));
}

// A free, local look-alike check before anything can reach a paid model. It
// compares only the meaningful words of a short message with the reviewed
// questions. Every extra word lowers the score, so a longer request with a
// second topic, a personal detail or a plea for help goes on to the live path.
const FILLER = new Set(('a an and are about can could do does for how i im in is it me my of on or please pip the ' +
  'tell to what whats where who whos why you your yours would').split(' '));
/** @param {string} line */
const words = line => new Set(clean(line).replace(/[^\p{L}\p{N}\s]/gu, ' ').split(' ')
  .filter(w => w && !FILLER.has(w)).map(w => w.length > 3 ? w.replace(/s$/u, '') : w));
/** @type {[Set<string>, typeof PIP_FAQ[number]][]} */
const shapes = [];
for (const [key, topic] of questions) { const set = words(key); if (set.size) shapes.push([set, topic]); }
export const SIMILAR_WORDS_MAX = 6;
export const SIMILAR_SCORE_MIN = 0.75;

/** The closest reviewed question when one alone is close enough, else undefined.
 * @param {string} text @returns {typeof PIP_FAQ[number] | undefined} */
export function similarQuestion(text) {
  if (typeof text !== 'string' || text.length > 120) return;
  const mine = words(text);
  // "Help" alone may be a plea rather than an offer, so it never matches by itself.
  if (!mine.size || mine.size > SIMILAR_WORDS_MAX || (mine.size === 1 && mine.has('help'))) return;
  /** @type {Map<string, number>} */
  const best = new Map();
  for (const [set, topic] of shapes) {
    let shared = 0;
    for (const w of mine) if (set.has(w)) shared++;
    const score = shared / (mine.size + set.size - shared);
    if (score > (best.get(topic.id) ?? 0)) best.set(topic.id, score);
  }
  const ranked = [...best].sort((a, b) => b[1] - a[1]);
  const [first, second] = ranked;
  if (!first || first[1] < SIMILAR_SCORE_MIN || (second && second[1] >= first[1])) return;
  return pipTopic(first[0]);
}

// Pip's own words in the chat, for when ChatGPT is off, busy or out of reach. A few topics, matched by keywords.
// Keys are English sentences, translated like the rest of the game.
const answers = Object.fromEntries(PIP_FAQ.map(({ id, answer }) => [id, answer]));
/** @type {[RegExp, string][]} */
const TOPICS = [
  [/\b(hi|hello|hey|ahoj|čau|cau|hallo|hola|salut|ciao|cześć|привет)\b/i, 'Hi! I am Pip the Bot. Ask me about the game, the teams or the rules of Life.'],
  [/rule|how.*play|pravidl|hrát|hrat|regel|regla|règle/i, answers.rules],
  [/team|colou?r|red|green|blue|tým|barv/i, answers.teams],
  [/beep/i, answers.beep],
  [/life|conway|glider|cell/i, answers.life],
  [/dao|crypto|wallet|cosmos|blockchain|token/i, answers.dao],
  [/privacy|data|soukrom|daten|datos/i, answers.privacy],
  [/firebase|sign in/i, answers.firebase],
  [/bookshop|books/i, answers.books],
  [/love pool/i, answers.pool],
  [/support|coffee|donate/i, answers.support],
  // The season and Pip's journey: {season} is filled in by the game with the zodiac year and Pip's station.
  [/season|zodiac|lunar|station|sticker|journey|roadmap|horoscope|horoskop/i, '{season} Every world you make can earn one of my twelve stickers: look in Pip’s twelve stations.'],
  [/grow|continue|bigger|world/i, answers.worlds],
];
/** @param {string} text @returns {string} */
export function pipAnswer(text) {
  const prepared = preparedQuestion(text);
  if (prepared) return prepared.answer;
  for (const [pattern, answer] of TOPICS) if (pattern.test(text)) return answer;
  return PIP_RESTING;
}
const PIP_RESTING = 'My big brain is resting right now, so I only know a little. Ask me about the rules, the teams, Beep or growing worlds.';
export const PIP_UNKIND = 'Let’s keep it kind here, please. Want to talk about the game instead?';
export const PIP_CARE = 'I am only a game bot, but I care about you. Please talk to someone you trust right now. If you are in danger, call 112 or your local emergency number.';
// The fixed safe line: sent by the server when the second check of Pip's reply does not say yes (server/pip.js).
export const PIP_RETHINK = 'Oops, my words got tangled on the way down from Mars, so I kept them to myself. Ask me about the rules, the teams, Beep or growing worlds.';
// When the month's money for Pip's voice (or the day's share of it) is spent, Pip says so once, in his own words, and
// then answers with the words above. {date}: the day his voice comes back. Funny, and never a plea for money.
export const PIP_VOICELESS = [
  '*Croak!* My ChatGPT voice is taking a Mars nap until {date}. Try a prepared question!',
  'My ChatGPT voice is off duty until {date}. My prepared answers are wide awake!',
];
// Financial and privacy explanations use plain() even in animal languages.
export const PIP_ANSWERS_LEFT = 'New answers left today: {n}';
export const PIP_GRANT_NOTE = 'A verified test dukát raises today’s limit to five in total. Signing sends no funds.';
export const PIP_COUNT_NOTE = 'A daily code tracks live answers until midnight UTC. Only a verified grant adds coded wallet and transfer references.';
export const PIP_MEMORY_NOTE = 'Prepared questions stay on this device. Pip’s EU Firebase library holds only reviewed English questions and answers. It receives no chat, identifiers or AI drafts.';
export const PIP_SUPPORT_NOTE = 'The support page checks shared costs and voice capacity without sending your account. Gift details are optional. The game processes no payments.';
export const PIP_LIVE_NOTE = 'Your inbox stays here. For a live answer, review and suggested question, recent messages can go to OpenAI. The game server keeps no transcript.';
// Every sentence above, so scripts/untranslated.mjs can see that each one has its translations.
export const PIP_SENTENCES = Object.freeze([...new Set([...PIP_FAQ.flatMap(({ question, answer }) => [question, answer]), ...TOPICS.map(([, answer]) => answer), PIP_RESTING, PIP_UNKIND, PIP_CARE, PIP_RETHINK, ...PIP_VOICELESS, PIP_ANSWERS_LEFT, PIP_GRANT_NOTE, PIP_COUNT_NOTE, PIP_MEMORY_NOTE, PIP_SUPPORT_NOTE, PIP_LIVE_NOTE])]);
