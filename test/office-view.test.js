import test from 'node:test';
import assert from 'node:assert/strict';
import { officeView, officeCounts } from '../public/office-view.js';

test('the adult desk only loads the panels appropriate to the current role', () => {
  for (const [title, summary, spending, directory, contracts] of [
    ['Member', false, false, false, false], ['Viewer', true, false, false, true],
    ['Funder', false, true, false, false], ['Owner', true, true, true, true],
  ]) {
    assert.deepEqual(officeView(title.toLowerCase()), { title, summary, spending, directory, contracts });
  }
  for (const role of [undefined, 'unknown', 'Owner', 'operator', 'toString', '__proto__', ['owner']]) {
    assert.equal(officeView(role), null);
  }
});

test('the two-count display distinguishes a hidden group from zero and rejects a different payload', () => {
  assert.deepEqual(officeCounts({ games: 12964, members: null }), { games: '12,964', members: 'Small group' });
  assert.deepEqual(officeCounts({ games: 0, members: 0 }), { games: '0', members: '0' });
  assert.deepEqual(officeCounts({ games: 31, members: 12 }), { games: '31', members: '12' });
  for (const data of [{}, { games: 4 }, { games: 0, members: 5, extra: [] }, { games: -1, members: null },
    { games: '1', members: 0 }, { games: 0, members: -1 }, { games: 9.5, members: 3 },
    { games: 12, members: Number.MAX_SAFE_INTEGER + 1 }, { games: 0, members: 'private' }]) {
    assert.throws(() => officeCounts(data), /Could not confirm/);
  }
});
