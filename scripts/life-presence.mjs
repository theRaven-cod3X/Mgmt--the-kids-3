// Replay the local checkpoint before checking external signer responses.
// No private key, block vote, compute task, account or write access required.
import { join } from 'node:path';
import { load, openJournal, operatorRuntime } from './validator-runtime.mjs';
import { network } from '../server/life-chain/protocol.js';
import { openNode } from '../server/life-chain/node.js';
import { challenge, attest, verifyPresence } from '../server/life-chain/presence.js';

const [command, ...args] = process.argv.slice(2);
const help = [
  'Local signer readiness · read-only · use your own fresh challenge',
  'challenge | attest CHALLENGE | verify CHALLENGE ATTESTATIONS...',
  'A signature proves key access only. Hardware and operator independence remain unverified.',
].join('\n');

function run() {
  const { dir, me, roster, sign } = operatorRuntime();
  const start = /** @type {import('../server/life-chain/protocol.js').Genesis} */ (load(join(dir, 'genesis.json')));
  const net = network(roster, start);
  const pin = process.env.PIP_LIFE_PIN;
  const checkpoint = pin ? /** @type {import('../server/life-chain/node.js').Checkpoint} */ (load(pin)) : undefined;
  if (pin && (!checkpoint || typeof checkpoint.tip !== 'string' || !Number.isSafeInteger(checkpoint.height))) throw new Error();
  const db = openJournal(dir, 'life-chain.sqlite', { readOnly: true });
  try {
    const state = openNode(db, net, me, { checkpoint }).status();
    // A response can take up to 30 seconds. Do not report the old tip if
    // another local process has committed a block while we waited.
    const current = () => {
      const row = db.prepare('SELECT height,tip FROM life_head WHERE id=1').get();
      if (row?.height !== state.height || row.tip !== state.tip) throw new Error();
    };
    if (command === 'challenge' && !args.length) return challenge(net.set, state, Date.now());
    if (!args.length || args.length > net.set.nodes.length + 1) throw new Error();
    const request = /** @type {import('../server/life-chain/presence.js').Challenge} */ (load(args[0], 2048));
    if (command === 'attest' && args.length === 1) {
      const proof = attest(net.set, state, request, me, sign);
      current();
      return proof;
    }
    if (command === 'verify') {
      const proofs = /** @type {import('../server/life-chain/presence.js').Attestation[]} */ (
        args.slice(1).map(path => load(path, 1024)));
      const report = verifyPresence(net.set, state, request, proofs, Date.now());
      current();
      if (!report.allPresent) process.exitCode = 2;
      return report;
    }
    throw new Error();
  } finally { db.close(); }
}

if (!command || command === '--help') console.log(help);
else {
  process.umask(0o077);
  try { console.log(JSON.stringify(run())); }
  catch {
    console.error('Presence check refused. Check the journal, checkpoint, challenge expiry and signer settings.\n' + help);
    process.exitCode = 1;
  }
}
