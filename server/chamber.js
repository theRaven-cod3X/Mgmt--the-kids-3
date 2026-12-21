// An isolated rehearsal. Nothing here can execute a proposal, grant access to the finance
// office, change a contract, sign a deployment or edit the Charter.
import { createHmac, randomBytes } from 'node:crypto';
import { SEATS, mayVote, initiativeThreshold, proposalStage, tally } from '../public/governance.js';
import { createChamberElections } from './chamber-election.js';

/** @typedef {import('../public/chamber-types.js').Actor} Actor */
/** @typedef {import('../public/chamber-types.js').Motion} Motion */
/** @typedef {import('../public/chamber-types.js').Desk} Desk */
/** @typedef {{id:string,wallet?:string|null}} Identity */
/** @typedef {{address:string, handle:string, joinedAt:string, playDays:number}} Standing */
/** @typedef {{secret:string, genesis:number, rehearsal:boolean, author:string}} Options */
/** @typedef {Record<string,unknown>} Action */
/** @param {Action} action @param {...string} fields */
const exact = (action, ...fields) => Object.keys(action).length === fields.length + 1 &&
  fields.every(key => Object.hasOwn(action, key));
const topics = new Set(['reports','guide','music','access']);
const reasons = new Set(['open','access','learn','culture']);

/**
 * A synchronous transaction covers each read or vote, including the clock-driven transitions.
 * The only voting identity is a domain-separated digest of the *verified* wallet.
 * @param {import('node:sqlite').DatabaseSync} db @param {Options} options
 */
export function createChamber(db, {secret, genesis, rehearsal, author}) {
  if (secret.length < 32 || !Number.isSafeInteger(genesis)) throw new Error('Invalid chamber configuration');
  /** @param {string} domain @param {string} value */
  const key = (domain, value) => createHmac('sha256', secret).update('civic/v1/' + domain + '/' + value).digest('hex');
  const elections = createChamberElections(db, key('elections', 'v1'), genesis);
  db.exec(`
    CREATE TABLE IF NOT EXISTS civic_community (
      person TEXT PRIMARY KEY
    );
    CREATE TABLE IF NOT EXISTS civic_follow (
      person TEXT NOT NULL, seat TEXT NOT NULL, PRIMARY KEY (person,seat)
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS civic_motion (
      ref TEXT PRIMARY KEY, topic TEXT NOT NULL, reason TEXT NOT NULL, proposer TEXT NOT NULL,
      owner TEXT NOT NULL, created INTEGER NOT NULL, needed INTEGER NOT NULL, submitted INTEGER,
      electorate INTEGER NOT NULL, passed INTEGER
    );
    CREATE TABLE IF NOT EXISTS civic_response (
      motion TEXT NOT NULL, kind TEXT NOT NULL, actor TEXT NOT NULL, handle TEXT NOT NULL,
      seat TEXT, choice TEXT, reason TEXT, PRIMARY KEY (motion,kind,actor)
    );
    CREATE UNIQUE INDEX IF NOT EXISTS civic_position ON civic_response(motion, seat) WHERE seat IS NOT NULL;
  `);
  /** @template T @param {()=>T} fn */
  function atomic(fn) {
    db.exec('BEGIN IMMEDIATE');
    try { const result = fn(); db.exec('COMMIT'); return result; }
    catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  /** @param {string} wallet @param {number} at */
  function forgetWallet(wallet, at) {
    atomic(() => {
      const id = key('voter', wallet);
      elections.forget(id, at);
      // A departure cannot withdraw a counted public ballot or turn into another vote.
      db.prepare("DELETE FROM civic_response WHERE actor=? AND kind='support' AND motion IN (SELECT ref FROM civic_motion WHERE submitted IS NULL)").run(id);
    });
  }
  /** @param {string} accountId */
  function forgetAccount(accountId) {
    const person = key('member', accountId);
    db.prepare('DELETE FROM civic_follow WHERE person=?').run(person);
    db.prepare('DELETE FROM civic_community WHERE person=?').run(person);
  }
  /** @param {Actor|null} actor @param {number} now @returns {Motion[]} */
  function motions(actor, now) {
    // At most one open motion per reviewed topic. Archive results beyond the latest twenty.
    const rows = db.prepare('SELECT * FROM civic_motion ORDER BY (passed IS NULL) DESC, created DESC, ref LIMIT 24').all();
    return rows.map(row => {
      const ref = String(row.ref);
      const responses = db.prepare('SELECT * FROM civic_response WHERE motion=? ORDER BY handle,kind').all(ref);
      const signatures = responses.filter(r => r.kind === 'support');
      const positions = responses.filter(r => r.kind === 'position');
      const votes = responses.filter(r => r.kind === 'ballot');
      const timing = row.submitted === null ? null : proposalStage({kind:'ordinary',submitted:Number(row.submitted)}, now);
      let passed = row.passed === null ? null : !!row.passed;
      if (timing?.stage === 'counted' && passed === null) {
        const yes = votes.filter(r => r.choice === 'yes').length, no = votes.filter(r => r.choice === 'no').length;
        passed = tally('ordinary', {yes, no, abstain:votes.length - yes - no}, Math.max(Number(row.electorate), votes.length)).passed;
        db.prepare('UPDATE civic_motion SET passed=? WHERE ref=?').run(Number(passed),ref);
      }
      return /** @type {Motion} */ ({
        ref, topic:row.topic, reason:row.reason, proposer:row.proposer, created:row.created,
        signatures:signatures.length, needed:row.needed, signed:signatures.some(r => r.actor === actor?.id),
        stage:timing?.stage ?? 'initiative', opens:timing?.votingOpens ?? null, closes:timing?.votingCloses ?? null,
        passed, position:positions.some(r => r.actor === actor?.id), voted:votes.some(r => r.actor === actor?.id),
        opinions:positions.map(r => ({seat:r.seat,handle:r.handle,position:r.choice,reason:r.reason})),
        ballots:votes.map(r => ({handle:r.handle,choice:r.choice})),
      });
    });
  }
  /** @param {Actor} actor @param {number} at @param {Action} action @param {Motion[]} list
   * @param {string|null} seat @param {number} members */
  function motionAction(actor, at, action, list, seat, members) {
    const {type, topic, reason, choice, ref} = action;
    if (type === 'propose') {
      if (!exact(action,'topic','reason') || typeof topic !== 'string' || !topics.has(topic) ||
          typeof reason !== 'string' || !reasons.has(reason) ||
          list.some(item => item.topic === topic && item.stage !== 'counted')) return false;
      const id = randomBytes(12).toString('hex');
      const needed = seat ? 0 : initiativeThreshold(members);
      db.prepare('INSERT INTO civic_motion VALUES (?,?,?,?,?,?,?,?,?,NULL)')
        .run(id,topic,reason,actor.handle,actor.id,at,needed,seat ? at : null,members);
      if (!seat) db.prepare("INSERT INTO civic_response VALUES (?,'support',?,?,NULL,NULL,NULL)").run(id,actor.id,actor.handle);
      return true;
    }
    const m = list.find(r => r.ref === ref);
    if (!m) return false;
    if (type === 'support' && exact(action,'ref') && m.stage === 'initiative' && !m.signed) {
      db.prepare("INSERT INTO civic_response VALUES (?,'support',?,?,NULL,NULL,NULL)").run(m.ref,actor.id,actor.handle);
      if (m.signatures + 1 >= m.needed) db.prepare('UPDATE civic_motion SET submitted=?, electorate=? WHERE ref=?').run(at,members,m.ref);
      return true;
    }
    if (type === 'position' && exact(action,'ref','choice','reason') && seat && !m.position &&
        m.stage === 'deliberation' && typeof choice === 'string' && ['for','against','recuse'].includes(choice) &&
        typeof reason === 'string' && reasons.has(reason) && !m.opinions.some(op => op.seat === seat)) {
      db.prepare("INSERT INTO civic_response VALUES (?,'position',?,?,?,?,?)").run(m.ref,actor.id,actor.handle,seat,choice,reason);
      return true;
    }
    if (type === 'ballot' && exact(action,'ref','choice') && actor.canVote && !m.voted &&
        m.stage === 'voting' && typeof choice === 'string' && ['yes','no','abstain'].includes(choice)) {
      db.prepare("INSERT INTO civic_response VALUES (?,'ballot',?,?,NULL,?,NULL)").run(m.ref,actor.id,actor.handle,choice);
      return true;
    }
    return false;
  }
  /**
   * Only the API builds this identity from a verified session and existing wallet proof.
   * @param {Identity|null} account @param {Standing|null} standing @param {number} at
   * @param {number} members @param {Action} [action] @returns {Desk|null}
   */
  function run(account, standing, at, members, action = {type:'view'}) {
    return atomic(() => {
      const last = elections.lastTime();
      if (at < last && action.type !== 'view') return null;
      at = Math.max(at, last);
      const person = account ? key('member', account.id) : '';
      const binding = account ? key('author', account.id) : '';
      const isAuthor = !!account && /^[0-9a-f]{64}$/.test(author) && author === binding;
      const joinedAt = Date.parse(standing?.joinedAt || '');
      const member = account && standing && standing.address === account.wallet && Number.isFinite(joinedAt) &&
        joinedAt <= at && Number.isSafeInteger(standing.playDays) && standing.playDays >= 0 ?
        {handle:standing.handle, joinedAt, playDays:standing.playDays, canVote:mayVote({
          adult:true, member:true, joinedAt, playDays:standing.playDays,
        },at).ok} : null;
      const actor = member && standing ? {id:key('voter',standing.address), handle:member.handle, canVote:member.canVote, author:isAuthor} : null;
      const type = action.type;
      const community = db.prepare('SELECT 1 FROM civic_community WHERE person=?');
      if (type === 'view') { if (!exact(action)) return null; }
      else if (type === 'join-community' || type === 'leave-community') {
        if (!account || !exact(action)) return null;
        if (type === 'join-community') db.prepare('INSERT OR IGNORE INTO civic_community VALUES (?)').run(person);
        else forgetAccount(account.id);
      } else if (type === 'follow' || type === 'unfollow') {
        const seat = action.seat;
        if (!account || !community.get(person) || !exact(action,'seat') || typeof seat !== 'string' ||
            !SEATS.some(s => s.key === seat)) return null;
        if (type === 'follow') db.prepare('INSERT OR IGNORE INTO civic_follow VALUES (?,?)').run(person,seat);
        else db.prepare('DELETE FROM civic_follow WHERE person=? AND seat=?').run(person,seat);
      } else {
        if (!rehearsal || !actor || at < genesis || typeof type !== 'string') return null;
        if (['propose','support','position','ballot'].includes(type)) {
          const senate = elections.view(actor,at);
          const seat = senate.senate.term === 0 && actor.author ? 'founder' : senate.mySeat;
          if (!motionAction(actor,at,action,motions(actor,at),seat,members)) return null;
        } else if (!elections.act(actor,action,at)) return null;
      }
      return {
        at, genesis, rehearsal, members,
        me: account ? {
          binding, author:isAuthor, address:account.wallet || null, member,
          community:!!community.get(person),
          following:db.prepare('SELECT seat FROM civic_follow WHERE person=? ORDER BY seat').all(person).map(row=>String(row.seat)),
        } : null,
        elections:elections.view(actor,at), motions:motions(actor,at),
      };
    });
  }
  return {run,forgetWallet,forgetAccount};
}
