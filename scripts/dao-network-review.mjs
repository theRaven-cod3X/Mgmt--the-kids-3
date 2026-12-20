// Compare two independently recorded public observations. No requests, signing or approvals.
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { CONTRACTS, TRIAL_CHAIN, feeFor, isTrialHeight } from './dao-trial.mjs';

// Historical with-CCV archive, normalized as documented in docs/NEUTRON.md.
// A reset requires a fresh review even if both observers agree about a different file.
const genesis = '2cbb264125915270e5f2fccf3c8ef9578f432c4a5ba7c9b0c536ba80922678be';
const limit = 8192;
const wasmLimit = 16 * 1024 * 1024;
const unknown = 'unknown';
const block = () => ({
  rpcHeight: unknown, rpcId: unknown, rpcTime: unknown, restHeight: unknown, restId: unknown,
});
const observer = () => ({
  observedAt: unknown, noticeSource: unknown, operatorSupport: unknown,
  rpcProvider: unknown, restProvider: unknown, rpcHttps: unknown, restHttps: unknown,
  rpcChainId: unknown, restChainId: unknown, genesisSha256: unknown,
  release: unknown, cli: unknown, first: block(), second: block(),
  builds: Object.fromEntries(CONTRACTS.map(name => [name, unknown])),
  wasm: unknown, tokenFactory: unknown, upload: unknown, instantiate2: unknown,
  fees: { denomination: unknown, gas: unknown, price: unknown, creation: unknown },
});
export const template = () => ({ format: 'dao-network-review/v1', A: observer(), B: observer() });

/** @param {unknown} value @param {unknown} model @returns {boolean} */
function matchesShape(value, model) {
  if (typeof model === 'string') return typeof value === 'string';
  if (!model || typeof model !== 'object' || !value || typeof value !== 'object' || Array.isArray(value)) return false;
  const row = /** @type {Record<string, unknown>} */ (value);
  return Object.keys(row).length === Object.keys(model).length &&
    Object.entries(model).every(([key, child]) => Object.hasOwn(row, key) && matchesShape(row[key], child));
}

/** @param {string} value */
const hash = value => /^[a-f0-9]{64}$/.test(value) && !/^0+$/.test(value);

/** @param {string} value */
function version(value) {
  return /^v[1-9]\d{0,3}\.(?:0|[1-9]\d{0,3})\.(?:0|[1-9]\d{0,3})(?:-testnet|-rc\d{1,3})?$/.test(value) &&
    value !== 'v11.0.0-testnet'; // Retracted by Neutron.
}

/** @param {string} time @param {Date} now */
function today(time, now) {
  return /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(time) && time.slice(0, 10) === now.toISOString().slice(0, 10) &&
    Date.parse(time) <= now.getTime() && new Date(time).toISOString() === time.slice(0, -1) + '.000Z';
}

/** @param {ReturnType<typeof observer>} record @param {Date} now */
function pinned(record, now) {
  const { first, second, observedAt } = record;
  return today(observedAt, now) && [first, second].every(b =>
    isTrialHeight(b.rpcHeight) &&
    b.restHeight === b.rpcHeight && hash(b.rpcId) && b.restId === b.rpcId && today(b.rpcTime, now)) &&
    BigInt(first.rpcHeight) < BigInt(second.rpcHeight) && first.rpcId !== second.rpcId &&
    first.rpcTime < second.rpcTime && second.rpcTime <= observedAt;
}

/** @param {ReturnType<typeof observer>['fees']} fees */
function priced({ denomination, gas, price, creation }) {
  if (denomination !== 'untrn' || !/^(?:0|[1-9]\d{0,38})$/.test(creation) || BigInt(creation) >= 1n << 128n) return false;
  try { feeFor(gas, price); return true; } catch { return false; }
}

/** @param {string} file @param {number} max */
function readBoundedFile(file, max) {
  if (!lstatSync(file).isFile()) return null;
  const fd = openSync(file, constants.O_RDONLY | constants.O_NONBLOCK | constants.O_NOFOLLOW);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size < 1 || stat.size > max) return null;
    const bytes = Buffer.alloc(stat.size + 1);
    if (readSync(fd, bytes, 0, bytes.length, 0) !== stat.size) return null;
    return bytes.subarray(0, stat.size);
  } finally { closeSync(fd); }
}

/** Only the five fixed build names in a directory selected on this machine.
 * The observation file cannot supply a path. Compatibility checks stay separate.
 * @param {string} dir @param {ReturnType<typeof observer>['builds']} builds */
function matchesBuilds(dir, builds) {
  return CONTRACTS.every(name => {
    const content = readBoundedFile(join(dir, name + '.wasm'), wasmLimit);
    return content !== null && content.subarray(0, 8).toString('hex') === '0061736d01000000' &&
      createHash('sha256').update(content).digest('hex') === builds[name];
  });
}

/** Return fixed issue labels only. No operator data goes into a report.
 * @param {string} source @param {Date} [now] @param {string} [wasmDir] */
export function reviewNetwork(source, now = new Date(), wasmDir) {
  if (Buffer.byteLength(source) > limit) throw Error();
  /** @type {ReturnType<typeof template>} */
  const pair = JSON.parse(source);
  // No valid value needs spaces or escapes. Refuse duplicate fields hidden by JSON.parse.
  if (!matchesShape(pair, template()) || pair.format !== template().format ||
      source.replace(/[ \t\r\n]/g, '') !== JSON.stringify(pair)) throw Error();
  const { A, B } = pair;
  const both = [A, B];
  const issues = [];
  if (!both.every(r => /^S[12]$/.test(r.noticeSource) && r.operatorSupport === 'confirmed') ||
      A.noticeSource === B.noticeSource) issues.push('independent operator notices');
  if (!both.every(r => r.rpcHttps === 'confirmed' && r.restHttps === 'confirmed' &&
      [r.rpcProvider, r.restProvider].every(p => /^P[1-4]$/.test(p))) ||
      [A.rpcProvider, A.restProvider].some(p => p === B.rpcProvider || p === B.restProvider)) issues.push('independent HTTPS providers');
  if (!both.every(r => r.rpcChainId === TRIAL_CHAIN && r.restChainId === TRIAL_CHAIN && r.genesisSha256 === genesis)) {
    issues.push('chain or genesis');
  }
  if (!version(A.release) || !version(A.cli) || A.release !== B.release || A.cli !== B.cli) issues.push('release or CLI');
  if (!both.every(r => pinned(r, now)) || !isDeepStrictEqual(A.first, B.first) || !isDeepStrictEqual(A.second, B.second)) {
    issues.push('UTC day, advancing blocks or pinned REST replies');
  }
  if (!CONTRACTS.every(name => hash(A.builds[name]) && A.builds[name] === B.builds[name]) ||
      new Set(Object.values(A.builds)).size !== CONTRACTS.length) issues.push('five build checksums');
  else if (wasmDir !== undefined && !matchesBuilds(wasmDir, A.builds)) issues.push('local Wasm builds');
  if (!both.every(r => [r.wasm, r.tokenFactory, r.upload, r.instantiate2].every(v => v === 'confirmed'))) {
    issues.push('Wasm, token factory or account permissions');
  }
  if (!priced(A.fees) || !isDeepStrictEqual(A.fees, B.fees)) issues.push('transaction or creation fees');
  return issues;
}

/** Read a bounded regular file. A FIFO cannot block the open.
 * @param {string} file */
export function readNetworkReport(file) {
  const bytes = readBoundedFile(file, limit);
  if (!bytes) throw Error();
  return bytes.toString('utf8');
}

/** Check the exact input fee terms, including values that produce the same rounded fee.
 * @param {string} source
 * @param {{checksums: Record<string, string>, fees: ReturnType<typeof observer>['fees']}} plan
 * @param {Date} [now] @param {string} [wasmDir] */
export function reviewPlanNetwork(source, plan, now = new Date(), wasmDir) {
  const issues = reviewNetwork(source, now, wasmDir);
  if (issues.length) return issues;
  const { A } = /** @type {ReturnType<typeof template>} */ (JSON.parse(source));
  if (CONTRACTS.some(name => A.builds[name] !== plan.checksums[name])) issues.push('plan and reviewed build checksums');
  if (!isDeepStrictEqual(A.fees, plan.fees)) issues.push('plan and reviewed fee terms');
  return issues;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const plain = process.argv.length === 3;
    if (plain && process.argv[2] === 'template') console.log(JSON.stringify(template(), null, 2));
    else if (process.argv[2] === 'compare' && !process.stdin.isTTY) {
      if (!plain && (process.argv.length !== 5 || process.argv[3] !== '--wasm-dir' || !process.argv[4])) throw Error();
      let source = '';
      process.stdin.setEncoding('utf8');
      for await (const chunk of process.stdin) {
        source += chunk;
        if (source.length > limit) throw Error();
      }
      const issues = reviewNetwork(source, new Date(), process.argv[4]);
      if (issues.length) {
        console.error('Hold. Review ' + issues.join(', ') + '.');
        process.exitCode = 1;
      } else console.log(plain
        ? 'Offline observations agree. Local files were not checked. No network verification or approval.'
        : 'Both observations match all five local builds. No network verification or approval.');
    } else throw Error();
  } catch {
    console.error('Check the command, JSON template and any local build files. No review completed.');
    process.exitCode = 2;
  }
}
