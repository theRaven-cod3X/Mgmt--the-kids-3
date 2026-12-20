// The DAO side: wallet addresses, signed join and leave, game fingerprints and the daily ledger.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { createServer } from '../server/server.js';
import { openStore } from '../server/storage/index.js';
import { addressFromPublicKey, adr036SignDoc, anchorMemo, dayLedger, gameProof, merklePath, merkleRoot, verifyMerklePath, verifyWalletSignature } from '../server/dao.js';
import { decode, encode, isCosmosAddress } from '../public/bech32.js';
import { memoryFirestore, startFakeFirestore } from './support/fake-firestore.js';
import { createFirestoreStore } from '../server/storage/firestore.js';
import { pipOptions, pipPost, pipSignIn } from './support/pip-session.js';
import { membershipRequest } from '../public/membership.js';

// A wallet made here, signing the way Keplr and Leap do for signArbitrary.
function wallet() {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'secp256k1' });
  const { x, y } = publicKey.export({ format: 'jwk' });
  const compressed = Buffer.concat([Buffer.from([Buffer.from(y, 'base64url')[31] & 1 ? 3 : 2]), Buffer.from(x, 'base64url')]);
  const address = addressFromPublicKey(compressed);
  return { address, publicKey: compressed.toString('base64'), sign: (message) => sign('sha256', adr036SignDoc(address, message), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64') };
}

test('bech32 follows BIP-173, and addresses match the CosmJS reference', () => {
  for (const valid of ['A12UEL5L', 'a12uel5l', 'abcdef1qpzry9x8gf2tvdw0s3jn54khce6mua7lmqqqxw', '11' + 'q'.repeat(82) + 'c8247j', 'split1checkupstagehandshakeupstreamerranterredcaperred2y9e3w', '?1ezyfcl']) {
    const parsed = decode(valid);
    assert.ok(parsed, valid);
    assert.equal(encode(parsed.hrp, parsed.words), valid.toLowerCase());
  }
  for (const invalid of ['\x201nwldj5', 'pzry9x0s0muk', '1pzry9x0s0muk', 'x1b4n0q5v', 'li1dgmt3', 'A1G7SGD8', '10a06t8', '1qzzfhee', 'A12uEL5L']) assert.equal(decode(invalid), null, JSON.stringify(invalid));
  assert.equal(addressFromPublicKey(Buffer.from('AtQaCqFnshaZQp6rIkvAPyzThvCvXSDO+9AzbxVErqJP', 'base64')), 'cosmos1h806c7khnvmjlywdrkdgk2vrayy2mmvf9rxk2r');
  assert.equal(isCosmosAddress('cosmos1h806c7khnvmjlywdrkdgk2vrayy2mmvf9rxk2r'), true);
  assert.equal(isCosmosAddress('cosmos1h806c7khnvmjlywdrkdgk2vrayy2mmvf9rxk2q'), false, 'one wrong character breaks the checksum');
  assert.equal(isCosmosAddress('cosmos1' + 'a'.repeat(38)), false);
  assert.equal(isCosmosAddress('osmo1h806c7khnvmjlywdrkdgk2vrayy2mmvf9rxk2r'), false);
});

test('a wallet signature is checked against the address and the exact message', () => {
  const w = wallet(), other = wallet();
  assert.equal(verifyWalletSignature({ address: w.address, message: 'hi', publicKey: w.publicKey, signature: w.sign('hi') }), true);
  assert.equal(verifyWalletSignature({ address: w.address, message: 'hi!', publicKey: w.publicKey, signature: w.sign('hi') }), false);
  assert.equal(verifyWalletSignature({ address: other.address, message: 'hi', publicKey: w.publicKey, signature: w.sign('hi') }), false);
  assert.equal(verifyWalletSignature({ address: w.address, message: 'hi', publicKey: other.publicKey, signature: other.sign('hi') }), false);
  assert.equal(verifyWalletSignature({ address: w.address, message: 'hi', publicKey: 'nonsense', signature: 'nonsense' }), false);
});

test('every game in a day can be proven against the day’s root, for any number of games', () => {
  for (let n = 1; n <= 9; n++) {
    const proofs = Array.from({ length: n }, (_, i) => (i + 1).toString(16).padStart(64, '0'));
    const root = merkleRoot(proofs);
    proofs.forEach((p, i) => assert.ok(verifyMerklePath(p, merklePath(proofs, i), root), `${n} games, game ${i}`));
    if (n > 1) assert.equal(verifyMerklePath(proofs[0], merklePath(proofs, 1), root), false);
  }
  assert.equal(merkleRoot([]), null);
});

test('classic and continued fingerprints preserve the published odd-leaf tree and anchor memo', () => {
  const first = { id: 'L-ABC234', small: '11000000'.repeat(2) + '0'.repeat(48), big: '0'.repeat(256),
    guess: 'lives', alive: true, generations: 1, createdAt: '2026-12-14T01:02:03.456Z' };
  const child = { ...first, id: 'L-ABC235', parentId: first.id, level: 1, small: '1100000000000000'.repeat(2) + '0'.repeat(224),
    big: '0'.repeat(1024), guess: 'dies', createdAt: '2026-12-14T01:05:03.456Z' };
  const last = { ...first, id: 'L-ABC236', guess: 'dies' };
  const { entries, root } = dayLedger([child, last, first].map(g => ({ id: g.id, proof: gameProof(g) })));
  const hashes = entries.map(e => e.proof);
  assert.deepEqual(hashes, [
    '60039f4ab80794e50bec4897199b9fde3423f196430896dab044ce1921aafc1d',
    '28cd84fa608bf9a4200f480ea13b4d96096dbbbd5aa4f81d361ba9f1d3a52f21',
    '7568737efa7018bdf9fbd1bf99f68c0aa2427112300e2eb43147b9cce7e76d70',
  ]);
  assert.equal(root, '0a5ec4a1d2a8f601fc985cf36503a6787f01972d4fd7f1f2017be3f14c5126b9');
  assert.deepEqual(merklePath(hashes, 2), [{ side: 'left', hash: '8f6595290aa4b9a49bf0b6835b91631c2e66c9499978705ae3c61cbb40cdf453' }]);
  assert.equal(anchorMemo('2026-12-14', root, 3), `violent-night/ledger/v1 2026-12-14 ${root} 3`);
});

test('only canonical 32-byte hashes, valid sibling positions and well-formed paths verify', () => {
  const leaf = 'ab'.repeat(32), hashes = [leaf, 'cd'.repeat(32)];
  const root = merkleRoot(hashes), path = merklePath(hashes, 0), [step] = path;
  assert.equal(verifyMerklePath(leaf, path, root), true);
  for (const bad of [null, 5, [leaf], '', leaf.toUpperCase(), leaf + '1', leaf + '!', leaf.slice(1)]) {
    assert.equal(verifyMerklePath(bad, path, root), false);
    assert.throws(() => merkleRoot([bad]), TypeError);
    assert.throws(() => merklePath([leaf, bad], 0), TypeError);
  }
  for (const bad of [null, [root], root.toUpperCase(), root + '1']) {
    assert.equal(verifyMerklePath(leaf, path, bad), false);
  }
  for (const bad of [null, {}, [null], new Array(1), [{ ...step, side: 'up' }], [{ hash: step.hash }],
    [{ ...step, hash: step.hash + 'a' }], [{ ...step, hash: [step.hash] }], [{ ...step, other: 1 }]]) {
    assert.equal(verifyMerklePath(leaf, bad, root), false);
  }
});

test('invalid indices and ambiguous daily records never produce a receipt', () => {
  const entry = { id: 'L-ABC234', proof: 'ab'.repeat(32) };
  for (const index of [-1, 0.5, 1, NaN, '0']) assert.throws(() => merklePath([entry.proof], index), RangeError);
  assert.throws(() => merklePath([], 0), RangeError);
  assert.throws(() => dayLedger([entry, { ...entry, proof: 'cd'.repeat(32) }]), TypeError);
  assert.throws(() => dayLedger([{ ...entry, id: null }]), TypeError);
  assert.throws(() => dayLedger([{ ...entry, proof: 'ff' }]), TypeError);
  assert.throws(() => merkleRoot(new Array(1)), TypeError);
});

async function serve(options = {}) {
  const server = createServer({ dbPath: ':memory:', pipWriter: null, ...options });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  return { base, close: () => server.close() };
}
const block = '11000000' + '11000000' + '0'.repeat(48);

test('the ledger: each game’s fingerprint can be recomputed from the gallery and proven against its day', async () => {
  const { base, close } = await serve();
  try {
    const games = [];
    for (const guess of ['lives', 'dies', 'lives']) games.push(await (await fetch(base + '/mosaics', { method: 'POST', body: JSON.stringify({ small: block, big: '0'.repeat(256), guess }) })).json());
    const day = games[0].createdAt;
    assert.match(day, /^\d{4}-\d\d-\d\d$/);
    const ledger = await (await fetch(`${base}/ledger/${day}`)).json();
    assert.deepEqual([ledger.day, ledger.games, ledger.closed, ledger.algorithm], [day, 3, false, 'violent-night/merkle/v1']);
    for (const g of games) {
      const shown = await (await fetch(`${base}/mosaics/${g.id}`)).json();
      assert.equal(shown.createdAt, day);
      assert.equal(shown.legacyProof, undefined);
      assert.equal(gameProof(shown), g.proof, 'anyone can recompute the fingerprint from what the gallery shows');
      const proof = await (await fetch(`${base}/ledger/proof/${g.id}`)).json();
      assert.equal(proof.root, ledger.root);
      assert.ok(verifyMerklePath(proof.proof, proof.path, proof.root));
    }
    // Erasing a game does not change its day: the fingerprint stays, the game itself is gone.
    assert.equal((await fetch(`${base}/mosaics/${games[1].id}`, { method: 'DELETE', headers: { 'x-delete-token': games[1].deleteToken } })).status, 204);
    assert.equal((await (await fetch(`${base}/ledger/${day}`)).json()).root, ledger.root);
    assert.equal((await fetch(`${base}/mosaics/${games[1].id}`)).status, 404);
    assert.deepEqual(await (await fetch(`${base}/ledger/2001-01-01`)).json(), { day: '2001-01-01', games: 0, root: null, closed: true, algorithm: 'violent-night/merkle/v1', anchor: null });
    assert.equal((await fetch(`${base}/ledger/not-a-day`)).status, 404);
    assert.equal((await fetch(`${base}/ledger/proof/L-NOPE22`)).status, 404);
  } finally { close(); }
});

test('joining and leaving the DAO takes a fresh wallet signature, and only public facts are kept', async () => {
  let clock = new Date('2026-12-13T10:00:00Z');
  const { base, close } = await serve({ now: () => clock });
  // A name goes into the DAO only with the approval the nickname check gives it.
  const approve = async (name) => (await fetch(`${base}/nickname/check`, { method: 'POST', body: JSON.stringify({ name }) })).json();
  const challenge = async (address, action, name = '') => {
    const ok = name ? await approve(name) : null;
    return (await fetch(`${base}/dao/challenge?address=${address}&action=${action}${ok ? `&name=${encodeURIComponent(ok.name)}&nameToken=${ok.token}` : ''}`)).json();
  };
  const put = (address, body) => fetch(`${base}/dao/profiles/${address}`, { method: 'PUT', body: JSON.stringify(body) });
  try {
    const ada = wallet(), eve = wallet();
    const c = await challenge(ada.address, 'join', 'Ada‮');
    assert.match(c.message, /^PIP the Bot LLM DAO\nI want to join the PIP the Bot LLM DAO with this wallet\.\nAddress: cosmos1/);
    assert.ok(c.message.includes(`Nonce: ${c.nonce}`) && c.message.includes('Name: Ada\n'), 'the direction-changing character is removed from the name');
    assert.ok(c.message.endsWith('Signing this costs nothing and moves no funds.'));

    // Somebody else's signature, or a signature for other words, is refused, and the challenge is used up.
    assert.equal((await put(ada.address, { nonce: c.nonce, publicKey: eve.publicKey, signature: eve.sign(c.message) })).status, 403);
    assert.equal((await put(ada.address, { nonce: c.nonce, publicKey: ada.publicKey, signature: ada.sign(c.message) })).status, 403, 'a challenge works once');

    const fresh = await challenge(ada.address, 'join', 'Ada');
    const joined = await put(ada.address, { nonce: fresh.nonce, publicKey: ada.publicKey, signature: ada.sign(fresh.message) });
    assert.equal(joined.status, 201);
    const profile = await joined.json();
    assert.deepEqual(Object.keys(profile).sort(), ['address', 'handle', 'joinedAt', 'name']);
    assert.deepEqual([profile.address, profile.name, profile.joinedAt], [ada.address, 'Ada', '2026-12-13']);
    assert.match(profile.handle, /^[A-Z][a-z]+ [A-Z][a-z]+ \d\d$/);
    assert.deepEqual(await (await fetch(`${base}/dao/profiles/${ada.address}`)).json(), profile);

    // A challenge made for one address cannot be used for another, and an old one runs out.
    const forEve = await challenge(eve.address, 'join');
    assert.equal((await put(ada.address, { nonce: forEve.nonce, publicKey: ada.publicKey, signature: ada.sign(forEve.message) })).status, 403);
    const late = await challenge(eve.address, 'join');
    clock = new Date(clock.getTime() + 6 * 60_000);
    assert.equal((await put(eve.address, { nonce: late.nonce, publicKey: eve.publicKey, signature: eve.sign(late.message) })).status, 403);

    // Joining again keeps the first date.
    const again = await challenge(ada.address, 'join');
    const rejoined = await put(ada.address, { nonce: again.nonce, publicKey: ada.publicKey, signature: ada.sign(again.message) });
    assert.equal(rejoined.status, 200);
    assert.equal((await rejoined.json()).joinedAt, '2026-12-13');

    const exported = await (await fetch(`${base}/dao/export`)).json();
    assert.equal(exported.format, 'violent-night-dao/v1');
    assert.equal(exported.exportedAt, '2026-12-13');
    assert.deepEqual(exported.profiles.map((p) => [p.address, p.publicKey, p.joinedAt]), [[ada.address, ada.publicKey, '2026-12-13']]);

    // Leaving needs its own signature, for the leave words.
    const leave = await challenge(ada.address, 'leave');
    assert.ok(leave.message.includes('I want to leave the PIP the Bot LLM DAO and erase my profile.'));
    const del = (body) => fetch(`${base}/dao/profiles/${ada.address}`, { method: 'DELETE', body: JSON.stringify(body) });
    const join2 = await challenge(ada.address, 'join');
    assert.equal((await del({ nonce: join2.nonce, publicKey: ada.publicKey, signature: ada.sign(join2.message) })).status, 403, 'a join signature cannot erase');
    assert.equal((await del({ nonce: leave.nonce, publicKey: ada.publicKey, signature: ada.sign(leave.message) })).status, 204);
    assert.equal((await fetch(`${base}/dao/profiles/${ada.address}`)).status, 404);
    assert.deepEqual((await (await fetch(`${base}/dao/export`)).json()).profiles, []);

    assert.equal((await fetch(`${base}/dao/challenge?address=cosmos1nope&action=join`)).status, 400);
    assert.equal((await fetch(`${base}/dao/challenge?address=${ada.address}&action=steal`)).status, 400);
    assert.equal((await fetch(`${base}/dao/profiles/not-an-address`)).status, 400);
  } finally { close(); }
});

test('the storage is chosen by the environment, and Firestore needs its key file', async () => {
  await assert.rejects(openStore({ STORAGE: 'mongo' }, { dbPath: ':memory:' }), /Unknown STORAGE/);
  await assert.rejects(openStore({ STORAGE: 'firestore', FIREBASE_PROJECT_ID: 'demo' }, { dbPath: ':memory:' }), /FIREBASE_CREDENTIALS_FILE/);
  const sqlite = await openStore({}, { dbPath: ':memory:' });
  assert.equal(sqlite.kind, 'sqlite');
  await sqlite.close();
  // Against the local Firebase emulator no key is needed.
  const fake = await startFakeFirestore(memoryFirestore(), { projectId: 'demo' });
  try {
    const store = await openStore({ STORAGE: 'firestore', FIREBASE_PROJECT_ID: 'demo', FIRESTORE_EMULATOR_HOST: fake.url.replace('http://', '') }, { dbPath: ':memory:' });
    assert.equal(store.kind, 'firestore');
    assert.deepEqual(await store.leaderboard(5), []);
  } finally { await fake.close(); }
});

for (const backend of ['SQLite', 'Firestore']) {
  test(backend + ' reviews a DAO membership, links one adult account and removes its links on leave', async t => {
    const { accountSecret, google } = pipOptions();
    const store = backend === 'SQLite' ? undefined : createFirestoreStore({ client: memoryFirestore() });
    const { base, close } = await serve({ store, accountSecret, google, requireAccount: true, officeDomain: 'gameoflife.digital' });
    t.after(close);
    const holder = wallet(), address = holder.address;
    const session = await pipSignIn(base);
    const post = (body, path = '/dao/challenge') => pipPost(base, path, body, session);
    const input = { address, action: 'join' };
    assert.equal((await pipPost(base, '/dao/challenge', input)).status, 401);
    assert.equal((await post({ ...input, age: 15 })).status, 403);
    assert.equal((await post({ ...input, extra: true })).status, 400);
    assert.equal((await post(input, '/dao/challenge?name=Alice')).status, 400);
    const approval = await (await post({ name: 'Luna' }, '/nickname/check')).json();
    assert.equal(approval.ok, true);
    assert.equal((await post({ ...input, name: approval.name })).status, 400);
    assert.equal((await post({ ...input, action: 'leave', name: approval.name, nameToken: approval.token })).status, 400);
    const paths = [], network = globalThis.fetch;
    t.mock.method(globalThis, 'fetch', (url, init) => {
      assert.ok(url.startsWith('/api/dao/'));
      assert.ok(!url.includes('?'));
      assert.equal(init.redirect, 'error');
      assert.equal(init.credentials, 'omit');
      assert.equal(init.referrerPolicy, 'no-referrer');
      assert.equal(init.cache, 'no-store');
      paths.push([init.method, Object.keys(JSON.parse(init.body)).sort()]);
      return network(new URL(url, base), init);
    });
    const signHere = async (provider, account, message) => {
      assert.equal(provider, 'fixture');
      assert.equal(account, address);
      return { publicKey: holder.publicKey, signature: holder.sign(message) };
    };
    const decide = change => membershipRequest({ ...input, name: '', nameToken: '', session, provider: 'fixture', ...change },
      () => true, undefined, signHere);
    const profile = async () => (await (await network(base + '/account/profile',
      { headers: { authorization: 'Bearer ' + session } })).json()).crypto;
    const joined = await decide({ name: approval.name, nameToken: approval.token });
    assert.equal(joined.state, 'confirmed');
    assert.equal(joined.profile.name, 'Luna');
    assert.equal((await profile()).linked, true);
    const generated = await decide({});
    assert.equal(generated.state, 'confirmed');
    assert.equal(generated.profile.name, null);
    assert.equal(generated.profile.joinedAt, joined.profile.joinedAt);
    // A holder can withdraw even after the account session ends.
    const left = await decide({ action: 'leave', session: null });
    assert.deepEqual(left, { state: 'confirmed', profile: null });
    assert.equal((await profile()).linked, false);
    assert.equal((await network(base + '/dao/profiles/' + address)).status, 404);
    const proof = ['nonce', 'publicKey', 'signature'];
    assert.deepEqual(paths, [
      ['POST', ['action', 'address', 'name', 'nameToken']], ['PUT', proof],
      ['POST', ['action', 'address']], ['PUT', proof],
      ['POST', ['action', 'address']], ['DELETE', proof],
    ]);
  });
}
