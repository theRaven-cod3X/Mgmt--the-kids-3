import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync, chmodSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { allowedGuide, privateTerms } from '../scripts/publication-policy.mjs';
import { range, unsafeText } from '../scripts/publication-check.mjs';

const script = fileURLToPath(new URL('../scripts/publication-check.mjs', import.meta.url));
const referral = 'REFERRAL' + 'CODE' + '=synthetic-marker';
const attribution = '<!-- claude-projects-' + 'attribution -->';
const sessionLink = 'https://claude' + '.ai/code/session_fake';
const temp = t => {
  const dir = mkdtempSync(join(tmpdir(), 'public-policy-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
};

test('a neutral guide allowlist and private optional policy keep matches off stdout', t => {
  for (const word of ['Family member', 'Husband', 'social', 'local']) {
    assert.equal(allowedGuide('ai/' + word + '.md', 'public'), false);
  }
  for (const value of ['spouse', 'X handle', 'CE' + 'ST', 'Europe/Paris', 'dictated']) {
    assert.equal(allowedGuide('ai/README.md', value), false);
  }
  assert.ok(allowedGuide('ai/README.md', 'Read the release checklist.'));
  const d = temp(t), root = join(d, 'checkout'), file = join(d, 'private');
  mkdirSync(root);
  writeFileSync(file, 'Private Marker\n', { mode: 0o600 });
  assert.deepEqual(privateTerms(file, root), ['private marker']);
  assert.throws(() => privateTerms(file, d));
  chmodSync(file, 0o644);
  assert.throws(() => privateTerms(file, root));
});

test('hidden attribution, session URLs and referral markers fail closed', () => {
  for (const text of [referral, attribution, sessionLink, 'Requested' + ' by **example**', 'https://chatgpt' + '.com/c/test']) {
    assert.equal(unsafeText(text), true);
  }
  assert.equal(unsafeText('One reviewed fix'), false);
  assert.throws(() => range('--all', 'a'.repeat(40)));
  assert.throws(() => range('b'.repeat(40), '0'.repeat(40)));
});

test('commit checks catch transient additions, author, committer and both time zones without exposing values', t => {
  if (spawnSync('git', ['--version']).status !== 0) return t.skip('needs Git');
  const cwd = temp(t), env = { ...process.env, TZ: 'UTC', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
  for (const kind of ['AUTHOR', 'COMMITTER']) {
    env['GIT_' + kind + '_NAME'] = 'Codex';
    env['GIT_' + kind + '_EMAIL'] = 'codex@openai.com';
    env['GIT_' + kind + '_DATE'] = '2026-01-01T10:00:00+0000';
  }
  const git = (...args) => execFileSync('git', args, { cwd, env, encoding: 'utf8' }).trim();
  const run = (...args) => {
    const r = spawnSync(process.execPath, [script, ...args], { cwd, env, encoding: 'utf8' });
    assert.doesNotMatch(r.stdout + r.stderr, /synthetic-marker|invalid\.test|session_fake/);
    return r.status;
  };
  git('init', '-q');
  const commit = (text, changes = {}) => {
    writeFileSync(join(cwd, 'file'), text);
    git('add', 'file');
    execFileSync('git', ['commit', '-qm', 'Fixture'], { cwd, env: { ...env, ...changes } });
    return git('rev-parse', 'HEAD');
  };
  let before = commit('start');
  const check = (status, body, edits) => {
    const after = commit(body, edits);
    assert.equal(run('--range', before, after), status);
    before = after;
  };
  check(0, 'safe', { GIT_AUTHOR_EMAIL: '123+bot@users.noreply.github.com', GIT_COMMITTER_EMAIL: 'noreply@github.com' });
  for (const who of ['AUTHOR', 'COMMITTER']) {
    check(1, who, { ['GIT_' + who + '_EMAIL']: 'synthetic-marker@invalid.test' });
    check(1, who + ' time', { ['GIT_' + who + '_DATE']: '2026-01-01T10:00:00-0400' });
  }
  const old = before;
  check(1, referral);
  git('branch', 'stale');
  check(0, 'fixed');
  assert.equal(run('--branches'), 1);
  assert.equal(run('--range', old, before), 1);
  assert.equal(run('--range', '1'.repeat(40), before), 2);
  env.GITHUB_EVENT_NAME = 'issue_comment';
  env.GITHUB_EVENT_PATH = join(cwd, 'payload');
  writeFileSync(env.GITHUB_EVENT_PATH, JSON.stringify({ issue: { pull_request: {} }, comment: { body: sessionLink } }));
  assert.equal(run('--event'), 1);
});
