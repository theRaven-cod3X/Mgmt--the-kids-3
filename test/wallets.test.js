// The offline wallet tool (tools/wallets, Python standard library only): published test vectors, cross-checks
// against the repository's own JavaScript and Node's crypto, the public manifest and its proofs, the genesis
// allocations against public/economy.js, Shamir backups, and the safety rails.
//
// Only throwaway test words appear here (the BIP-39 reference mnemonics). They are public; never fund them.
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash, createHmac, createPrivateKey, createPublicKey, verify as cryptoVerify } from 'node:crypto';
import { chmodSync, cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checkWallets } from '../server/wallets.js';
import { derivePath, publicKeyOf, seedFromWords } from '../server/cosmos/keys.js';
import { addressFromPublicKey, verifyWalletSignature } from '../server/dao.js';
import { addressOf, keccak256, publicKeyFor, verifyEthSignature } from '../server/eth.js';
import { COIN, GENESIS, genesisPools, planPools, teamOpened } from '../public/economy.js';
import { encode as bech32Encode, convertBits } from '../public/bech32.js';

const REPO = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const TOOLS = path.join(REPO, 'tools');
const TOOL = path.join(TOOLS, 'wallets', 'wallets.py');

// The BIP-39 reference mnemonics (Trezor's vectors): public, throwaway.
const ABOUT = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
const ART = `${'abandon '.repeat(23)}art`;
const VOTE = `${'zoo '.repeat(23)}vote`;
const DATE = '2026-12-15';

const pythonOk = (bin) => {
  const r = spawnSync(bin, ['-c', 'import sys; sys.exit(0 if sys.version_info >= (3, 9) else 1)'], { stdio: 'ignore' });
  return r.status === 0;
};
const PY = ['python3', 'python'].find(pythonOk);
// On the game server itself the tool refuses everything that touches secrets, by design (tools/wallets/wallets.py,
// on_game_server): there the full tests are skipped and only that refusal is checked.
const ON_SERVER = ['/etc/game/game.env', '/etc/game'].some((p) => existsSync(p)) || /^srv\d+|hstgr|gameoflife|violent-?night/i.test(hostname());
const skip = !PY ? 'needs Python 3.9 or newer' : ON_SERVER ? 'this is the game server, where the tool refuses to touch secrets' : false;

test('on the game server the tool refuses to make keys', { skip: !PY ? 'needs Python 3.9 or newer' : !ON_SERVER && 'not the game server' }, () => {
  const r = spawnSync(/** @type {string} */ (PY), ['-I', TOOL, 'make', '--words-from-stdin', '--online-ok', '--allow-pipe', '--out', tmpdir()],
    { input: `${ART}\n${VOTE}\n`, encoding: 'utf8', timeout: 60_000 });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr + r.stdout, /game server/);
});

// Settings from outside that would change what the tool does.
const cleanEnv = (extra = {}) => {
  const env = { ...process.env, ...extra };
  for (const name of Object.keys(env)) if (name.startsWith('WALLETS_') && !(name in extra)) delete env[name];
  return env;
};
/** @param {string[]} args @param {{ input?: string, env?: Record<string, string>, tool?: string }} [o] */
const run = (args, o = {}) => spawnSync(/** @type {string} */ (PY), ['-I', o.tool || TOOL, ...args],
  { input: o.input ?? '', encoding: 'utf8', env: cleanEnv(o.env), timeout: 60_000 });
// Python's own functions, for vectors that are not visible through the command line.
const py = (code) => {
  const r = spawnSync(/** @type {string} */ (PY), ['-I', '-c', `import sys, json\nsys.path.insert(0, ${JSON.stringify(TOOLS)})\n${code}`],
    { encoding: 'utf8', env: cleanEnv(), timeout: 60_000 });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
};
const ok = (r) => assert.equal(r.status, 0, `exit ${r.status}\n${r.stderr}\n${r.stdout}`);
const sha256 = (b) => createHash('sha256').update(b).digest();

// Base58 and base58check, written here independently of the tool.
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const b58 = (buf) => {
  let n = BigInt('0x' + (Buffer.from(buf).toString('hex') || '0')), out = '';
  while (n > 0n) { out = B58[Number(n % 58n)] + out; n /= 58n; }
  for (const byte of buf) { if (byte) break; out = '1' + out; }
  return out;
};
const b58check = (payload) => b58(Buffer.concat([payload, sha256(sha256(payload)).subarray(0, 4)]));
// SLIP-0010 for Ed25519 (hardened steps only), independently of the tool.
const slip10 = (seed, pathText) => {
  let I = createHmac('sha512', 'ed25519 seed').update(seed).digest();
  for (const part of pathText.split('/').slice(1)) {
    const index = (Number.parseInt(part, 10) + 0x80000000) >>> 0, data = Buffer.alloc(37);
    I.copy(data, 1, 0, 32);
    data.writeUInt32BE(index, 33);
    I = createHmac('sha512', I.subarray(32)).update(data).digest();
  }
  return I.subarray(0, 32);
};
// Node's (OpenSSL's) Ed25519 public key for a 32-byte seed, through PKCS#8.
const nodeEd25519Public = (seed) => {
  const key = createPrivateKey({ key: Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), seed]), format: 'der', type: 'pkcs8' });
  return Buffer.from(/** @type {string} */ (createPublicKey(key).export({ format: 'jwk' }).x), 'base64url');
};
const statementOf = (m, w) => m.statement.replace('<vault>', w.vault).replace('<role>', w.role).replace('<chain>', w.chain).replace('<address>', w.address);
// Words printed in the tool's numbered grid ("  1 abandon   7 abandon ...") back into a list; headings are skipped.
const gridWords = (text) => text.split('\n').filter((line) => /^\s+\d+ [a-z]+/.test(line))
  .flatMap((line) => [...line.matchAll(/(\d+) ([a-z]+)/g)]).sort((a, b) => Number(a[1]) - Number(b[1])).map((m) => m[2]);

describe('offline wallets (tools/wallets)', { skip }, () => {
  let dir = '', out = '', secret = '', made = /** @type {any} */ (null), genesis = /** @type {any} */ (null);
  before(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'wallets-test-'));
    out = path.join(dir, 'public');
    secret = path.join(dir, 'stick');
    mkdirSync(out);
    mkdirSync(secret, { mode: 0o700 });
    const r = run(['make', '--words-from-stdin', '--online-ok', '--allow-pipe', '--out', out, '--date', DATE, '--prefix', 'dukat',
      '--shares', '2-of-3', '--secret-out', secret], { input: `${ART}\n${VOTE}\n` });
    ok(r);
    made = JSON.parse(readFileSync(path.join(out, 'wallets-public.json'), 'utf8'));
    genesis = JSON.parse(readFileSync(path.join(out, 'genesis-allocations.json'), 'utf8'));
  });
  after(() => rmSync(dir, { recursive: true, force: true }));

  test('the word list has the published SHA-256, and every published vector passes on this machine', () => {
    assert.equal(sha256(readFileSync(path.join(TOOLS, 'wallets', 'bip39-english.txt'))).toString('hex'),
      '2f5eed53a4727b4bf8880d8f3f199efc90e58503646d9ff8eff3a2ed3b24dbda');
    const r = run(['selftest']);
    ok(r);
    assert.match(r.stdout, /11 of 11 vector groups pass/);
    assert.doesNotMatch(r.stdout, /FAIL/);
  });

  test('a changed word list is refused before anything else', () => {
    const copy = path.join(dir, 'tampered');
    cpSync(path.join(TOOLS, 'wallets'), path.join(copy, 'wallets'), { recursive: true, filter: (p) => !p.includes('__pycache__') });
    // cpSync preserves read-only modes from a release archive. Only the disposable copy changes.
    chmodSync(path.join(copy, 'wallets'), 0o700);
    const list = path.join(copy, 'wallets', 'bip39-english.txt');
    chmodSync(list, 0o600);
    writeFileSync(list, readFileSync(list, 'utf8').replace('abandon\nability\n', 'ability\nabandon\n'));
    const r = run(['selftest'], { tool: path.join(copy, 'wallets', 'wallets.py') });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /published SHA-256/);
  });

  test('BIP-39, BIP-32 and Keccak-256 test vectors', () => {
    const got = py(`from wallets import bip32, bip39, hashes
seed = bytes.fromhex("000102030405060708090a0b0c0d0e0f")
print(json.dumps({
  "trezor": bip39.words_to_seed(${JSON.stringify(ABOUT)}, "TREZOR").hex(),
  "plain": bip39.words_to_seed(${JSON.stringify(ART)}).hex(),
  "master": bytes(bip32.master_secp256k1(seed).key).hex(),
  "m0h": bytes(bip32.derive_secp256k1(seed, "m/0'").key).hex(),
  "deep": bytes(bip32.derive_secp256k1(seed, "m/0'/1/2'/2/1000000000").key).hex(),
  "keccak": hashes.keccak256(b"").hex(),
  "keccakLong": hashes.keccak256(bytes(range(256)) * 3).hex(),
}))`);
    assert.equal(got.trezor, 'c55257c360c07c72029aebc1b53c05ed0362ada38ead3e3e9efa3708e53495531f09a6987599d18264c1e1c92f2cf141630c7a3c4ab7c81b2f001698e7463b04');
    assert.equal(got.master, 'e8f32e723decf4051aefac8e2c93c9c5b214313817cdb01a1494b917c8436b35');
    assert.equal(got.m0h, 'edb2e14f9ee77d26dd93b4ecede8d16ed408ce149b6cd80b0715a2d911a0afea');
    assert.equal(got.keccak, 'c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470');
    // The same through the repository's JavaScript (Node's PBKDF2 and HMAC; eth.js's own Keccak).
    assert.equal(got.trezor, seedFromWords(ABOUT, 'TREZOR').toString('hex'));
    assert.equal(got.plain, seedFromWords(ART).toString('hex'));
    assert.equal(got.deep, derivePath(Buffer.from('000102030405060708090a0b0c0d0e0f', 'hex'), "m/0'/1/2'/2/1000000000").key.toString('hex'));
    assert.equal(got.keccakLong, keccak256(Buffer.from([...Array(256).keys(), ...Array(256).keys(), ...Array(256).keys()])).toString('hex'));
  });

  test("the 'abandon ... about' words give the published addresses (Keplr, MetaMask, BIP-84)", () => {
    const r = run(['show-public', '--vault', 'community', '--words-from-stdin', '--online-ok', '--date', DATE], { input: `${ABOUT}\n` });
    ok(r);
    const at = Object.fromEntries(JSON.parse(r.stdout).wallets.map((w) => [w.chain, w.address]));
    assert.equal(at.ethereum, '0x9858EfFD232B4033E47d90003D41EC34EcaEda94');
    assert.equal(at.bnb, '0x9858EfFD232B4033E47d90003D41EC34EcaEda94');
    assert.equal(at.bitcoin, 'bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu');
    assert.equal(at.cosmos, 'cosmos19rl4cm2hmr8afy4kldpxz3fka4jguq0auqdal4');
    // Cross-checked below; these are also the values Phantom and TronLink show for these words.
    assert.equal(at.solana, 'HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk');
    assert.equal(at.tron, 'TUEZSdKsoDHQMeZwihtdoBiN46zxhGWYdH');
  });

  test('Cosmos and EVM addresses agree with server/cosmos/keys.js, server/dao.js and server/eth.js (accounts 0 to 3)', () => {
    const got = py(`from wallets import bip39, chains
seed = bip39.words_to_seed(${JSON.stringify(VOTE)})
print(json.dumps({c: [chains.address_of(c, chains.derive(seed, c, a).public) for a in range(4)] for c in ("cosmos", "ethereum")}))`);
    const seed = seedFromWords(VOTE);
    for (let a = 0; a < 4; a++) {
      const cosmos = derivePath(seed, `m/44'/118'/0'/0/${a}`).key, evm = derivePath(seed, `m/44'/60'/0'/0/${a}`).key;
      assert.equal(got.cosmos[a], addressFromPublicKey(publicKeyOf(cosmos)));
      assert.equal(got.ethereum[a], addressOf(publicKeyFor(evm)));
    }
  });

  test("Solana: SLIP-0010 written here and Node's own Ed25519 give the tool's keys and addresses", () => {
    const got = py(`from wallets import bip39, chains
seed = bip39.words_to_seed(${JSON.stringify(ABOUT)})
print(json.dumps([[chains.derive(seed, "solana", a).public.hex(), chains.address_of("solana", chains.derive(seed, "solana", a).public)] for a in range(4)]))`);
    const seed = seedFromWords(ABOUT);
    for (let a = 0; a < 4; a++) {
      const pub = nodeEd25519Public(slip10(seed, `m/44'/501'/${a}'/0'`));
      assert.equal(got[a][0], pub.toString('hex'));
      assert.equal(got[a][1], b58(pub));
    }
  });

  test('Tron: the EVM-style key at m/44\'/195\'/0\'/0/a, 0x41 and the Keccak tail, base58check', () => {
    const got = py(`from wallets import bip39, chains
seed = bip39.words_to_seed(${JSON.stringify(ABOUT)})
print(json.dumps([chains.address_of("tron", chains.derive(seed, "tron", a).public) for a in range(4)]))`);
    const seed = seedFromWords(ABOUT);
    for (let a = 0; a < 4; a++) {
      const key = derivePath(seed, `m/44'/195'/0'/0/${a}`).key;
      const evm = Buffer.from(addressOf(publicKeyFor(key)).slice(2), 'hex');
      assert.equal(got[a], b58check(Buffer.concat([Buffer.from([0x41]), evm])));
    }
  });

  test('the public manifest: exactly the agreed shape, one key per role, nothing secret', () => {
    const checked = checkWallets(made);
    assert.ok(checked.ok, checked.why);
    assert.equal(checked.wallets.length, 16, 'the server accepts cosmos and dukat aliases from the writer');
    assert.equal(checked.wallets.filter(w => w.proven).length, 12);
    assert.deepEqual(Object.keys(made), ['format', 'made', 'statement', 'wallets']);
    assert.equal(made.format, 'violent-night-wallets/v1');
    assert.equal(made.made, DATE);
    assert.equal(made.statement, `Game of Life DAO wallets, made ${DATE}. <vault>/<role> on <chain>: <address>. Public addresses only; the keys stay offline.`);
    const listed = new Set(made.wallets.map((w) => `${w.vault}/${w.role}/${w.chain}`));
    for (const who of ['community/treasury', 'founder/fundraiser']) {
      for (const chain of ['cosmos', 'ethereum', 'bnb', 'solana', 'bitcoin', 'tron']) assert.ok(listed.has(`${who}/${chain}`), `${who} on ${chain}`);
    }
    for (const role of ['team']) {
      assert.deepEqual(made.wallets.filter((w) => w.role === role).map((w) => w.chain), ['cosmos', 'cosmos']); // cosmos1… and dukat1…
    }
    const paths = { treasury: 0, fundraiser: 0, team: 1 };
    const seeds = { community: seedFromWords(ART), founder: seedFromWords(VOTE) };
    const owners = new Map(), text = JSON.stringify(made);
    for (const w of made.wallets) {
      assert.deepEqual(Object.keys(w), ['vault', 'role', 'chain', 'address', 'path', 'publicKey', 'proof']);
      const a = paths[w.role];
      const want = { cosmos: `m/44'/118'/0'/0/${a}`, ethereum: `m/44'/60'/0'/0/${a}`, bnb: `m/44'/60'/0'/0/${a}`, solana: `m/44'/501'/${a}'/0'`,
        bitcoin: `m/84'/0'/${a}'/0/0`, tron: `m/44'/195'/0'/0/${a}` }[w.chain];
      assert.equal(w.path, want);
      const who = `${w.vault}/${w.role}`;
      if (owners.has(w.publicKey)) assert.equal(owners.get(w.publicKey), who, 'a key under two roles'); else owners.set(w.publicKey, who);
      // The public key is the one the vault's words give for that path, and no private key appears anywhere.
      const priv = w.chain === 'solana' ? slip10(seeds[w.vault], w.path) : derivePath(seeds[w.vault], w.path).key;
      const pub = w.chain === 'solana' ? nodeEd25519Public(priv) : publicKeyOf(priv);
      assert.equal(w.publicKey, pub.toString('base64'));
      for (const form of [priv.toString('hex'), priv.toString('base64'), b58(priv)]) assert.ok(!text.includes(form), 'a private key leaked');
    }
    const file = readFileSync(path.join(out, 'wallets-public.json'), 'utf8');
    for (const forbidden of [/xpub|xprv|tpub|zpub|fingerprint/i, /abandon|zoo vote/]) assert.doesNotMatch(file, forbidden);
    // Only the two public files were written next to each other; the secrets went to the named folder only.
    assert.deepEqual(readdirSync(out).sort(), ['genesis-allocations.json', 'wallets-public.json']);
  });

  test("every proof verifies with the server's own checks (EIP-191, ADR-036) and Node's Ed25519", () => {
    let evm = 0, cosmos = 0, solana = 0;
    for (const w of made.wallets) {
      const message = statementOf(made, w);
      if (w.chain === 'ethereum' || w.chain === 'bnb') {
        assert.ok(verifyEthSignature({ address: w.address, message, signature: w.proof }), `${w.vault}/${w.role} on ${w.chain}`);
        assert.match(w.proof, /^0x[0-9a-f]{128}(1b|1c)$/);
        assert.ok(!verifyEthSignature({ address: w.address, message: message + '.', signature: w.proof }));
        evm++;
      } else if (w.chain === 'cosmos') {
        assert.ok(verifyWalletSignature({ address: w.address, message, publicKey: w.publicKey, signature: w.proof }), `${w.vault}/${w.role} ${w.address}`);
        assert.ok(!verifyWalletSignature({ address: w.address, message: message.replace('made', 'Made'), publicKey: w.publicKey, signature: w.proof }));
        cosmos++;
      } else if (w.chain === 'solana') {
        const key = createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(w.publicKey, 'base64')]), format: 'der', type: 'spki' });
        assert.ok(cryptoVerify(null, Buffer.from(message, 'utf8'), key, Buffer.from(w.proof, 'base64')));
        assert.ok(!cryptoVerify(null, Buffer.from(message + ' ', 'utf8'), key, Buffer.from(w.proof, 'base64')));
        solana++;
      } else {
        assert.equal(w.proof, null);
      }
    }
    assert.deepEqual([evm, cosmos, solana], [4, 6, 2]);
  });

  test('verify accepts the manifest offline and refuses every kind of tampering', () => {
    const file = path.join(out, 'wallets-public.json');
    const good = run(['verify', file]);
    ok(good);
    assert.match(good.stdout, /every role on every chain/);
    assert.match(good.stdout, /All proofs verify/);
    const tamper = (name, change) => {
      const copy = structuredClone(made);
      change(copy);
      const p = path.join(dir, `${name}.json`);
      writeFileSync(p, JSON.stringify(copy));
      return run(['verify', p]);
    };
    const swapped = tamper('swapped', (m) => { m.wallets[2].address = '0x9858EfFD232B4033E47d90003D41EC34EcaEda94'; });
    assert.equal(swapped.status, 1);
    assert.match(swapped.stdout, /FAIL.*community\/treasury on ethereum/);
    const badSig = tamper('badsig', (m) => { const w = m.wallets.find((x) => x.chain === 'solana'); w.proof = Buffer.alloc(64, 7).toString('base64'); });
    assert.equal(badSig.status, 1);
    assert.match(badSig.stdout, /proof does not verify/);
    const xpub = tamper('xpub', (m) => { m.wallets[0].xpub = 'xpub6...'; });
    assert.equal(xpub.status, 1);
    assert.match(xpub.stdout, /exactly the fields/);
    const extra = tamper('extra', (m) => { m.owner = 'someone'; });
    assert.equal(extra.status, 2);
    assert.match(extra.stderr, /nothing else may be published/);
    const reused = tamper('reused', (m) => { const f = m.wallets.find((w) => w.role === 'fundraiser' && w.chain === 'tron'); const t = m.wallets.find((w) => w.role === 'treasury' && w.chain === 'tron'); Object.assign(f, { address: t.address, publicKey: t.publicKey }); });
    assert.equal(reused.status, 1);
    assert.match(reused.stdout, /more than one vault or role/);
    // The same words for both vaults are refused when making them.
    const same = run(['make', '--words-from-stdin', '--online-ok', '--allow-pipe', '--out', path.join(dir), '--date', DATE], { input: `${ART}\n${ART}\n` });
    assert.equal(same.status, 2);
    assert.match(same.stderr, /each vault needs its own words/);
  });

  test('both public readers compare the exact bytes without installing or authorizing a pin', () => {
    const file = path.join(out, 'wallets-public.json');
    const bytes = readFileSync(file);
    const digest = sha256(bytes).toString('hex');
    const changed = path.join(dir, 'reformatted.json');
    writeFileSync(changed, Buffer.concat([bytes, Buffer.from('\n')]));
    const flag = '--expected-sha256';
    // Exercise both release configurations without depending on the real deployment pin.
    const desk = path.join(dir, 'reader');
    for (const sub of ['scripts', 'server', 'public']) mkdirSync(path.join(desk, sub), { recursive: true });
    writeFileSync(path.join(desk, 'package.json'), '{"type":"module"}');
    cpSync(path.join(REPO, 'scripts/check-wallets.mjs'), path.join(desk, 'scripts/check-wallets.mjs'));
    const reader = pathToFileURL(path.join(REPO, 'server/wallets.js'));
    writeFileSync(path.join(desk, 'server/wallets.js'), `export * from ${JSON.stringify(reader.href)};`);
    const fixturePin = value => writeFileSync(path.join(desk, 'public/config.js'), `export const WALLETS_SHA256 = ${JSON.stringify(value)};`);
    fixturePin(null);
    const web = args => spawnSync(process.execPath, ['scripts/check-wallets.mjs', ...args], { cwd: desk, encoding: 'utf8' });
    for (const read of [args => run(['verify', ...args]), web]) {
      const match = read([file, flag, digest.toUpperCase()]);
      ok(match);
      assert.match(match.stdout, /Expected SHA-256 matches/);
      assert.match(match.stdout, /Treasury custody requires independent evidence/);
      assert.ok(match.stdout.includes(digest));
      assert.doesNotMatch(match.stdout, /export const WALLETS_SHA256/);
      const wrong = read([changed, flag, digest]);
      assert.equal(wrong.status, 1);
      assert.match(wrong.stderr, /differs from the expected SHA-256/);
      assert.equal(wrong.stdout, '');
      for (const bad of ['', 'a'.repeat(63), 'z'.repeat(64), digest + '\n']) {
        assert.equal(read([file, flag, bad]).status, 2);
      }
      assert.equal(read([file, flag, digest, flag, digest]).status, 2);
      assert.equal(read([file, changed, flag, digest]).status, 2);
    }
    const report = web([file, flag, digest, '--require-pin']);
    assert.equal(report.status, 1);
    assert.match(report.stdout, /12 proofs verified\. 4 address only/);
    assert.match(report.stdout, /Unpinned\. Publication is disabled/);
    fixturePin(digest);
    const pinned = web([file, flag, digest, '--require-pin']);
    ok(pinned);
    assert.match(pinned.stdout, /repository pin matches/);
    const mismatch = web([changed, flag, sha256(readFileSync(changed)).toString('hex'), '--require-pin']);
    assert.equal(mismatch.status, 1);
    assert.match(mismatch.stderr, /differs from the repository pin/);
    const both = run(['verify', file, changed]);
    ok(both);
    assert.ok(both.stdout.includes(digest) && both.stdout.includes(sha256(readFileSync(changed)).toString('hex')));
    assert.deepEqual(readFileSync(file), bytes);
  });

  test('genesis keeps treasury custody independent of every listed public role and separates draft mode', () => {
    const file = path.join(out, 'wallets-public.json');
    const args = ['genesis', file, '--prefix', 'dukat', '--treasury-holder'];
    const roles = made.wallets.filter(w => w.chain === 'cosmos' && w.address.startsWith('dukat1'));
    assert.equal(roles.length, 3);
    for (const w of roles) {
      const result = run([...args, w.address]);
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /independent of all listed vault accounts/);
      assert.equal(result.stdout, '');
    }
    const alias = run([...args, roles[0].address.toUpperCase()]);
    assert.match(alias.stderr, /independent of all listed vault accounts/);
    const independent = bech32Encode('dukat', new Array(32).fill(11));
    const separate = run([...args, independent]);
    ok(separate);
    assert.match(separate.stderr, /custody is unverified/);
    assert.equal(JSON.parse(separate.stdout).allocations[0].address, independent);
    assert.notEqual(run([...args, independent, '--single-key-treasury']).status, 0);
    // A valid checksum around the wrong number of payload bits is not a valid account.
    assert.notEqual(run([...args, bech32Encode('dukat', new Array(33).fill(0))]).status, 0);
  });

  test("genesis-allocations.json: the dukát's pools exactly as public/economy.js genesisPools() gives them", () => {
    const pools = genesisPools();
    assert.equal(genesis.denom, COIN.denom);
    assert.equal(BigInt(genesis.supply), GENESIS.supply);
    assert.deepEqual(genesis.allocations.map((a) => a.pool), ['treasury', 'team']);
    let sum = 0n;
    for (const a of genesis.allocations) {
      assert.equal(BigInt(a.amount), pools[a.pool], a.pool);
      assert.equal(a.basisPoints, GENESIS.shares[a.pool]);
      sum += BigInt(a.amount);
      const listed = made.wallets.find((w) => w.role === a.pool && w.chain === 'cosmos' && w.address.startsWith('cosmos1'));
      assert.equal(a.address, listed.address);
      assert.equal(a.vault, a.pool === 'treasury' ? 'community' : 'founder');
      if (a.pool === 'treasury') assert.equal(a.holder, 'single-key');
      assert.equal(a.delegation, a.pool === 'treasury' ? undefined : 'refused', 'the team\'s pool never stakes');
      if (a.pool === 'treasury') assert.equal(a.vesting, null);
      else {
        const { seed, later } = planPools(), unix = (/** @type {string} */ day) => String(Date.parse(day + 'T00:00:00Z') / 1000);
        const step = (/** @type {string} */ from, /** @type {string} */ to, /** @type {number} */ days, /** @type {bigint} */ amount) =>
          ({ start: from + 'T00:00:00Z', end: to + 'T00:00:00Z', start_time: unix(from), end_time: unix(to), days, amount: String(amount) });
        assert.deepEqual(a.vesting, { type: 'periodic', periodSeconds: '86400',
          steps: [step('2026-12-25', '2027-04-25', 121, seed), step('2027-04-25', '2030-04-25', 1096, later)] });
      }
    }
    assert.equal(sum, GENESIS.supply);
    assert.match(genesis.warning, /one key/, 'the draft that make writes says it must not be launched');
    assert.deepEqual([genesis.mint.inflation_min, genesis.mint.inflation_max], ['0.000000000000000000', '0.000000000000000000'], 'one inflation, not the SDK\'s moving rate (audit D3)');
    // The genesis command wants the treasury's holder (audit D4), or the word that this is a draft.
    assert.notEqual(run(['genesis', path.join(out, 'wallets-public.json'), '--prefix', 'dukat']).status, 0);
    const r = run(['genesis', path.join(out, 'wallets-public.json'), '--prefix', 'dukat', '--single-key-treasury']);
    ok(r);
    const dukat = JSON.parse(r.stdout);
    for (const [i, a] of dukat.allocations.entries()) {
      assert.match(a.address, /^dukat1/);
      assert.equal(a.amount, genesis.allocations[i].amount);
    }
    // The timelock contract (32 bytes) holds the treasury from block one; the vault's own address is only recorded.
    const contractOf = (/** @type {string} */ prefix) => bech32Encode(prefix, /** @type {number[]} */ (convertBits(new Array(32).fill(7), 8, 5, true)));
    const timelock = contractOf('dukat');
    const held = run(['genesis', path.join(out, 'wallets-public.json'), '--prefix', 'dukat', '--treasury-holder', timelock]);
    ok(held);
    const g = JSON.parse(held.stdout), t = g.allocations[0];
    assert.equal(t.address, timelock);
    assert.equal(t.holder, 'timelock-or-multisig');
    assert.equal(t.vaultAddress, dukat.allocations[0].address);
    assert.equal(g.warning, undefined);
    assert.notEqual(run(['genesis', path.join(out, 'wallets-public.json'), '--prefix', 'dukat', '--treasury-holder', contractOf('cosmos')]).status, 0, 'another chain\'s address');
    // The Charter's dates do not move with the chain's start: the file says how much is open by then, as the model counts it.
    const at = (/** @type {string} */ time) => run(['genesis', path.join(out, 'wallets-public.json'), '--treasury-holder', contractOf('cosmos'), '--genesis-time', time]);
    for (const time of ['2026-12-24T00:00:00Z', '2027-01-01T12:00:00Z', '2027-04-25T00:00:00Z', '2028-06-01T00:00:00Z']) {
      const made = at(time);
      ok(made);
      const { vesting } = JSON.parse(made.stdout).allocations[1];
      assert.equal(BigInt(vesting.openAtGenesis), teamOpened(Date.parse(time)), time);
      assert.equal(vesting.steps[0].start, '2026-12-25T00:00:00Z');
    }
    assert.notEqual(at('2030-04-25T00:00:00Z').status, 0, 'nothing left to lock');
  });

  test('the backups: the words and any two shares rebuild the manifest (show-public --check), wrong words do not', () => {
    const file = path.join(out, 'wallets-public.json');
    const words = run(['show-public', '--words-from-stdin', '--online-ok', '--check', file], { input: `${ART}\n${VOTE}\n` });
    ok(words);
    assert.match(words.stdout, /rebuilds every listed wallet/);
    assert.doesNotMatch(words.stdout, /abandon|zoo/);
    const share = (vault, x) => gridWords(readFileSync(path.join(secret, `${vault}-share-${x}-of-3.txt`), 'utf8')).join(' ');
    const shares = run(['show-public', '--from-shares', '--words-from-stdin', '--online-ok', '--check', file],
      { input: [share('community', 3), share('community', 1), share('founder', 2), share('founder', 3)].join('\n') + '\n' });
    ok(shares);
    assert.match(shares.stdout, /rebuilds every listed wallet/);
    const wrong = run(['show-public', '--words-from-stdin', '--online-ok', '--check', file], { input: `${VOTE}\n${ART}\n` });
    assert.equal(wrong.status, 1);
    assert.match(wrong.stdout, /do NOT rebuild/);
    // The secret files: the owner's named folder only, readable by the owner only.
    assert.deepEqual(readdirSync(secret).sort(), ['community-share-1-of-3.txt', 'community-share-2-of-3.txt', 'community-share-3-of-3.txt',
      'community-words.txt', 'founder-share-1-of-3.txt', 'founder-share-2-of-3.txt', 'founder-share-3-of-3.txt', 'founder-words.txt']);
    if (process.platform !== 'win32') for (const f of readdirSync(secret)) assert.equal(statSync(path.join(secret, f)).mode & 0o777, 0o600, f);
    assert.deepEqual(gridWords(readFileSync(path.join(secret, 'founder-words.txt'), 'utf8')), VOTE.split(' '));
  });

  test('split and combine: any 2 of 3 shares give the words back; typos and mixed splits are refused without echoing words', () => {
    const split = () => {
      const r = run(['split', '--shares', '2-of-3', '--words-from-stdin', '--online-ok', '--allow-pipe'], { input: `${VOTE}\n` });
      ok(r);
      return r.stdout.split(/^-- /m).slice(1).map(gridWords);
    };
    const a = split(), b = split();
    assert.equal(a.length, 3);
    for (const s of a) assert.equal(s.length, 28);
    for (const [i, j] of [[0, 1], [0, 2], [1, 2], [2, 0]]) {
      const r = run(['combine', '--words-from-stdin', '--online-ok', '--allow-pipe'], { input: `${a[i].join(' ')}\n${a[j].join(' ')}\n` });
      ok(r);
      assert.deepEqual(gridWords(r.stdout), VOTE.split(' '));
    }
    const typo = [...a[1]];
    typo[5] = typo[5] === 'zebra' ? 'zero' : 'zebra';
    const bad = run(['combine', '--words-from-stdin', '--online-ok', '--allow-pipe'], { input: `${a[0].join(' ')}\n${typo.join(' ')}\n` });
    assert.equal(bad.status, 2);
    assert.match(bad.stderr, /checksum/);
    assert.doesNotMatch(bad.stderr, /zebra|zero/);
    const mixed = run(['combine', '--words-from-stdin', '--online-ok', '--allow-pipe'], { input: `${a[0].join(' ')}\n${b[1].join(' ')}\n` });
    assert.equal(mixed.status, 2);
    assert.match(mixed.stderr, /different splits/);
    const unknown = run(['show-public', '--vault', 'founder', '--words-from-stdin', '--online-ok'], { input: `${VOTE.replace('zoo zoo zoo', 'zoo zooo zoo')}\n` });
    assert.equal(unknown.status, 2);
    assert.match(unknown.stderr, /word 2 is not in the BIP-39 English list/);
    assert.doesNotMatch(unknown.stderr, /zooo/);
  });

  test('safety rails: never on the game server, never online, never secrets into a pipe, never over a backup', async () => {
    const marker = path.join(dir, 'game.env');
    writeFileSync(marker, '');
    const server = run(['make', '--words-from-stdin', '--online-ok', '--allow-pipe', '--out', dir], { input: `${ART}\n${VOTE}\n`, env: { WALLETS_EXTRA_SERVER_MARKER: marker } });
    assert.equal(server.status, 2);
    assert.match(server.stderr, /game server/);
    assert.equal(run(['verify', path.join(out, 'wallets-public.json')], { env: { WALLETS_EXTRA_SERVER_MARKER: marker } }).status, 0); // public checks run anywhere

    const listener = net.createServer((socket) => socket.destroy());
    await new Promise((resolve) => listener.listen(0, '127.0.0.1', () => resolve(undefined)));
    const port = /** @type {import('node:net').AddressInfo} */ (listener.address()).port;
    try {
      // Asynchronous, so the listener above can accept the probe.
      const online = await new Promise((resolve) => {
        const child = spawn(/** @type {string} */ (PY), ['-I', TOOL, 'show-public', '--words-from-stdin'], { env: cleanEnv({ WALLETS_EXTRA_PROBE: `127.0.0.1:${port}` }) });
        let stderr = '';
        child.stderr.on('data', (d) => { stderr += d; });
        child.stdin.end(`${ART}\n${VOTE}\n`);
        child.on('close', (status) => resolve({ status, stderr }));
      });
      assert.equal(online.status, 2);
      // A machine with a network interface up is refused before the probe; one without, by the probe.
      assert.match(online.stderr, /can reach the internet|has a network connection up/);
    } finally { listener.close(); }
    // The interface check on its own, against a made-up /sys/class/net.
    const net2 = mkdtempSync(path.join(tmpdir(), 'sysnet-'));
    for (const [name, state] of [['lo', 'unknown'], ['eth0', 'down'], ['wlan0', 'up']]) { mkdirSync(path.join(net2, name)); writeFileSync(path.join(net2, name, 'operstate'), `${state}\n`); }
    const seen = spawnSync(/** @type {string} */ (PY), ['-I', '-c', `import sys; sys.path.insert(0, ${JSON.stringify(TOOLS)}); import importlib.util as u; s = u.spec_from_file_location('w', ${JSON.stringify(TOOL)}); m = u.module_from_spec(s); s.loader.exec_module(m); print(','.join(m.interfaces_up(${JSON.stringify(net2)})))`], { encoding: 'utf8' });
    assert.equal(seen.stdout.trim(), 'wlan0', seen.stderr);

    const pipe = run(['make', '--words-from-stdin', '--online-ok', '--out', dir], { input: `${ART}\n${VOTE}\n` });
    assert.equal(pipe.status, 2);
    assert.match(pipe.stderr, /not a terminal/);

    const again = run(['split', '--vault', 'founder', '--words-from-stdin', '--online-ok', '--allow-pipe', '--secret-out', secret], { input: `${VOTE}\n` });
    assert.equal(again.status, 2);
    assert.match(again.stderr, /refusing to overwrite a backup/);
    const overwrite = run(['make', '--words-from-stdin', '--online-ok', '--allow-pipe', '--out', out], { input: `${ART}\n${VOTE}\n` });
    assert.equal(overwrite.status, 2);
    assert.match(overwrite.stderr, /exists/);
  });

  test('a passphrase changes every address and is never written anywhere', () => {
    const plain = run(['show-public', '--vault', 'founder', '--words-from-stdin', '--online-ok', '--date', DATE], { input: `${VOTE}\n` });
    const withPass = run(['show-public', '--vault', 'founder', '--passphrase', '--words-from-stdin', '--online-ok', '--date', DATE], { input: `${VOTE}\nTREZOR\n` });
    ok(plain);
    ok(withPass);
    const a = JSON.parse(plain.stdout).wallets.map((w) => w.address), b = JSON.parse(withPass.stdout).wallets.map((w) => w.address);
    assert.equal(a.length, b.length);
    for (let i = 0; i < a.length; i++) assert.notEqual(a[i], b[i]);
    assert.doesNotMatch(withPass.stdout + withPass.stderr, /TREZOR/);
    // The founder's fundraiser on ethereum is account 0 of the seed with that passphrase.
    const key = derivePath(seedFromWords(VOTE, 'TREZOR'), "m/44'/60'/0'/0/0").key;
    assert.equal(JSON.parse(withPass.stdout).wallets.find((w) => w.chain === 'ethereum').address, addressOf(publicKeyFor(key)));
  });

  test('new words come from the operating system, and dice can only add to them', () => {
    const got = py(`import importlib.util, os
spec = importlib.util.spec_from_file_location("cli", ${JSON.stringify(TOOL)})
cli = importlib.util.module_from_spec(spec); spec.loader.exec_module(cli)
from wallets import bip39
a, b = cli.new_entropy(), cli.new_entropy("1" * 100)
print(json.dumps({"len": [len(a), len(b)], "words": len(bip39.entropy_to_words(a)), "differ": a != b,
  "valid": bip39.words_to_entropy(bip39.entropy_to_words(b)) == bytes(b)}))`);
    assert.deepEqual(got, { len: [32, 32], words: 24, differ: true, valid: true });
  });
});
