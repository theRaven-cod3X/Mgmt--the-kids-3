import test from 'node:test';
import assert from 'node:assert/strict';
import { gameGroups, publicNumber, savedFriends } from '../public/gallery-order.js';
import { inEveryLanguage } from '../public/i18n.js';

const published = (id, day, userId, generations) => ({
  id, createdAt: '2026-03-0' + day, userId, name: 'Poppy', levels: '123', generations,
});
const device = { id: 'local', at: '2026-03-04T10:00:00Z', generations: 11, levels: '123' };
const mine = '1_111111', friend = '2_222222';
const friends = savedFriends([friend]);

test('A friend is a public player number saved on purpose, never a matching name or a hidden author', () => {
  for (const value of ['Poppy', '22_00', '1_1111111', '_222222', null, [], {}]) {
    assert.equal(publicNumber(published('x', 1, value, 12)), null);
  }
  assert.equal(publicNumber({ ...published('z', 1, friend, 7), name: null }), null);
  assert.equal(publicNumber({ ...device, userId: friend, name: 'Poppy' }), null);
  assert.deepEqual([...savedFriends([friend, friend, 'Poppy', null])], [friend]);
  assert.equal(savedFriends('invalid').size, 0);
  const games = [published('a', 1, friend, 20), published('b', 1, null, 30), published('c', 1, mine, 30),
  published('d', 1, '3_333333', 40), { ...published('e', 1, friend, 9), name: null }];
  const rows = gameGroups([device], games, mine, friends, 'newest');
  assert.deepEqual(rows.map(row => row.scope), ['mine', 'friends', 'others', 'mine', 'others', 'others']);
  assert.ok(gameGroups([], games, null, new Set(), 'newest').every(row => row.scope === 'others'));
});

test('Local copies take precedence across public pages and sorts preserve the public day’s order', () => {
  const games = [published('local', 4, mine, 11), published('first', 5, friend, 20), published('second', 5, null, 7),
  published('first', 5, friend, 20), published('old', 1, null, 31), { ...published('missing', 6, mine, 33), levels: '' }];
  const ids = order => gameGroups([device], games, mine, friends, order).map(r => r.game.id);
  assert.deepEqual(ids('newest'), ['first', 'second', 'local', 'old']);
  assert.deepEqual(ids('oldest'), ['old', 'local', 'first', 'second']);
  assert.deepEqual(ids('generations'), ['old', 'first', 'local', 'second']);
  assert.equal(gameGroups([device], games, mine, friends, 'newest')[2].game, device);
  const duel = { ...device, versus: true };
  assert.equal(gameGroups([duel], [], mine, friends, 'newest')[0].scope, 'mine');
  assert.deepEqual(gameGroups([], [duel], mine, friends, 'newest'), []);
  assert.deepEqual(gameGroups([], [], null, new Set(), 'newest'), []);
});

test('Gallery, invitation, local follow and registration words are available in all game languages', () => {
  for (const line of ['All games', 'Played by me', 'Other players', 'Newest first', 'Oldest first', 'Most generations',
    'Sort loaded games', 'Remove friend', 'Friends are public player numbers you save on this device. Nobody is notified.',
    'Open a public mosaic and choose Add a friend to see their games here.', 'No matches in the games loaded so far.',
    'Sign in or register', 'Player number', 'No games here yet.', 'Game from an invitation']) {
    assert.equal(Object.keys(inEveryLanguage(line)).length, 35, line);
  }
});
