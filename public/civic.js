// The DAO's common life: honours, field grants and the Games of Life. docs/CHARTER.md (Part XI) says the same in
// plain words.
//
// - Honours are badges for service. They cannot be sold or passed on, they are worth no dukáty, and they add no
//   weight to a vote: one member, one vote, whatever a member has done.
// - Field grants: each seat of the Senate has an equal yearly budget for work in its field. The Assembly votes on
//   each field's programme. The results are published for everyone.
// - The Games of Life: once in every term the members compete in events decided from games anyone can replay.
//   Winners receive an olive wreath (an honour) and nothing else: the Charter forbids pay for play.
//
// The Games are deliberately not named after the Olympic Games: those words are protected by law in the Czech
// Republic and elsewhere. Nothing here is sent anywhere or stored. Amounts are BigInt micro-dukáty.
import { SEATS, RULES, termOf, byLot } from './governance.js';
import { mayReceive } from './economy.js';
import { proveGame } from './consensus.js';

const DAY = 86_400_000;

/**
 * @typedef {object} Civic
 * @property {number} fieldsShare share of the treasury (as it stood when the year began) for all field budgets together
 * @property {number} maxGrantShare the most one grant may take of its field's yearly budget
 * @property {number} gamesDays how long the Games last
 */
/** @type {Readonly<Civic>} */
export const CIVIC = Object.freeze({ fieldsShare: 0.05, maxGrantShare: 0.25, gamesDays: 30 });
/** @type {Record<keyof Civic, [number, number]>} */
const CIVIC_BOUNDS = { fieldsShare: [0, 0.1], maxGrantShare: [0.05, 0.5], gamesDays: [7, 60] };

/** A change by an ordinary vote, within bounds. @param {Readonly<Civic>} rules @param {Record<string, unknown>} changes @returns {Readonly<Civic>} */
export function changeCivic(rules, changes) {
  const next = { ...rules };
  for (const [key, value] of Object.entries(changes)) {
    const range = CIVIC_BOUNDS[/** @type {keyof Civic} */ (key)];
    if (!range) throw new Error(`"${key}" is not a rule a vote can change.`);
    if (typeof value !== 'number' || !Number.isFinite(value) || value < range[0] || value > range[1]) throw new Error(`${key} must be between ${range[0]} and ${range[1]}.`);
    next[/** @type {keyof Civic} */ (key)] = value;
  }
  return Object.freeze(next);
}

// ---------- Honours ----------

/** @typedef {'founder' | 'senator' | 'validator' | 'juror' | 'panelist' | 'translator' | 'grantee' | 'player' | 'wreath'} HonourKind */
/**
 * @typedef {object} HonourType
 * @property {HonourKind} key
 * @property {string} name
 * @property {string} given what it is given for
 * @property {'chain' | 'attested'} by 'chain': the chain's own record shows it happened. 'attested': someone must confirm it.
 */
/** @type {readonly HonourType[]} */
export const HONOURS = Object.freeze([
  { key: 'juror', name: 'The pebble', given: 'Sitting on a jury that gave its verdict. Athenians voted with pebbles.', by: 'chain' },
  { key: 'panelist', name: 'The panel', given: 'Serving on a citizens’ panel that published its advice.', by: 'chain' },
  { key: 'senator', name: 'The seat', given: 'Serving a full term in the Senate.', by: 'chain' },
  { key: 'validator', name: 'The watch', given: 'Keeping the chain for a full term without a lie.', by: 'chain' },
  { key: 'translator', name: 'The bridge', given: 'A translation taken into the game.', by: 'attested' },
  { key: 'grantee', name: 'The work', given: 'A grant’s work delivered and published for everyone.', by: 'chain' },
  { key: 'player', name: 'The starting line', given: 'Taking part in the Games of Life.', by: 'chain' },
  { key: 'wreath', name: 'The olive wreath', given: 'Winning an event of the Games of Life.', by: 'chain' },
  { key: 'founder', name: 'The first stone', given: 'Founding the game. There is one.', by: 'attested' },
]);

/**
 * @typedef {object} Honour
 * @property {HonourKind} kind
 * @property {string} to the member's address
 * @property {string} fact the record it rests on, such as "jury:482" or "games:2:mosaic". Never anything personal.
 * @property {number} at
 */

/**
 * Gives an honour. It rests on a recorded fact, it is given once for that fact, and a member may always say no.
 * @param {readonly Honour[]} held @param {Honour} honour @param {{ member: boolean, adult: boolean, declines?: boolean }} who
 * @returns {readonly Honour[]}
 */
export function awardHonour(held, honour, who) {
  if (!HONOURS.some((h) => h.key === honour.kind)) throw new Error(`"${honour.kind}" is not an honour.`);
  if (!who.member || !who.adult) throw new Error('Honours are for members of the DAO.');
  if (typeof honour.fact !== 'string' || !honour.fact.trim() || honour.fact.length > 100) throw new Error('An honour rests on a recorded fact.');
  if (!honour.to) throw new Error('An honour is given to a member.');
  if (who.declines) return held; // the right to refuse an honour
  if (honour.kind === 'founder' && held.some((h) => h.kind === 'founder')) throw new Error('There is one first stone.');
  if (held.some((h) => h.kind === honour.kind && h.to === honour.to && h.fact === honour.fact)) return held; // once for each fact
  return Object.freeze([...held, Object.freeze({ kind: honour.kind, to: honour.to, fact: honour.fact.trim(), at: honour.at })]);
}

/** An honour stays with the member who earned it. It cannot be sold, lent or inherited. @returns {never} */
export function transferHonour() { throw new Error('An honour cannot be sold or passed on.'); }

/**
 * Takes an honour back, in one case only: a jury found that what it was given for did not happen.
 * @param {readonly Honour[]} held @param {{ kind: HonourKind, to: string, fact: string }} which @param {'true' | 'false' | 'contested'} neverHappened
 * @returns {readonly Honour[]}
 */
export function strikeHonour(held, which, neverHappened) {
  if (neverHappened !== 'true') return held;
  return Object.freeze(held.filter((h) => !(h.kind === which.kind && h.to === which.to && h.fact === which.fact)));
}

/** @param {readonly Honour[]} held @param {string} member */
export const honoursOf = (held, member) => held.filter((h) => h.to === member);

/** However many honours a member holds, their ballot weighs one. @param {readonly Honour[]} _honours */
export const voteWeight = (_honours) => 1;

/** The honour as an NFT reads: a badge that cannot change hands and is worth nothing. @param {Honour} honour */
export function honourMetadata(honour) {
  const type = /** @type {HonourType} */ (HONOURS.find((h) => h.key === honour.kind));
  return {
    name: type.name,
    description: type.given,
    transferable: false,
    attributes: [{ trait_type: 'Honour', value: type.key }, { trait_type: 'For', value: honour.fact }, { trait_type: 'Given', value: new Date(honour.at).toISOString().slice(0, 10) }],
  };
}

// ---------- Field grants ----------

const validSeat = (/** @type {string} */ seat) => SEATS.some((s) => s.key === seat);

/**
 * One field's budget for a year: an equal part for every seat, taken from 5% of the treasury as it stood when
 * the year began. It sits inside the treasury's yearly ceiling. What a field does not use stays in the treasury.
 * @param {bigint} treasuryAtYearStart @param {Readonly<Civic>} [rules]
 */
export const fieldBudget = (treasuryAtYearStart, rules = CIVIC) => treasuryAtYearStart * BigInt(Math.round(rules.fieldsShare * 1_000_000)) / 1_000_000n / BigInt(SEATS.length);

/**
 * Who may put a field's programme to the Assembly: the senator of that field; in the founding term the Founder,
 * who steers in the Senate's place; and always the members themselves, by an initiative.
 * @param {{ by: 'senator' | 'founder' | 'initiative', seat: string, holdsSeat?: string | null, founding?: boolean }} who
 * @returns {{ ok: boolean, why?: string }}
 */
export function mayProposeProgramme({ by, seat, holdsSeat = null, founding = false }) {
  if (!validSeat(seat)) return { ok: false, why: 'There is no such seat.' };
  if (by === 'initiative') return { ok: true };
  if (by === 'senator') return holdsSeat === seat ? { ok: true } : { ok: false, why: 'A senator proposes grants for their own field only.' };
  if (by === 'founder') return founding ? { ok: true } : { ok: false, why: 'After the founding term the Founder proposes like any member, by an initiative.' };
  return { ok: false, why: 'Programmes come from the field’s senator, from the Founder in the founding term, or from the members.' };
}

/**
 * @typedef {object} Grant
 * @property {string} to
 * @property {bigint} amount
 * @property {string} purpose what will be made, in plain words
 * @property {boolean} open the result will be published for everyone to use
 * @property {{ adult: boolean, wallet: boolean, senator: boolean, founderInFoundingTerm?: boolean }} receiver
 */
/**
 * Checks a field's programme before it goes to the vote. Grants pay for work, not for playing. Nobody who proposes
 * programmes receives from them: no senator, and not the Founder while he steers.
 * @param {{ seat: string, grants: Grant[], budget: bigint, alreadyGranted?: bigint }} programme @param {Readonly<Civic>} [rules]
 * @returns {{ ok: boolean, total: bigint, why?: string }}
 */
export function checkProgramme({ seat, grants, budget, alreadyGranted = 0n }, rules = CIVIC) {
  /** @param {string} why @param {bigint} [total] */
  const no = (why, total = 0n) => ({ ok: false, total, why });
  if (!validSeat(seat)) return no('There is no such seat.');
  if (!grants.length) return no('A programme has at least one grant.');
  const most = budget * BigInt(Math.round(rules.maxGrantShare * 1_000_000)) / 1_000_000n;
  const seen = new Set();
  let total = 0n;
  for (const g of grants) {
    if (typeof g.amount !== 'bigint' || g.amount <= 0n) return no('A grant is an amount of dukáty.');
    if (g.amount > most) return no(`One grant takes at most ${Math.round(rules.maxGrantShare * 100)}% of the field’s yearly budget.`);
    if (typeof g.purpose !== 'string' || !g.purpose.trim() || g.purpose.length > 200) return no('A grant says in a sentence what will be made.');
    if (g.open !== true) return no('What a grant pays for is published for everyone.');
    if (g.receiver.senator) return no('A senator receives no grant while in office.');
    if (g.receiver.founderInFoundingTerm) return no('The Founder receives no grant while he steers.');
    if (!mayReceive(g.receiver, 'grant')) return no('Grants go to adults with a wallet.');
    if (seen.has(g.to)) return no('One grant per person in a programme.');
    seen.add(g.to);
    total += g.amount;
  }
  if (alreadyGranted + total > budget) return no('The programme is larger than what is left of the field’s budget this year.', total);
  return { ok: true, total };
}

/** A grant is paid in two halves: the first when the vote is carried out, the second when the work is published. @param {bigint} amount @returns {[bigint, bigint]} */
export const instalments = (amount) => [amount / 2n, amount - amount / 2n];
/** @param {{ published: boolean, struck?: boolean }} work struck: a jury found the work was not done */
export const secondHalfDue = (work) => work.published === true && !work.struck;

// ---------- The Games of Life ----------

/** @typedef {'long-life' | 'shared-world' | 'mosaic'} GamesEvent */
export const GAMES_EVENTS = Object.freeze([
  Object.freeze({ key: 'long-life', name: 'The long life', decided: 'The classic game whose world takes the most generations to settle. Fewer starting cells win a tie. Tools are welcome: finding such a world is the art.' }),
  Object.freeze({ key: 'shared-world', name: 'The shared world', decided: 'The world grown by the most different members during the Games. Everyone who grew it wins together.' }),
  Object.freeze({ key: 'mosaic', name: 'The mosaic', decided: 'The mosaic most members approve of. Each member may enter one and approve any number of others.' }),
]);
export const GAMES_PRIZE = 'The olive wreath: an honour, and nothing else.';

/**
 * When the Games are held: they open at the middle of every term (the founding term too) and last 30 days, far
 * from the elections at the term's end.
 * @param {number} genesis @param {number} term @param {Readonly<Civic>} [rules]
 */
export function gamesWindow(genesis, term, rules = CIVIC) {
  if (!Number.isInteger(term) || term < 0) throw new Error('Terms are counted from 0, the founding term.');
  const start = new Date(genesis);
  start.setUTCFullYear(start.getUTCFullYear() + term * RULES.termYears);
  const end = new Date(genesis);
  end.setUTCFullYear(end.getUTCFullYear() + (term + 1) * RULES.termYears);
  const opens = start.getTime() + Math.floor((end.getTime() - start.getTime()) / 2);
  return { term, opens, closes: opens + rules.gamesDays * DAY };
}
/** @param {number} genesis @param {number} at @param {Readonly<Civic>} [rules] */
export function gamesOn(genesis, at, rules = CIVIC) {
  const w = gamesWindow(genesis, termOf(genesis, at).term, rules);
  return at >= w.opens && at < w.closes;
}
/**
 * The truce: while the Games are on, the Senate opens no new proposal, so the Assembly can play. It holds back
 * nothing else: members' initiatives, votes under way, elections, recalls, emergencies and leaving go on.
 * @param {string} action
 */
export const truceHolds = (action) => action === 'senate-proposal';

/** Members enter with games shared while the Games are on. @param {{ member: boolean, adult: boolean }} who @param {number} at @param {{ opens: number, closes: number }} window */
export const mayEnter = (who, at, window) => who.member && who.adult && at >= window.opens && at < window.closes;

const cells = (/** @type {string} */ drawing) => drawing.split('1').length - 1;

/**
 * The long life. Every entry is replayed (proof of game); a false claim, a world that never settles, or a game
 * from outside the Games does not count. One entry per member: their best.
 * @param {{ by: string, small: string, big: string, at: number, claimed: { alive: boolean, generations: number } }[]} entries
 * @param {{ opens: number, closes: number }} window @param {string} seed
 * @returns {{ winner: string | null, generations: number, entrants: string[] }}
 */
export function longLife(entries, window, seed) {
  /** @type {Map<string, { by: string, generations: number, cells: number, at: number }>} */
  const best = new Map();
  /** @param {{ generations: number, cells: number, at: number }} a @param {{ generations: number, cells: number, at: number }} b */
  const better = (a, b) => b.generations - a.generations || a.cells - b.cells || a.at - b.at;
  for (const e of entries) {
    if (e.at < window.opens || e.at >= window.closes) continue;
    const proof = proveGame({ small: e.small, big: e.big, claimed: e.claimed });
    if (!proof.ok || proof.ending === 'restless') continue;
    const mine = { by: e.by, generations: /** @type {number} */ (proof.generations), cells: cells(e.small) + cells(e.big), at: e.at };
    const had = best.get(e.by);
    if (!had || better(mine, had) < 0) best.set(e.by, mine);
  }
  const lot = byLot([...best.keys()], seed);
  const order = [...best.values()].sort((a, b) => better(a, b) || lot.indexOf(a.by) - lot.indexOf(b.by));
  return { winner: order[0]?.by ?? null, generations: order[0]?.generations ?? 0, entrants: [...best.keys()].sort() };
}

/**
 * The shared world. The world that the most different members grew while the Games were on wins, and all of them
 * win together. A tie goes to the world that lived longer, then to the one that got there first.
 * @param {{ board: string, by: string, at: number, generations: number }[]} revisions the revisions added to worlds, as the chain accepted them
 * @param {{ opens: number, closes: number }} window @param {string} seed
 * @returns {{ board: string | null, winners: string[], entrants: string[] }}
 */
export function sharedWorld(revisions, window, seed) {
  /** @type {Map<string, { board: string, members: Set<string>, generations: number, last: number }>} */
  const worlds = new Map();
  const everyone = new Set();
  for (const r of revisions) {
    if (r.at < window.opens || r.at >= window.closes) continue;
    const w = worlds.get(r.board) || { board: r.board, members: new Set(), generations: 0, last: 0 };
    w.members.add(r.by); w.generations = Math.max(w.generations, r.generations); w.last = Math.max(w.last, r.at);
    worlds.set(r.board, w); everyone.add(r.by);
  }
  const lot = byLot([...worlds.keys()], seed);
  const [top] = [...worlds.values()].sort((a, b) => b.members.size - a.members.size || b.generations - a.generations || a.last - b.last || lot.indexOf(a.board) - lot.indexOf(b.board));
  return { board: top?.board ?? null, winners: top ? [...top.members].sort() : [], entrants: [...everyone].sort() };
}

/**
 * The mosaic. One entry per member, one ballot per member; a ballot approves any number of entries, and approving
 * one's own counts for nothing. Entries a jury struck are out. Most approvals win; a tie is drawn by lot.
 * @param {{ id: string, by: string }[]} entries @param {{ by: string, approves: string[] }[]} ballots
 * @param {string} seed @param {string[]} [struck]
 * @returns {{ winner: string | null, entry: string | null, approvals: Record<string, number>, entrants: string[] }}
 */
export function mosaicWinner(entries, ballots, seed, struck = []) {
  /** @type {Map<string, { id: string, by: string }>} */
  const byMember = new Map();
  for (const e of entries) if (!struck.includes(e.id) && !byMember.has(e.by)) byMember.set(e.by, e);
  const live = [...byMember.values()];
  /** @type {Record<string, number>} */
  const approvals = Object.fromEntries(live.map((e) => [e.id, 0]));
  const voted = new Set();
  for (const b of ballots) {
    if (voted.has(b.by)) continue;
    voted.add(b.by);
    for (const id of new Set(b.approves)) if (id in approvals && byMember.get(b.by)?.id !== id) approvals[id]++;
  }
  const lot = byLot(live.map((e) => e.id), seed);
  const [top] = [...live].sort((a, b) => approvals[b.id] - approvals[a.id] || lot.indexOf(a.id) - lot.indexOf(b.id));
  return { winner: top?.by ?? null, entry: top?.id ?? null, approvals, entrants: live.map((e) => e.by).sort() };
}

/**
 * The honours the Games give: an olive wreath to each winner of each event, and the starting line to everyone
 * who took part. No dukáty, no rank, no vote.
 * @param {number} term @param {Partial<Record<GamesEvent, { winners: string[], entrants: string[] }>>} results @param {number} at
 * @returns {Honour[]}
 */
export function gamesHonours(term, results, at) {
  /** @type {Honour[]} */
  const out = [];
  const took = new Set();
  for (const event of GAMES_EVENTS) {
    const r = results[/** @type {GamesEvent} */ (event.key)];
    if (!r) continue;
    for (const w of r.winners) out.push({ kind: 'wreath', to: w, fact: `games:${term}:${event.key}`, at });
    for (const e of r.entrants) took.add(e);
  }
  for (const member of [...took].sort()) out.push({ kind: 'player', to: member, fact: `games:${term}`, at });
  return out;
}
