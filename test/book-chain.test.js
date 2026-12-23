// The book NFTs on a Cosmos chain: the server's read-only check of a mint (server/book-chain.js) and the owner's
// offline mint plan (scripts/book-mint.mjs). The contract itself is tested in Rust (contracts/book-nft, cargo test).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createMintCheck, createMintCheckFromEnv, parseBookContract } from '../server/book-chain.js';
import { chainAddress, mintMsg, mintOrder, unsignedTx } from '../scripts/book-mint.mjs';
import { encode, convertBits } from '../public/bech32.js';

const address = (prefix, n) => encode(prefix, /** @type {number[]} */ (convertBits(Array(n).fill(7), 8, 5, true)));
const CONTRACT = address('neutron', 32), FOUNDER = address('neutron', 20), PLAYER = address('cosmos', 20);
const tok = (n) => n.toString(16).padStart(32, '0');

test('BOOK_NFT_CONTRACT is cw721:<chain-id>:<address>', () => {
  assert.deepEqual(parseBookContract(`cw721:pion-1:${CONTRACT}`), { chainId: 'pion-1', address: CONTRACT });
  for (const bad of ['', 'pion-1', `cw721:${CONTRACT}`, `erc721:pion-1:${CONTRACT}`, `cw721:pion 1:${CONTRACT}`, `cw721:pion-1:${CONTRACT.toUpperCase()}`]) assert.equal(parseBookContract(bad), null, bad);
});

test('the mint check asks the chain: the transaction succeeded and the contract has the token', async () => {
  /** @type {Record<string, { height: number, code: number, log: string } | null>} */
  const txs = { OK: { height: 9, code: 0, log: '' }, FAILED: { height: 9, code: 5, log: 'out of gas' } };
  const client = {
    tx: async (/** @type {string} */ h) => { if (h === 'DOWN') throw new Error('timeout'); return txs[h] ?? null; },
    smart: async (/** @type {string} */ c, /** @type {any} */ q) => { if (c !== CONTRACT || q.owner_of.token_id !== tok(1)) throw new Error('not found'); return { owner: FOUNDER, approvals: [] }; },
  };
  const check = createMintCheck({ client, contract: CONTRACT });
  assert.equal(await check(tok(1), 'OK'), null);
  assert.match(String(await check(tok(1), 'NOPE')), /does not know/);
  assert.match(String(await check(tok(1), 'FAILED')), /failed on the chain \(code 5\)/);
  assert.match(String(await check(tok(1), 'DOWN')), /could not be asked/);
  assert.match(String(await check(tok(2), 'OK')), /does not have this NFT/);
});

test('the mint check from the environment: off without a contract, and refuses a half-set one', () => {
  assert.equal(createMintCheckFromEnv({}), null);
  assert.throws(() => createMintCheckFromEnv({ BOOK_NFT_CONTRACT: 'later' }), /cw721:<chain-id>/);
  assert.throws(() => createMintCheckFromEnv({ BOOK_NFT_CONTRACT: `cw721:pion-1:${CONTRACT}` }), /BOOK_NFT_REST_URL/);
  assert.throws(() => createMintCheckFromEnv({ BOOK_NFT_CONTRACT: `cw721:pion-1:${CONTRACT}`, BOOK_NFT_REST_URL: 'http://plain' }), /https/);
  assert.equal(typeof createMintCheckFromEnv({ BOOK_NFT_CONTRACT: `cw721:pion-1:${CONTRACT}`, CHAIN_ID: 'pion-1', CHAIN_REST_URL: 'https://rest.example' }), 'function');
});

test('the mint plan: originals before branches, a branch waits for its parent, bad rows never reach a transaction', () => {
  const eth = `0x${'ab'.repeat(20)}`;
  const m = (/** @type {number} */ n, /** @type {Record<string, unknown>} */ o = {}) => ({ token: tok(n), book: 'gaia', edition: '1', parent: null, address: eth, kind: 'eth', status: 'waiting', ...o });
  const { order, waiting } = mintOrder([
    m(3, { parent: tok(2) }), m(2, { parent: tok(1) }), m(1), // a line, listed backwards
    m(4, { parent: tok(9) }), // its parent is on neither list
    m(5, { parent: tok(6) }), m(6, { status: 'minted' }), // its parent is already on the chain
    m(7, { book: 'no-such-book' }), m(8, { address: 'mallory' }), m(9, { token: 'XYZ' }),
  ]);
  assert.deepEqual(order.map((x) => x.token), [tok(1), tok(5), tok(2), tok(3)]);
  assert.deepEqual(waiting.map((w) => w.token).sort(), [tok(4), tok(7), tok(8), 'XYZ'].sort());
});

test('a mint message: MetaMask wallets wait in the contract, Cosmos wallets get the chain\'s own prefix', () => {
  const eth = `0x${'cd'.repeat(20)}`;
  const forEth = mintMsg({ token: tok(1), book: 'pip-omega', edition: '1', parent: null, address: eth, kind: 'eth', status: 'waiting', metadataSha256: 'ab'.repeat(32) }, { site: 'https://gameoflife.digital', prefix: 'neutron' });
  assert.deepEqual(forEth.mint, { token_id: tok(1), owner: null, eth_owner: eth, token_uri: `https://gameoflife.digital/api/books/nft/${tok(1)}/metadata#sha256=${'ab'.repeat(32)}`,
    book: 'pip-omega', edition: '1', parent: null, content_sha256: 'c92855ec0ea8b934b947b7c8d3191973734b6ca8e320cefcebd7c4488279c511' });
  // Escrow's address lookup hash cannot conceal the transaction payload.
  const tx = unsignedTx({ minter: FOUNDER, contract: CONTRACT, msgs: [forEth], gas: 350000, fee: '8750', denom: 'untrn' });
  const published = JSON.parse(JSON.stringify(tx.body.messages[0].msg)).mint;
  assert.equal(published.eth_owner, eth);
  assert.equal(published.content_sha256, forEth.mint.content_sha256);
  const forCosmos = mintMsg({ token: tok(2), book: 'dao', edition: '6f3b714a39aa', parent: tok(1), address: PLAYER, kind: 'cosmos', status: 'waiting', metadataSha256: 'cd'.repeat(32) }, { site: 'https://gameoflife.digital', prefix: 'neutron' });
  assert.equal(forCosmos.mint.owner, address('neutron', 20));
  assert.equal(forCosmos.mint.eth_owner, null);
  assert.equal(forCosmos.mint.parent, tok(1));
  assert.ok(forCosmos.mint.token_uri.length <= 256 && !/[\s"<>]/.test(forCosmos.mint.token_uri), 'the contract takes this address');
  assert.throws(() => mintMsg({ token: tok(3), book: 'pip-omega', edition: '1', parent: null, address: eth, kind: 'eth', status: 'waiting' }, { site: 'https://gameoflife.digital', prefix: 'neutron' }),
    /no fingerprint/, 'a list from before the data was fixed is refused');
});

test('an unsigned transaction holds only the Founder\'s mint messages, and no signature', () => {
  const tx = unsignedTx({ minter: FOUNDER, contract: CONTRACT, msgs: [{ mint: {} }, { mint: {} }], gas: 700000, fee: '17500', denom: 'untrn' });
  assert.equal(tx.body.messages.length, 2);
  for (const msg of tx.body.messages) { assert.equal(msg['@type'], '/cosmwasm.wasm.v1.MsgExecuteContract'); assert.equal(msg.sender, FOUNDER); assert.equal(msg.contract, CONTRACT); assert.deepEqual(msg.funds, []); }
  assert.deepEqual(tx.signatures, []);
  assert.deepEqual(tx.auth_info.signer_infos, []);
  assert.deepEqual(tx.auth_info.fee, { amount: [{ denom: 'untrn', amount: '17500' }], gas_limit: '700000', payer: '', granter: '' });
  assert.deepEqual(chainAddress(CONTRACT), { prefix: 'neutron' });
  assert.equal(chainAddress(CONTRACT.toUpperCase()), null);
});

test('the mint batches stay on the owner\'s machine: they are in .gitignore', () => {
  const ignore = readFileSync(new URL('../.gitignore', import.meta.url), 'utf8').split('\n');
  for (const line of ['mint-batches/', 'contracts/target/', 'contracts/artifacts/']) assert.ok(ignore.includes(line), line);
});
