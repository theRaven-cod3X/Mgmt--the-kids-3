// The database rules against Google's own Firestore emulator: a browser is refused, the game's server is not.
// The emulator is a Java program, so an ordinary `npm test` skips this file. The "Database rules" job in
// .github/workflows/test.yml starts the emulator with firebase/firestore.rules and sets EMULATOR_REQUIRED, which
// turns a missing emulator from a skip into a failure. To run it by hand, from firebase/:
//   npx -y firebase-tools@14.27.0 emulators:exec --only firestore --project demo-cursor \
//     "cd .. && EMULATOR_REQUIRED=1 node --test test/firestore-rules.test.js"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const host = process.env.FIRESTORE_EMULATOR_HOST || '';
const project = process.env.GCLOUD_PROJECT || '';
const required = process.env.EMULATOR_REQUIRED === '1';
const ready = /^(127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(host) && /^demo-[a-z0-9-]+$/.test(project);
const skip = ready || required ? false : 'needs the Firestore emulator (see the top of this file)';

const databases = ['(default)', 'pip-memory'];
const places = ['accounts/someone', 'games/2026-12-12/players/someone', 'anything/else'];
const base = (/** @type {string} */ db) => 'http://' + host + '/v1/projects/' + project + '/databases/' + encodeURIComponent(db) + '/documents';
const part = (/** @type {object} */ o) => Buffer.from(JSON.stringify(o)).toString('base64url');
// The emulator accepts an unsigned token as a signed-in person. This is what a browser with Firebase sign-in sends.
const person = 'Bearer ' + part({ alg: 'none', typ: 'JWT' }) + '.' + part({
  sub: 'a-player', user_id: 'a-player', aud: project, iss: 'https://securetoken.google.com/' + project,
  iat: 1, exp: 4102444800, email: 'player@example.invalid', email_verified: true, firebase: { sign_in_provider: 'password' },
}) + '.';
const server = 'Bearer owner'; // the emulator's stand-in for a service account, which rules do not apply to
const doc = JSON.stringify({ fields: { note: { stringValue: 'written' } } });

/** @param {string} url @param {string} method @param {string} [as] @param {string} [body] */
async function ask(url, method, as, body) {
  const res = await fetch(url, { method, headers: { ...(as ? { authorization: as } : {}), ...(body ? { 'content-type': 'application/json' } : {}) }, body });
  return { status: res.status, body: await res.json().catch(() => null) };
}

test('the emulator is there when the run says it must be', { skip: required ? false : 'only for a run that sets EMULATOR_REQUIRED' }, () => {
  assert.ok(ready, 'EMULATOR_REQUIRED is set, but FIRESTORE_EMULATOR_HOST is not a local emulator of a demo- project');
});

test('the rules file refuses every read and write', () => {
  const rules = readFileSync(new URL('../firebase/firestore.rules', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '');
  assert.deepEqual(rules.match(/allow[^;]*;/g), ['allow read, write: if false;']);
  assert.match(rules, /match \/\{document=\*\*\}/);
  // The file store has the same one rule. No emulator run covers it, so this is a reading of the file only.
  const files = readFileSync(new URL('../firebase/storage.rules', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '');
  assert.deepEqual(files.match(/allow[^;]*;/g), ['allow read, write: if false;']);
  assert.match(files, /match \/\{object=\*\*\}/);
});

test('a browser, signed in or not, can read, list, write and delete nothing', { skip }, async () => {
  for (const db of databases) {
    for (const place of places) {
      const url = base(db) + '/' + place;
      await ask(url, 'PATCH', server, doc); // something worth protecting is really there
      for (const as of [undefined, person]) {
        for (const [method, target, body] of /** @type {[string, string, string?][]} */ ([
          ['GET', url], ['GET', url.slice(0, url.lastIndexOf('/'))], ['PATCH', url, doc], ['DELETE', url],
          ['POST', base(db) + ':runQuery', JSON.stringify({ structuredQuery: { from: [{ collectionId: place.split('/')[0] }] } })],
          ['POST', base(db) + ':commit', JSON.stringify({ writes: [{ update: { name: url.slice(url.indexOf('/v1/') + 4), ...JSON.parse(doc) } }] })],
        ])) {
          const answer = await ask(target, method, as, body);
          const error = Array.isArray(answer.body) ? answer.body[0]?.error : answer.body?.error;
          assert.equal(error?.status, 'PERMISSION_DENIED', [db, method, target, as ? 'signed in' : 'guest', answer.status].join(' '));
        }
      }
      const kept = await ask(url, 'GET', server);
      assert.equal(kept.status, 200, 'the refused delete left the document');
      assert.equal(kept.body.fields.note.stringValue, 'written', 'and the refused write did not change it');
      await ask(url, 'DELETE', server);
    }
  }
});

test('the game server, which the rules do not apply to, still reads and writes', { skip }, async () => {
  for (const db of databases) {
    const url = base(db) + '/rules-check/server';
    assert.equal((await ask(url, 'PATCH', server, doc)).status, 200);
    assert.equal((await ask(url, 'GET', server)).body.fields.note.stringValue, 'written');
    assert.equal((await ask(url, 'DELETE', server)).status, 200);
    assert.equal((await ask(url, 'GET', server)).status, 404);
  }
});
