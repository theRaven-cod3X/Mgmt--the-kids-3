// Local operator commands only. No account provider, HTTP port or signing key.
import { fileURLToPath } from 'node:url';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { exact, KEEP_MS, recount } from './ballot-audit.js';
import { openBallotJournal, privatePath } from './ballot-journal.js';

/** @param {{record:import('./ballot-audit.js').Audit,result:import('./ballot-audit.js').Results}} data
 * @param {number} time */
export function reviewExport(data, time) {
  if (!exact(data, ['record','result'])) throw new Error('Invalid review file.');
  const result = recount(data.record);
  const end = Date.parse(result.proposal.closesAt);
  if (!Number.isFinite(time) || time < end || time >= end + KEEP_MS ||
      JSON.stringify(result) !== JSON.stringify(data.result)) throw new Error('Review failed.');
  return result.totals;
}

async function main() {
  const [action, file, out, ...extra] = process.argv.slice(2);
  if (!file || file === ':memory:' || extra.length || (action === 'export') !== !!out) throw new Error();
  const clock = () => new Date();
  if (action === 'init') {
    if (process.stdin.isTTY) throw new Error();
    const chunks = [];
    let size = 0;
    for await (const chunk of process.stdin) {
      size += chunk.length;
      if (size > 512 * 1024) throw new Error();
      chunks.push(chunk);
    }
    openBallotJournal(file, clock, JSON.parse(Buffer.concat(chunks).toString('utf8'))).close();
    console.log('Private advisory round initialized.');
  } else if (action === 'recount') {
    privatePath(file, false);
    if (statSync(file).size > 2 * 1024 * 1024) throw new Error();
    const totals = reviewExport(JSON.parse(readFileSync(file, 'utf8')), Date.now());
    console.log(JSON.stringify({ verified: true, totals }));
  } else if (action === 'export' || action === 'sweep') {
    const journal = openBallotJournal(file, clock);
    try {
      if (action === 'export') {
        const data = journal.exportClosed();
        privatePath(out, true);
        writeFileSync(out, JSON.stringify(data) + '\n', { flag: 'r+' });
        console.log('Private review file created. Remove before the retention deadline.');
      } else {
        journal.sweep();
        console.log('Pilot retention check complete.');
      }
    } finally { journal.close(); }
  } else throw new Error();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch(() => {
    console.error('Pilot operation refused. Check the private path, input and round dates in docs/PILOT-BALLOTS.md.');
    process.exitCode = 1;
  });
}
