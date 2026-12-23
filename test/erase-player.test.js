import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Sent together, the account could go first: its session was over, the games' request was refused, and the player was
// told that erasing had failed.
test('a player’s games are erased before the account whose session allows it', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const games = app.indexOf('api.erasePlayer(me.tag, me.session)'), account = app.indexOf('api.deleteAccount(me.session)');
  assert.ok(games > 0 && account > games);
  assert.match(app.slice(games, account), /if \(me\.session && results\.every\(/);
});
