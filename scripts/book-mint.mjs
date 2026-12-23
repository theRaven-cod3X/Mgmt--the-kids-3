// Minting the book NFTs on a Cosmos chain, on the owner's own machine. The game server never mints and holds no key
// for it (ai/RULES.md: every NFT is signed only by the owner, offline): this script only writes UNSIGNED transactions
// from the back office's list, for the Founder to sign with his own key (the chain's CLI with --offline, or a hardware
// wallet) and broadcast. The contract is contracts/book-nft; docs/TESTNET.md walks through the whole road.
//
//   node scripts/book-mint.mjs instantiate --minter <founder address> [--name "Game of Life books"] [--symbol GOLBOOK]
//       prints the contract's instantiate message, to store with the chain's CLI
//
//   node scripts/book-mint.mjs plan --mints mints.json --contract <address> --chain-id <id> --minter <founder address>
//       [--site https://gameoflife.digital] [--batch 20] [--gas-per-mint 350000] [--gas-price 0.025] [--denom untrn]
//       [--out mint-batches]
//       mints.json is what GET /api/office/mints answers (the owner's back office). Writes mint-batches/mint-001.json, …:
//       one unsigned transaction per batch, originals before their branches, and prints how to sign each one.
//
// MetaMask (0x…) wallets cannot hold an NFT on a Cosmos chain, so theirs is minted into the contract with eth_owner:
// it waits there until the holder claims it with one MetaMask signature (the contract checks it). Cosmos wallets get
// theirs directly. The files hold wallet addresses: keep them on your machine (mint-batches/ is in .gitignore).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { addressBytes, convertBits, decode, withPrefix } from '../public/bech32.js';
import { BOOKS, editionContent } from '../public/config.js';

const TOKEN = /^[0-9a-f]{32}$/;
const ETH = /^0x[0-9a-f]{40}$/;

/**
 * A contract's address (32 bytes) or an account's (20), with its prefix; null otherwise.
 * @param {unknown} text @returns {{ prefix: string } | null}
 */
export function chainAddress(text) {
  const parsed = typeof text === 'string' && text === text.toLowerCase() ? decode(text) : null;
  const bytes = parsed && convertBits(parsed.words, 5, 8, false);
  return parsed && bytes && (bytes.length === 20 || bytes.length === 32) ? { prefix: parsed.hrp } : null;
}

/** @typedef {{ token: string, book: string, edition: string, parent: string | null, address: string, kind: string, status: string, metadataSha256?: string | null }} Mint */

/**
 * The mints to do now, parents first, and what has to wait. A branch is minted only after its parent: in an earlier
 * batch, or already on the chain. A branch whose parent is on neither list waits.
 * @param {Mint[]} mints every NFT the back office knows (all statuses)
 * @returns {{ order: Mint[], waiting: { token: string, why: string }[] }}
 */
export function mintOrder(mints) {
  const known = new Set(mints.filter((m) => m.status === 'minted').map((m) => m.token));
  let todo = mints.filter((m) => m.status === 'waiting');
  /** @type {Mint[]} */
  const order = [];
  /** @type {{ token: string, why: string }[]} */
  const waiting = [];
  for (const m of todo) {
    if (!TOKEN.test(m.token)) waiting.push({ token: String(m.token), why: 'its token is not 32 hex signs' });
    else if (!BOOKS.some((b) => b.key === m.book)) waiting.push({ token: m.token, why: `no book has the key ${m.book}` });
    else if (!(m.kind === 'eth' ? ETH.test(m.address) : addressBytes(m.address))) waiting.push({ token: m.token, why: 'its wallet is not an address' });
  }
  const bad = new Set(waiting.map((w) => w.token));
  todo = todo.filter((m) => !bad.has(m.token));
  for (let moved = true; moved && todo.length;) {
    moved = false;
    for (const m of [...todo]) {
      if (m.parent && !known.has(m.parent)) continue;
      order.push(m); known.add(m.token); todo.splice(todo.indexOf(m), 1); moved = true;
    }
  }
  for (const m of todo) waiting.push({ token: m.token, why: `its parent ${m.parent} is not minted yet` });
  return { order, waiting };
}

/**
 * The contract's mint message for one NFT.
 * @param {Mint} m @param {{ site: string, prefix: string }} o
 */
export function mintMsg(m, { site, prefix }) {
  const book = BOOKS.find((b) => b.key === m.book);
  const to = m.kind === 'eth' ? { owner: null, eth_owner: m.address } : { owner: withPrefix(m.address, prefix), eth_owner: null };
  if (m.kind !== 'eth' && !to.owner) throw new Error(`${m.token}: its wallet is not a Cosmos address`);
  // The fingerprint of the fixed metadata goes on the chain with the address, so anyone can check that what the
  // server answers there is still what was minted. A list without it (an older server) is refused.
  if (!/^[0-9a-f]{64}$/.test(m.metadataSha256 || '')) throw new Error(`${m.token}: the list names no fingerprint of its metadata. Take the list from the current server.`);
  return { mint: { token_id: m.token, ...to, token_uri: `${site}/api/books/nft/${m.token}/metadata#sha256=${m.metadataSha256}`, book: m.book, edition: m.edition,
    parent: m.parent || null, content_sha256: editionContent(book, m.edition)?.sha256 || null } };
}

/**
 * One unsigned transaction in the JSON the Cosmos SDK's CLI signs (`<chaind> tx sign file.json --offline …`).
 * @param {{ minter: string, contract: string, msgs: unknown[], gas: number, fee: string, denom: string, memo?: string }} o
 */
export const unsignedTx = ({ minter, contract, msgs, gas, fee, denom, memo = 'violent-night/books mint' }) => ({
  body: { messages: msgs.map((msg) => ({ '@type': '/cosmwasm.wasm.v1.MsgExecuteContract', sender: minter, contract, msg, funds: [] })),
    memo, timeout_height: '0', extension_options: [], non_critical_extension_options: [] },
  auth_info: { signer_infos: [], fee: { amount: [{ denom, amount: fee }], gas_limit: String(gas), payer: '', granter: '' } },
  signatures: [],
});

/** @param {string[]} argv */
function options(argv) {
  /** @type {Record<string, string>} */
  const o = {};
  for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a.startsWith('--')) o[a.slice(2)] = argv[i + 1]?.startsWith('--') || i + 1 >= argv.length ? 'yes' : argv[++i]; }
  return o;
}
/** @param {string} text */
const fail = (text) => { console.error(text); process.exit(2); };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command] = process.argv.slice(2);
  const o = options(process.argv.slice(3));
  if (command === 'instantiate') {
    if (!addressBytes(o.minter)) fail('--minter is the Founder\'s own address on that chain: the only key that mints.');
    console.log(JSON.stringify({ name: o.name || 'Game of Life books', symbol: o.symbol || 'GOLBOOK', minter: o.minter }));
  } else if (command === 'plan') {
    for (const need of ['mints', 'contract', 'chain-id', 'minter']) if (!o[need]) fail(`plan needs --${need}. See the top of this file.`);
    const contract = chainAddress(o.contract), minter = addressBytes(o.minter);
    if (!contract || !minter || contract.prefix !== minter.prefix) fail('--contract and --minter are addresses on the same chain.');
    const site = (o.site || 'https://gameoflife.digital').replace(/\/+$/, '');
    if (!/^https:\/\/[a-z0-9.-]+$/.test(site)) fail('--site is https://<the game\'s host>.');
    const batch = Number(o.batch || 20), perMint = Number(o['gas-per-mint'] || 350_000), price = Number(o['gas-price'] || 0.025), denom = o.denom || 'stake';
    if (!(batch >= 1 && batch <= 50 && perMint >= 100_000 && price >= 0)) fail('--batch is 1 to 50, --gas-per-mint at least 100000.');
    const list = /** @type {{ mints: Mint[] }} */ (JSON.parse(readFileSync(o.mints, 'utf8'))).mints;
    const { order, waiting } = mintOrder(list);
    const out = o.out || 'mint-batches';
    mkdirSync(out, { recursive: true, mode: 0o700 });
    let n = 0;
    for (let i = 0; i < order.length; i += batch) {
      const msgs = order.slice(i, i + batch).map((m) => mintMsg(m, { site, prefix: /** @type {{ prefix: string }} */ (contract).prefix }));
      const gas = perMint * msgs.length;
      const file = path.join(out, `mint-${String(++n).padStart(3, '0')}.json`);
      writeFileSync(file, `${JSON.stringify(unsignedTx({ minter: o.minter, contract: o.contract, msgs, gas, fee: String(Math.ceil(gas * price)), denom }), null, 2)}\n`, { mode: 0o600 });
      console.log(`${file}: ${msgs.length} NFT(s)`);
    }
    for (const w of waiting) console.log(`waits: ${w.token} (${w.why})`);
    if (n) {
      console.log(`\nSign each file with the Founder's key, in order (a branch needs its parent's batch on the chain first):`);
      console.log(`  <chaind> tx sign ${out}/mint-001.json --from founder --chain-id ${o['chain-id']} --offline --account-number <n> --sequence <s> > signed-001.json`);
      console.log('  <chaind> tx broadcast signed-001.json --node <rpc>');
      console.log('Then mark each NFT minted in the back office (POST /api/office/mints with token and tx): the server checks the chain first.');
    }
  } else {
    fail('node scripts/book-mint.mjs instantiate|plan … (see the top of this file)');
  }
}
