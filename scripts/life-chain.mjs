// Operator-only devnet. Never import this into the game or run on a live chain.
import { join } from 'node:path';
import { load, openJournal, operatorRuntime } from './validator-runtime.mjs';
import { genesis, network, MAX_PACKET, build, stakeOrder } from '../server/life-chain/protocol.js';
import { openNode } from '../server/life-chain/node.js';
import { offer, preview } from '../server/life-chain/grants.js';
import { kindOf } from '../server/compute/committee.js';
import { round } from './life-round.mjs';

const [command, ...args] = process.argv.slice(2);
const help = [
  'Proof of Game of Life · private workshop only · docs/LIFE-CHAIN.md',
  'demo [blocks] | verify-demo FILE | genesis | init | status | pending | block HEIGHT',
  'stake bond|unbond|withdraw MICRO_DUKT | mine ITEM|- [STAKE_FILES...]',
  'propose [STAKE_FILES...] | evidence FIRST_VOTE SECOND_VOTE',
  'vote PROPOSAL | seal PROPOSAL VOTES... | apply BLOCK',
  'pledge YYYY-MM BEEPS | preview YYYY-MM PLAN OFFER...',
].join('\n');

/** @param {string} s */
function integer(s) {
  if (!/^(0|[1-9]\d{0,8})$/.test(s)) throw new Error();
  return Number(s);
}
/** @param {string} file */
const packet = file => load(file, MAX_PACKET);
/** @param {string[]} files */
function orders(files) {
  const txs = /** @type {import('../server/life-chain/protocol.js').Transaction[]} */ (files.map(packet));
  return txs.sort((a, b) => a.operator < b.operator ? -1 : a.operator === b.operator ? 0 : 1);
}
/** @param {string} file */
const vote = file => /** @type {import('../server/life-chain/protocol.js').Vote} */ (packet(file));
/** @param {string} file */
const proposal = file => /** @type {import('../server/life-chain/protocol.js').Proposal} */ (packet(file));

async function run() {
  if (command === 'verify-demo' && args.length === 1) {
    const { verifyDemo } = await import('./life-demo.mjs');
    const { chain, height, tip, validators, mining, verifiedByReplay } = verifyDemo(load(args[0], 16 * 1024 * 1024));
    return { simulation: true, chain, height, tip, validators, verifiedByReplay, mining };
  }
  if (command === 'demo' && args.length <= 1) {
    const { lifeDemo } = await import('./life-demo.mjs');
    return lifeDemo(args.length ? integer(args[0]) : 24);
  }
  const op = operatorRuntime();
  const { dir, me, roster, sign } = op;
  if (command === 'genesis' && me === 'node-01' && !args.length) return genesis(roster, Date.now());
  const start = /** @type {import('../server/life-chain/protocol.js').Genesis} */ (load(join(dir, 'genesis.json')));
  const net = network(roster, start);
  const pin = process.env.PIP_LIFE_PIN;
  const checkpoint = pin ? /** @type {import('../server/life-chain/node.js').Checkpoint} */ (load(pin)) : undefined;
  if (pin && (!checkpoint || typeof checkpoint.tip !== 'string' || !Number.isSafeInteger(checkpoint.height))) throw new Error();
  if (command === 'init' && args.length) throw new Error();
  const db = openJournal(dir, 'life-chain.sqlite');
  try {
    const node = openNode(db, net, me, { init: command === 'init', checkpoint });
    const state = node.status();
    if (command === 'init' || (command === 'status' && !args.length)) return state;
    if (command === 'pending' && !args.length) return node.pending();
    if (command === 'pledge' && args.length === 2) return offer(net.set, state, args[0], me, args[1], sign);
    if (command === 'preview' && args.length >= 3 && args.length <= net.set.nodes.length + 2) {
      const offers = /** @type {ReturnType<typeof offer>[]} */ (args.slice(2).map(packet));
      return preview(net.set, state, args[0], offers, packet(args[1]));
    }
    if (command === 'block' && args.length === 1) return node.block(integer(args[0]));
    if (command === 'apply' && args.length === 1) {
      return node.commit(/** @type {import('../server/life-chain/protocol.js').Block} */ (packet(args[0])));
    }
    if (command === 'stake' && args.length === 2) {
      const [action, amount] = args;
      if (action !== 'bond' && action !== 'unbond' && action !== 'withdraw') throw new Error();
      return stakeOrder(net.set, state, { operator: me, action, amount }, sign);
    }
    if (command === 'mine' && args.length && args.length <= net.set.nodes.length + 1) {
      const item = args[0] === '-' ? null : integer(args[0]);
      if (item !== null) kindOf(item);
      return await round(node, net.set, op, item, orders(args.slice(1)));
    }
    if (command === 'propose' && args.length <= net.set.nodes.length) {
      return build(net.set, state, { stake: orders(args), work: null, fault: null }, Date.now()).proposal;
    }
    if (command === 'evidence' && args.length === 2) {
      const fault = { first: vote(args[0]), second: vote(args[1]) };
      return build(net.set, state, { stake: [], work: null, fault }, Date.now()).proposal;
    }
    if (command === 'vote' && args.length === 1) return node.vote(proposal(args[0]), sign);
    if (command === 'seal' && args.length > 1 && args.length <= net.set.nodes.length + 1) {
      const block = { proposal: proposal(args[0]), votes: args.slice(1).map(vote) };
      node.commit(block);
      return block;
    }
    throw new Error();
  } finally { db.close(); }
}

if (!command || command === '--help') console.log(help);
else {
  process.umask(0o077);
  try { console.log(JSON.stringify(await run(), (_, value) => typeof value === 'bigint' ? String(value) : value)); }
  catch {
    // Peers and signers can supply untrusted text. Never print it.
    console.error('Operation refused. Verify the pinned network, local tip, timestamps, role, signatures and vote lock.\n' + help);
    process.exitCode = 1;
  }
}
