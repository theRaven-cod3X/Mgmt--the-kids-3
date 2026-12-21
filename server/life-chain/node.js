// Append-only devnet node. Consensus state is replayed, never read from a
// peer balance or a trusted state dump. Use a private database per operator.
import { active, blockId, finalize, replay, signVote } from './protocol.js';
import { preparedAnswer } from './mining.js';

/** @typedef {import('./protocol.js').Block} Block */
/** @typedef {import('./protocol.js').Proposal} Proposal */
/** @typedef {import('./protocol.js').State} State */
/** @typedef {import('./protocol.js').Signer} Signer */
/** @typedef {{height:number,tip:string}} Checkpoint */

/** @param {import('node:sqlite').DatabaseSync} db
 * @param {import('./protocol.js').Network} net @param {string} me
 * @param {{init?:boolean, clock?:()=>number, checkpoint?:Checkpoint}} [options] */
export function openNode(db, net, me, { init = false, clock = Date.now, checkpoint } = {}) {
  const { set, initial } = net;
  if (!set.nodes.some(n => n.operator === me)) throw new Error('Unrecognized operator.');
  const now = () => {
    const ms = clock();
    if (!Number.isSafeInteger(ms) || ms < initial.staking.at) throw new Error('Invalid local clock.');
    return ms;
  };
  if (db.prepare("SELECT 1 FROM sqlite_schema WHERE name NOT IN ('life_head','life_blocks','life_locks') AND name NOT LIKE 'sqlite_%'").get()) {
    throw new Error('Use an isolated validator database.');
  }
  db.exec('PRAGMA busy_timeout=5000; PRAGMA synchronous=FULL; PRAGMA trusted_schema=OFF');
  /** @template T @param {()=>T} execute */
  function atomic(execute) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = execute();
      db.exec('COMMIT');
      return result;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }

  now();
  if (init) atomic(() => {
    db.exec('CREATE TABLE life_head (id INTEGER PRIMARY KEY CHECK(id=1), chain TEXT, operator TEXT, height INTEGER, tip TEXT) STRICT;' +
      'CREATE TABLE life_blocks (height INTEGER PRIMARY KEY, hash TEXT NOT NULL, packet TEXT NOT NULL) STRICT;' +
      'CREATE TABLE life_locks (height INTEGER PRIMARY KEY, hash TEXT NOT NULL, proposal TEXT NOT NULL) STRICT;');
    db.prepare('INSERT INTO life_head VALUES (1,?,?,0,?)').run(initial.chain, me, initial.tip);
  });

  /** @param {State} state */
  function current(state) {
    const head = db.prepare('SELECT * FROM life_head WHERE id=1').get();
    if (!head || head.chain !== state.chain || head.operator !== me || head.height !== state.height || head.tip !== state.tip) {
      throw new Error('Different network, operator, corrupt history or stale head.');
    }
  }
  /** @param {unknown} value @returns {Block} */
  function decode(value) {
    if (typeof value !== 'string') throw new Error('Missing block.');
    return JSON.parse(value);
  }
  // Old work tickets are checked at the certified time. Even a downloaded
  // certificate cannot fast-forward the local clock or unbonding queue.
  /** @param {State} state @param {Block} block */
  function apply(state, block) {
    if (block.proposal.at > now()) throw new Error('Block is in the future.');
    return finalize(set, state, block);
  }
  let head = atomic(() => {
    let state = initial;
    let pinned = !checkpoint || (checkpoint.height === 0 && checkpoint.tip === initial.tip);
    for (const row of db.prepare('SELECT * FROM life_blocks ORDER BY height').iterate()) {
      state = apply(state, decode(row.packet));
      if (row.height !== state.height || row.hash !== state.tip) throw new Error('Corrupt block journal.');
      if (checkpoint && row.height === checkpoint.height && row.hash === checkpoint.tip) pinned = true;
    }
    if (!pinned) throw new Error('Missing independent checkpoint.');
    current(state);
    return state;
  });

  /** @param {number} height */
  function block(height) {
    return decode(db.prepare('SELECT packet FROM life_blocks WHERE height=?').get(height)?.packet);
  }
  function pending() {
    const row = db.prepare('SELECT * FROM life_locks WHERE height=?').get(head.height + 1);
    if (!row) return null;
    const proposal = /** @type {Proposal} */ (JSON.parse(String(row.proposal)));
    if (row.hash !== blockId(proposal)) throw new Error('Inconsistent vote lock.');
    return proposal;
  }

  /** @param {Proposal} proposal @param {Signer} sign */
  function vote(proposal, sign) {
    const at = now();
    if (proposal.at > at) throw new Error('Future proposal.');
    const next = replay(set, head, proposal);
    const members = active(set, head, at);
    if (!members.nodes.some(n => n.operator === me)) throw new Error('No vote for this operator.');
    // Commit the intent BEFORE invoking an external signer. A crash, timeout
    // or a competing process must never unlock a second hash at this height.
    atomic(() => {
      current(head);
      const locked = pending();
      if (locked) {
        if (blockId(locked) !== next.tip) throw new Error('Refusing to double sign.');
        return;
      }
      if (at - proposal.at > 120000 || (proposal.work && proposal.work.result.ticket.order.expires <= at)) {
        throw new Error('Stale proposal.');
      }
      db.prepare('INSERT INTO life_locks VALUES(?,?,?)').run(next.height, next.tip, JSON.stringify(proposal));
    });
    return signVote(members, proposal, me, sign);
  }

  /** @param {Block} packet */
  function commit(packet) {
    const next = apply(head, packet);
    const { work, at } = packet.proposal;
    const answer = work ? preparedAnswer(active(set, head, at), work, at) : null;
    atomic(() => {
      current(head);
      db.prepare('INSERT INTO life_blocks VALUES(?,?,?)').run(next.height, next.tip, JSON.stringify(packet));
      db.prepare('UPDATE life_head SET height=?, tip=? WHERE id=1').run(next.height, next.tip);
    });
    head = next;
    return { ...structuredClone(head), answer };
  }
  return { status: () => structuredClone(head), block, pending, vote, commit };
}
