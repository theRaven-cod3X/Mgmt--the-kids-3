// Read-only operator check. A supplied digest is independent evidence, never a new publication pin.
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { checkWallets, fingerprintOf } from '../server/wallets.js';
import { WALLETS_SHA256 } from '../public/config.js';

/** @returns {never} */
function usage() {
  console.error('Usage: node scripts/check-wallets.mjs <wallets-public.json> [--expected-sha256 HEX] [--require-pin]');
  process.exit(2);
}

function options() {
  try {
    const { values, positionals } = parseArgs({ allowPositionals: true, options: {
      'expected-sha256': { type: 'string', multiple: true },
      'require-pin': { type: 'boolean' }
    } });
    const fingerprints = values['expected-sha256'];
    if (positionals.length !== 1 || (fingerprints && (fingerprints.length !== 1 || !/^[a-f0-9]{64}$/i.test(fingerprints[0])))) usage();
    return { file: positionals[0], expected: fingerprints?.[0].toLowerCase(), requirePin: values['require-pin'] };
  } catch { return usage(); }
}

const { file, expected, requirePin } = options();
let bytes;
try { bytes = readFileSync(file); } catch { console.error('Cannot read the public manifest.'); process.exit(1); }
const digest = fingerprintOf(bytes);
if (expected && expected !== digest) {
  console.error('Refused: the file differs from the expected SHA-256.');
  process.exit(1);
}
/** @type {unknown} */
let data;
try { data = JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)); }
catch { console.error('Cannot read the public manifest as JSON.'); process.exit(1); }
const r = checkWallets(data);
if (!r.ok) { console.error('Refused: ' + r.why); process.exit(1); }
const proven = r.wallets.filter(w => w.proven).length;
console.log('Checked %d entries. %d proofs verified. %d address only (Bitcoin or Tron).', r.wallets.length, proven, r.wallets.length - proven);
console.log('SHA-256 %s', digest);
console.log(expected ? 'Expected SHA-256 matches.' : 'No independent SHA-256 supplied.');
console.log('Treasury custody requires independent evidence.');
if (!WALLETS_SHA256) {
  console.log('Unpinned. Publication is disabled.');
  if (requirePin) process.exitCode = 1;
} else if (WALLETS_SHA256.toLowerCase() !== digest) {
  console.error('Refused: the file differs from the repository pin.');
  process.exitCode = 1;
} else {
  console.log('The repository pin matches.');
}
