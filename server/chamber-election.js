// Off-chain rehearsal only. The caller verifies current DAO membership, supplies server time,
// and owns the SQLite transaction. No contract, validator, treasury or office permission changes.
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';
import { SEATS, RULES, termOf, electionCalendar, byElectionNeeded } from '../public/governance.js';

/** @typedef {import('../public/chamber-types.js').Actor} Actor */
/** @typedef {import('../public/chamber-types.js').ElectionView} ElectionView */
/** @typedef {import('../public/chamber-types.js').Contest} Contest */
/** @typedef {NonNullable<Contest['byElection']>} Schedule */
/** @typedef {{id:string, handle:string}} Member */
/** @typedef {Omit<import('../public/chamber-types.js').Candidate,'mine'|'endorsed'> & Member} Nominee */
/** @typedef {{key:string, vacancy:number|null, candidates:Nominee[], winner:string|null, pendingLot:boolean, counted:boolean, closed:boolean}} Race */
/** @typedef {{at:number, senate:number, chair:number, races:Record<string,Race>, holders:Record<string,Member>,
 *   service:Record<string,{term:number,streak:number}>, results:Record<string,Race>}} State */

const DAY = 86_400_000;
const CHAIR = 'imperator';
const seats = SEATS.map(s => s.key);
const offices = [...seats, CHAIR];
const chairRules = { ...RULES, termYears: 4 };

/** @param {number} genesis @param {number} term @param {number} years */
function anniversary(genesis, term, years) {
  const d = new Date(genesis);
  return d.setUTCFullYear(d.getUTCFullYear() + term * years);
}

/** @param {number} at @param {number} term @param {ReturnType<typeof electionCalendar>} calendar @returns {Schedule} */
function schedule(at, term, calendar) {
  const { nominationsOpen: opens, votingOpen: ballotAt, votingClose: runoffAt, runoffClose: closes } = calendar;
  const phase = at < opens ? 'waiting' : at < ballotAt ? 'nominations' : at < runoffAt ? 'ballot' : at < closes ? 'runoff' : 'closed';
  return { term, opens, ballotAt, runoffAt, closes, phase };
}

/** @param {number} start @param {number} at @param {number} regularOpen */
function vacancySchedule(start, at, regularOpen) {
  // Start on vacancy. Shorten only nominations if needed to finish before regular nominations.
  // Its opening timestamp is a distinct action token, never the regular Senate term number.
  const normal = electionCalendar(start + RULES.nominationsOpenDays * DAY);
  const ends = Math.min(regularOpen, normal.runoffClose);
  const final = ends - RULES.runoffDays * DAY, first = final - RULES.votingDays * DAY;
  return schedule(at, start, { nominationsOpen: start, nominationsClose: first, votingOpen: first,
    votingClose: final, runoffClose: ends, seated: ends });
}

/** @param {string} office @param {number} term @param {number|null} [vacancy] @returns {Race} */
function contest(office, term, vacancy = null) {
  return { key: office + ':' + (vacancy ?? term), vacancy, candidates: [], winner: null,
    pendingLot: false, counted: false, closed: false };
}

/** @param {State} state @param {string} id */
const seatOf = (state, id) => seats.find(key => state.holders[key]?.id === id) ?? null;
/** @param {State} state @param {string} id */
const standing = (state, id) => seats.find(key => state.races[key]?.candidates.some(c => c.id === id)) ?? null;

/** @param {Record<string,unknown>} action @param {...string} keys */
function exact(action, ...keys) {
  return Object.keys(action).length === keys.length + 2 && Object.hasOwn(action, 'type') &&
    Object.hasOwn(action, 'term') && keys.every(key => Object.hasOwn(action, key));
}

/**
 * Ballots are authenticated, sealed to their race, stage and one-use receipt. This is server
 * custody, not threshold cryptography. Only the count at closure decrypts them. The public view
 * contains totals, never choices. Receipts cannot be matched across seats or successive terms.
 * @param {import('node:sqlite').DatabaseSync} db @param {string} secret @param {number} genesis
 */
export function createChamberElections(db, secret, genesis) {
  if (!secret || !Number.isSafeInteger(genesis)) throw new Error('Missing election configuration.');
  /** @param {...string} fields */
  const mac = (...fields) => createHmac('sha256', secret).update(JSON.stringify(['chamber-election-v1', genesis, ...fields])).digest();
  const key = mac('ballots');
  const config = mac('config').toString('hex');
  db.exec(`
    CREATE TABLE IF NOT EXISTS chamber_elections (
      singleton INTEGER PRIMARY KEY CHECK(singleton=1), config TEXT NOT NULL, state TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS chamber_ballots (
      race TEXT NOT NULL, stage TEXT NOT NULL, receipt TEXT NOT NULL, sealed BLOB,
      PRIMARY KEY (race, stage, receipt)
    ) WITHOUT ROWID;
  `);
  const getState = db.prepare('SELECT config,state FROM chamber_elections WHERE singleton=1');
  const saveState = db.prepare('UPDATE chamber_elections SET state=? WHERE singleton=1');
  const initial = { at: 0, senate: 0, chair: 0, races: {}, holders: {}, service: {}, results: {} };
  db.prepare('INSERT OR IGNORE INTO chamber_elections VALUES (1,?,?)').run(config, JSON.stringify(initial));
  // A changed secret locks this desk. It must not prevent unrelated game services starting.
  if (getState.get()?.config !== config) throw new Error('Election configuration changed.');
  const clock = db.prepare("SELECT json_extract(state,'$.at') AS at FROM chamber_elections WHERE singleton=1");
  const insert = db.prepare('INSERT INTO chamber_ballots (race,stage,receipt,sealed) VALUES (?,?,?,?)');
  const exists = db.prepare('SELECT 1 FROM chamber_ballots WHERE race=? AND stage=? AND receipt=?');
  const ballots = db.prepare('SELECT receipt,sealed FROM chamber_ballots WHERE race=? AND stage=?');
  const destroy = db.prepare('UPDATE chamber_ballots SET sealed=NULL WHERE race=? AND stage=?');
  const clear = db.prepare('DELETE FROM chamber_ballots WHERE race=?');
  const withdraw = db.prepare('DELETE FROM chamber_ballots WHERE race=? AND stage=? AND receipt=?');
  /** @param {Race} race @param {string} stage @param {string} id */
  const receipt = (race, stage, id) => mac('receipt', race.key, stage, id).toString('hex');
  /** @param {Race} race @param {string} stage @param {string} id */
  const spent = (race, stage, id) => !!exists.get(race.key, stage, receipt(race, stage, id));
  /** @param {string} id */
  const serviceKey = id => mac('served', id).toString('hex');

  /** @param {Race} race @param {string} stage @param {string} id @param {string[] | null} refs */
  function cast(race, stage, id, refs) {
    const token = receipt(race, stage, id);
    if (spent(race, stage, id)) return false;
    let sealed = null;
    if (refs) {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      cipher.setAAD(Buffer.from(JSON.stringify([race.key, stage, token])));
      // One bit per nomination, even on a blank approval ballot. Never reveal the number of choices by size.
      const choices = new Set(refs);
      const bits = Buffer.alloc(Math.ceil(race.candidates.length / 8));
      race.candidates.forEach((c, i) => { if (choices.has(c.ref)) bits[i >> 3] |= 1 << (i % 8); });
      sealed = Buffer.concat([iv, cipher.update(bits), cipher.final(), cipher.getAuthTag()]);
    }
    insert.run(race.key, stage, token, sealed);
    return true;
  }

  /** @param {Race} race @param {boolean} chair @param {boolean} final */
  function count(race, chair, final) {
    const stage = final ? 'final' : 'first';
    const field = final ? 'finalVotes' : 'votes';
    const eligible = race.candidates.filter(c => c.id && (final ? c.finalist : c.qualified));
    for (const c of eligible) c[field] = 0;
    let total = 0;
    for (const row of ballots.iterate(race.key, stage)) {
      if (!(row.sealed instanceof Uint8Array)) throw new Error('Missing sealed ballot.');
      const bytes = row.sealed;
      const cipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
      cipher.setAAD(Buffer.from(JSON.stringify([race.key, stage, row.receipt])));
      cipher.setAuthTag(bytes.subarray(-16));
      const bits = Buffer.concat([cipher.update(bytes.subarray(12, -16)), cipher.final()]);
      total++;
      race.candidates.forEach((c, i) => {
        if (c[field] !== null && (bits[i >> 3] & (1 << (i % 8)))) c[field]++;
      });
    }
    destroy.run(race.key, stage);
    const votes = (/** @type {Nominee} */ c) => c[field] ?? 0;
    const ranked = eligible.sort((a, b) => votes(b) - votes(a));
    const [first, second] = ranked;
    if (!first) return;
    if (final) {
      if (!votes(first)) return;
      if (second && votes(first) === votes(second)) race.pendingLot = true;
      else race.winner = first.ref;
      return;
    }
    // Same approval rule as countSeat. Never substitute a predictable seed for the Charter's public lot.
    if (!chair && votes(first) * 2 > total && (!second || votes(first) > votes(second))) {
      race.winner = first.ref;
      return;
    }
    if (!chair && !second) return;
    const size = chair ? 3 : 2;
    if (chair && !votes(first)) return;
    if (ranked.length > size && votes(ranked[size - 1]) === votes(ranked[size]) && (!chair || votes(ranked[size]))) {
      race.pendingLot = true;
      return;
    }
    for (const c of ranked.slice(0, size)) if (!chair || votes(c)) c.finalist = true;
  }

  /** @param {State} state @param {string} office */
  function times(state, office) {
    if (office === CHAIR) {
      const end = anniversary(genesis, state.chair + 1, 4);
      return schedule(state.at, state.chair, { nominationsOpen: end - 90 * DAY, nominationsClose: end - 60 * DAY,
        votingOpen: end - 60 * DAY, votingClose: end - 30 * DAY, runoffClose: end, seated: end });
    }
    const vacancy = state.races[office]?.vacancy;
    const regular = electionCalendar(anniversary(genesis, state.senate + 1, RULES.termYears));
    return vacancy != null ? vacancySchedule(vacancy, state.at, regular.nominationsOpen)
      : schedule(state.at, state.senate, regular);
  }

  /** @param {State} state @param {string} office @param {Race} race @param {number} term */
  function seat(state, office, race, term) {
    const winner = race.candidates.find(c => c.id && c.ref === race.winner);
    if (!winner || race.pendingLot) return;
    if (office !== CHAIR) {
      const hash = serviceKey(winner.id), previous = state.service[hash];
      const streak = previous?.term === term - 1 ? previous.streak + 1 : 1;
      if (seatOf(state, winner.id) || previous?.term === term || streak > RULES.termLimit) return;
      state.service[hash] = { term, streak };
    }
    state.holders[office] = { id: winner.id, handle: winner.handle };
  }

  // Advance elections lazily, even after a restart or if no visitor opened the chamber on the handover date.
  // Never rewind a sealed round when the wall clock is corrected backwards.
  /** @param {number} at @returns {State} */
  function advance(at) {
    const row = getState.get();
    if (!row || row.config !== config) throw new Error('Election state unavailable.');
    const state = /** @type {State} */ (JSON.parse(String(row.state)));
    state.at = Math.max(at, state.at);
    const active = Math.max(genesis, state.at);
    const senate = termOf(genesis, active), chair = termOf(genesis, active, chairRules);
    for (const office of offices) {
      if (office === CHAIR ? chair.term !== state.chair : senate.term !== state.senate) {
        delete state.holders[office];
        delete state.results[office];
      }
    }
    for (const [office, race] of Object.entries(state.races)) {
      const isChair = office === CHAIR;
      const clock = times(state, office);
      if (!race.counted && state.at >= clock.runoffAt) {
        count(race, isChair, false);
        race.counted = true;
      }
      if (!race.closed && state.at >= clock.closes) {
        if (race.candidates.some(c => c.finalist)) count(race, isChair, true);
        race.closed = true;
      }
      const target = isChair ? state.chair + 1 : state.senate + (race.vacancy === null ? 1 : 0);
      if (race.closed && (race.vacancy !== null || target <= (isChair ? chair.term : senate.term))) {
        if (target === (isChair ? chair.term : senate.term)) {
          seat(state, office, race, target);
          // Handover can coincide with closing. Keep only the preceding totals until nominations reopen.
          state.results[office] = race;
        }
        clear.run(race.key);
        delete state.races[office];
      }
    }
    state.senate = senate.term;
    state.chair = chair.term;
    for (const office of Object.keys(state.results)) {
      if (times(state, office).phase !== 'waiting') delete state.results[office];
    }
    for (const [hash, history] of Object.entries(state.service)) {
      if (history.term < senate.term - 1) delete state.service[hash];
    }
    const updated = JSON.stringify(state);
    if (updated !== row.state) saveState.run(updated);
    return state;
  }

  /** @param {Actor} actor @param {Record<string,unknown>} action @param {number} at */
  function act(actor, action, at) {
    if (!actor?.id || !actor.handle || !action || !Number.isSafeInteger(at) || at < genesis) return false;
    const state = advance(at);
    if (state.at !== at) return false;
    const chair = action.type === 'stand-chair' || action.type === 'shortlist' || action.type === 'elect-chair';
    const office = chair ? CHAIR : action.seat;
    if (typeof office !== 'string' || (!chair && !seats.includes(office))) return false;
    const { phase, term } = times(state, office);
    if (phase === 'waiting' || phase === 'closed' || action.term !== term) return false;
    const race = state.races[office] ?? contest(office, term);
    const own = race.candidates.some(c => c.id === actor.id);
    if (action.type === 'stand' || action.type === 'stand-chair') {
      if (phase !== 'nominations' || own || !exact(action, ...(chair ? [] : ['seat']))) return false;
      if (!chair) {
        if ((actor.author && state.senate === 0) || standing(state, actor.id)) return false;
        const previous = state.service[serviceKey(actor.id)];
        const target = state.senate + (race.vacancy === null ? 1 : 0);
        if (previous?.term === target || (previous?.term === target - 1 && previous.streak >= RULES.termLimit)) return false;
      }
      race.candidates.push({ id: actor.id, handle: actor.handle, ref: randomBytes(16).toString('hex'),
        endorsements: 0, qualified: chair, finalist: false, votes: null, finalVotes: null });
      state.races[office] = race;
      saveState.run(JSON.stringify(state));
      return true;
    }
    if (actor.canVote !== true || race.pendingLot) return false;
    const candidate = race.candidates.find(c => c.id && c.ref === action.ref);
    if (action.type === 'endorse') {
      if (phase !== 'nominations' || !candidate || candidate.id === actor.id || !exact(action, 'seat', 'ref')) return false;
      if (!cast(race, candidate.ref, actor.id, null)) return false;
      candidate.endorsements++;
      candidate.qualified = candidate.endorsements >= RULES.endorsementsToStand;
      saveState.run(JSON.stringify(state));
      return true;
    }
    if (action.type === 'vote') {
      const refs = action.refs;
      const qualified = new Set(race.candidates.filter(c => c.id && c.qualified).map(c => c.ref));
      if (phase !== 'ballot' || !exact(action, 'seat', 'refs') || !qualified.size || !Array.isArray(refs) ||
          refs.length > qualified.size || new Set(refs).size !== refs.length || refs.some(ref => !qualified.has(ref))) return false;
      return cast(race, 'first', actor.id, refs);
    }
    if (!candidate || !exact(action, ...(chair ? ['ref'] : ['seat', 'ref']))) return false;
    if (action.type === 'shortlist') return phase === 'ballot' && cast(race, 'first', actor.id, [candidate.ref]);
    if (phase !== 'runoff' || !candidate.finalist) return false;
    if (action.type === 'elect-chair' && !seatOf(state, actor.id)) return false;
    return (action.type === 'runoff' || action.type === 'elect-chair') && cast(race, 'final', actor.id, [candidate.ref]);
  }

  /** @param {Actor|null} actor @param {number} at @returns {ElectionView} */
  function view(actor, at) {
    if (!Number.isSafeInteger(at)) throw new Error('Invalid election time.');
    const state = advance(at);
    const active = Math.max(genesis, state.at);
    const senate = termOf(genesis, active), chair = termOf(genesis, active, chairRules);
    const founding = state.at >= genesis && chair.founding;
    /** @param {string} office @returns {Contest} */
    function describe(office) {
      const race = state.races[office];
      const visible = race ?? state.results[office];
      const candidates = visible?.candidates.filter(c => c.id).map(c => ({
        ref: c.ref, handle: c.handle, mine: !!race && c.id === actor?.id, endorsements: c.endorsements,
        endorsed: !!race && !!actor && !!c.endorsements && spent(race, c.ref, actor.id),
        qualified: c.qualified, finalist: c.finalist, votes: c.votes, finalVotes: c.finalVotes,
      })) ?? [];
      return {
        candidates, holder: office === CHAIR && founding ? 'RTPP' : state.holders[office]?.handle ?? null,
        voted: !!race && !!actor && spent(race, 'first', actor.id),
        finalVoted: !!race && !!actor && spent(race, 'final', actor.id),
        winner: candidates.find(c => c.ref === visible?.winner)?.handle ?? null,
        pendingLot: !!visible?.pendingLot,
        ...(race?.vacancy != null ? { byElection: times(state, office) } : {}),
      };
    }
    const chairClock = times(state, CHAIR);
    return {
      mySeat: actor && seatOf(state, actor.id), myCandidacy: actor && standing(state, actor.id),
      imperator: !!actor && (founding ? actor.author : state.holders[CHAIR]?.id === actor.id),
      senate: { start: senate.start, end: senate.end, ...schedule(state.at, senate.term, electionCalendar(senate.end)),
        seats: Object.fromEntries(seats.map(key => [key, describe(key)])) },
      chair: { ...describe(CHAIR), term: chair.term, start: chair.start, end: chair.end,
        opens: chairClock.opens, ballotAt: chairClock.ballotAt, senateAt: chairClock.runoffAt,
        phase: chairClock.phase === 'runoff' ? 'senate' : chairClock.phase },
    };
  }

  /** @param {string} id @param {number} at */
  function forget(id, at) {
    if (!id || !Number.isSafeInteger(at)) return;
    const state = advance(at);
    for (const result of Object.values(state.results)) {
      result.candidates = result.candidates.filter(c => c.id !== id);
    }
    for (const [office, race] of Object.entries(state.races)) {
      const nominating = times(state, office).phase === 'nominations';
      for (const c of race.candidates) {
        if (c.id === id) {
          if (race.winner === c.ref) race.winner = null;
          // Keep the bit position fixed for existing encrypted ballots, but discard all candidate details.
          c.id = c.handle = c.ref = '';
          c.qualified = c.finalist = false;
        } else if (nominating && c.endorsements && withdraw.run(race.key, c.ref, receipt(race, c.ref, id)).changes) {
          c.endorsements--;
          c.qualified = c.endorsements >= RULES.endorsementsToStand;
        }
      }
    }
    for (const office of offices) {
      if (state.holders[office]?.id !== id) continue;
      delete state.holders[office];
      if (office !== CHAIR && byElectionNeeded(state.at, anniversary(genesis, state.senate + 1, RULES.termYears))) {
        delete state.results[office];
        state.races[office] = contest(office, state.senate, state.at);
      }
    }
    // A wallet cannot gain a second vote or reset its consecutive-term limit by leaving and joining again.
    saveState.run(JSON.stringify(state));
  }
  return { view, act, forget, lastTime: () => Number(clock.get()?.at) };
}
