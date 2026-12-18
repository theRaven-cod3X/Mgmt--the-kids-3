// A single private requester journal. Never open a game database here.
// Independent verifier machines do not need or write a copy of the journal.
import { randomBytes } from 'node:crypto';
import { catalog, certify, digest, exact, issue, kindOf, order, pledge } from './committee.js';
import { REVIEW_POOL, WORKER_POOL, grantPreview, splitReward } from './rewards.js';
import { reviewedQueries } from './training.js';
import { pipTopic } from '../../public/pip-chat.js';

/** @typedef {import('./committee.js').Committee} Committee */
/** @param {number} at */
export const month = at => new Date(at).toISOString().slice(0, 7);

/** @param {import('node:sqlite').DatabaseSync} db @param {Committee} set
 * @param {() => number} [clock] */
export function journal(db, set, clock = Date.now) {
  db.exec('PRAGMA busy_timeout = 3000');
  if (db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT IN ('lab_work','lab_points')").get()) {
    throw new Error('Use a dedicated compute lab database.');
  }
  db.exec('CREATE TABLE IF NOT EXISTS lab_work (' +
    'id TEXT PRIMARY KEY, catalog TEXT NOT NULL, item INTEGER NOT NULL, month TEXT NOT NULL, roster TEXT NOT NULL, ' +
    'expires INTEGER NOT NULL, worker INTEGER NOT NULL, review INTEGER NOT NULL, certificate TEXT, ' +
    'UNIQUE(catalog, item)) STRICT;' +
    'CREATE TABLE IF NOT EXISTS lab_points (job TEXT REFERENCES lab_work(id), operator TEXT NOT NULL, ' +
    'points INTEGER NOT NULL CHECK(points > 0), PRIMARY KEY(job, operator)) STRICT;');

  /** @template T @param {(now:number)=>T} run */
  function atomic(run) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const now = clock();
      db.prepare('DELETE FROM lab_work WHERE certificate IS NULL AND expires<=?').run(now);
      const value = run(now);
      db.exec('COMMIT');
      return value;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }

  /** @param {string} period */
  function totals(period) {
    const row = db.prepare('SELECT coalesce(sum(worker),0) AS worker, coalesce(sum(review),0) AS review, ' +
      'count(certificate) AS accepted, count(*)-count(certificate) AS pending FROM lab_work WHERE month=?').get(period);
    if (!row) throw new Error('No work ledger.');
    const { worker, review, accepted, pending } = row;
    return { worker: BigInt(String(worker)), review: BigInt(String(review)), accepted: Number(accepted), pending: Number(pending) };
  }

  /** @param {number} item @param {import('./committee.js').Signer} sign */
  function request(item, sign) {
    const job = order(set, item, clock(), randomBytes(16).toString('hex'));
    const period = month(job.issued);
    const id = digest(job);
    atomic(now => {
      if (now < job.issued || now >= job.expires) throw new Error('Order expired before reservation.');
      if (db.prepare('SELECT 1 FROM lab_work WHERE catalog=? AND item=?').get(catalog, item)) throw new Error('Already reserved or accepted.');
      if (db.prepare('SELECT 1 FROM lab_work WHERE month=? AND roster<>?').get(period, set.id)) throw new Error('Roster changed during epoch.');
      const budget = totals(period);
      if (budget.worker + BigInt(job.workerBeeps) > WORKER_POOL || budget.review + BigInt(job.reviewBeeps) > REVIEW_POOL) {
        throw new Error('Work budget exhausted.');
      }
      db.prepare('INSERT INTO lab_work(id,catalog,item,month,roster,expires,worker,review) VALUES(?,?,?,?,?,?,?,?)')
        .run(id, catalog, item, period, set.id, job.expires, BigInt(job.workerBeeps), BigInt(job.reviewBeeps));
    });
    // Keep an external signer outside the writer lock. A crash expires the hold.
    try {
      const ticket = issue(set, job, sign);
      if (clock() >= job.expires) throw new Error('Signature took too long.');
      return ticket;
    } catch (e) {
      db.prepare('DELETE FROM lab_work WHERE id=? AND certificate IS NULL').run(id);
      throw e;
    }
  }

  /** @param {import('./committee.js').Result} result @param {import('./committee.js').Approval[]} approvals */
  function settle(result, approvals) {
    return atomic(now => {
      const job = certify(set, result, approvals, now);
      const id = digest(job);
      const points = splitReward(kindOf(job.item), job.worker, job.reviewers);
      const certificate = JSON.stringify({ result, approvals });
      const paid = BigInt(job.workerBeeps);
      const reviewed = Object.values(points).reduce((sum, p) => sum + p, 0n) - paid;
      const change = db.prepare('UPDATE lab_work SET certificate=?, review=? WHERE id=? AND certificate IS NULL AND expires>?')
        .run(certificate, reviewed, id, now);
      if (!change.changes) throw new Error('No open reservation.');
      const credit = db.prepare('INSERT INTO lab_points VALUES(?,?,?)');
      for (const [operator, amount] of Object.entries(points)) credit.run(id, operator, amount);
      // The requester reconstructs the answer locally. No model-written prose enters chat.
      const response = typeof result.output === 'string' ? pipTopic(result.output) : result.output;
      return { id, month: month(now), points, response };
    });
  }

  /** @param {string} [period] */
  function balance(period = month(clock())) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) throw new Error('Invalid work month.');
    return atomic(now => {
      const { worker, review, accepted, pending } = totals(period);
      if (db.prepare('SELECT 1 FROM lab_work WHERE month=? AND roster<>?').get(period, set.id)) {
        throw new Error('Select the original committee for this month.');
      }
      const rows = db.prepare('SELECT operator, sum(points) AS amount FROM lab_points JOIN lab_work ON lab_work.id=job ' +
        'WHERE month=? GROUP BY operator ORDER BY operator').all(period);
      const earned = Object.fromEntries(rows.map(r => [String(r.operator), BigInt(String(r.amount))]));
      return { month: period, roster: set.id, closed: period < month(now) && !pending, accepted, pending,
        availableWorker: WORKER_POOL - worker, availableReview: REVIEW_POOL - review, earned };
    });
  }

  // An operator may export only a complete set for code review. No credentials,
  // signatures, aliases of operators, free-form model responses or player fields.
  function exportAliases() {
    const rows = db.prepare('SELECT item FROM lab_work WHERE catalog=? AND certificate IS NOT NULL ORDER BY item').all(catalog);
    if (rows.length !== reviewedQueries.length + 1 || rows.some((row, i) => row.item !== i)) throw new Error('Incomplete review.');
    return reviewedQueries.map(q => [q.question, q.id]);
  }
  /** @param {string} period @param {ReturnType<typeof pledge>[]} offers
   * @param {Omit<Parameters<typeof grantPreview>[0],'earned'|'pledged'>} plan */
  function preview(period, offers, plan) {
    const report = balance(period);
    if (!report.closed || !report.accepted) {
      throw new Error('Expected a closed month for this committee.');
    }
    /** @type {Record<string,bigint>} */
    const pledged = {};
    for (const offer of offers) {
      exact(offer, ['month','operator','points','signature']);
      if (offer.month !== period || Object.hasOwn(pledged, offer.operator) || typeof offer.signature !== 'string') {
        throw new Error('Unexpected or duplicate pledge.');
      }
      pledge(set, period, offer.operator, offer.points, offer.signature);
      pledged[offer.operator] = BigInt(offer.points);
    }
    return grantPreview({ ...plan, earned: report.earned, pledged });
  }
  return { request, settle, balance, exportAliases, preview };
}
