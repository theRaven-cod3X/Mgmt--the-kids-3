// Read only the single operator-approved, redacted public report at process start.
// No web API accepts worker uploads or accesses the operator journal.
import { createHash } from 'node:crypto';
import { readFileSync, lstatSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { isReport, BEEP_CAP, WORKER_CAP, REVIEW_CAP, EXAMPLE } from '../public/pilot-data.js';
import { PILOT, pilotSnapshot } from '../public/treasury-pilot.js';

/** @param {string | undefined} file @param {string | undefined} digest */
export function readPublicRound(file, digest) {
  if (!file || !isAbsolute(file) || !digest || !/^[0-9a-f]{64}$/.test(digest)) return null;
  try {
    const stat = lstatSync(file);
    if (!stat.isFile() || stat.size > 4096) return null;
    const bytes = readFileSync(file);
    if (createHash('sha256').update(bytes).digest('hex') !== digest) return null;
    const data = JSON.parse(bytes.toString('utf8'));
    return isReport(data) ? data : null;
  } catch { return null; }
}

const published = readPublicRound(process.env.DAO_POOL_REPORT_FILE, process.env.DAO_POOL_REPORT_SHA256);

export function pilotOverview() {
  const limits = pilotSnapshot(EXAMPLE,EXAMPLE);
  return {
    version: 1, status: 'proposal', executable: false,
    treasury: {
      unit: 'udukat', supply: String(PILOT.supply), project: String(PILOT.project),
      team: String(PILOT.team), vestingYears: 3, inflationBps: PILOT.inflationBps,
      maxInflationBps: PILOT.maxInflationBps,
    },
    grants: {
      exampleOnly: true, annualLimit: String(limits.annualLimit), fieldPool: String(limits.grantPool),
      perField: String(limits.perField), perGrant: String(limits.perGrant),
      authorEligibleFrom: new Date(PILOT.handover).toISOString(),
    },
    validators: {
      pointsPerMonth: BEEP_CAP, workerLimit: WORKER_CAP, reviewLimit: REVIEW_CAP,
      transferable: false, lastApprovedReport: published,
    },
  };
}
