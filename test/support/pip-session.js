// Only the external identity and chain are simulated. The server still owns the
// session, creates a one-use challenge, verifies ADR-036 and allocates credits.
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { addressFromPublicKey, adr036SignDoc } from '../../server/dao.js';
import { pipGrantMessage } from '../../public/pip-proof.js';

export function pipOptions() {
  return {
    accountSecret: randomBytes(32).toString('hex'),
    google: { clientId: 'fixture', verify: async sub => typeof sub === 'string' && sub ? { sub } : null },
    pipGrant: {
      chainId: 'pion-1',
      check: async (wallet, day) => createHash('sha256').update(wallet + ':' + day).digest('hex').toUpperCase(),
    },
  };
}

export function pipWallet() {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'secp256k1' });
  const { x, y } = publicKey.export({ format: 'jwk' });
  const prefix = Buffer.from(y, 'base64url')[31] & 1 ? 3 : 2;
  const compressed = Buffer.concat([Buffer.from([prefix]), Buffer.from(x, 'base64url')]);
  const address = addressFromPublicKey(compressed, 'neutron');
  return {
    address, publicKey: compressed.toString('base64'),
    sign: message => sign('sha256', adr036SignDoc(address, message), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64'),
  };
}

export function pipPost(base, path, body, session, origin = new URL(base).origin) {
  return fetch(base + path, { method: 'POST', headers: {
    origin, 'content-type': 'application/json', ...(session ? { authorization: 'Bearer ' + session } : {}),
  }, body: JSON.stringify(body) });
}

export async function pipSignIn(base, subject = randomBytes(12).toString('hex')) {
  const response = await pipPost(base, '/account/google', { credential: subject });
  assert.ok([200, 201].includes(response.status), 'fixture account signs in');
  const { session } = await response.json();
  assert.ok(typeof session === 'string' && session.length);
  return session;
}

export async function pipSession(base, { subject, wallet = pipWallet() } = {}) {
  const session = await pipSignIn(base, subject);
  const { address, publicKey } = wallet;
  const challenge = await pipPost(base, '/pip/challenge', { adult: true, address }, session);
  assert.equal(challenge.status, 200);
  const { nonce, message, expiresAt } = await challenge.json();
  assert.equal(message, pipGrantMessage({ address, nonce, expiresAt }));
  const grant = await pipPost(base, '/pip/grant', { adult: true, nonce, publicKey, signature: wallet.sign(message) }, session);
  assert.equal(grant.status, 200);
  const status = await grant.json();
  assert.equal(status.active, true);
  assert.equal(status.remaining, 5);
  return session;
}
