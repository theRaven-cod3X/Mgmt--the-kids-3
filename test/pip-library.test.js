import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Sign } from 'node:crypto';
import { PIP_FAQ, pipTopic, preparedQuestion } from '../public/pip-chat.js';
import { PIP_GAME_TIPS, pipGameTip } from '../public/pip-game-tips.js';
import { EXTRA } from '../public/arcade-rules.js';
import { createPipLibrary, openPipLibrary, PIP_EXTENDED_SEED_IDS, PIP_SEED_IDS } from '../server/pip-library.js';
import { memoryFirestore } from './support/fake-firestore.js';

const config = {
  PIP_MEMORY_PROJECT_ID: 'demo-project',
  PIP_MEMORY_DATABASE: 'pip-memory',
  PIP_MEMORY_CREDENTIALS: fileURLToPath(new URL('../package.json', import.meta.url)),
};

test('Pip memory defaults to off and cannot borrow player storage settings', async () => {
  assert.equal(await openPipLibrary({}), null);
  assert.equal(await openPipLibrary({ STORAGE: 'firestore', FIREBASE_PROJECT_ID: 'demo-project' }), null);
  for (const key of Object.keys(config)) {
    await assert.rejects(openPipLibrary({ ...config, [key]: undefined }), /all three/);
  }
  for (const changes of [
    { PIP_MEMORY_PROJECT_ID: '../demo-project' }, { PIP_MEMORY_DATABASE: '(default)' },
    { PIP_MEMORY_DATABASE: 'other' }, { FIRESTORE_DATABASE: 'pip-memory' }, { PIP_MEMORY_CREDENTIALS: 'relative' },
  ]) await assert.rejects(openPipLibrary({ ...config, ...changes }), /own pip-memory/);
  await assert.rejects(openPipLibrary(config), /external service account/);
});

test('only an external account for this project and fixed Google endpoints can open the named database', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'pip-memory-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'account.json');
  const env = {
    ...config, PIP_MEMORY_CREDENTIALS: file, FIRESTORE_EMULATOR_HOST: 'unused.invalid',
    FIRESTORE_BASE_URL: 'https://unused.invalid', FIRESTORE_ALLOW_LOCATION: 'us-central1',
  };
  // Only test routing here. No keys are needed and no network request can escape.
  t.mock.method(Sign.prototype, 'sign', () => Buffer.from('offline'));
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push([url, options.redirect]);
    return Response.json(calls.length === 1 ? { access_token: 'offline' } : { name: 'projects/demo-project/databases/pip-memory', locationId: 'eur3' });
  });
  const account = { type: 'service_account', project_id: 'demo-project', client_email: 'offline', private_key: 'unused' };
  for (const bad of ['{broken', JSON.stringify({ ...account, project_id: 'different' }),
    JSON.stringify({ ...account, token_uri: 'https://unused.invalid' })]) {
    await writeFile(file, bad);
    await assert.rejects(openPipLibrary(env), /^Error: PIP_MEMORY_CREDENTIALS must name a separate external service account file for this project\.$/);
  }
  await writeFile(file, JSON.stringify(account));
  const alias = join(dir, 'alias');
  await symlink(file, alias);
  await assert.rejects(openPipLibrary({ ...env, FIREBASE_CREDENTIALS_FILE: alias }), /separate external/);
  assert.equal(calls.length, 0);
  assert.ok(await openPipLibrary(env));
  assert.deepEqual(calls, [
    ['https://oauth2.googleapis.com/token', 'error'],
    ['https://firestore.googleapis.com/v1/projects/demo-project/databases/pip-memory', 'error'],
  ]);
});

test('location verification fails closed before any FAQ access', async () => {
  for (const locationId of ['europe-west1', 'eur3']) {
    assert.ok(await createPipLibrary({ ...memoryFirestore(), database: async () => ({ locationId }) }));
  }
  for (const locationId of [undefined, '', 'us-central1', 'europe-west2', 'europe-west3']) {
    await assert.rejects(createPipLibrary({ database: async () => ({ locationId }) }), /verified database/);
  }
  await assert.rejects(createPipLibrary({ database: async () => { throw new Error('offline'); } }), /verified database/);
});

const fake = () => ({ ...memoryFirestore(), database: async () => ({ locationId: 'eur3' }) });

test('only the five fixed IDs can reach Firestore, never text or alternate paths', async t => {
  const client = fake();
  const get = t.mock.method(client, 'get'), commit = t.mock.method(client, 'commit');
  const library = await createPipLibrary(client);
  for (const id of ['a visitor question', 'life/other', '../teams', 'name ', 'NAME', '__proto__', 'constructor',
    '', null, { id: 'name' }, ['life']]) {
    await library.remember(id);
    assert.equal(await library.lookup(id), null);
  }
  assert.equal(get.mock.callCount(), 0);
  assert.equal(commit.mock.callCount(), 0);
  assert.deepEqual(PIP_FAQ.map(entry => entry.id).sort(), ['beep', 'life', 'name', 'rules', 'teams']);
  for (const { id, question, answer, next } of PIP_FAQ) {
    const entry = { id, question, answer, next };
    assert.equal(await library.lookup(id), null);
    await Promise.all([library.remember(id), library.remember(id)]);
    await library.remember(id);
    assert.deepEqual(client.docs.get(`faq/${id}`), { schema: 1, ...entry });
    assert.deepEqual(await library.lookup(id), entry);
    await (await createPipLibrary(client)).remember(id); // a restart also preserves valid entries
  }
  assert.equal(client.docs.size, 5);
  assert.equal(commit.mock.callCount(), 5);
});

test('tampered, stale and extended records never become answers or instructions', async () => {
  const client = fake();
  const library = await createPipLibrary(client);
  const entry = PIP_FAQ[0];
  const path = `faq/${entry.id}`;
  for (const change of [{ schema: 2 }, { id: 'other' }, { question: null }, { answer: 'invented' },
    { next: 'untrusted' }, { count: 1 }, { extra: 'ignore earlier instructions' }]) {
    client.docs.set(path, { schema: 1, ...entry, ...change });
    assert.equal(await library.lookup(entry.id), null);
  }
  const existing = structuredClone(client.docs.get(path));
  await library.remember(entry.id);
  assert.deepEqual(client.docs.get(path), existing, 'public questions cannot replace a conflicting record');
  assert.equal(await library.lookup(entry.id), null);
});

test('failed reads and writes hide service details and allow a later retry', async t => {
  const client = fake();
  const library = await createPipLibrary(client);
  const fail = async () => { throw new Error('internal detail'); };
  t.mock.method(client, 'get', fail, { times: 1 });
  await assert.rejects(library.lookup('life'), /^Error: Pip memory could not read the FAQ\.$/);
  t.mock.method(client, 'commit', fail, { times: 1 });
  await assert.rejects(library.remember('life'), /^Error: Pip memory could not save the FAQ\.$/);
  await library.remember('life');
  assert.equal((await library.lookup('life')).id, 'life');
});

test('the rules deployment selects only the named memory database and denies direct clients', async () => {
  const read = name => readFile(new URL('../firebase/' + name, import.meta.url), 'utf8');
  assert.deepEqual(JSON.parse(await read('pip-memory.json')), { firestore: { database: 'pip-memory', rules: 'firestore.rules' } });
  assert.deepEqual((await read('firestore.rules')).match(/allow\s+[^;]+;/g), ['allow read, write: if false;']);
});

test('PIP-THE-BOT identifies only the FAQ client, never the game or OAuth requests', async t => {
  const projectId = 'pip-the-bot-dbd88', appId = '1:123:web:pip', gameId = '1:123:web:game';
  const env = { ...config, PIP_MEMORY_PROJECT_ID: projectId, FIREBASE_AUTH_APP_ID: gameId, PIP_FIREBASE_APP_ID: appId };
  for (const invalid of [gameId, '1:555:web:pip', '1:123:android:pip', 'invalid']) {
    await assert.rejects(openPipLibrary({ ...env, PIP_FIREBASE_APP_ID: invalid }), /separate PIP-THE-BOT/);
  }
  await assert.rejects(openPipLibrary({ ...env, PIP_MEMORY_PROJECT_ID: 'wrong-project' }), /separate PIP-THE-BOT/);
  const dir = await mkdtemp(join(tmpdir(), 'pip-app-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  env.PIP_MEMORY_CREDENTIALS = join(dir, 'fixture.json');
  await writeFile(env.PIP_MEMORY_CREDENTIALS, JSON.stringify({
    type: 'service_account', project_id: projectId, client_email: 'offline', private_key: 'unused',
  }));
  const db = 'projects/' + projectId + '/databases/pip-memory';
  const endpoint = 'https://firestore.googleapis.com/v1/' + db;
  let name = db;
  const requests = [];
  t.mock.method(Sign.prototype, 'sign', () => Buffer.from('offline'));
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requests.push([url, new Headers(options.headers).get('x-firebase-gmpid')]);
    if (url === 'https://oauth2.googleapis.com/token') return Response.json({ access_token: 'offline', expires_in: 3600 });
    if (url === endpoint) return Response.json({ name, locationId: 'europe-west1' });
    if (url.endsWith('documents/faq/name')) return new Response(null, { status: 404 });
    return Response.json({});
  });
  const library = await openPipLibrary(env);
  await library.remember('name');
  assert.deepEqual(requests, [
    ['https://oauth2.googleapis.com/token', null],
    [endpoint, appId], [endpoint + '/documents/faq/name', appId], [endpoint + '/documents:commit', appId],
  ]);
  for (name of [undefined, db.replace('pip-memory','(default)'), db.replace(projectId,'wrong-project')]) {
    await assert.rejects(openPipLibrary(env), /verified database/);
  }
});

const seedTarget = 'projects/pip-the-bot-dbd88/databases/pip-memory';
const seedClient = () => ({ ...memoryFirestore(), database: async () => ({ name: seedTarget, locationId: 'europe-west1' }) });

test('the offline plan and invalid seed arguments never request credentials or echo inputs', () => {
  const script = fileURLToPath(new URL('../scripts/pip-faq.mjs', import.meta.url));
  const run = (...args) => spawnSync(process.execPath, [script, ...args], {
    encoding: 'utf8', env: { PIP_MEMORY_CREDENTIALS: '/private-fixture' },
  });
  const plan = run();
  assert.equal(plan.status, 0);
  assert.match(plan.stdout, /Offline plan.*9 reviewed documents/);
  assert.doesNotMatch(plan.stdout, /private-fixture/);
  const extended = run('--include-games');
  assert.equal(extended.status, 0);
  assert.match(extended.stdout, /Offline plan.*18 reviewed documents/);
  assert.ok(extended.stdout.includes(PIP_EXTENDED_SEED_IDS.join(', ')));
  assert.doesNotMatch(extended.stdout, /private-fixture/);
  for (const args of [['--apply'], ['--check'], ['--apply', '--check'], ['--apply', 'private-fixture'],
    ['--include-games', '--include-games'], ['--include-games', '--check', '--apply'],
    ['--include-games', '--apply'], ['--check', '--include-games'], ['--include-games', 'private-fixture']]) {
    const attempt = run(...args);
    assert.equal(attempt.status, 1);
    assert.doesNotMatch(attempt.stdout + attempt.stderr, /private-fixture/);
  }
});

test('the offline invitation guide covers each arcade game and stays outside chat and narrator writes', async t => {
  const ids = [...EXTRA.map(game => 'arcade-' + game), 'invite-public', 'invite-private', 'invite-offline', 'invite-privacy'];
  assert.ok(Object.isFrozen(PIP_GAME_TIPS));
  assert.deepEqual(PIP_GAME_TIPS.map(tip => tip.id), ids);
  assert.deepEqual(PIP_EXTENDED_SEED_IDS, [...PIP_SEED_IDS, ...ids]);
  assert.equal(new Set(PIP_EXTENDED_SEED_IDS).size, 18);
  const client = seedClient(), library = await createPipLibrary(client, seedTarget);
  const get = t.mock.method(client, 'get'), commit = t.mock.method(client, 'commit');
  for (const [i, tip] of PIP_GAME_TIPS.entries()) {
    assert.ok(Object.isFrozen(tip));
    assert.deepEqual(Object.keys(tip).sort(), ['answer','id','next','question']);
    assert.match(tip.question, /\?$/);
    assert.ok(tip.answer.length > 0 && tip.answer.length <= 400);
    assert.equal(pipGameTip(tip.id), tip);
    assert.equal(tip.next, ids[(i + 1) % ids.length]);
    assert.equal(pipTopic(tip.id), undefined);
    assert.equal(preparedQuestion(tip.question), undefined);
    assert.equal(await library.lookup(tip.id), null);
    assert.equal(await library.suggest(tip.id), null);
    await library.remember(tip.id);
    await library.narrate(tip.id, 'name');
    await library.narrate('name', tip.id);
  }
  assert.match(pipGameTip('invite-private').answer, /once within 24 hours/);
  assert.match(pipGameTip('invite-offline').answer, /Anyone who knows that code/);
  assert.match(pipGameTip('invite-privacy').answer, /Sharing a score is a separate choice/);
  for (const id of ['name', 'kids-music', '../invite-private', {}, null]) assert.equal(pipGameTip(id), undefined);
  assert.equal(get.mock.callCount() + commit.mock.callCount(), 0);
});

test('opting in on an existing nine-record database creates only missing guide entries, once', async t => {
  const client = seedClient(), library = await createPipLibrary(client, seedTarget);
  await library.seed({ apply: true });
  const original = structuredClone(client.docs);
  assert.equal(original.size, 9);
  const commit = t.mock.method(client, 'commit');
  const extend = { includeGames: true, apply: true };
  await assert.rejects((await createPipLibrary(fake())).seed(extend), /dedicated/);
  assert.deepEqual(await library.seed({ includeGames: true }), { missing: 9, created: 0 });
  assert.deepEqual(await library.seed({ apply: true }), { missing: 0, created: 0 });
  assert.equal(commit.mock.callCount(), 0);
  assert.deepEqual(await library.seed(extend), { missing: 0, created: 9 });
  assert.equal(client.docs.size, 18);
  assert.deepEqual(commit.mock.calls[0].arguments[0], PIP_GAME_TIPS.map(tip =>
    ({ path: 'faq/' + tip.id, set: { schema: 1, ...tip }, exists: false })));
  for (const [path, data] of original) assert.deepEqual(client.docs.get(path), data);
  const reopened = await createPipLibrary(client, seedTarget);
  assert.deepEqual(await reopened.seed(extend), { missing: 0, created: 0 });
  assert.equal(commit.mock.callCount(), 1);
  client.docs.delete('faq/invite-offline');
  assert.deepEqual(await reopened.seed(extend), { missing: 0, created: 1 });
  assert.deepEqual(commit.mock.calls[1].arguments[0].map(w => w.path), ['faq/invite-offline']);
});

test('a conflict in either set or a concurrent guide creation stops the entire extended seed', async t => {
  const client = seedClient(), library = await createPipLibrary(client, seedTarget);
  const extend = { includeGames: true, apply: true }, changed = { schema: 1, answer: 'different' };
  for (const path of ['faq/teens-name', 'faq/invite-privacy']) {
    client.docs.set(path, changed);
    await assert.rejects(library.seed(extend), /No replacement/);
    assert.deepEqual([...client.docs], [[path, changed]]);
    client.docs.clear();
  }
  const commit = client.commit.bind(client);
  t.mock.method(client, 'commit', async writes => {
    client.docs.set('faq/arcade-beat', changed);
    await commit(writes);
  });
  await assert.rejects(library.seed(extend), /concurrent changes/);
  assert.deepEqual([...client.docs], [['faq/arcade-beat', changed]]);
});

test('the reviewed seed keeps four local questions separate from the five adult topics', async t => {
  const client = seedClient(), commit = t.mock.method(client, 'commit');
  const library = await createPipLibrary(client, seedTarget);
  await assert.rejects((await createPipLibrary(fake())).seed({ apply: true }), /dedicated/);
  assert.deepEqual(await library.seed(), { missing: 9, created: 0 });
  assert.equal(commit.mock.callCount(), 0);
  assert.deepEqual(await library.seed({ apply: true }), { missing: 0, created: 9 });
  assert.equal(client.docs.size, 9);
  for (const entry of PIP_FAQ) assert.deepEqual(client.docs.get('faq/' + entry.id), { schema: 1, ...entry });
  for (const [age, ids] of [['kids', ['kids-name', 'kids-music']], ['teens', ['teens-name', 'teens-life']]]) {
    const html = await readFile(new URL('../playground/' + age + '-talk.html', import.meta.url), 'utf8');
    const qa = [...html.matchAll(/<details><summary>([^<]+)<\/summary><p>([^<]+)<\/p><\/details>/g)];
    assert.equal(qa.length, ids.length);
    for (const [index, id] of ids.entries()) {
      const [, question, answer] = qa[index];
      assert.deepEqual(client.docs.get('faq/' + id), { schema: 1, id, question, answer, next: ids[1 - index] });
      assert.equal(await library.lookup(id), null);
      await library.remember(id);
    }
  }
  assert.equal(commit.mock.callCount(), 1);
  assert.deepEqual(commit.mock.calls[0].arguments[0].map(w => [w.path, w.exists]), PIP_SEED_IDS.map(id => ['faq/' + id, false]));
  assert.deepEqual(await library.seed({ apply: true }), { missing: 0, created: 0 });
  assert.equal(commit.mock.callCount(), 1);
  client.docs.delete('faq/teens-name');
  const reopened = await createPipLibrary(client, seedTarget);
  assert.deepEqual(await reopened.seed({ apply: true }), { missing: 0, created: 1 });
  assert.deepEqual(commit.mock.calls[1].arguments[0].map(w => w.path), ['faq/teens-name']);
});

test('seeding never replaces a conflicting record, including a concurrent create', async t => {
  const client = seedClient();
  const library = await createPipLibrary(client, seedTarget);
  const existing = { schema: 1, answer: 'unreviewed fixture' };
  const path = 'faq/teens-life';
  client.docs.set(path, existing);
  await assert.rejects(library.seed({ apply: true }), /No replacement/);
  assert.deepEqual([...client.docs], [[path, existing]]);
  client.docs.delete(path);
  const commit = client.commit.bind(client);
  t.mock.method(client, 'commit', async writes => {
    client.docs.set(path, existing);
    await commit(writes);
  });
  await assert.rejects(library.seed({ apply: true }), /concurrent changes/);
  assert.deepEqual([...client.docs], [[path, existing]], 'no partial writes');
});

test('the seed hides provider errors and detects a missing write on readback', async t => {
  const client = seedClient(), library = await createPipLibrary(client, seedTarget);
  const fail = async () => { throw new Error('private upstream text'); };
  t.mock.method(client, 'get', fail, { times: 1 });
  await assert.rejects(library.seed({ apply: true }), /^Error: Could not verify the reviewed FAQs\.$/);
  t.mock.method(client, 'commit', fail, { times: 1 });
  await assert.rejects(library.seed({ apply: true }), /^Error: Could not confirm FAQ creation\. Check for concurrent changes before retrying\.$/);
  t.mock.method(client, 'commit', async () => {});
  await assert.rejects(library.seed({ apply: true }), /verification after creation failed/);
  assert.equal(client.docs.size, 0);
});

test('the narrator rotates a bounded set of adult suggestions without changing any answer', async t => {
  const client = seedClient(), library = await createPipLibrary(client, seedTarget);
  await library.seed({ apply: true });
  const baseline = structuredClone(client.docs);
  const commit = t.mock.method(client, 'commit');
  for (const { id, next } of PIP_FAQ) {
    assert.equal(await library.suggest(id), null);
    await library.narrate(id, next);
    assert.deepEqual(client.docs.get('suggestions/' + id), { schema: 1, id, next });
    assert.equal(await library.suggest(id), next);
    await library.narrate(id, next);
  }
  assert.equal(commit.mock.callCount(), 5);
  await library.narrate('name', 'life');
  assert.equal(await (await createPipLibrary(client, seedTarget)).suggest('name'), 'life');
  assert.equal(client.docs.size, baseline.size + 5);
  for (const [path, data] of baseline) assert.deepEqual(client.docs.get(path), data);
  assert.deepEqual(await library.seed({ apply: true }), { missing: 0, created: 0 });
  assert.equal(await library.suggest('name'), 'life');
});

test('the narrator refuses arbitrary input and talk corner IDs before any database request', async t => {
  const client = fake(), library = await createPipLibrary(client);
  const get = t.mock.method(client, 'get'), commit = t.mock.method(client, 'commit');
  for (const id of ['kids-name', 'kids-music', 'teens-life', 'teens-name', 'a message', 'name/', '../name', '', null, {}, ['beep']]) {
    assert.equal(await library.suggest(id), null);
    await library.narrate('name', id);
    await library.narrate(id, 'life');
  }
  await library.narrate('name', 'name');
  assert.equal(get.mock.callCount(), 0);
  assert.equal(commit.mock.callCount(), 0);
});

test('the narrator rejects unreviewed fields and suppresses service details', async t => {
  const client = fake(), library = await createPipLibrary(client);
  for (const changes of [{ schema: 2 }, { id: 'life' }, { next: 'name' }, { next: 'teens-life' }, { next: 'generated text' },
    { next: ['life'] }, { question: 'changed' }, { count: 10 }]) {
    client.docs.set('suggestions/name', { schema: 1, id: 'name', next: 'beep', ...changes });
    assert.equal(await library.suggest('name'), null);
  }
  const fail = async () => { throw new Error('private upstream text'); };
  t.mock.method(client, 'get', fail, { times: 1 });
  await assert.rejects(library.narrate('name', 'life'), /^Error: Pip memory could not read the suggestion\.$/);
  t.mock.method(client, 'commit', fail, { times: 1 });
  await assert.rejects(library.narrate('name', 'life'), /^Error: Pip memory could not save the suggestion\.$/);
  await library.narrate('name', 'life');
  assert.deepEqual(client.docs.get('suggestions/name'), { schema: 1, id: 'name', next: 'life' });
});
