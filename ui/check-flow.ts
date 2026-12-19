// Run from the UI check on Node 22.17+ or 24+. The production Node program
// never imports TypeScript or requires a Svelte toolchain.
import assert from 'node:assert/strict';
import test from 'node:test';
import { INVITE_GAMES } from '../public/invite-code.js';
import { back, choices, firstScreen, incoming, title, type InviteOptions, type PrivateTicket } from './src/lib/model.ts';

const guest: InviteOptions = {
  unlocked: false,
  client: () => { throw Error('Navigation must not start an account request'); },
  signIn: () => assert.fail('Navigation must not select a player'),
  play: () => assert.fail('Opening a link must not start play')
};

test('every activity appears once and keeps its published name', () => {
  assert.deepEqual([...choices].sort(), [...INVITE_GAMES].sort());
  assert.equal(new Set(choices.map(title)).size, choices.length);
  for (const id of choices) assert.ok(title(id));
});

test('opening a link requires a second action and Back discards the private code', () => {
  assert.deepEqual(firstScreen(guest), { kind: 'choose' });
  assert.deepEqual(firstScreen({ ...guest, incoming: 'invalid' }), { kind: 'receive' });
  const step = firstScreen({ ...guest, incoming: { kind: 'private', code: 'fixture' } });
  assert.deepEqual(step, { kind: 'private', code: 'fixture' });
  assert.deepEqual(back(step), { kind: 'receive' });
  for (const kind of ['public', 'offline'] as const) {
    const start = incoming({ kind, board: { game: 'comet', seed: 33 } });
    assert.equal(start.kind, 'ready');
    assert.deepEqual(back(start), { kind: 'receive' });
  }
});

test('cancel confirmation returns to the right ticket or composer without reissuing it', () => {
  const previous: PrivateTicket = { mode: 'private', code: 'fixture', expiresAt: '2026-01-01T00:00:00Z' };
  const ticket = back({ kind: 'cancel', previous });
  assert.deepEqual(ticket, { kind: 'ticket', ticket: previous });
  assert.deepEqual(back({ kind: 'ready', back: ticket }), ticket);
  assert.deepEqual(back(ticket), firstScreen(guest));
  const form = back({ kind: 'cancel' });
  assert.deepEqual(form, firstScreen({ ...guest, createPrivate: true }));
  assert.deepEqual(back(form), firstScreen(guest));
});
