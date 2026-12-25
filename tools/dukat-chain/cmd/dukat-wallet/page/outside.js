// What a player does in the towns of the wide world: a role, the cat with a stolen fish, a quarrel for the judge, and what
// has been done so far. It is kept in this browser, is worth nothing, and the chain knows nothing of it. No drawing here.
import { CASES, ROLES } from './roles.js';
import { FOLK } from './folk.js';
import { luck } from './blocks.js';

/** The tasks of each role out here. `far` gets what is known of the player: { life, lands, built, won, riddles, sailed }. */
export const TASKS = {
  mayor: [['Free a land and build a camp on it.', 1, (f) => f.lands], ['Put up three buildings beside your camps.', 3, (f) => f.built]],
  ferryman: [['Walk through three towns.', 3, (f) => f.life.towns.length], ['Reach another planet on your own ship.', 1, (f) => f.sailed]],
  puzzler: [['Solve the puzzles of three animals.', 3, (f) => f.won], ['Solve a riddle of Svetovit.', 1, (f) => f.riddles]],
  catcher: [['Walk after a cat and get the fish back, three times.', 3, (f) => f.life.caught]],
  judge: [['Decide five quarrels in the towns.', 5, (f) => f.life.judged], ['Let two quarrels end with a handshake.', 2, (f) => f.life.hands]],
};
/** Reads what is kept. Whatever does not fit is left out. */
export function readLife(text) {
  let raw = null; try { raw = JSON.parse(text); } catch { /* then a new one */ }
  const n = (v) => (Number.isInteger(v) && v >= 0 ? Math.min(v, 9999) : 0), days = (o) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k, v]) => /^\d+,\d+$/.test(k) && Number.isInteger(v)).slice(-64));
  return { role: Object.hasOwn(ROLES, raw?.role ?? '') ? raw.role : null, towns: [...new Set((Array.isArray(raw?.towns) ? raw.towns : []).filter((t) => /^\d+,\d+$/.test(t)))].slice(0, 200), caught: n(raw?.caught), judged: n(raw?.judged), hands: n(raw?.hands), thief: days(raw?.thief), court: days(raw?.court) };
}
export const titled = (role, facts) => (TASKS[role].every(([, need, far]) => far(facts) >= need) ? ROLES[role].title : null);

const key = (planet, t) => `${planet},${t.n}`;
export function visited(life, planet, t) { const k = key(planet, t); if (life.towns.includes(k)) return false; life.towns.push(k); return true; }
/** Whether a cat in this town has a stolen fish today. Not in every town, and only until the player has it back. */
export const steals = (life, planet, t, day) => t.homes > 3 && life.thief[key(planet, t)] !== day && (life.role === 'catcher' || luck(day, t.n, 71) < 0.5);
export function gotFish(life, planet, t, day) { life.thief[key(planet, t)] = day; life.caught++; }
/** The quarrel that waits in this town today, for a judge only: { n, a, b, about, says, say }, or null. */
export function quarrelIn(life, planet, t, day) {
  if (life.role !== 'judge' || t.homes < 2 || life.court[key(planet, t)] === day) return null;
  const from = Math.floor(luck(day, t.n, 72) * FOLK.length), a = FOLK[from], b = FOLK[(from + 1 + Math.floor(luck(t.n, day, 73) * (FOLK.length - 1))) % FOLK.length], n = Math.floor(luck(t.n + planet, day, 74) * CASES.length), c = CASES[n];
  const fill = (s) => s.replaceAll('{a}', a.name).replaceAll('{b}', b.name), first = Math.floor(luck(day, t.n, 75) * 3);
  return { n, a, b, about: fill(c.about), says: [c.a, c.b], say: [0, 1, 2].map((i) => (i + first) % 3).map((at) => ({ at, text: fill(c.say[at][0]), end: fill(c.say[at][1]), hands: Boolean(c.say[at][2]) })) };
}
/** The judge decides. Returns how it ended. */
export function decide(life, planet, t, day, at) {
  const q = quarrelIn(life, planet, t, day), way = q?.say.find((s) => s.at === at); if (!way) return null;
  life.court[key(planet, t)] = day; life.judged++; if (way.hands) life.hands++;
  return way.end + (way.hands ? ' They shook hands.' : '');
}
