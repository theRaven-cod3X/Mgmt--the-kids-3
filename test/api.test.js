// The checking goes both ways: the browser checks every answer of the server before the game uses it (public/api.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { SHAPES, api } from '../public/api.js';
import { PIP_FAQ } from '../public/pip-chat.js';
import { createServer } from '../server/server.js';

const MOSAIC = { id: 'L-ABC234', guess: 'lives', alive: true, right: true, generations: 12, levels: '0123401234', createdAt: '2026-12-14T10:00:00.000Z',
  proof: 'a'.repeat(64), crypto: false, name: null, userId: null, level: 0, size: 32, parent: null, team: 'red' };

test('a game in the server’s answer must be a real game, and its verdict must follow from its own facts', () => {
  assert.equal(SHAPES.mosaic(MOSAIC), true);
  assert.equal(SHAPES.mosaic({ ...MOSAIC, right: false }), false, 'says it lives, the guess was lives, yet "wrong"');
  assert.equal(SHAPES.mosaic({ ...MOSAIC, guess: 'dies', right: false }), true);
  assert.equal(SHAPES.mosaic({ ...MOSAIC, id: '../accounts/x' }), false);
  assert.equal(SHAPES.mosaic({ ...MOSAIC, id: '<img src=x onerror=alert(1)>' }), false);
  assert.equal(SHAPES.mosaic({ ...MOSAIC, levels: '01239' }), false);
  assert.equal(SHAPES.mosaic({ ...MOSAIC, generations: -1 }), false);
  assert.equal(SHAPES.mosaic({ ...MOSAIC, proof: 'nope' }), false);
  assert.equal(SHAPES.mosaic({ ...MOSAIC, name: 'x'.repeat(41) }), false);
  for (const junk of [null, undefined, 'text', 42, [], [MOSAIC]]) assert.equal(SHAPES.mosaic(junk), false);
  assert.equal(SHAPES.saved({ ...MOSAIC, deleteToken: 'b'.repeat(32), pip: null }), true);
  assert.equal(SHAPES.saved({ ...MOSAIC, deleteToken: 'short', pip: null }), false);
  assert.equal(SHAPES.page({ mosaics: [MOSAIC, MOSAIC], next: null }), true);
  assert.equal(SHAPES.page({ mosaics: [MOSAIC, { ...MOSAIC, alive: 'yes' }], next: null }), false, 'one bad game spoils the page');
  assert.equal(SHAPES.page({ mosaics: 'all of them', next: null }), false);
});

test('sign-in, the bot check, chat and the rest are checked the same way', () => {
  const signIn = { session: 's'.repeat(43), expiresAt: '2027-01-13T10:00:00.000Z', tag: '0123456789abcdef', userId: '0_123456', human: 'possibly-human', created: true };
  assert.equal(SHAPES.signIn(signIn), true);
  assert.equal(SHAPES.signIn({ ...signIn, tag: 'someone-elses' }), false);
  assert.equal(SHAPES.signIn({ ...signIn, session: 'x' }), false);
  assert.equal(SHAPES.signIn({ ...signIn, userId: 'admin' }), false);
  assert.equal(SHAPES.verdict({ verdict: 'possibly-human', proof: 'p' }), true);
  assert.equal(SHAPES.verdict({ verdict: 'certainly-human', proof: 'p' }), false);
  assert.equal(SHAPES.config({ turnstileSiteKey: null, googleClientId: null, accountsRequired: true }), true);
  assert.equal(SHAPES.config({ turnstileSiteKey: null, googleClientId: null, accountsRequired: 'yes' }), false);
  assert.equal(SHAPES.chat({ reply: 'Hi!' }), true);
  assert.equal(SHAPES.chat({ reply: null }), true);
  assert.equal(SHAPES.chat({ moderated: 'care' }), true);
  assert.equal(SHAPES.chat({ reply: 'x'.repeat(601) }), false);
  assert.equal(SHAPES.chat({ moderated: 'whatever' }), false);
  assert.equal(SHAPES.leaderboard({ players: [{ handle: 'BraveOwl_0_123456', named: false, wins: 3, games: 5 }] }), true);
  assert.equal(SHAPES.leaderboard({ players: [{ handle: 'BraveOwl_0_123456', named: false, wins: 6, games: 5 }] }), false, 'more wins than games');
  assert.equal(SHAPES.erased({ erased: 2 }), true);
  assert.equal(SHAPES.erased({ erased: 'all' }), false);
  assert.equal(SHAPES.ledgerProof({ id: 'L-ABC234', day: '2026-12-14', proof: 'a'.repeat(64), root: 'b'.repeat(64), closed: true, path: [{ side: 'left', hash: 'c'.repeat(64) }], anchor: null }), true);
  assert.equal(SHAPES.ledgerProof({ id: 'L-ABC234', day: '2026-12-14', proof: 'a'.repeat(64), root: 'b'.repeat(64), closed: true, path: [{ side: 'up', hash: 'c'.repeat(64) }], anchor: null }), false);
});

test('score views reject malformed rankings, missing teams and contradictory totals', () => {
  const game = { games: 1, wins: 1 }, none = { games: 0, wins: 0 };
  const valid = { games: 2, worldWins: 1, pipWins: 1,
    teams: { red: game, green: none, blue: none },
    pip: { betContinues: game, betDiesOut: { games: 1, wins: 0 } },
    values: [{ value: 'health', players: 1 }],
  };
  assert.equal(SHAPES.world(valid), true, 'untagged teams and suppressed answers need not add up');
  for (const patch of [
    { games: 3 }, { games: Number.MAX_SAFE_INTEGER + 1 }, { worldWins: 2 },
    { teams: {} }, { teams: { ...valid.teams, green: game } }, { teams: { ...valid.teams, blue: null } },
    { pip: {} }, { pip: { ...valid.pip, betDiesOut: game } },
    { values: [null] }, { values: [...valid.values, ...valid.values] },
    { values: [{ value: 'unknown', players: 1 }] }, { values: [{ value: 'love', players: -1 }] },
  ]) assert.equal(SHAPES.world({ ...valid, ...patch }), false);
  for (const patch of [{ named: undefined }, { handle: ' ' }, { games: Number.MAX_SAFE_INTEGER + 1 }]) {
    assert.equal(SHAPES.leaderboard({ players: [{ handle: 'Fern', named: false, ...game, ...patch }] }), false);
  }
});

test('every answer the real server gives passes the browser’s checks, and a wrong one is refused like a failed request', async () => {
  const server = createServer({ dbPath: ':memory:', pipWriter: null });
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://localhost:${server.address().port}/api`, realFetch = globalThis.fetch;
  // the browser's api calls a relative address; here they are sent to the test server
  globalThis.fetch = (url, init) => realFetch(String(url).startsWith('http') ? url : base + String(url).replace(/^\/api/, ''), { ...init, headers: { origin: new URL(base).origin, ...init?.headers } });
  try {
    const cells = (n, k) => { const c = Array(n * n).fill(0); for (let i = 0; i < k; i++) c[i] = 1; return c.join(''); };
    const saved = await api.saveGame({ small: cells(8, 4), big: cells(16, 0), guess: 'lives', tag: '0123456789abcdef', team: 'green' });
    assert.match(saved.id, /^L-/);
    assert.equal((await api.getMosaic(saved.id)).id, saved.id);
    assert.equal((await api.listMosaics()).mosaics.length, 1);
    assert.equal((await api.leaderboard()).players.length, 1);
    assert.equal((await api.world()).games, 1);
    assert.equal((await api.ledgerProof(saved.id)).id, saved.id);
    assert.equal((await api.chainStatus()).enabled, false);
    assert.equal((await api.config()).accountsRequired, false);
    assert.equal((await api.humanCheck({ ai: true })).verdict, 'ai');
    assert.equal((await api.checkNickname('Brave Owl')).ok, true);
    assert.match((await api.reservePlayerId()).id, /^\d+_\d{6}$/);
    const topic = PIP_FAQ[0];
    assert.deepEqual(await api.pipChat([{ from: 'you', text: topic.question }], 'en'), { reply: topic.answer, topic: topic.id, next: topic.next });
    assert.equal((await api.erasePlayer('0123456789abcdef')).erased, 1);
    // a server (or anything in between) that answers with a wrong game is not believed
    globalThis.fetch = async () => new Response(JSON.stringify({ id: saved.id, guess: 'lives', alive: false, right: true, generations: 3, levels: '0', proof: 'a'.repeat(64), crypto: false }), { status: 200 });
    await assert.rejects(api.getMosaic(saved.id), (error) => error.status === 502);
    globalThis.fetch = async () => new Response('"hello"', { status: 200 });
    await assert.rejects(api.config(), /does not understand/);
  } finally { globalThis.fetch = realFetch; server.close(); }
});
