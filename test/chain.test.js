// The link to a Cosmos chain: keys like Keplr's, transactions a chain accepts, daily anchors and DAO members in cw4-group.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { createServer } from '../server/server.js';
import { createSqliteStore } from '../server/storage/sqlite.js';
import { createChainClient, createSigner } from '../server/cosmos/client.js';
import { createChainWorker } from '../server/chain.js';
import { privateKeyFromSecret, publicKeyOf, masterKey, childKey, seedFromWords } from '../server/cosmos/keys.js';
import { addressFromPublicKey, adr036SignDoc } from '../server/dao.js';
import { withPrefix } from '../public/bech32.js';
import { startFakeChain } from './support/fake-chain.js';

const WORDS = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
const CONTRACT = 'cosmos14hj2tavq8fpesdwxxcu44rty3hh90vhujrvcmstl4zr3txmfvw9s4hmalr';

test('keys follow BIP39 and BIP32 (SLIP-0010 test vector 1), and the Cosmos path gives the address wallets show', () => {
  const hex = (b) => Buffer.from(b).toString('hex');
  const m = masterKey(Buffer.from('000102030405060708090a0b0c0d0e0f', 'hex'));
  assert.equal(hex(m.key), 'e8f32e723decf4051aefac8e2c93c9c5b214313817cdb01a1494b917c8436b35');
  const step = childKey(childKey(m, 0x80000000), 1);
  assert.equal(hex(step.key), '3c6cb8d0f6a264c91ea8b5030fadaa8e538b020f0a387421a12de9319dc93368');
  assert.equal(hex(publicKeyOf(step.key)), '03501e454bf00751f24b1b489aa925215d66af2234e3891c3b21a52bedb3cd711c');
  assert.equal(hex(seedFromWords(WORDS, 'TREZOR')), 'c55257c360c07c72029aebc1b53c05ed0362ada38ead3e3e9efa3708e53495531f09a6987599d18264c1e1c92f2cf141630c7a3c4ab7c81b2f001698e7463b04');
  assert.equal(addressFromPublicKey(publicKeyOf(privateKeyFromSecret(WORDS))), 'cosmos19rl4cm2hmr8afy4kldpxz3fka4jguq0auqdal4');
  assert.throws(() => privateKeyFromSecret('only three words'), /12 to 24 words/);
});

function wallet(prefix = 'cosmos') {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'secp256k1' });
  const { x, y } = publicKey.export({ format: 'jwk' });
  const compressed = Buffer.concat([Buffer.from([Buffer.from(y, 'base64url')[31] & 1 ? 3 : 2]), Buffer.from(x, 'base64url')]);
  const address = addressFromPublicKey(compressed, prefix);
  return { address, publicKey: compressed.toString('base64'), sign: (message) => sign('sha256', adr036SignDoc(address, message), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64') };
}

async function setup({ contract = true } = {}) {
  let clock = new Date('2026-12-12T10:00:00Z');
  const fake = await startFakeChain({ chainId: 'provider' });
  const store = createSqliteStore({ dbPath: ':memory:' });
  const client = createChainClient({ restUrl: fake.url, chainId: 'provider' });
  const signer = createSigner({ client, privateKey: privateKeyFromSecret(WORDS), denom: 'uatom', gasPrice: 0.005, pollMs: 2, polls: 5 });
  fake.chain.fund(signer.address);
  const outsider = wallet().address; // added to the DAO on the chain, by the DAO itself
  const founder = wallet().address; // the contract's admin in the founding term: his key never touches the server
  if (contract) { fake.chain.contract(CONTRACT, founder, [outsider]); fake.chain.grant(founder, signer.address, CONTRACT); }
  const worker = createChainWorker({ store, client, signer, now: () => clock, config: { chainId: 'provider', denom: 'uatom', contract: contract ? CONTRACT : null, founder, anchorDays: 3, explorerTx: 'https://explorer.example/provider/tx/{hash}' } });
  const server = createServer({ store, chain: worker, pipWriter: null, now: () => clock, prefixes: ['cosmos', 'vn'] });
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://localhost:${server.address().port}/api`;
  return { fake, store, client, signer, founder, worker, base, outsider, setClock: (iso) => { clock = new Date(iso); }, close: async () => { server.close(); await fake.close(); } };
}
const block = '11000000' + '11000000' + '0'.repeat(48);

test('each closed day is anchored once, in a memo anyone can read, and the ledger says where', async () => {
  const t = await setup({ contract: false });
  try {
    for (const guess of ['lives', 'dies']) await fetch(`${t.base}/mosaics`, { method: 'POST', body: JSON.stringify({ small: block, big: '0'.repeat(256), guess }) });
    await t.worker.tick();
    assert.equal(t.fake.chain.broadcasts, 0, 'today is not closed yet');
    t.setClock('2026-12-13T00:10:00Z');
    await t.worker.tick();
    const [hash, tx] = [...t.fake.chain.txs][0];
    const day = await (await fetch(`${t.base}/ledger/2026-12-12`)).json();
    assert.equal(tx.memo, `violent-night/ledger/v1 2026-12-12 ${day.root} 2`);
    assert.deepEqual(tx.messages[0].amount, [{ denom: 'uatom', amount: '1' }]);
    assert.equal(tx.messages[0].from, t.signer.address);
    assert.equal(tx.messages[0].to, t.signer.address);
    assert.deepEqual(day.anchor, { chainId: 'provider', txHash: hash, height: tx.height, url: `https://explorer.example/provider/tx/${hash}` });
    await t.worker.tick();
    assert.equal(t.fake.chain.txs.size, 1, 'a day is anchored once');
    const status = await (await fetch(`${t.base}/chain`)).json();
    assert.deepEqual([status.milestone, status.enabled, status.chainId, status.operator, status.lastAnchor.day], ['alpha', true, 'provider', t.signer.address, '2026-12-12']);
  } finally { await t.close(); }
});

test('DAO members are written to the cw4-group contract; leavers are removed; members the DAO added itself stay', async () => {
  const t = await setup();
  const join = async (w) => {
    const c = await (await fetch(`${t.base}/dao/challenge?address=${w.address}&action=join`)).json();
    return fetch(`${t.base}/dao/profiles/${w.address}`, { method: 'PUT', body: JSON.stringify({ nonce: c.nonce, publicKey: w.publicKey, signature: w.sign(c.message) }) });
  };
  const leave = async (w) => {
    const c = await (await fetch(`${t.base}/dao/challenge?address=${w.address}&action=leave`)).json();
    return fetch(`${t.base}/dao/profiles/${w.address}`, { method: 'DELETE', body: JSON.stringify({ nonce: c.nonce, publicKey: w.publicKey, signature: w.sign(c.message) }) });
  };
  try {
    const ada = wallet(), bo = wallet('vn'); // Bo joins with an address from another chain with the same key scheme
    assert.equal((await join(ada)).status, 201);
    const joined = await join(bo);
    assert.equal(joined.status, 201);
    assert.equal((await joined.json()).address, withPrefix(bo.address, 'cosmos'), 'kept as the same account in its cosmos1… form');
    await t.worker.tick();
    const members = () => [...t.fake.chain.contracts.get(CONTRACT).members.keys()].sort();
    assert.deepEqual(members(), [ada.address, withPrefix(bo.address, 'cosmos'), t.outsider].sort());
    // written on the Founder's behalf, through his grant; the server never signed as the admin
    const [, written] = [...t.fake.chain.txs].at(-1);
    assert.equal(written.messages[0].typeUrl, '/cosmos.authz.v1beta1.MsgExec');
    assert.equal(written.messages[0].grantee, t.signer.address);
    assert.equal(written.messages[0].msgs[0].sender, t.founder);

    assert.equal((await leave(ada)).status, 204);
    assert.deepEqual((await t.store.listLeavers()).map((l) => l.address), [ada.address], 'held only until the chain is told');
    await t.worker.tick();
    assert.deepEqual(members(), [withPrefix(bo.address, 'cosmos'), t.outsider].sort());
    assert.deepEqual(await t.store.listLeavers(), [], 'then forgotten');
    const before = t.fake.chain.broadcasts;
    await t.worker.tick();
    assert.equal(t.fake.chain.broadcasts, before, 'nothing to change, nothing sent');

    // Ready for a relaunch: the members as a cw4-group InstantiateMsg on another chain.
    const exported = await (await fetch(`${t.base}/dao/export?format=cw4&prefix=vn&admin=${t.signer.address}`)).json();
    assert.deepEqual(exported, { admin: t.signer.address, members: [{ addr: bo.address, weight: 1 }] });

    // When the DAO takes the admin role over, the game stops writing and says why.
    t.fake.chain.contracts.get(CONTRACT).admin = t.outsider;
    await join(wallet());
    await t.worker.tick();
    assert.equal(t.fake.chain.broadcasts, before);
    assert.match((await (await fetch(`${t.base}/chain`)).json()).error, /not the admin/);
  } finally { await t.close(); }
});

test('the admin key stays off the server: a server that is the admin refuses, and a taken-back grant stops it', async () => {
  const t = await setup();
  const join = async (w) => {
    const c = await (await fetch(`${t.base}/dao/challenge?address=${w.address}&action=join`)).json();
    return fetch(`${t.base}/dao/profiles/${w.address}`, { method: 'PUT', body: JSON.stringify({ nonce: c.nonce, publicKey: w.publicKey, signature: w.sign(c.message) }) });
  };
  try {
    // the Founder takes his permission back: the chain refuses, the server says so and changes nothing
    t.fake.chain.revoke(t.founder, t.signer.address, CONTRACT);
    await join(wallet());
    await t.worker.tick();
    assert.equal(t.fake.chain.contracts.get(CONTRACT).members.size, 1);
    assert.match((await (await fetch(`${t.base}/chain`)).json()).error, /no permission/);
    // a grant for something else is not enough, and the server does not even try (audit D6)
    t.fake.chain.grant(t.founder, t.signer.address, CONTRACT, ['update_admin']);
    let before = t.fake.chain.broadcasts;
    await t.worker.tick();
    assert.equal(t.fake.chain.contracts.get(CONTRACT).members.size, 1);
    assert.equal(t.fake.chain.broadcasts, before);
    assert.match((await (await fetch(`${t.base}/chain`)).json()).error, /allows more than update_members/);
    // the right grant next to a wide one is refused too: a stolen key could use the wide one
    t.fake.chain.grant(t.founder, t.signer.address, CONTRACT);
    t.fake.chain.grantGeneric(t.founder, t.signer.address);
    await t.worker.tick();
    assert.equal(t.fake.chain.contracts.get(CONTRACT).members.size, 1);
    assert.match((await (await fetch(`${t.base}/chain`)).json()).error, /GenericAuthorization/);
    t.fake.chain.generic.clear();
    // the server's own key as the admin goes against the Charter: it does not write, and says why
    t.fake.chain.contracts.get(CONTRACT).admin = t.signer.address;
    before = t.fake.chain.broadcasts;
    await t.worker.tick();
    assert.equal(t.fake.chain.broadcasts, before);
    assert.match((await (await fetch(`${t.base}/chain`)).json()).error, /Founder's own key/);
    // the right grant again, with the Founder as admin: written
    t.fake.chain.contracts.get(CONTRACT).admin = t.founder;
    t.fake.chain.grant(t.founder, t.signer.address, CONTRACT);
    await t.worker.tick();
    assert.equal(t.fake.chain.contracts.get(CONTRACT).members.size, 2);
    // a member with a weight other than 1 (written around the game): the server stops and says so (audit D1)
    t.fake.chain.contracts.get(CONTRACT).members.set(wallet().address, 1000);
    await join(wallet());
    before = t.fake.chain.broadcasts;
    await t.worker.tick();
    assert.equal(t.fake.chain.broadcasts, before);
    assert.match((await (await fetch(`${t.base}/chain`)).json()).error, /weight other than 1/);
  } finally { await t.close(); }
});

test('a chain refusal is reported, not hidden', async () => {
  const t = await setup({ contract: false });
  try {
    await fetch(`${t.base}/mosaics`, { method: 'POST', body: JSON.stringify({ small: block, big: '0'.repeat(256), guess: 'lives' }) });
    t.fake.chain.accounts.clear(); // the operator has no tokens
    t.setClock('2026-12-13T00:10:00Z');
    await t.worker.tick();
    assert.match(t.worker.status().error, /has no tokens yet/);
    assert.equal(await t.store.getAnchor('2026-12-12'), null);
  } finally { await t.close(); }
});

const play = (t) => fetch(`${t.base}/mosaics`, { method: 'POST', body: JSON.stringify({ small: block, big: '0'.repeat(256), guess: 'lives' }) });
const ledgerOf = async (t, day) => (await fetch(`${t.base}/ledger/${day}`)).json();

test('a record no block has shown yet stays waiting, is not called written, and is confirmed when its block comes', async () => {
  const t = await setup({ contract: false });
  try {
    await play(t);
    t.setClock('2026-12-13T00:10:00Z');
    t.fake.chain.mode = 'hold'; // the node takes the transaction, and no block shows it yet
    await t.worker.tick();
    const waiting = await t.store.getAnchor('2026-12-12');
    assert.equal(waiting.height, null, 'kept as waiting');
    assert.equal((await ledgerOf(t, '2026-12-12')).anchor, null, 'the ledger page does not say the day is written');
    let status = t.worker.status();
    assert.deepEqual([status.lastAnchor, status.waitingAnchors, status.error], [null, 1, null]);
    await t.worker.tick();
    assert.equal(t.fake.chain.broadcasts, 1, 'while it waits it is looked up, not sent again');
    t.fake.chain.release();
    await t.worker.tick();
    const height = t.fake.chain.txs.get(waiting.txHash).height;
    assert.deepEqual(await t.store.getAnchor('2026-12-12'), { ...waiting, height });
    assert.deepEqual((await ledgerOf(t, '2026-12-12')).anchor, { chainId: 'provider', txHash: waiting.txHash, height, url: `https://explorer.example/provider/tx/${waiting.txHash}` });
    status = t.worker.status();
    assert.deepEqual([status.lastAnchor.day, status.waitingAnchors, t.fake.chain.broadcasts], ['2026-12-12', 0, 1]);
  } finally { await t.close(); }
});

test('a record that failed in its block, or that no block ever showed, is sent again', async () => {
  const t = await setup({ contract: false });
  try {
    await play(t);
    t.setClock('2026-12-13T00:10:00Z');
    t.fake.chain.mode = 'hold';
    await t.worker.tick();
    const first = await t.store.getAnchor('2026-12-12');
    t.fake.chain.release(11); // in a block, and failed there
    t.fake.chain.mode = 'include';
    await t.worker.tick();
    const second = await t.store.getAnchor('2026-12-12');
    assert.notEqual(second.txHash, first.txHash);
    assert.equal(second.height, t.fake.chain.txs.get(second.txHash).height);
    assert.equal(t.fake.chain.broadcasts, 2);

    await play(t); // a game on the 13th
    t.setClock('2026-12-14T00:10:00Z');
    t.fake.chain.mode = 'lose'; // accepted, then forgotten by the node
    await t.worker.tick();
    const lost = await t.store.getAnchor('2026-12-13');
    assert.equal(lost.height, null);
    t.fake.chain.mode = 'include';
    t.setClock('2026-12-14T00:40:00Z');
    await t.worker.tick();
    assert.equal(t.fake.chain.broadcasts, 3, 'not sent twice within the hour');
    t.setClock('2026-12-14T01:10:01Z');
    await t.worker.tick();
    const again = await t.store.getAnchor('2026-12-13');
    assert.notEqual(again.txHash, lost.txHash);
    assert.ok(again.height > 0);
    assert.equal(t.fake.chain.broadcasts, 4);
  } finally { await t.close(); }
});

test('after ten days away every missed day is written, oldest first, a few each round, also after a restart', async () => {
  const t = await setup({ contract: false });
  try {
    await play(t); // 12 December
    t.setClock('2026-12-13T00:10:00Z');
    await t.worker.tick();
    assert.equal((await t.store.listAnchors()).length, 1);
    for (let d = 13; d <= 22; d++) { t.setClock(`2026-12-${d}T12:00:00Z`); assert.equal((await play(t)).status, 201); } // ten days, and no round runs
    t.setClock('2026-12-23T00:10:00Z');
    // a fresh worker, as after a restart: it knows nothing but what the store holds
    const config = { chainId: 'provider', denom: 'uatom', anchorDays: 3, anchorsPerRound: 4 };
    const worker = createChainWorker({ store: t.store, client: t.client, signer: t.signer, now: () => new Date('2026-12-23T00:10:00Z'), config });
    await worker.tick();
    assert.deepEqual((await t.store.listAnchors()).map((a) => a.day).reverse(), ['2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16'], 'four a round, oldest first');
    assert.equal(worker.status().waitingAnchors, 1);
    await worker.tick(); await worker.tick();
    const all = await t.store.listAnchors();
    assert.deepEqual(all.map((a) => a.day).reverse(), Array.from({ length: 11 }, (_, i) => `2026-12-${12 + i}`));
    assert.ok(all.every((a) => a.height > 0));
    assert.equal(worker.status().waitingAnchors, 0);
    await worker.tick();
    assert.equal(t.fake.chain.broadcasts, 11, 'and each day once');
  } finally { await t.close(); }
});

test('the member list is still kept when a record cannot be written', async () => {
  const t = await setup();
  try {
    await play(t);
    t.setClock('2026-12-13T00:10:00Z');
    const store = Object.create(t.store);
    store.saveAnchor = async () => { throw new Error('the disk is full at http://10.0.0.7:8080'); };
    const worker = createChainWorker({ store, client: t.client, signer: t.signer, now: () => new Date('2026-12-13T00:10:00Z'),
      config: { chainId: 'provider', denom: 'uatom', contract: CONTRACT, founder: t.founder } });
    await worker.tick();
    const status = worker.status();
    assert.equal(status.error, 'the disk is full at [address]');
    assert.equal(status.lastSync, '2026-12-13T00:10:00.000Z', 'members were read and written all the same');
    assert.equal(status.members, 1);
  } finally { await t.close(); }
});
