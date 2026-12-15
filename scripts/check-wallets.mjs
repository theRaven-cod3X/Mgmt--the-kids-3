// Checks the DAO's public wallet file before it goes onto the server: the shape, every address, every proof, and
// that nothing secret is in it. deploy/setup.py runs it; anyone can run it on their own copy.
//   node scripts/check-wallets.mjs wallets-public.json
import { readFileSync } from 'node:fs';
import { checkWallets } from '../server/wallets.js';

const file = process.argv[2];
if (!file) { console.error('Usage: node scripts/check-wallets.mjs <wallets-public.json>'); process.exit(2); }
/** @type {unknown} */
let data;
try { data = JSON.parse(readFileSync(file, 'utf8')); } catch (error) { console.error(`${file}: ${error instanceof Error ? error.message : 'unreadable'}`); process.exit(1); }
const r = checkWallets(data);
if (!r.ok) { console.error(`Refused: ${r.why}`); process.exit(1); }
const proven = r.wallets.filter((w) => w.proven).length;
console.log(`OK: ${r.wallets.length} public wallets made ${r.made}, ${proven} with a proof of control that checks out, ${r.wallets.length - proven} without one (Bitcoin, Tron).`);
