// An independent count of six fictional obligations at one cutoff. This lesson
// takes no files or operator inputs. The public snapshot stays aggregate only.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseSnapshot, reconcileBridge } from './check-bridge.mjs';

const amounts = { A: 4_750_000n, B: 250_000n, C: 250_000n, D: 3_000_000n, E: 750_000n, F: 1_000_000n };
const heights = new Map([['ethereum', '221'], ['bnb', '372'], ['solana', '428']]);
const states = /** @type {const} */ (['outside', 'pendingMint', 'pendingRelease']);

/** @typedef {{id:keyof amounts, chain:string, state:typeof states[number]}} Card */

/** @returns {Card[]} */
export function exampleCards() {
  return [
    { id: 'A', chain: 'ethereum', state: 'outside' },
    { id: 'B', chain: 'ethereum', state: 'outside' },
    { id: 'C', chain: 'ethereum', state: 'pendingMint' },
    { id: 'D', chain: 'bnb', state: 'outside' },
    { id: 'E', chain: 'bnb', state: 'pendingRelease' },
    { id: 'F', chain: 'solana', state: 'outside' },
  ];
}

/** Count each fictional obligation once and compare every state on each route.
 * @param {unknown} snapshot @param {Card[]} cards */
export function compareExample(snapshot, cards) {
  const report = reconcileBridge(snapshot);
  if (report.cutoff !== '2026-12-19T13:00:00Z' || report.home.height !== '101' ||
      report.routes.some(r => r.height !== heights.get(r.chain))) throw Error('Different snapshot.');
  const seen = new Set();
  for (const { id, chain, state } of cards) {
    if (!Object.hasOwn(amounts, id) || seen.has(id) || !heights.has(chain) || !states.includes(state)) {
      throw Error('Use each card once on one route in one state.');
    }
    seen.add(id);
  }
  if (seen.size !== Object.keys(amounts).length) throw Error('Missing card.');
  for (const route of report.routes) {
    for (const state of states) {
      const total = cards.filter(c => c.chain === route.chain && c.state === state)
        .reduce((sum, c) => sum + amounts[c.id], 0n);
      if (String(total) !== route[state]) throw Error('Route or state differs.');
    }
  }
  return report;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 2) throw Error();
    const snapshot = parseSnapshot(readFileSync(new URL('../bridge/example.json', import.meta.url), 'utf8'));
    const cards = exampleCards();
    const first = compareExample(snapshot, cards);
    if (first.result !== 'RECONCILED' || first.due !== '10000000') throw Error();
    // Only make counterfactual copies after checking the complete input shape.
    const checked = /** @type {{home:{locked:string}, routes:{chain:string, paused:boolean}[]}} */ (snapshot);
    const paused = structuredClone(checked);
    const bnb = paused.routes.find(r => r.chain === 'bnb');
    if (!bnb) throw Error();
    bnb.paused = true;
    const second = compareExample(paused, cards);
    if (second.result !== 'HOLD' || second.due !== first.due || !second.hold.includes('bnb paused')) throw Error();
    const short = structuredClone(checked);
    short.home.locked = String(BigInt(first.locked) - 1n);
    const last = compareExample(short, cards);
    if (last.result !== 'HOLD' || last.difference !== '-1' || !last.hold.includes('shortfall')) throw Error();
    console.log('Six fictional cards at ' + first.cutoff + ' · ' + first.result + ' · ' + first.due + ' udukat due.');
    console.log('BNB Chain paused · ' + second.result + ' · ' + second.due + ' udukat still due.');
    console.log('One unit short · ' + last.result + ' · difference ' + last.difference + ' udukat.');
    console.log('Offline exercise complete. No live evidence or permission to transfer.');
  } catch {
    console.error('Incomplete exercise. Run without arguments and check the fictional snapshot against the six cards.');
    process.exitCode = 2;
  }
}
