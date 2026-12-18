import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../server/server.js';

const asked = [];
const pipWriter = async (facts) => { asked.push(facts); if (facts.guess === 'lives') throw new Error('service down'); return 'I bet on the dark, and your block just sat there glowing.'; };
const server = createServer({ dbPath: ':memory:', adminToken: 'secret', pipWriter, minGroup: 1 });
await new Promise((resolve) => server.listen(0, resolve));
const base = `http://localhost:${server.address().port}`;
test.after(() => server.close());

const block = '11000000' + '11000000' + '0'.repeat(48); // a 2 x 2 block: lives for ever
const post = (body) => fetch(base + '/api/mosaics', { method: 'POST', body: JSON.stringify(body) });

test('the server decides the game and stores it', async () => {
  const res = await post({ small: block, big: '0'.repeat(256), guess: 'dies', answers: { ageGroup: '25-44', value: 'peace', country: 'CZ' }, wallet: 'not-a-wallet' });
  assert.equal(res.status, 201);
  const game = await res.json();
  assert.equal(game.alive, true);
  assert.equal(game.right, false);
  assert.match(game.id, /^L-[A-Z2-9]{6}$/);
  assert.equal(game.levels.length, 1024);

  const list = await (await fetch(base + '/api/mosaics')).json();
  assert.equal(list.mosaics.length, 1);
  assert.deepEqual(Object.keys(list.mosaics[0]).sort(), ['alive', 'big', 'createdAt', 'crypto', 'generations', 'guess', 'id', 'level', 'levels', 'name', 'parent', 'proof', 'right', 'size', 'small', 'team', 'userId']);
  assert.equal(list.mosaics[0].crypto, false); // 'not-a-wallet' is not an address
  assert.equal(list.mosaics[0].name, null);

  const one = await (await fetch(`${base}/api/mosaics/${game.id}`)).json();
  assert.equal(one.small, block);
  assert.equal('wallet' in one || 'value' in one || 'ageGroup' in one, false);

  const stats = await (await fetch(base + '/api/stats', { headers: { 'x-admin-token': 'secret' } })).json();
  assert.deepEqual(stats.value, [{ value: 'peace', games: 1 }]);
  assert.equal('country' in stats, false); // country is no longer collected
  assert.equal((await fetch(base + '/api/stats')).status, 403);

  assert.equal((await fetch(`${base}/api/mosaics/${game.id}`, { method: 'DELETE', headers: { 'x-delete-token': 'wrong' } })).status, 403);
  assert.equal((await fetch(`${base}/api/mosaics/${game.id}`, { method: 'DELETE', headers: { 'x-delete-token': game.deleteToken } })).status, 204);
  assert.equal((await fetch(`${base}/api/mosaics/${game.id}`)).status, 404);
});

test('bad games are refused', async () => {
  assert.equal((await post({ small: '1', big: '0'.repeat(256), guess: 'lives' })).status, 400);
  assert.equal((await post({ small: block, big: '0'.repeat(256), guess: 'maybe' })).status, 400);
  assert.equal((await fetch(base + '/api/mosaics', { method: 'POST', body: '{nope' })).status, 400);
});

test('the site is served and paths cannot escape public/', async () => {
  assert.equal((await fetch(base + '/')).status, 200);
  assert.notEqual((await fetch(base + '/..%2Fpackage.json')).status, 200);
});

test('Pip replies with facts about the game only, and a failing AI service does not break the game', async () => {
  asked.length = 0;
  const youth = await post({ small: block, big: '0'.repeat(256), guess: 'dies', answers: { ageGroup: '16-17' } });
  assert.equal(youth.status, 403);
  assert.deepEqual(asked, []);
  const lost = await (await post({ small: block, big: '0'.repeat(256), guess: 'dies', language: 'cs', answers: { ageGroup: '25-44' }, wallet: 'cosmos1' + 'a'.repeat(38) })).json();
  assert.equal(lost.pip, 'I bet on the dark, and your block just sat there glowing.');
  assert.deepEqual(asked[0], { guess: 'dies', right: false, generations: 1, ending: 'still', startPopulation: 4, population: 4, ageGroup: '25-44', language: 'cs' });

  const res = await post({ small: block, big: '0'.repeat(256), guess: 'lives' });
  assert.equal(res.status, 201);
  assert.equal((await res.json()).pip, null);
});

test('the leaderboard ranks players by wins under made-up names and never reveals their tags', async () => {
  const ada = 'a'.repeat(16), bob = 'b'.repeat(16);
  for (const guess of ['lives', 'lives', 'dies']) await post({ small: block, big: '0'.repeat(256), guess, tag: ada });
  await post({ small: block, big: '0'.repeat(256), guess: 'lives', tag: bob });
  await post({ small: block, big: '0'.repeat(256), guess: 'lives', tag: 'not a tag' });
  const text = await (await fetch(base + '/api/leaderboard')).text();
  const board = JSON.parse(text).players;
  assert.deepEqual(board.map((p) => [p.wins, p.games]), [[2, 3], [1, 1]]);
  assert.match(board[0].handle, /^[A-Z][a-z]+ [A-Z][a-z]+ \d\d$/);
  assert.equal(text.includes(ada) || text.includes(bob), false);
});

test('the world scoreboard counts every game and one shared answer per player', async () => {
  const before = await (await fetch(base + '/api/world')).json();
  const cy = 'c'.repeat(16), di = 'd'.repeat(16);
  await post({ small: block, big: '0'.repeat(256), guess: 'lives', tag: cy, answers: { value: 'animals' } });
  await post({ small: block, big: '0'.repeat(256), guess: 'dies', tag: cy, answers: { value: 'peace' } }); // changed their mind
  await post({ small: block, big: '0'.repeat(256), guess: 'dies', tag: di, answers: { value: 'peace' } });
  await post({ small: block, big: '0'.repeat(256), guess: 'dies', tag: di }); // stopped sharing: drops out of the totals
  const after = await (await fetch(base + '/api/world')).json();
  assert.equal(after.games - before.games, 4);
  assert.equal(after.worldWins - before.worldWins, 1);
  assert.equal(after.pipWins - before.pipWins, 3);
  assert.equal(after.pip.betContinues.games + after.pip.betDiesOut.games, after.games);
  assert.equal(after.pip.betContinues.wins + after.pip.betDiesOut.wins, after.pipWins);
  const peace = (w) => (w.values.find((v) => v.value === 'peace') || { players: 0 }).players;
  assert.equal(peace(after) - peace(before), 1);
  assert.equal(after.values.some((v) => v.value === 'animals' && v.players > 0), false);
});

test('a malformed address or body is refused without stopping the server', async () => {
  const { request } = await import('node:http');
  const status = await new Promise((resolve) => request({ port: server.address().port, path: '//', method: 'GET' }, (res) => { res.resume(); resolve(res.statusCode); }).end());
  assert.equal(status, 400);
  assert.equal((await fetch(base + '/api/mosaics', { method: 'POST', body: 'null' })).status, 400);
  assert.equal((await post({ small: [block], big: '0'.repeat(256), guess: 'lives' })).status, 400);
  assert.equal((await post({ small: block, big: '0'.repeat(256), guess: 'lives', language: 'constructor' })).status, 201);
  assert.equal((await fetch(base + '/%E0%A4%A')).status, 400);
  assert.equal((await fetch(base + '/api/mosaics')).status, 200);
});

test('erasing a player removes every game they sent, however many', async () => {
  const eve = 'e'.repeat(16);
  for (let i = 0; i < 3; i++) await post({ small: block, big: '0'.repeat(256), guess: 'lives', tag: eve, wallet: 'cosmos1' + 'q'.repeat(38) });
  const before = (await (await fetch(base + '/api/world')).json()).games;
  const res = await fetch(`${base}/api/players`, { method: 'DELETE', headers: { 'x-player-tag': eve } });
  assert.deepEqual(await res.json(), { erased: 3 });
  assert.equal((await (await fetch(base + '/api/world')).json()).games, before - 3);
  assert.equal((await fetch(base + '/api/players', { method: 'DELETE', headers: { 'x-player-tag': 'nope' } })).status, 400);
  assert.equal((await post({ small: block, big: '0'.repeat(256), guess: 'lives', tag: 1234567890123456 })).status, 201); // a numeric tag is ignored, not stored
});

test('an answer chosen by fewer players than the threshold is not published', async () => {
  const strict = createServer({ dbPath: ':memory:', pipWriter: null });
  await new Promise((resolve) => strict.listen(0, resolve));
  const url = `http://localhost:${strict.address().port}`;
  await fetch(url + '/api/mosaics', { method: 'POST', body: JSON.stringify({ small: block, big: '0'.repeat(256), guess: 'lives', tag: 'f'.repeat(16), answers: { value: 'money' } }) });
  assert.deepEqual((await (await fetch(url + '/api/world')).json()).values, []);
  strict.close();
});

test('every response carries the security headers', async () => {
  for (const address of ['/', '/app.js', '/api/mosaics', '/api/nothing', '/no-such-file']) {
    const res = await fetch(base + address);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff', address);
    assert.equal(res.headers.get('referrer-policy'), 'no-referrer', address);
    assert.equal(res.headers.get('x-frame-options'), 'DENY', address);
    assert.match(res.headers.get('permissions-policy'), /camera=\(\)/, address);
    assert.match(res.headers.get('content-security-policy'), /script-src 'self' https:\/\/challenges.cloudflare.com https:\/\/accounts.google.com\/gsi\/client;.*frame-ancestors 'none'/, address);
  }
});

test('the page is always checked again, other files are kept for a few minutes, and an unchanged file is answered with 304', async () => {
  const page = await fetch(base + '/');
  assert.equal(page.headers.get('cache-control'), 'no-cache');
  const script = await fetch(base + '/life.js');
  assert.equal(script.headers.get('cache-control'), 'public, max-age=300');
  const etag = script.headers.get('etag');
  assert.match(etag, /^"[\w-]+"$/);
  const again = await fetch(base + '/life.js', { headers: { 'if-none-match': etag } });
  assert.equal(again.status, 304);
  assert.equal(await again.text(), '');
  assert.equal((await fetch(base + '/life.js', { headers: { 'if-none-match': '"something-else"' } })).status, 200);
  assert.equal((await fetch(base + '/api/mosaics')).headers.get('cache-control'), 'no-store');
});

test('a body that is too large is refused with 413', async () => {
  const res = await fetch(base + '/api/mosaics', { method: 'POST', body: JSON.stringify({ small: block, big: '0'.repeat(256), guess: 'lives', padding: 'x'.repeat(100_000) }) });
  assert.equal(res.status, 413);
  assert.equal((await post({ small: block, big: '0'.repeat(256), guess: 'lives' })).status, 201); // the server carries on
});

test('Pip is asked only so many times in one UTC day, then again the next day', async () => {
  let clock = new Date('2026-12-12T23:59:00Z'), calls = 0;
  const capped = createServer({ dbPath: ':memory:', pipWriter: async () => { calls++; return 'Hello from Pip.'; }, pipDailyCap: 2, now: () => clock });
  await new Promise((resolve) => capped.listen(0, resolve));
  const url = `http://localhost:${capped.address().port}/api/mosaics`;
  const play = async () => { const res = await fetch(url, { method: 'POST', body: JSON.stringify({ small: block, big: '0'.repeat(256), guess: 'dies' }) }); assert.equal(res.status, 201); return (await res.json()).pip; };
  assert.deepEqual([await play(), await play(), await play(), await play()], ['Hello from Pip.', 'Hello from Pip.', null, null]);
  assert.equal(calls, 2);
  clock = new Date('2026-12-13T00:00:30Z'); // a new UTC day
  assert.equal(await play(), 'Hello from Pip.');
  assert.equal(calls, 3);
  capped.close();
});
