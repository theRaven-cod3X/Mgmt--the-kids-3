// Read-only accounting check for a self-contained workshop simulation.
import { verifyDemo } from './life-demo.mjs';
import { load } from './validator-runtime.mjs';
import { reconcileDemo } from '../server/life-chain/audit.js';

if (process.argv.length !== 3) {
  console.error('Usage: node scripts/life-audit.mjs DEMO.json');
  process.exitCode = 1;
} else try {
  const demo = verifyDemo(load(process.argv[2], 16 * 1024 * 1024));
  console.log(JSON.stringify(reconcileDemo(demo), (_, v) => typeof v === 'bigint' ? String(v) : v, 2));
} catch {
  // A misdirected file can contain private text. Never echo parser diagnostics.
  console.error('Simulation verification or economic reconciliation failed.');
  process.exitCode = 1;
}
