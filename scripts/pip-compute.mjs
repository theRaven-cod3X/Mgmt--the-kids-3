// Manual file transport. Only the requester owns a journal. The other
// machines can run disconnected, with a separate public-key identity each.
import { execFileSync } from 'node:child_process';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync } from 'node:fs';
import { isAbsolute, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { checkTicket, committee, pledge, review, submit } from '../server/compute/committee.js';
import { journal, month } from '../server/compute/ledger.js';
import { generateTopic, LOCAL_MODEL } from '../server/compute/ollama.js';
import { predictTopic, reviewedQueries, trainRouter } from '../server/compute/training.js';

const [command, ...args] = process.argv.slice(2);
const help = [
  'Pip compute lab · simulation only · see docs/COMPUTE.md',
  'demo | catalog | benchmark ollama | request ITEM | work TICKET cpu|ollama|gpu [MODEL_FILE]',
  'review RESULT | settle RESULT APPROVAL... | balance [YYYY-MM] | aliases',
  'pledge YYYY-MM BEEPS | preview YYYY-MM PLAN OFFER...',
].join('\n');

/** Bounded regular JSON files only. @param {string} path @returns {unknown} */
function load(path) {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > 65536) throw new Error();
    const data = Buffer.alloc(stat.size);
    if (readSync(fd, data) !== data.length) throw new Error();
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(data));
  } finally { closeSync(fd); }
}

/** @param {unknown} value */
function amount(value) {
  if (typeof value !== 'string' || !/^(?:0|[1-9]\d{0,15})$/.test(value)) throw new Error();
  return BigInt(value);
}

async function run() {
  if (command === 'demo') {
    const { demo } = await import('./compute-demo.mjs');
    return demo();
  }
  if (command === 'catalog') {
    return ['Train the FAQ router', ...reviewedQueries.map(q => q.question)].map((task, item) => ({ item, task }));
  }
  if (command === 'benchmark' && args.length === 1 && args[0] === 'ollama') {
    // Explicit, local quality check. Never a source of Beeps.
    const started = performance.now();
    const mismatches = [];
    for (const [index, q] of reviewedQueries.entries()) {
      if (await generateTopic(index, LOCAL_MODEL) !== q.id) mismatches.push(index + 1);
    }
    return { model: LOCAL_MODEL, total: reviewedQueries.length, correct: reviewedQueries.length - mismatches.length,
      mismatches, elapsedMs: Math.round(performance.now() - started), creditedBeeps: 0 };
  }
  const dir = process.env.PIP_LAB_HOME, me = process.env.PIP_LAB_NODE;
  if (!dir || !isAbsolute(dir) || !me || realpathSync(dir) !== dir ||
      (dir + sep).startsWith(realpathSync(fileURLToPath(new URL('../', import.meta.url))) + sep)) throw new Error();
  const home = lstatSync(dir);
  if (!home.isDirectory() || (home.mode & 0o077) || home.uid !== process.getuid?.()) throw new Error();
  const set = committee(load(join(dir, 'roster.json')), Date.now());
  if (!set.nodes.some(n => n.operator === me)) throw new Error();

  // Only an operator-specified executable may sign. The packet never controls
  // a program, argument, path or environment. Its stdout must be 64 raw bytes.
  /** @type {import('../server/compute/committee.js').Signer} */
  const sign = (who, bytes) => {
    const tool = process.env.PIP_LAB_SIGNER;
    if (who !== me || !tool || !isAbsolute(tool)) throw new Error();
    return execFileSync(tool, [], {
      timeout: 30000, maxBuffer: 1024, cwd: dir, input: bytes,
      env: {}, stdio: ['pipe', 'pipe', 'ignore'], shell: false,
    });
  };

  if (command === 'work' && args.length >= 2 && args.length <= 3) {
    const ticket = /** @type {import('../server/compute/committee.js').Ticket} */ (load(args[0]));
    const work = checkTicket(set, ticket, Date.now());
    if (work.worker !== me) throw new Error();
    const index = work.item - 1;
    let output;
    if (args[1] === 'cpu' && args.length === 2) {
      const model = trainRouter();
      output = work.item === 0 ? model : predictTopic(model, reviewedQueries[index].question);
    } else if (args[1] === 'gpu' && work.item === 0 && args.length === 3) {
      output = /** @type {ReturnType<typeof trainRouter>} */ (load(args[2]));
    } else if (args[1] === 'ollama' && work.item > 0 && args.length === 2) {
      output = await generateTopic(index, LOCAL_MODEL);
    }
    if (!output) throw new Error();
    return submit(set, ticket, output, Date.now(), sign);
  }
  if (command === 'review' && args.length === 1) {
    const result = /** @type {import('../server/compute/committee.js').Result} */ (load(args[0]));
    return review(set, result, me, Date.now(), sign);
  }
  if (command === 'pledge' && args.length === 2 && args[0] < month(Date.now())) {
    return pledge(set, args[0], me, args[1], sign);
  }
  if (me !== 'node-01' || !['request', 'balance', 'settle', 'aliases', 'preview'].includes(command)) throw new Error();
  const path = join(dir, 'pip-lab.sqlite');
  const existing = lstatSync(path, { throwIfNoEntry: false });
  if (existing && (!existing.isFile() || existing.nlink !== 1 || (existing.mode & 0o077))) throw new Error();
  const db = new DatabaseSync(path);
  try {
    const book = journal(db, set);
    if (command === 'request' && args.length === 1) return book.request(Number(amount(args[0])), sign);
    if (command === 'balance' && args.length <= 1) return book.balance(args[0]);
    if (command === 'aliases' && !args.length) return book.exportAliases();
    if (command === 'settle' && args.length >= 3 && args.length < set.nodes.length) {
      const result = /** @type {import('../server/compute/committee.js').Result} */ (load(args[0]));
      const approvals = /** @type {import('../server/compute/committee.js').Approval[]} */ (args.slice(1).map(load));
      return book.settle(result, approvals);
    }
    if (command === 'preview' && args.length >= 3 && args.length <= set.nodes.length + 2) {
      const p = /** @type {Record<string,unknown>} */ (load(args[1]));
      const eligible = /** @type {Parameters<typeof book.preview>[2]['eligible']} */ (p.eligible);
      const offers = /** @type {ReturnType<typeof pledge>[]} */ (args.slice(2).map(load));
      return book.preview(args[0], offers, {
        eligible, budget: amount(p.budget), treasury: amount(p.treasury), spentThisYear: amount(p.spentThisYear),
        treasuryAtYearStart: amount(p.treasuryAtYearStart), fieldSpent: amount(p.fieldSpent),
      });
    }
    throw new Error();
  } finally { db.close(); }
}

if (!command || command === '--help') console.log(help);
else {
  process.umask(0o077);
  try {
    const result = await run();
    console.log(JSON.stringify(result, (_, v) => typeof v === 'bigint' ? String(v) : v, 2));
  } catch {
    // Invalid local or peer files may contain unexpected text. Do not echo it.
    console.error('Compute lab refused the operation. Check roster, assignment, budget, expiry and signatures.\n' + help);
    process.exitCode = 1;
  }
}
