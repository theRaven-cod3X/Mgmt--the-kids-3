// Review one offline, finalized accounting snapshot. No RPC, token or signing code.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { bridgeBalanced, CHAIN_ROUTE, COIN } from '../public/economy.js';

/** @param {unknown} value @param {string[]} keys @returns {Record<string, unknown>} */
function row(value, keys) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== keys.length || !keys.every(key => Object.hasOwn(value, key))) {
    throw Error('Unexpected snapshot fields.');
  }
  return /** @type {Record<string, unknown>} */ (value);
}

/** @param {unknown} value @param {boolean} [positive] */
function units(value, positive = false) {
  if (typeof value !== 'string' || !/^(?:0|[1-9][0-9]{0,38})$/.test(value) ||
      (positive && value === '0') || BigInt(value) >= 1n << 128n) {
    throw Error('Expected whole udukat or a positive height as decimal text.');
  }
  return BigInt(value);
}

/** @param {unknown} input */
export function reconcileBridge(input) {
  const snapshot = row(input, ['format', 'unit', 'cutoff', 'home', 'routes']);
  const cutoff = snapshot.cutoff;
  if (snapshot.format !== 'dkt-bridge-review/v1' || snapshot.unit !== COIN.denom) throw Error('Unknown format or unit.');
  if (typeof cutoff !== 'string' || !/^[1-9]\d{3}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(cutoff) ||
      !Number.isFinite(Date.parse(cutoff)) || new Date(cutoff).toISOString() !== cutoff.slice(0, -1) + '.000Z') {
    throw Error('Use an exact UTC cutoff.');
  }
  const [home, ...destinations] = CHAIN_ROUTE;
  const source = row(snapshot.home, ['chain', 'height', 'locked']);
  if (source.chain !== home) throw Error('Unexpected home chain.');
  const homeHeight = units(source.height, true);
  const locked = units(source.locked);
  if (!Array.isArray(snapshot.routes) || snapshot.routes.length !== destinations.length) throw Error('Include every route once.');
  /** @type {Record<string, bigint>} */
  const outside = {};
  /** @type {string[]} */
  const hold = [];
  let pendingMint = 0n, pendingRelease = 0n;
  const routes = Array.from(snapshot.routes, (/** @type {unknown} */ input) => {
    const route = row(input, ['chain', 'height', 'day', 'paused', 'outside', 'pendingMint', 'pendingRelease', 'outToday', 'backToday', 'limit']);
    const chain = route.chain;
    if (typeof chain !== 'string' || !destinations.some(name => name === chain) || Object.hasOwn(outside, chain)) {
      throw Error('Unexpected or repeated route.');
    }
    if (route.day !== cutoff.slice(0, 10) || typeof route.paused !== 'boolean') throw Error('Check the UTC day and pause state.');
    const height = units(route.height, true);
    const circulating = units(route.outside), mint = units(route.pendingMint), release = units(route.pendingRelease);
    // A pause stops the review, but does not extinguish any obligation.
    outside[chain] = circulating;
    pendingMint += mint;
    pendingRelease += release;
    // Opposite transfers do not cancel out under this review policy.
    const gross = units(route.outToday) + units(route.backToday), limit = units(route.limit);
    if (route.paused) hold.push(chain + ' paused');
    if (!limit || gross > limit) hold.push(chain + ' flow limit');
    return {
      chain, height: String(height), paused: route.paused,
      outside: String(circulating), pendingMint: String(mint), pendingRelease: String(release),
      due: String(circulating + mint + release),
      gross: String(gross), remaining: String(limit > gross ? limit - gross : 0n),
    };
  });
  const supply = bridgeBalanced(locked, outside).outside;
  const due = supply + pendingMint + pendingRelease;
  if (locked < due) hold.push('shortfall');
  if (locked > due) hold.push('unexplained surplus');
  return {
    result: hold.length ? 'HOLD' : 'RECONCILED', unit: COIN.denom, cutoff,
    home: { chain: home, height: String(homeHeight) },
    locked: String(locked), outside: String(supply), pendingMint: String(pendingMint),
    pendingRelease: String(pendingRelease), due: String(due), difference: String(locked - due), routes, hold,
  };
}

// JSON.parse keeps only the last occurrence of a repeated name. Count member
// separators outside quoted strings (including the UTC time) before and after
// the round trip. Whitespace, key order and equivalent escapes do not matter.
/** @param {string} json */
function memberCount(json) {
  return json.replace(/"(?:[^"\\]|\\.)*"/g, '').match(/:/g)?.length ?? 0;
}

/** Read the same unambiguous JSON in both local exercises. Reconcile before using any fields.
 * @param {string} text @returns {unknown} */
export function parseSnapshot(text) {
  if (text.length > 32_768) throw Error();
  const snapshot = JSON.parse(text);
  if (memberCount(text) !== memberCount(JSON.stringify(snapshot))) throw Error();
  return snapshot;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 3) throw Error();
    const text = readFileSync(process.argv[2], 'utf8');
    const report = reconcileBridge(parseSnapshot(text));
    console.log(JSON.stringify(report, null, 2));
    if (report.result === 'HOLD') process.exitCode = 1;
  } catch {
    console.error('Incomplete review. Use one snapshot matching bridge/example.json.');
    process.exitCode = 2;
  }
}
