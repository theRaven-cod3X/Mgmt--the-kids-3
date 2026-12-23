import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIREBASE_DELETE, keptSignIn } from '../public/api.js';

const read = name => readFileSync(new URL('../public/' + name, import.meta.url), 'utf8');

test('after erasing, only the one known address can be opened', () => {
  assert.equal(keptSignIn({ erased: 1, signIn: { kept: 'firebase', deleteAt: FIREBASE_DELETE } }), FIREBASE_DELETE);
  for (const signIn of [undefined, null, 'firebase', {}, { kept: 'firebase' }, { kept: 'google', deleteAt: FIREBASE_DELETE },
    { kept: 'firebase', deleteAt: 'https://example.invalid/' }, { kept: 'firebase', deleteAt: 'javascript:alert(1)' }]) {
    assert.equal(keptSignIn({ erased: 1, signIn }), null);
  }
});

test('the Firebase window offers email and Google, never a phone number', () => {
  const page = read('firebase-access.js') + read('firebase-access.html');
  assert.match(page, /'Continue with Google'/);
  assert.match(page, /'Email and password'/);
  assert.doesNotMatch(page, /phone|sms|text message|captcha/i);
});
