import test from 'node:test';
import assert from 'node:assert/strict';
import { invitationFor } from '../public/invite.js';
import { SITE_URL } from '../public/config.js';

test('a ticket is generic unless the latest single-player board was published explicitly', () => {
  const local = { id: 'L-ABC234', shared: false };
  const shared = { ...local, shared: true };
  for (const board of [undefined, local, { ...local, shared: 'true' }, { ...shared, versus: true },
    { ...shared, id: 'L-ABC234&other=1' }, { ...shared, id: 'another-game' }]) {
    assert.deepEqual(invitationFor(board), { url: SITE_URL + '/', shared: false });
  }
  assert.deepEqual(invitationFor(shared), { url: SITE_URL + '/?invite=L-ABC234', shared: true });
});
