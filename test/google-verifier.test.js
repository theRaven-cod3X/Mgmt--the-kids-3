import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { createGoogleVerifier } from '../server/auth.js';

// Only an in-memory issuer and a local stand-in for the public key endpoint.
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const header = { alg: 'RS256', kid: 'fixture', typ: 'JWT' };
const key = { ...publicKey.export({ format: 'jwk' }), kid: header.kid, alg: header.alg, use: 'sig' };
const seconds = 1_800_000_000;
const claims = { sub: 'test-player', aud: 'game', iss: 'https://accounts.google.com', iat: seconds, exp: seconds + 3600 };
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
function token(body = claims, head = header) {
  const data = encode(head) + '.' + encode(body);
  return data + '.' + sign('RSA-SHA256', Buffer.from(data), privateKey).toString('base64url');
}

function fixture(keys = [key], onFetch = () => {}) {
  let requests = 0, clock = seconds;
  const verifier = createGoogleVerifier({ clientId: claims.aud, now: () => clock * 1000, fetchImpl: async () => {
    requests++;
    onFetch();
    return { ok: true, json: async () => ({ keys }) };
  } });
  return { verify: verifier.verify, requests: () => requests, advance: delta => { clock += delta; } };
}

test('legacy Google accepts either trusted issuer, shares one key lookup and drops unrelated claims', async () => {
  const google = fixture();
  const first = token({ ...claims, azp: claims.aud, name: 'discard', picture: 'discard' });
  const alternate = { ...claims, iss: 'accounts.google.com' };
  const results = await Promise.all([google.verify(first), google.verify(token(alternate))]);
  assert.deepEqual(results, [claims, alternate]);
  assert.equal(google.requests(), 1);
});

test('legacy Google rejects malformed compact input and incompatible headers before network access', async () => {
  const google = fixture(), valid = token();
  for (const bad of [null, {}, [valid], { toString: null }, valid + '=', valid + '.', valid + ' '.repeat(4096),
    'a.b.c', token(null), token(claims, null), token([]), token(claims, [])]) {
    assert.equal(await google.verify(bad), null);
  }
  for (const change of [{ alg: 'HS256' }, { kid: '' }, { kid: 'x'.repeat(129) }, { typ: 'not-jwt' }, { crit: ['other'] }, { b64: false }]) {
    assert.equal(await google.verify(token(claims, { ...header, ...change })), null);
  }
  assert.equal(google.requests(), 0);
});

test('legacy Google requires an unambiguous subject, intended client and ordered numeric timestamps', async () => {
  const google = fixture();
  for (const change of [{ sub: '' }, { sub: ' ' }, { sub: [] }, { sub: 'firebase:another' }, { sub: 'x'.repeat(256) },
    { aud: [claims.aud] }, { azp: 'another' }, { azp: null }, { iss: [] }, { iat: undefined }, { iat: null },
    { iat: seconds + 301 }, { iat: seconds + 5, exp: seconds + 4 }, { iat: String(seconds) }, { iat: 0 },
    { iat: seconds - 30, exp: seconds }, { exp: String(claims.exp) }, { exp: seconds + 0.1 }, { exp: 1e30 }]) {
    assert.equal(await google.verify(token({ ...claims, ...change })), null);
  }
  assert.equal(google.requests(), 0);
  const expiring = fixture([key], () => expiring.advance(2));
  assert.equal(await expiring.verify(token({ ...claims, exp: seconds + 1 })), null);
  assert.equal(expiring.requests(), 1);
});

test('legacy Google verification fails closed for malformed provider responses and incompatible keys', async () => {
  const valid = token();
  for (const keys of [null, {}, [null], [{ ...key, kty: 'EC' }], [{ ...key, use: 'enc' }],
    [{ ...key, alg: 'RS512' }], [{ ...key, n: undefined }]]) {
    assert.equal(await fixture(keys).verify(valid), null);
  }
  assert.equal(await fixture([key], () => { throw new Error('test outage'); }).verify(valid), null);
});
