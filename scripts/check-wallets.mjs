// Checks the DAO's public wallet file before it goes onto the server: the shape, every address, every proof, and
// that nothing secret is in it. deploy/setup.py runs it; anyone can run it on their own copy.
//   node scripts/check-wallets.mjs wallets-public.json
import { readFileSync } from 'node:fs';
import { checkWallets, fingerprintOf } from '../server/wallets.js';
import { WALLETS_SHA256 } from '../public/config.js';

const file = process.argv[2];
if (!file) { console.error('Usage: node scripts/check-wallets.mjs <wallets-public.json>'); process.exit(2); }
/** @type {unknown} */
let data, bytes;
try { bytes = readFileSync(file); data = JSON.parse(bytes.toString('utf8')); } catch (error) { console.error(`${file}: ${error instanceof Error ? error.message : 'unreadable'}`); process.exit(1); }
const r = checkWallets(data);
if (!r.ok) { console.error(`Refused: ${r.why}`); process.exit(1); }
const proven = r.wallets.filter((w) => w.proven).length;
console.log(`OK: ${r.wallets.length} public wallets made ${r.made}, ${proven} with a proof of control that checks out, ${r.wallets.length - proven} without one (Bitcoin, Tron).`);
// The file is published only when its fingerprint is the one in the repository (public/config.js).
const sha256 = fingerprintOf(/** @type {Buffer} */ (bytes));
if (WALLETS_SHA256 === sha256) console.log(`Pinned: its SHA-256 ${sha256} is WALLETS_SHA256 in public/config.js.`);
else {
  console.log(`Not pinned yet. The server publishes it only once public/config.js says:\n  export const WALLETS_SHA256 = '${sha256}';\nCommit that line (signed), let it deploy, then install the file.`);
  if (WALLETS_SHA256) { console.error(`public/config.js pins a different file: ${WALLETS_SHA256}.`); process.exit(1); }
}
