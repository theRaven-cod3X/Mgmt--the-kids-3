// The back office: MetaMask and Keplr sign-in, the monthly money for Pip's voice and the guardian (never over),
// the usage records, roles and tags, the DAO's open numbers, and the kids' postcards checked by the guardian.
// OpenAI is never called: a fake answers in its place. ffmpeg, when the machine has it, does the real work.
import test from 'node:test';
import assert from 'node:assert/strict';
import { adr036SignDoc, addressFromPublicKey } from '../server/dao.js';
import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { keccak256, publicKeyFor, addressOf, personalHash, recoverAddress, signHash, checksumAddress, verifyEthSignature, siweMessage } from '../server/eth.js';
import { createOffice, worstCase, priceOf, pricesFrom, NANO, PRICES } from '../server/office.js';
import { createOpenAiCall, OutOfMoney, measure } from '../server/openai.js';
import { createPipChat } from '../server/pip.js';
import { createGuardian, run, readLook, guardianPrompt } from '../server/guardian.js';
import { createServer } from '../server/server.js';
import { createSqliteStore } from '../server/storage/sqlite.js';
import { PIP_VOICELESS, PIP_SENTENCES } from '../public/pip-chat.js';
import { SHAPES } from '../public/api.js';

// ---------- MetaMask's signatures ----------
test('Keccak-256 and Ethereum addresses agree with the published values', () => {
  assert.equal(keccak256('').toString('hex'), 'c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470');
  assert.equal(keccak256('abc').toString('hex'), '4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45');
  const one = Buffer.alloc(32); one[31] = 1;
  assert.equal(addressOf(publicKeyFor(one)), '0x7E5F4552091A69125d5DfCb7b8C2659029395Bdf');
  assert.equal(checksumAddress('0x5aaeb6053f3e94c9b9a09f33669435e7ef1beaed'), '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed');
  assert.equal(checksumAddress('0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAeD'), null, 'a wrong mixed case is refused');
  assert.equal(checksumAddress('0x123'), null);
});

test('personal_sign: the address that signed is recovered, and only that one', () => {
  // web3.js's documented example: the key 0x4c08…2318 signs "Some data".
  const key = Buffer.from('4c0883a69102937d6231471b5dbb6204fe5129617082792ae468d01a3f362318', 'hex');
  assert.equal(personalHash('Some data').toString('hex'), '1da44b586eb0729ff70a73c326926f6ed5a25f5b056e7f47fbc6e58d86871655');
  const documented = '0xb91467e570a6466aa9e9876cbcd013baba02900b8979d43fe208a4a4f339f5fd6007e74cd82e037b800186422fc2da167c747ef045e5d18a5f5d4300f8e1a0291c';
  assert.equal(recoverAddress('Some data', documented), '0x2c7536E3605D9C16a7a3D7b1898e529396a65c23');
  const message = siweMessage({ domain: 'gameoflife.digital', address: addressOf(publicKeyFor(key)), statement: 'Sign in.', uri: 'https://gameoflife.digital/office.html',
    nonce: 'abc123', issuedAt: '2026-12-15T10:00:00.000Z', expiresAt: '2026-12-15T10:05:00.000Z' });
  assert.match(message, /^gameoflife\.digital wants you to sign in with your Ethereum account:\n0x2c7536E3605D9C16a7a3D7b1898e529396a65c23\n\nSign in\.\n\nURI: /);
  const signature = '0x' + signHash(personalHash(message), key).toString('hex');
  assert.ok(verifyEthSignature({ address: '0x2c7536e3605d9c16a7a3d7b1898e529396a65c23', message, signature }));
  assert.ok(!verifyEthSignature({ address: '0x2c7536e3605d9c16a7a3d7b1898e529396a65c23', message: message + ' ', signature }), 'another message');
  assert.ok(!verifyEthSignature({ address: '0x7E5F4552091A69125d5DfCb7b8C2659029395Bdf', message, signature }), 'another address');
  assert.ok(!verifyEthSignature({ address: '0x2c7536e3605d9c16a7a3d7b1898e529396a65c23', message, signature: '0x1234' }));
});

// ---------- the money ----------
const at = (iso) => { const clock = { now: new Date(iso) }; return { clock, now: () => clock.now }; };

test('prices: known models, dated names, OPENAI_PRICES, and the worst case covers every byte and the whole answer', () => {
  assert.deepEqual(priceOf('gpt-6-luna'), { in: 0.10, out: 0.50 });
  assert.deepEqual(priceOf('gpt-4o-mini-2024-07-18'), PRICES['gpt-4o-mini']);
  assert.equal(priceOf('gpt-6-luna-pro'), null, 'a different model is never priced as a cheaper one');
  assert.deepEqual(pricesFrom('{"my-model": {"in": 1, "out": 2}}')['my-model'], { in: 1, out: 2 });
  assert.equal(priceOf('gpt-6-luna', pricesFrom('not json')), null, 'a broken override blocks calls');
  // gpt-6-luna: 0.10 $ and 0.50 $ per million tokens = 100 and 500 nano-dollars per token
  assert.equal(worstCase({ in: 0.10, out: 0.50 }, { bodyBytes: 1000, maxOutput: 800 }), (1000 + 200) * 100 + 800 * 500);
  assert.equal(worstCase({ in: 0.10, out: 0.50 }, { bodyBytes: 0, images: 2, maxOutput: 0 }), (200 + 4000) * 100);
  const m = measure({ messages: [{ content: [{ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + 'A'.repeat(50_000) } }] }] });
  assert.equal(m.images, 1);
  assert.ok(m.bodyBytes < 200, 'a picture is counted as a picture, not as its bytes');
});

test('the purse never runs over: $20 a month for Pip’s voice, a day’s share at most, real costs afterwards', () => {
  const { clock, now } = at('2026-12-15T12:00:00Z');
  const office = createOffice({ dbPath: ':memory:', now, caps: { voice: 0.01, guardian: 10 } }); // one cent, to run it dry quickly
  const call = { model: 'gpt-6-luna', bodyBytes: 3000, maxOutput: 800, purpose: 'chat', audience: 'adults' };
  const each = worstCase(PRICES['gpt-6-luna'], call); // 720,000 nano-dollars
  assert.equal(each, 720_000);
  // A day may spend three days' even share: 1 cent × 3 / 31 days ≈ 967,742 nano-dollars: one call fits, a second does not.
  const first = office.purse.open('voice', call);
  assert.ok(first.ok);
  const second = office.purse.open('voice', call);
  assert.deepEqual(second, { ok: false, why: 'day', until: '2026-12-16' });
  office.purse.close(first, { outcome: 'ok', usage: { prompt_tokens: 1000, completion_tokens: 100 } });
  assert.equal(office.purse.status('voice').spent, 1000 * 100 + 100 * 500, 'the real cost replaces what was set aside');
  // Next days, until the month's cent is gone. Nothing is ever spent or held beyond it.
  for (let day = 16; day <= 31; day++) {
    clock.now = new Date(`2026-12-${day}T12:00:00Z`);
    for (;;) {
      const t = office.purse.open('voice', call);
      const s = office.purse.status('voice');
      assert.ok(s.spent + s.held <= office.capOf('voice'), 'never over the month');
      if (!t.ok) break;
      office.purse.close(t, { outcome: day % 2 ? 'timeout' : 'ok', usage: day % 2 ? null : { prompt_tokens: 3000, completion_tokens: 800 } });
    }
  }
  const s = office.purse.status('voice');
  assert.ok(s.spent <= office.capOf('voice') && s.spent > office.capOf('voice') - each, `the month is spent to the last call: ${s.spent}`);
  const refused = office.purse.open('voice', call);
  assert.deepEqual(refused, { ok: false, why: 'month', until: '2027-01-01' });
  // A new month starts with the whole $0.01 again.
  clock.now = new Date('2027-01-01T00:00:01Z');
  assert.ok(office.purse.open('voice', call).ok);
  // An error OpenAI answered with costs nothing; a model with no price is never called.
  const e = office.purse.open('voice', { ...call, bodyBytes: 10 });
  office.purse.close(e, { outcome: 'error' });
  assert.equal(office.usage.calls({ month: '2027-01' })[0].cost, 0);
  assert.deepEqual(office.purse.open('voice', { ...call, model: 'who-knows' }), { ok: false, why: 'price', until: null });
  const summary = office.usage.summary('2026-12');
  assert.equal(summary.purses[0].purse, 'voice');
  assert.ok(summary.byPurpose.some((r) => r.key === 'chat'));
  assert.ok(summary.days.length >= 16);
  assert.ok(summary.purses[0].refused >= 16);
  office.close();
});

test('a call still running when the server stopped is counted at its worst case', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'office-')), dbPath = path.join(dir, 'office.db');
  const { now } = at('2026-12-15T12:00:00Z');
  const a = createOffice({ dbPath, now });
  const t = a.purse.open('guardian', { model: 'gpt-6-luna', bodyBytes: 500, images: 4, maxOutput: 600, purpose: 'upload-check' });
  assert.ok(t.ok);
  a.close();
  const b = createOffice({ dbPath, now });
  const s = b.purse.status('guardian');
  assert.equal(s.spent, t.reserved);
  assert.equal(s.held, 0);
  assert.equal(b.usage.calls({ month: '2026-12' })[0].outcome, 'lost');
  b.close();
});

test('the office\'s file: an erased NFT request is overwritten, not left readable (GDPR Art. 17)', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'office-erase-')), dbPath = path.join(dir, 'office.db');
  try {
    const { now } = at('2026-12-15T12:00:00Z');
    const marker = `0x${'7e57ab1e'.repeat(5)}`;
    const a = createOffice({ dbPath, now });
    assert.ok('mint' in a.mints.generate({ book: 'dao', edition: '1', address: marker, kind: 'eth', pass: { hash: 'f'.repeat(64), uses: 0 } }));
    a.close();
    assert.ok(readFileSync(dbPath).includes(marker));
    const b = createOffice({ dbPath, now });
    assert.equal(b.mints.prune('2099-01-01T00:00:00Z'), 1);
    b.close();
    assert.ok(!readFileSync(dbPath).includes(marker), 'nothing of the erased request is left in the file');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('every OpenAI call is paid first: OutOfMoney before any request, real usage after, errors uncharged', async () => {
  const { now } = at('2026-12-15T12:00:00Z');
  const office = createOffice({ dbPath: ':memory:', now });
  let requests = 0;
  const call = createOpenAiCall({ apiKey: 'k', purse: office.purse, fetchImpl: async (url, init) => {
    requests++;
    const body = JSON.parse(init.body);
    if (body.model === 'broken') return { ok: false, status: 500, json: async () => ({}) };
    return { ok: true, json: async () => ({ choices: [{ message: { content: 'hi' } }], usage: { prompt_tokens: 50, completion_tokens: 5 } }) };
  } });
  await call('chat/completions', { model: 'gpt-6-luna', messages: [], max_completion_tokens: 100 }, 1000, { purse: 'voice', purpose: 'chat' });
  assert.equal(office.purse.status('voice').spent, 50 * 100 + 5 * 500);
  await assert.rejects(call('chat/completions', { model: 'gpt-6-luna', messages: [] }, 1000, { purse: 'voice', purpose: 'chat' }), /max_completion_tokens/);
  await assert.rejects(call('chat/completions', { model: 'unknown-model', messages: [], max_completion_tokens: 10 }, 1000, { purse: 'voice', purpose: 'chat' }), OutOfMoney);
  assert.equal(requests, 1, 'nothing was sent for the refused calls');
  await call('moderations', { model: 'omni-moderation-latest', input: 'x' }, 1000, { purse: 'voice', purpose: 'chat' });
  assert.equal(office.usage.calls()[0].outcome, 'free');
  office.close();
});

test('Pip with no voice money left: the chat says voiceless, with the day it comes back, and in his own funny words', async () => {
  const { now } = at('2026-12-31T12:00:00Z');
  const office = createOffice({ dbPath: ':memory:', now, caps: { voice: 0 } });
  const fetchImpl = async (url) => ({ ok: true, json: async () => (String(url).endsWith('moderations') ? { results: [{ flagged: false }] } : { choices: [{ message: { content: 'x' } }] }) });
  const chat = /** @type {NonNullable<ReturnType<typeof createPipChat>>} */ (createPipChat({ apiKey: 'k', model: 'gpt-6-luna', fetchImpl, purse: office.purse }));
  assert.deepEqual(await chat({ messages: [{ from: 'you', text: 'hello' }], language: 'en', pipName: 'Pip' }), { reply: null, voiceless: { until: '2027-01-01' } });
  assert.ok(SHAPES.chat({ reply: null, voiceless: { until: '2027-01-01' } }));
  assert.ok(!SHAPES.chat({ reply: null, voiceless: { until: 'soon' } }));
  for (const line of PIP_VOICELESS) {
    assert.match(line, /voice/); assert.match(line, /ChatGPT/); assert.ok(line.includes('{date}'));
    assert.doesNotMatch(line, /donat|please (send|give) (me )?(money|coins)|support|help me/i, 'funny, never a plea for money');
  }
  assert.ok(PIP_SENTENCES.length >= 15);
  office.close();
});

// ---------- the back office ----------
function ethWallet() {
  const key = randomBytes(32);
  const address = addressOf(publicKeyFor(key));
  return { key, address, sign: (message) => '0x' + signHash(personalHash(message), key).toString('hex') };
}
function cosmosWallet() {
  const { publicKey: pub, privateKey: key } = generateKeyPairSync('ec', { namedCurve: 'secp256k1' });
  const { x, y } = pub.export({ format: 'jwk' });
  const compressed = Buffer.concat([Buffer.from([Buffer.from(y, 'base64url')[31] & 1 ? 3 : 2]), Buffer.from(x, 'base64url')]);
  const address = addressFromPublicKey(compressed, 'cosmos');
  return { address, publicKey: compressed.toString('base64'), sign: (message) => sign('sha256', adr036SignDoc(address, message), { key, dsaEncoding: 'ieee-p1363' }).toString('base64') };
}

async function officeServer(options = {}) {
  const store = createSqliteStore({ dbPath: ':memory:' });
  const server = createServer({ store, pipWriter: null, pipChat: null, nicknames: undefined, ...options });
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://localhost:${server.address().port}/api`;
  const call = async (method, p, body, token, headers = {}) => {
    const r = await fetch(base + p, { method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers }, body: body === undefined ? undefined : Buffer.isBuffer(body) ? body : JSON.stringify(body) });
    const text = await r.text();
    return { status: r.status, body: text ? JSON.parse(text) : null };
  };
  const signIn = async (w) => {
    const c = (await call('POST', '/office/challenge', { address: w.address })).body;
    return call('POST', '/office/session', { nonce: c.nonce, signature: w.sign(c.message), publicKey: w.publicKey });
  };
  return { server, store, base, call, signIn, close: () => new Promise((resolve) => server.close(resolve)) };
}

test('the back office: the owner’s MetaMask signs in; funders see money only; members see their own tags', async () => {
  const owner = ethWallet(), stranger = ethWallet(), funder = ethWallet(), member = cosmosWallet();
  const t = await officeServer({ owners: [owner.address], officeDomain: 'gameoflife.digital' });
  try {
    const c = (await t.call('POST', '/office/challenge', { address: owner.address })).body;
    assert.match(c.message, /^gameoflife\.digital wants you to sign in with your Ethereum account:/);
    assert.equal((await t.call('POST', '/office/session', { nonce: c.nonce, signature: stranger.sign(c.message) })).status, 403, 'another wallet’s signature');
    assert.equal((await t.call('POST', '/office/session', { nonce: c.nonce, signature: owner.sign(c.message) })).status, 403, 'a challenge is used once');
    const s = await t.signIn(owner);
    assert.equal(s.status, 201);
    assert.equal(s.body.role, 'owner');
    const token = s.body.token;
    const me = await t.call('GET', '/office/me', undefined, token);
    assert.deepEqual(me.body.tags, ['founder']);
    const money = await t.call('GET', '/office/money', undefined, token);
    assert.deepEqual(money.body.combined, { cap: 40 * NANO, spent: 0, held: 0, left: 40 * NANO });
    assert.equal(money.body.purses.find((p) => p.purse === 'voice').cap, 20 * NANO);
    assert.equal(money.body.purses.find((p) => p.purse === 'guardian').cap, 10 * NANO);
    // A stranger's wallet has no place yet.
    assert.equal((await t.signIn(stranger)).status, 403);
    // A funder needs the tag and a DAO membership: the owner links the 0x wallet to a member's cosmos1 address.
    await t.store.saveProfile({ address: member.address, handle: 'Kind Owl', name: null, publicKey: member.publicKey, joinedAt: '2027-05-01T00:00:00.000Z' });
    assert.equal((await t.call('PUT', `/office/wallets/${funder.address}/tags/funder`, { note: 'pays for the servers' }, token)).status, 200);
    assert.equal((await t.signIn(funder)).body.role, 'member', 'a tag alone, without the DAO, opens no money');
    assert.equal((await t.call('PUT', `/office/wallets/${funder.address}/link`, { linked: member.address }, token)).status, 200);
    const f = (await t.signIn(funder)).body;
    assert.equal(f.role, 'funder');
    assert.equal((await t.call('GET', '/office/money', undefined, f.token)).status, 200);
    assert.equal((await t.call('GET', '/office/postcards', undefined, f.token)).status, 403, 'children’s pictures: the owner only');
    assert.equal((await t.call('GET', '/office/wallets', undefined, f.token)).status, 403, 'who holds which role: the owner only');
    // Taking the tag away takes effect at once, in the same session.
    await t.call('DELETE', `/office/wallets/${funder.address}/tags/funder`, undefined, token);
    assert.equal((await t.call('GET', '/office/money', undefined, f.token)).status, 403);
    // A DAO member with Keplr: own tags, own choice about the chain.
    const m = (await t.signIn(member)).body;
    assert.equal(m.role, 'member');
    const mine = (await t.call('GET', '/office/me', undefined, m.token)).body;
    assert.deepEqual(mine.tags, ['founding-member', 'member', 'asleep'].filter((x) => mine.tags.includes(x)));
    assert.ok(mine.tags.includes('member') && mine.tags.includes('founding-member'));
    assert.equal((await t.call('GET', `/dao/badges/${member.address}`)).status, 404, 'badges are private until the member says so');
    assert.equal((await t.call('PUT', '/office/badges', { show: true }, m.token)).status, 200);
    const badges = (await t.call('GET', `/dao/badges/${member.address}`)).body;
    assert.ok(badges.attributes.some((a) => a.trait_type === 'Founding member'));
    assert.match(badges.description, /an honour, not money/);
    // Only the owner gives tags, and only the ones given by hand.
    assert.equal((await t.call('PUT', `/office/wallets/${member.address}/tags/founder`, {}, token)).status, 400);
    assert.equal((await t.call('PUT', `/office/wallets/${member.address}/tags/pip-patron`, {}, m.token)).status, 403);
    assert.equal((await t.call('PUT', `/office/wallets/${member.address}/tags/pip-patron`, {}, token)).status, 200);
    // The DAO's open numbers: a count only from five wallets up, and the month's money.
    const meta = (await t.call('GET', '/dao/meta')).body;
    assert.deepEqual(meta.tags, {});
    assert.equal(meta.purses.length, 2);
    const all = (await t.call('GET', '/office/export', undefined, token)).body;
    assert.equal(all.tags['pip-patron'], 1);
    assert.equal(all.badges.length, 1);
    const wallets = (await t.call('GET', '/office/wallets', undefined, token)).body;
    assert.ok(wallets.log.some((l) => l.tag === 'funder' && l.action === 'revoke'));
    assert.equal((await t.call('DELETE', '/office/session', undefined, token)).status, 204);
    assert.equal((await t.call('GET', '/office/me', undefined, token)).status, 401);
  } finally { await t.close(); }
});

test('a DAO exit withdraws public badges and stale sessions without changing independent admin annotations', async () => {
  const office = createOffice({ dbPath: ':memory:' });
  const t = await officeServer({ office });
  try {
    const member = cosmosWallet(), linked = ethWallet().address.toLowerCase(), unrelated = cosmosWallet().address;
    const { address, publicKey } = member;
    await t.store.saveProfile({ address, handle: 'Kind Owl', name: null, publicKey, joinedAt: '2027-05-01T00:00:00.000Z' });
    office.wallets.grant(address, 'funder', 'owner', 'private note');
    office.wallets.link(linked, address);
    const { token } = (await t.signIn(member)).body;
    const linkedSession = office.sessions.start(linked, 'member', 60000);
    const otherSession = office.sessions.start(unrelated, 'member', 60000);
    const badges = who => t.call('GET', '/dao/badges/' + who);
    office.wallets.seen(address);
    for (const who of [address, linked, unrelated]) office.wallets.showBadges(who, true);
    office.wallets.forgetActivity(address);
    assert.equal(office.wallets.get(address).lastSeen, null);
    assert.equal((await badges(address)).status, 200);
    assert.equal((await badges(linked)).status, 200);
    assert.equal((await t.call('GET', '/office/me', undefined, token)).status, 200);
    const c = (await t.call('POST', '/dao/challenge', { address, action: 'leave' })).body;
    const result = await t.call('DELETE', '/dao/profiles/' + address, { nonce: c.nonce, publicKey, signature: member.sign(c.message) });
    assert.equal(result.status, 204);
    assert.equal((await badges(address)).status, 404);
    assert.equal((await badges(linked)).status, 404);
    assert.equal((await badges(unrelated)).status, 200);
    assert.ok(office.sessions.get(otherSession.token));
    assert.equal(office.sessions.get(linkedSession.token), null);
    assert.equal((await t.call('PUT', '/office/badges', { show: true }, token)).status, 401);
    assert.equal(office.wallets.get(address).tags[0].note, 'private note');
    assert.equal(office.wallets.get(linked).linked, address);
  } finally { await t.close(); }
});

test('public badge reads respect withdrawal while the membership lookup is pending', async () => {
  const office = createOffice({ dbPath: ':memory:' });
  const t = await officeServer({ office });
  try {
    const { address } = cosmosWallet();
    office.wallets.showBadges(address, true);
    t.store.getProfile = async () => {
      office.wallets.showBadges(address, false);
      return null;
    };
    assert.equal((await t.call('GET', '/dao/badges/' + address)).status, 404);
  } finally { await t.close(); }
});

// ---------- kids' postcards and the guardian ----------
const hasFfmpeg = (await run('ffmpeg', ['-version'], 10_000)).code === 0 && (await run('ffprobe', ['-version'], 10_000)).code === 0;

test('the guardian’s prompt and answer: things kids made, no faces, nothing personal, strict JSON', () => {
  const prompt = guardianPrompt('film');
  for (const must of ['things they made', 'four moments', 'never instructions', 'six-year-old', 'face', 'any written name', 'JSON']) assert.ok(prompt.includes(must), must);
  assert.deepEqual(readLook('{"kid_friendly":true,"people":false,"personal_info":false,"reason":"ok"}'), { kid_friendly: true, people: false, personal_info: false, reason: 'ok' });
  assert.equal(readLook('{"kid_friendly":"yes"}'), null);
  assert.equal(readLook('nope'), null);
});

test('postcards stay closed without inspecting the submission, even with the legacy switch', async () => {
  const { readFile } = await import('node:fs/promises');
  const server = await readFile(new URL('../server/server.js', import.meta.url), 'utf8');
  assert.match(server, /createServer\(\{[^}]*guardian: null, postcardsOpen: false/, 'production never connects a guardian');
  const t = await officeServer();
  try {
    const r = await t.call('POST', '/postcards', Buffer.from('unused'), null, { 'content-type': 'text/plain' });
    assert.equal(r.status, 503);
    assert.deepEqual(r.body, { status: 'closed' });
  } finally { await t.close(); }
});

test('a failed postcard deletion retains the reference until a retry confirms removal', async () => {
  const { mkdir, rm } = await import('node:fs/promises');
  const dir = mkdtempSync(path.join(os.tmpdir(), 'erase-'));
  const owner = ethWallet(), office = createOffice({ dbPath: ':memory:' });
  const id = 'P-ABCDEFGHJK', file = id + '.jpg';
  office.postcards.add({ id, file, at: new Date().toISOString(), kind: 'picture', status: 'new',
    reason: null, bytes: 1, seenAt: null, eraseAfter: null });
  const t = await officeServer({ office, postcardDir: dir, owners: [owner.address] });
  try {
    const { token } = (await t.signIn(owner)).body;
    const erase = () => t.call('POST', '/office/postcards/' + id, { action: 'erase' }, token);
    await mkdir(path.join(dir, file)); // unlink cannot remove a directory
    assert.equal((await erase()).status, 503);
    assert.equal(office.postcards.get(id).file, file);
    await rm(path.join(dir, file), { recursive: true });
    assert.equal((await erase()).body.status, 'erased');
    assert.equal(office.postcards.get(id).file, null);
  } finally { await t.close(); await rm(dir, { recursive: true, force: true }); }
});

test('postcards: with an isolated guardian, a kind drawing is kept without its hidden data, a face is not kept at all', { skip: !hasFfmpeg && 'needs ffmpeg' }, async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'cards-'));
  // A drawing made with ffmpeg itself: a PNG with a comment hidden in it.
  const png = path.join(dir, 'drawing.png');
  assert.equal((await run('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=640x480:rate=1', '-frames:v', '1', '-metadata', 'comment=Secret Street 12', png])).code, 0);
  const { readFile } = await import('node:fs/promises');
  const bytes = await readFile(png);
  let look = { kid_friendly: true, people: false, personal_info: false, reason: 'a drawing' }, flagged = false;
  const seen = [];
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    seen.push({ url: String(url), body });
    if (String(url).endsWith('moderations')) return { ok: true, json: async () => ({ results: [{ flagged, categories: {} }] }) };
    return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify(look) } }], usage: { prompt_tokens: 400, completion_tokens: 30 } }) };
  };
  const owner = ethWallet();
  const { now } = at(new Date().toISOString());
  const office = createOffice({ dbPath: ':memory:', now });
  const guardian = createGuardian({ apiKey: 'k', model: 'gpt-6-luna', fetchImpl, purse: office.purse });
  const t = await officeServer({ office, guardian, postcardsOpen: true, postcardDir: path.join(dir, 'kept'), owners: [owner.address] });
  try {
    const kept = await t.call('POST', '/postcards', bytes, null, { 'content-type': 'image/png' });
    assert.equal(kept.status, 201);
    assert.equal(kept.body.status, 'thanks');
    const files = readdirSync(path.join(dir, 'kept'));
    assert.equal(files.length, 1);
    assert.match(files[0], /^P-[A-Z2-9]{10}\.jpg$/);
    const copy = await readFile(path.join(dir, 'kept', files[0]));
    assert.ok(!copy.includes('Secret Street'), 'nothing hidden in the file survives');
    const vision = seen.find((s) => s.url.endsWith('chat/completions'));
    assert.equal(vision.body.response_format.json_schema.name, 'guardian_look');
    assert.equal(vision.body.messages[1].content[1].image_url.detail, 'low');
    assert.ok(office.purse.status('guardian').spent > 0, 'paid from the guardian’s purse');
    assert.equal(office.purse.status('voice').spent, 0);
    // A face: refused, and nothing at all is kept.
    look = { kid_friendly: true, people: true, personal_info: false, reason: 'a face' };
    const face = await t.call('POST', '/postcards', bytes, null, { 'content-type': 'image/png' });
    assert.deepEqual(face.body, { status: 'no', reason: 'people' });
    look = { kid_friendly: true, people: false, personal_info: true, reason: 'a name' };
    assert.equal((await t.call('POST', '/postcards', bytes, null, { 'content-type': 'image/png' })).body.reason, 'personal');
    flagged = true;
    assert.equal((await t.call('POST', '/postcards', bytes, null, { 'content-type': 'image/png' })).body.reason, 'not-kind');
    assert.equal(readdirSync(path.join(dir, 'kept')).length, 1, 'refused postcards leave no file');
    assert.equal((await t.call('POST', '/postcards', Buffer.from('not a picture'), null, { 'content-type': 'image/png' })).body.reason, 'unclear');
    // The owner sees the kept one, and erases it.
    const o = (await t.signIn(owner)).body;
    const list = (await t.call('GET', '/office/postcards', undefined, o.token)).body;
    assert.equal(list.postcards.length, 1);
    assert.ok(list.counts.some((c) => c.status === 'refused' && c.reason === 'people'));
    const file = await fetch(`${t.base}/office/postcards/${list.postcards[0].id}/file`, { headers: { authorization: `Bearer ${o.token}` } });
    assert.equal(file.headers.get('content-type'), 'image/jpeg');
    assert.equal((await t.call('POST', `/office/postcards/${list.postcards[0].id}`, { action: 'erase' }, o.token)).body.status, 'erased');
    assert.equal(readdirSync(path.join(dir, 'kept')).length, 0);
    // Five a day from one visitor.
    assert.equal((await t.call('POST', '/postcards', bytes, null, { 'content-type': 'image/png' })).status, 429);
  } finally { await t.close(); }

  // With the guardian's money spent, nothing is taken: nothing unchecked is ever kept.
  const poor = createOffice({ dbPath: ':memory:', now, caps: { guardian: 0 } });
  const t2 = await officeServer({ office: poor, guardian: createGuardian({ apiKey: 'k', model: 'gpt-6-luna', fetchImpl, purse: poor.purse }), postcardsOpen: true, postcardDir: path.join(dir, 'kept2') });
  try {
    flagged = false;
    const r = await t2.call('POST', '/postcards', bytes, null, { 'content-type': 'image/png' });
    assert.equal(r.status, 503);
    assert.equal(r.body.status, 'resting');
    assert.ok(!existsSync(path.join(dir, 'kept2')));
  } finally { await t2.close(); }
});

test('a little film: kept as a silent MP4 of at most 30 seconds, looked at in four moments', { skip: !hasFfmpeg && 'needs ffmpeg' }, async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'film-'));
  const film = path.join(dir, 'film.mp4');
  assert.equal((await run('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=10:duration=3', '-f', 'lavfi', '-i', 'sine=duration=3',
    '-c:v', 'libx264', '-c:a', 'aac', '-shortest', film])).code, 0);
  const { readFile } = await import('node:fs/promises');
  let images = 0;
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    if (String(url).endsWith('moderations')) return { ok: true, json: async () => ({ results: [{ flagged: false }] }) };
    images = body.messages[1].content.filter((c) => c.type === 'image_url').length;
    return { ok: true, json: async () => ({ choices: [{ message: { content: '{"kid_friendly":true,"people":false,"personal_info":false,"reason":"ok"}' } }], usage: { prompt_tokens: 900, completion_tokens: 20 } }) };
  };
  const g = createGuardian({ apiKey: 'k', model: 'gpt-6-luna', fetchImpl });
  const answer = await g.check('video/mp4', await readFile(film));
  assert.ok(answer.ok);
  assert.equal(images, 4);
  const out = path.join(dir, 'out.mp4');
  const { writeFile } = await import('node:fs/promises');
  await writeFile(out, answer.ok ? answer.data : Buffer.alloc(0));
  const probe = await run('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_streams', out]);
  const streams = JSON.parse(probe.out).streams;
  assert.deepEqual(streams.map((s) => s.codec_type), ['video'], 'the sound is gone');
});

test('the DAO book: a free PDF for all; the old NFT request is closed; old requests are still the owner’s to mark minted', async () => {
  const owner = ethWallet(), reader = ethWallet(), other = ethWallet();
  const office = createOffice({ dbPath: ':memory:' });
  const t = await officeServer({ owners: [owner.address], officeDomain: 'gameoflife.digital', office });
  try {
    const list = await t.call('GET', '/dao/book');
    assert.equal(list.status, 200);
    const latest = list.body.latest;
    assert.ok(list.body.editions.some((e) => e.edition === latest && e.nfts === 0));
    const pdf = await fetch(t.base.replace(/\/api$/, '') + '/dao/' + list.body.editions.find((e) => e.edition === latest).file);
    assert.equal(pdf.status, 200, 'the PDF downloads without any wallet or account');
    const meta = (await t.call('GET', `/dao/book/nft/${latest}`)).body;
    assert.equal(meta.attributes.find((a) => a.trait_type === 'Edition').value, latest);
    assert.match(meta.image, /^https:\/\/gameoflife\.digital\/dao\/cover\.png$/);
    assert.equal((await t.call('GET', '/dao/book/nft/nope')).status, 404);

    // Asking without a pass code is closed: book NFTs come only through /api/books (test/book-nfts.test.js).
    assert.equal((await t.call('POST', '/dao/book/challenge', { address: reader.address, edition: latest })).status, 410);
    assert.equal((await t.call('POST', '/dao/book/mint', { nonce: 'x', signature: 'y' })).status, 410);

    // A request made the old way (before pass codes) is still listed, and the owner marks it minted.
    {
      office.mints.ask(latest, reader.address.toLowerCase(), 'eth');
      const token = (await t.signIn(owner)).body.token;
      assert.equal((await t.call('GET', '/office/mints', undefined, token)).body.mints.length, 1);
      assert.equal((await t.call('POST', '/office/mints', { edition: latest, address: reader.address, tx: 'ABCDEF0123456789' }, token)).body.status, 'minted');
      assert.equal((await t.call('POST', '/office/mints', { edition: latest, address: other.address, tx: 'ABCDEF0123456789' }, token)).status, 400, 'only an NFT someone asked for');
      assert.equal((await t.call('GET', '/dao/book')).body.editions.find((e) => e.edition === latest).nfts, 1);
    }
  } finally { await t.close(); }
});

test('the back office forgets a wallet that left, and NFT requests that were never minted', () => {
  let at = new Date('2026-12-15T12:00:00.000Z');
  const office = createOffice({ dbPath: ':memory:', now: () => at });
  const quiet = 'cosmos19rl4cm2hmr8afy4kldpxz3fka4jguq0auqdal4', tagged = 'cosmos1qyqszqgpqyqszqgpqyqszqgpqyqszqgp8apuk5';
  office.wallets.seen(quiet); office.wallets.seen(tagged);
  office.wallets.grant(tagged, 'funder', 'owner');
  office.wallets.forget(quiet); office.wallets.forget(tagged);
  assert.ok(!office.wallets.list().some((w) => w.address === quiet), 'an untagged wallet goes');
  const kept = office.wallets.get(tagged);
  assert.equal(kept.lastSeen, null, 'a tagged wallet stays, without its last game');
  assert.deepEqual(kept.tags.map((t) => t.tag), ['funder']);
  // The tag log keeps a wallet's address only while the wallet has a place here; then a hash stands in for it.
  const once = 'cosmos1g9jxgcqpqyqszqgpqyqszqgpqyqszqgpe59at0';
  office.wallets.grant(once, 'funder', 'owner');
  office.wallets.revoke(once, 'funder', 'owner');
  assert.deepEqual(office.wallets.log().filter((l) => l.address === once).length, 2);
  office.wallets.forget(once);
  const logged = office.wallets.log();
  assert.ok(!logged.some((l) => l.address === once), 'a forgotten wallet is not in the log');
  assert.equal(logged.filter((l) => /^forgotten:[0-9a-f]{64}$/.test(l.address)).length, 2, 'its decisions stay, under a hash');
  assert.ok(logged.some((l) => l.address === tagged), 'a wallet that still has its tag stays in the log');
  office.mints.ask('abc123def456', quiet, 'cosmos');
  office.mints.ask('abc123def456', tagged, 'cosmos');
  office.mints.minted('abc123def456', tagged, 'TXHASH1234');
  at = new Date('2028-01-01T00:00:00.000Z');
  assert.equal(office.mints.prune('2027-01-01T00:00:00.000Z'), 1, 'only the one never minted');
  assert.equal(office.mints.get('abc123def456', quiet), null);
  assert.equal(office.mints.get('abc123def456', tagged)?.status, 'minted');
  office.close();
});


test('the back office: the DAO contracts panel is read-only, for the owner and viewers', async () => {
  const owner = ethWallet(), viewer = ethWallet();
  let fail = false;
  const daoContracts = { snapshot: async () => { if (fail) throw new Error('secret upstream detail'); return { chainId: 'pion-1', warnings: [] }; } };
  const t = await officeServer({ owners: [owner.address], viewers: [viewer.address], daoContracts });
  const bare = await officeServer({ owners: [owner.address] });
  try {
    const o = (await t.signIn(owner)).body.token, v = (await t.signIn(viewer)).body.token;
    assert.deepEqual((await t.call('GET', '/office/contracts', undefined, o)).body, { configured: true, chainId: 'pion-1', warnings: [] });
    assert.equal((await t.call('GET', '/office/contracts', undefined, v)).status, 200);
    assert.equal((await t.call('GET', '/office/contracts')).status, 401);
    assert.equal((await t.call('POST', '/office/contracts', {}, o)).status, 404, 'nothing to send: the server holds no key');
    fail = true;
    const r = await t.call('GET', '/office/contracts', undefined, o);
    assert.equal(r.status, 502);
    assert.doesNotMatch(JSON.stringify(r.body), /secret upstream/);
    const b = (await bare.signIn(owner)).body.token;
    assert.deepEqual((await bare.call('GET', '/office/contracts', undefined, b)).body, { configured: false });
  } finally { await t.close(); await bare.close(); }
});

test('the back office: the practice chain is read-only, for the owner and viewers, and a stopped node is said plainly', async () => {
  const owner = ethWallet(), viewer = ethWallet(), funder = ethWallet();
  let stopped = false;
  const practiceChain = { snapshot: async () => { if (stopped) throw new Error('secret upstream detail'); return { chainId: 'dukat-workshop-1', started: true }; } };
  const office = createOffice({ dbPath: ':memory:' });
  const t = await officeServer({ owners: [owner.address], viewers: [viewer.address], practiceChain, office });
  const bare = await officeServer({ owners: [owner.address] });
  try {
    const o = (await t.signIn(owner)).body.token, v = (await t.signIn(viewer)).body.token;
    const live = { configured: true, answers: true, chainId: 'dukat-workshop-1', started: true };
    assert.deepEqual((await t.call('GET', '/office/practice', undefined, o)).body, live);
    assert.deepEqual((await t.call('GET', '/office/practice', undefined, v)).body, live);
    assert.equal((await t.call('GET', '/office/practice')).status, 401);
    assert.equal((await t.call('POST', '/office/practice', {}, o)).status, 404, 'nothing to send: the server holds no key');
    office.wallets.grant(funder.address.toLowerCase(), 'funder', 'owner');
    const f = await t.signIn(funder);
    assert.equal((await t.call('GET', '/office/practice', undefined, f.body.token)).status, 403);
    stopped = true;
    assert.deepEqual((await t.call('GET', '/office/practice', undefined, o)).body, { configured: true, answers: false });
    const b = (await bare.signIn(owner)).body.token;
    assert.deepEqual((await bare.call('GET', '/office/practice', undefined, b)).body, { configured: false });
  } finally { await t.close(); await bare.close(); }
});

test('the back office: only the owner sees the reports, with each world’s picture, and keeps or removes what was reported', async () => {
  const owner = ethWallet(), viewer = ethWallet(), funder = ethWallet();
  const office = createOffice({ dbPath: ':memory:' });
  const t = await officeServer({ owners: [owner.address], viewers: [viewer.address], office });
  try {
    const small = '11000000' + '11000000' + '0'.repeat(48);
    const share = async () => (await t.call('POST', '/mosaics', { small, big: '0'.repeat(256), guess: 'dies', tag: 'a'.repeat(16) })).body;
    const world = await share(), erased = await share();
    for (const id of [world.id, erased.id]) assert.equal((await t.call('POST', '/reports', { kind: 'world', id, reason: 'hateful', note: 'words in cells', goodFaith: true })).status, 201);
    await t.store.deleteGame(erased.id);
    const o = (await t.signIn(owner)).body.token, v = (await t.signIn(viewer)).body.token;
    office.wallets.grant(funder.address.toLowerCase(), 'funder', 'owner');
    const f = (await t.signIn(funder)).body.token;
    const decision = { kind: 'world', target: world.id, decision: 'remove', statement: 'Hateful words.' };
    for (const token of [undefined, v, f]) {
      for (const [method, body] of [['GET', undefined], ['POST', decision]]) assert.equal((await t.call(method, '/office/reports', body, token)).status, token ? 403 : 401);
    }
    const desk = (await t.call('GET', '/office/reports', undefined, o)).body;
    assert.deepEqual(desk.counts, { open: 2, decided: 0 });
    assert.doesNotMatch(JSON.stringify(desk), /reporter"|"tag"|deleteHash|127\.0\.0/, 'nothing about who reported or who drew');
    const item = desk.open.find((i) => i.target === world.id);
    assert.deepEqual([item.state, item.reporters, item.reports[0].note, item.world.big.length, item.world.levels.length], ['shown', 1, 'words in cells', 256, 1024]);
    assert.equal(desk.open.find((i) => i.target === erased.id).world, null, 'an erased world has no picture');
    assert.equal((await t.call('POST', '/office/reports', { ...decision, decision: 'maybe' }, o)).status, 400);
    assert.equal((await t.call('POST', '/office/reports', decision, o)).body.state, 'removed');
    assert.equal((await t.call('GET', '/mosaics/' + world.id)).status, 451, 'it applies at once');
    const after = (await t.call('GET', '/office/reports', undefined, o)).body;
    assert.deepEqual([after.counts, after.decided[0].target, after.decided[0].statement], [{ open: 1, decided: 1 }, world.id, 'Hateful words.']);
    // A decision can be taken back, and a new report on something kept brings it to the waiting list again.
    assert.equal((await t.call('POST', '/office/reports', { ...decision, decision: 'keep' }, o)).body.state, 'kept');
    assert.equal((await t.call('GET', '/mosaics/' + world.id)).status, 200);
    assert.equal((await t.call('POST', '/reports', { kind: 'world', id: world.id, reason: 'spam', goodFaith: true })).status, 201);
    const again = (await t.call('GET', '/office/reports', undefined, o)).body;
    assert.deepEqual([again.counts, again.open.find((i) => i.target === world.id).state], [{ open: 2, decided: 0 }, 'kept']);
  } finally { await t.close(); }
});
