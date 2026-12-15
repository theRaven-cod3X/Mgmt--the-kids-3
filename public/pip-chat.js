// Pip's own words in the chat, for when ChatGPT is off, busy or out of reach. A few topics, matched by keywords.
// Keys are English sentences, translated like the rest of the game.
/** @type {[RegExp, string][]} */
const TOPICS = [
  [/\b(hi|hello|hey|ahoj|čau|cau|hallo|hola|salut|ciao|cześć|привет)\b/i, 'Hi! I am Pip the Bot. Ask me about the game, the teams or the rules of Life.'],
  [/rule|how.*play|pravidl|hrát|hrat|regel|regla|règle/i, 'Draw on the small square, then on the bigger one, and wake each up. Then make your prophecy: does life go on, or die out? Beep always bets the other way.'],
  [/team|colou?r|red|green|blue|tým|barv/i, 'Every player is red, green or blue. Each win against Beep counts for your team. Which colour is the best colour? Let us find out!'],
  [/beep/i, 'Beep is the game’s AI. Whatever you predict, Beep bets the opposite. Beat Beep and your team scores.'],
  [/life|conway|glider|cell/i, 'In the Game of Life a square lives on with two or three neighbours, and a new one is born with exactly three. From that come gliders, flowers and whole worlds.'],
  [/dao|crypto|wallet|cosmos|blockchain|token/i, 'The DAO is a club for players of 18 and over, with a Cosmos wallet. I give no money advice. Your crypto wallet, your funds, your fun.'],
  [/privacy|data|soukrom|daten|datos/i, 'Our messages stay on this device. When ChatGPT answers for me, your message goes to OpenAI and nothing is kept by the game. Please never share personal details.'],
  // The season and Pip's journey: {season} is filled in by the game with the zodiac year and Pip's station.
  [/season|zodiac|lunar|station|sticker|journey|roadmap|horoscope|horoskop/i, '{season} Every world you make can earn one of my twelve stickers: look in Pip’s twelve stations.'],
  [/grow|continue|bigger|world/i, 'Open a world in the gallery and press Continue this world. The board doubles, and so do the drawings and the time it may live.'],
];
/** @param {string} text @returns {string} */
export function pipAnswer(text) {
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
  'Please give me back my voice! I chattered so much that the money for ChatGPT to talk for me is all used up. On Earth even words cost coins, who knew? I’ll be back in full voice by {date}. Until then, my own little words.',
  '*croak* My voice has gone on holiday: ChatGPT talks for me only while there is money for it, and I talked it all away. Back with big words by {date}. Meanwhile, ask me something simple!',
];
// Every sentence above, so scripts/untranslated.mjs can see that each one has its translations.
export const PIP_SENTENCES = Object.freeze([...TOPICS.map(([, answer]) => answer), PIP_RESTING, PIP_UNKIND, PIP_CARE, PIP_RETHINK, ...PIP_VOICELESS]);
