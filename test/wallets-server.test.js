// The DAO's public wallets on the server (server/wallets.js): only public addresses, every proof checked, and a file
// with anything secret in it refused whole. Keys here are made fresh for the test and thrown away.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { checkWallets, secretIn, statementFor, validAddress } from '../server/wallets.js';
import { addressOf, personalHash, publicKeyFor, signHash } from '../server/eth.js';
import { adr036SignDoc, addressFromPublicKey } from '../server/dao.js';
import { createServer } from '../server/server.js';
import { createSqliteStore } from '../server/storage/sqlite.js';

const MADE = '2026-12-15';
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const base58 = (bytes) => { let n = BigInt('0x' + Buffer.from(bytes).toString('hex')), out = ''; while (n > 0n) { out = B58[Number(n % 58n)] + out; n /= 58n; } for (const b of bytes) { if (b) break; out = '1' + out; } return out; };

function evm(vault, role, chain = 'ethereum') {
  const key = randomBytes(32), address = addressOf(publicKeyFor(key));
  const w = { vault, role, chain, address, path: "m/44'/60'/0'/0/0", publicKey: Buffer.concat([Buffer.from([2]), publicKeyFor(key).subarray(0, 32)]).toString('base64'), proof: null };
  w.proof = '0x' + signHash(personalHash(statementFor(MADE, w)), key).toString('hex');
  return w;
}
function cosmos(vault, role) {
  const { publicKey: pub, privateKey: key } = generateKeyPairSync('ec', { namedCurve: 'secp256k1' });
  const { x, y } = pub.export({ format: 'jwk' });
  const compressed = Buffer.concat([Buffer.from([Buffer.from(y, 'base64url')[31] & 1 ? 3 : 2]), Buffer.from(x, 'base64url')]);
  const address = addressFromPublicKey(compressed, 'cosmos');
  const w = { vault, role, chain: 'cosmos', address, path: "m/44'/118'/0'/0/0", publicKey: compressed.toString('base64'), proof: null };
  w.proof = sign('sha256', adr036SignDoc(address, statementFor(MADE, w)), { key, dsaEncoding: 'ieee-p1363' }).toString('base64');
  return w;
}
function solana(vault, role) {
  const { publicKey: pub, privateKey: key } = generateKeyPairSync('ed25519');
  const raw = Buffer.from(pub.export({ format: 'jwk' }).x, 'base64url');
  const w = { vault, role, chain: 'solana', address: base58(raw), path: "m/44'/501'/0'/0'", publicKey: raw.toString('base64'), proof: null };
  w.proof = sign(null, Buffer.from(statementFor(MADE, w), 'utf8'), key).toString('base64');
  return w;
}
const manifest = () => ({ format: 'violent-night-wallets/v1', made: MADE, statement: 'Public addresses only; the keys stay offline.', wallets: [
  cosmos('community', 'treasury'), evm('community', 'treasury'), evm('founder', 'fundraiser'), evm('founder', 'fundraiser', 'bnb'), solana('founder', 'fundraiser'), cosmos('founder', 'grab'),
  { vault: 'founder', role: 'fundraiser', chain: 'bitcoin', address: 'bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu', path: "m/84'/0'/0'/0/0", publicKey: 'A'.repeat(44), proof: null },
] });

test('a manifest with every proof right is accepted, and each proof is checked', () => {
  const r = checkWallets(manifest());
  assert.ok(r.ok, r.ok ? '' : r.why);
  assert.deepEqual(r.wallets.map((w) => w.proven), [true, true, true, true, true, true, false], 'bitcoin carries no proof');
  const changed = manifest();
  changed.wallets[2].address = addressOf(publicKeyFor(randomBytes(32)));
  const bad = checkWallets(changed);
  assert.ok(!bad.ok && /does not match/.test(bad.why), 'an address changed after signing');
});

test('anything that looks secret refuses the whole file', () => {
  const words = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
  for (const [k, v] of [['mnemonic', 'x'], ['privateKey', 'x'], ['note', words], ['note', 'ab'.repeat(32)], ['note', 'xprv' + '9'.repeat(107)], ['note', '5'.repeat(88)], ['seedWords', 'x']]) {
    const m = manifest();
    m.wallets[0][k] = v;
    assert.ok(secretIn(m), `${k}: ${String(v).slice(0, 20)}`);
    assert.ok(!checkWallets(m).ok);
  }
  assert.equal(secretIn(manifest()), null);
  assert.ok(validAddress('tron', 'TUEZSdKsoDHQMeZwihtdoBiN46zxhGWYdH'));
  assert.ok(!validAddress('ethereum', '0x9858effd232b4033e47d90003d41ec34ecaeda94'), 'EVM addresses in their checksum form only');
  assert.ok(!checkWallets({ ...manifest(), format: 'other' }).ok);
  assert.ok(!checkWallets({ ...manifest(), wallets: [{ ...manifest().wallets[0], role: 'fundraiser' }] }).ok, 'the community vault has only the treasury');
});

test('the server publishes them at /api/dao/wallets, and says so when there are none', async () => {
  const r = checkWallets(manifest());
  for (const wallets of [null, r.ok ? { ...r, sha256: '0'.repeat(64) } : null]) {
    const server = createServer({ store: createSqliteStore({ dbPath: ':memory:' }), pipWriter: null, pipChat: null, wallets });
    await new Promise((resolve) => server.listen(0, resolve));
    try {
      const res = await fetch(`http://localhost:${server.address().port}/api/dao/wallets`);
      if (!wallets) assert.equal(res.status, 404);
      else {
        const body = await res.json();
        assert.equal(body.wallets.length, 7);
        assert.ok(body.wallets.every((w) => typeof w.address === 'string' && !('privateKey' in w)));
      }
    } finally { await new Promise((resolve) => server.close(resolve)); }
  }
});

test('a key made by anyone proves itself, so only the fingerprint in the repository publishes a file', async () => {
  const { mkdtempSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { loadWallets, fingerprintOf } = await import('../server/wallets.js');
  const dir = mkdtempSync(join(tmpdir(), 'wallets-'));
  const real = JSON.stringify(manifest(), null, 2), file = join(dir, 'wallets.json');
  writeFileSync(file, real);
  const pin = fingerprintOf(real), said = [];
  const warn = (m) => said.push(m);
  const loaded = loadWallets(file, { pin, warn });
  assert.ok(loaded && loaded.sha256 === pin && loaded.wallets.length === 7, 'the pinned file is published');
  // Someone with the server swaps the fundraiser address for one of their own, with its own valid proof.
  const swapped = JSON.parse(real);
  swapped.wallets[2] = evm('founder', 'fundraiser');
  assert.ok(checkWallets(swapped).ok, 'its own proof checks out: a proof alone cannot tell');
  writeFileSync(file, JSON.stringify(swapped, null, 2));
  assert.equal(loadWallets(file, { pin, warn }), null, 'not published: the fingerprint differs');
  assert.match(said.at(-1), /not published/);
  assert.equal(loadWallets(file, { pin: null, warn }), null, 'nothing pinned: nothing published');
  assert.match(said.at(-1), /WALLETS_SHA256/);
});

test('a chain that can carry a proof must carry one', () => {
  for (const at of [0, 1, 3, 4]) {
    const m = manifest();
    m.wallets[at].proof = null;
    const r = checkWallets(m);
    assert.ok(!r.ok && /no proof/.test(r.why), `${m.wallets[at].chain} without a proof`);
  }
});
