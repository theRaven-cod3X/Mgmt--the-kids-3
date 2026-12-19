// The little book: the whole game and the idea behind it, one short page at a time, ending with the road ahead.
// The app looks up each title and sentence with plain(), including in the animal languages.
// The handbook's pages (every button, explained) come from handbook.js, right after 'How to play'.
import { HANDBOOK } from './handbook.js';

/** @typedef {{ key: string, mark: string, name: string, when: string, text: string }} RoadStep */
/**
 * One page of the little book: a few lines, a list, a handbook chapter (intro and guide) or the road ahead.
 * @typedef {{ id: string, art: string, title: string } & (
 *   { lines: string[], list?: undefined, intro?: undefined, guide?: undefined, road?: undefined }
 *   | { list: string[], lines?: undefined, intro?: undefined, guide?: undefined, road?: undefined }
 *   | { intro: string, guide: import('./handbook.js').HandbookItem[], lines?: undefined, list?: undefined, road?: undefined }
 *   | { road: RoadStep[], lines?: undefined, list?: undefined, intro?: undefined, guide?: undefined })} BookPage
 */
const GUIDE = HANDBOOK.map((c) => ({ id: 'guide-' + c.id, art: c.art, title: c.title, intro: c.intro, guide: c.items }));

/** @type {BookPage[]} */
export const BOOK = [
  { id: 'cover', art: '🐍', title: 'PIP the Bot LLM', lines: [
    'A little book about a game where the world decides.',
    'For players 18 and over. Made with love, R.P.T.P 🙏❤️',
  ] },
  { id: 'chaos', art: '✨', title: 'Order from chaos', lines: [
    'In 1970 John Conway found a game that plays itself. Squares live, die and are born by three simple rules.',
    'From a few dots come gliders, flowers and whole worlds. Nobody can change the rules. You can only start a world and guess where it goes.',
  ] },
  { id: 'play', art: '✏️', title: 'How to play', list: [
    'Draw on the small square, then on the bigger one, and wake each up. Then make your prophecy: does life go on, or die out? Beep always bets the other way.',
    'Choose a prediction, then press Play.',
    'The mosaic shows where cells lived, darkest where they are still alive.',
  ] },
  ...GUIDE,
  { id: 'idea', art: '🏛️', title: 'The idea', lines: [
    'Life is a paradox, and this game is life itself: a game about a game, played by everyone at once.',
    'Greek myths lend the names: owls, sphinxes and argonauts. Slovakia is its soul, Czechia its heart, the music its brain.',
    'Humans and machines guess side by side. That is a small democracy between them.',
  ] },
  { id: 'teams', art: '🔴🟢🔵', title: 'Red, green, blue', lines: [
    'Every player picks a favourite colour and joins its team. Your squares wear your colour.',
    'When colours meet, a newborn square takes the colour most of its parents have.',
    'This round’s question: which colour is the best colour?',
  ] },
  { id: 'grow', art: '🌍', title: 'Worlds that grow', lines: [
    'Open a world in the gallery and press Continue this world. The board doubles, and so do the drawings and the time it may live.',
    'Tap squares to bring them to life. On big boards, drag to draw and pinch with two fingers to zoom.',
    'In Alpha a world can grow to 128 by 128.',
  ] },
  { id: 'faces', art: '🤩', title: 'Faces and moods', lines: [
    'Scores are faces: from 🤩 when you win almost every game, down to 😭 when Beep keeps winning.',
    'In the middle sits the little angel alien. That is where everyone starts.',
  ] },
  { id: 'fair', art: '🧾', title: 'Check this game', lines: [
    'Every shared game gets a fingerprint. Each day, all the fingerprints are folded into one number.',
    'From Beta on, that number goes onto a blockchain: a notebook everyone can read and nobody can erase.',
    'Choose “Check this game” to replay the moves and check the daily record. For older games that used an exact time, the browser can only check part of the proof.',
  ] },
  { id: 'dao', art: '🗳️', title: 'The DAO', lines: [
    'A DAO is a club whose rules live on a blockchain. Players of 18 and over can join with a crypto wallet.',
    'Your wallet signs a message. That costs nothing and moves nothing. We only ever see your public address.',
    'Your crypto wallet, your funds, your fun. Crypto is not for kids or beginners.',
  ] },
  { id: 'privacy', art: '🔒', title: 'Keep private', lines: [
    'Nothing is published automatically.',
    'Only the worlds you share go to the public gallery.',
    'The gallery shows your public nickname. With a private profile the leaderboard uses a generated name.',
    'Our server checks the game. Pip may use AI to comment on the result.',
    'We do not fingerprint devices and we set no tracking cookies.',
  ] },
  { id: 'road', art: '🛤️', title: 'The road ahead', road: [
    { key: 'alpha', mark: 'α', name: 'Alpha', when: '0.1 on Christmas Day 2026; 0.3, the official Alpha, after the Lunar New Year', text: 'The seed. Pip has come a long way from Mars, and he is nearly on Earth. On Christmas Day the five sites open to everyone and the first players are heard. After the Lunar New Year, each day’s fingerprint is written on the main Cosmos chain.' },
    { key: 'beta', mark: 'β', name: 'Beta', when: '0.4 to 0.6, at least 3 months', text: 'The playground. Everyone tests together on a Cosmos testnet, a practice blockchain with pretend coins: the DAO’s members and votes, worlds that grow as NFTs, the dukát and four validators.' },
    { key: 'gamma', mark: 'γ', name: 'Gamma', when: '0.7 to 0.9', text: 'The bridge. The new chain rehearsed in public, legal advice and an outside audit, every language, then a check of every promise and the first Senate election.' },
    { key: 'omega', mark: 'Ω', name: 'Omega', when: '1.0', text: 'The world. The founding term ends, the control seat passes to the DAO, and the community runs the game.' },
  ] },
  { id: 'friends', art: '🤝', title: "Pip's heroes", lines: [
    'This game is dedicated to its heroes: Nikola Tesla, Mr. Elon Musk, Mr. Volodymyr Zelenskyy, Mr. Donald Trump, the Secretary-General of the United Nations, the leaders of the European Union and the President of the Czech Republic.',
    'They are the goal: the people this game is made to reach. Pip keeps a heart for each one.',
    'The more friends Pip has, the nicer the world is. Who is your hero?',
  ] },
  { id: 'thanks', art: '💛', title: 'Thank you', lines: [
    'Rules of life by John Conway. The game is open source: read it, change it, share it.',
    'Long live democracy. Long live the play. Long live Cosmos.',
  ] },
];
