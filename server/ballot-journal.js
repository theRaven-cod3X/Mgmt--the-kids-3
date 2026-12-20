// Separate from both account backends. Only the offline operator can create a
// round. The running game cannot edit the proposal, roster or an existing vote.
import { closeSync, lstatSync, openSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { ballotProposal } from '../public/ballot-words.js';
import { exact, KEEP_MS, MAX_ROSTER, memberKey, MIN_PUBLIC, recount, signedProof, validVote } from './ballot-audit.js';

/** @typedef {import('./ballot-audit.js').Proposal} Proposal */
/** @typedef {import('./ballot-audit.js').Entry} Entry */
/** @typedef {import('./ballot-audit.js').Vote} Vote */
/** @typedef {import('./ballot-audit.js').Results} Results */
/** @typedef {{proposal:Proposal, roster:{accountId:string,address:string,joinedAt:string}[]}} PilotPlan */
/** @typedef {ReturnType<typeof openBallotJournal>} Journal */
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

/** Require a private, service-owned directory, never a shared path or checkout.
 * @param {string} file @param {boolean} create */
export function privatePath(file, create) {
  const dir = path.dirname(file);
  const owner = process.getuid?.();
  const folder = lstatSync(dir);
  if (!path.isAbsolute(file) || path.resolve(file) !== file || realpathSync(dir) !== dir ||
      file.startsWith(root + path.sep) || !folder.isDirectory() || folder.uid !== owner ||
      (folder.mode & 0o077)) throw new Error('Use a private pilot directory.');
  if (create) closeSync(openSync(file, 'wx', 0o600));
  const stat = lstatSync(file);
  if (!stat.isFile() || stat.nlink !== 1 || stat.uid !== owner || (stat.mode & 0o077)) {
    throw new Error('Use a private pilot file.');
  }
}

/** @param {DatabaseSync} db @param {PilotPlan} plan @param {number} now */
function initialize(db, plan, now) {
  if (!exact(plan, ['proposal','roster']) || !ballotProposal(plan.proposal) ||
      Date.parse(plan.proposal.opensAt) <= now || !Array.isArray(plan.roster)) throw new Error('Invalid pilot plan.');
  const proposal = plan.proposal;
  const roster = plan.roster.map(row => {
    if (!exact(row, ['accountId','address','joinedAt']) || typeof row.accountId !== 'string' ||
        !/^[0-9a-f]{24}$/.test(row.accountId) || Date.parse(row.joinedAt) > now) throw new Error('Invalid pilot roster.');
    return { member: memberKey(proposal, row.accountId), address: row.address, joinedAt: row.joinedAt };
  });
  recount({ proposal, roster, votes: [] });
  db.exec(`BEGIN IMMEDIATE;
    CREATE TABLE pilot(id INTEGER PRIMARY KEY CHECK(id=1), proposal TEXT NOT NULL, result TEXT, erased INTEGER DEFAULT 0);
    CREATE TABLE roster(member TEXT PRIMARY KEY, address TEXT NOT NULL UNIQUE, joinedAt TEXT NOT NULL, UNIQUE(member,address)) STRICT;
    CREATE TABLE votes(member TEXT PRIMARY KEY, address TEXT NOT NULL UNIQUE, choice TEXT NOT NULL CHECK(choice IN ('yes','no','abstain')),
      nonce TEXT NOT NULL UNIQUE, issuedAt TEXT NOT NULL, expiresAt TEXT NOT NULL, castAt TEXT NOT NULL,
      publicKey TEXT NOT NULL, signature TEXT NOT NULL, receipt TEXT NOT NULL UNIQUE,
      FOREIGN KEY(member,address) REFERENCES roster(member,address)) STRICT;`);
  db.prepare('INSERT INTO pilot(id,proposal) VALUES(1,?)').run(JSON.stringify(proposal));
  const insert = db.prepare('INSERT INTO roster VALUES(?,?,?)');
  for (const row of roster) insert.run(row.member, row.address, row.joinedAt);
  db.exec('COMMIT');
}

/** @param {string} file @param {() => Date} now @param {PilotPlan} [plan] */
export function openBallotJournal(file, now, plan) {
  if (file !== ':memory:') privatePath(file, !!plan);
  const db = new DatabaseSync(file);
  try {
    db.exec('PRAGMA secure_delete=ON; PRAGMA temp_store=MEMORY; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=2000;');
    if (plan) initialize(db, plan, now().getTime());
    const meta = db.prepare('SELECT proposal,result,erased FROM pilot WHERE id=1');
    const row = meta.get();
    const proposal = JSON.parse(String(row?.proposal));
    if (!ballotProposal(proposal)) throw new Error('Missing advisory round.');
    Object.freeze(proposal);
    const opens = Date.parse(proposal.opensAt), closes = Date.parse(proposal.closesAt);
    const audit = () => ({ proposal,
      roster: /** @type {Entry[]} */ (db.prepare('SELECT * FROM roster ORDER BY member').all()),
      votes: /** @type {Vote[]} */ (db.prepare('SELECT * FROM votes ORDER BY receipt').all()) });

    // Validate the private record whenever it is restored, counted or retired.
    // Once sealed, the same evidence must reproduce the original count.
    /** @param {unknown} sealed */
    function checkedCount(sealed) {
      const result = recount(audit());
      if (sealed !== null && sealed !== JSON.stringify(result)) throw new Error('Private count differs.');
      return result;
    }

    // Close once, even after a clock correction. JSON null means closed with
    // no publishable result. SQL NULL is reserved for an unsealed round.
    function sweep() {
      const time = now().getTime();
      const state = meta.get();
      if (!state || state.erased || (time < closes && !state.result)) return;
      const expired = time >= closes + KEEP_MS;
      if (state.result && !expired) return;
      db.exec('BEGIN IMMEDIATE');
      try {
        const latest = meta.get();
        if (latest && !latest.erased && (!latest.result || expired)) {
          let result;
          try { result = checkedCount(latest.result); } catch {
            // Invalid evidence blocks publication. It cannot extend retention.
            if (!expired) throw new Error('Review required.');
            result = null;
          }
          if (expired) {
            if (result && result.receipts.length < MIN_PUBLIC) result = null;
            db.exec('DELETE FROM votes; DELETE FROM roster');
          }
          db.prepare('UPDATE pilot SET result=?, erased=? WHERE id=1').run(JSON.stringify(result), Number(expired));
        }
        db.exec('COMMIT');
      } catch {
        db.exec('ROLLBACK');
        throw new Error('Pilot closing check failed.');
      }
    }
    // Retention takes priority. A dormant journal may be reopened after the
    // deadline, when there should no longer be any private record to recount.
    sweep();
    const restored = meta.get();
    if (!restored || (restored.erased !== 0 && restored.erased !== 1)) throw new Error('Invalid pilot state.');
    if (restored.erased) {
      const { roster, votes } = audit();
      if (roster.length || votes.length) throw new Error('Incomplete pilot retirement.');
      // Earlier releases retained even small counts after erasing the roster.
      // Remove that unpublished evidence once, preserving any public count.
      const retained = JSON.stringify(publicCount(restored.result));
      if (restored.result !== retained) db.prepare('UPDATE pilot SET result=? WHERE id=1 AND erased=1').run(retained);
    } else if (!plan) checkedCount(restored.result);
    /** @returns {'upcoming'|'open'|'closed'} */
    function phase() {
      sweep();
      const time = now().getTime();
      return meta.get()?.result || time >= closes ? 'closed' : time < opens ? 'upcoming' : 'open';
    }
    /** @param {unknown} value @returns {Results|null} */
    function publicCount(value) {
      if (typeof value !== 'string') return null;
      const report = /** @type {Results} */ (JSON.parse(value));
      // Reconstruct rather than expose an arbitrary object from the file.
      if (!report || JSON.stringify(report.proposal) !== JSON.stringify(proposal) ||
          !exact(report.totals, ['yes', 'no', 'abstain']) ||
          !Array.isArray(report.receipts) || report.receipts.length < MIN_PUBLIC || report.receipts.length > MAX_ROSTER) return null;
      const { yes, no, abstain } = report.totals;
      if (![yes,no,abstain].every(v => Number.isSafeInteger(v) && v >= 0) ||
          yes + no + abstain !== report.receipts.length ||
          !report.receipts.every((v, i, all) => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v) && (!i || v > all[i - 1]))) return null;
      return { proposal, totals: { yes, no, abstain }, receipts: report.receipts };
    }
    /** @returns {Results|null} */
    function results() {
      if (phase() !== 'closed' || now().getTime() < closes) return null;
      return publicCount(meta.get()?.result);
    }
    return {
      proposal, phase, results, sweep,
      /** @param {string} member @param {string} address */
      entry(member, address) {
        sweep();
        const e = db.prepare('SELECT joinedAt FROM roster WHERE member=? AND address=?').get(member, address);
        return e ? String(e.joinedAt) : null;
      },
      /** @param {string} member @param {string} address */
      proof(member, address) {
        sweep();
        const vote = /** @type {Vote|undefined} */ (db.prepare('SELECT * FROM votes WHERE member=? AND address=?').get(member, address));
        return vote && validVote(proposal, vote) ? signedProof(proposal, vote) : null;
      },
      /** @param {Vote} v */
      record(v) {
        if (!validVote(proposal, v) || phase() !== 'open' || now().toISOString() >= v.expiresAt) return false;
        const write = db.prepare(`INSERT INTO votes
          SELECT ?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM pilot WHERE id=1 AND result IS NULL AND erased=0)
          ON CONFLICT DO NOTHING`);
        return write.run(v.member, v.address, v.choice, v.nonce, v.issuedAt, v.expiresAt, v.castAt,
          v.publicKey, v.signature, v.receipt).changes === 1;
      },
      // Offline operator only. Never return this from the web server.
      exportClosed() {
        if (phase() !== 'closed' || now().getTime() < closes || meta.get()?.erased) throw new Error('Outside review period.');
        const record = audit();
        const result = recount(record);
        if (JSON.stringify(result) !== meta.get()?.result) throw new Error('Private count differs.');
        return { record, result };
      },
      close() { db.close(); },
    };
  } catch {
    db.close();
    throw new Error('Cannot open pilot journal.');
  }
}
