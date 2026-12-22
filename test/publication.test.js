import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync, chmodSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { allowedGuide, privatePath, privateTerms } from '../scripts/publication-policy.mjs';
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

test('archive backups and personal notes stay private even when force-added as binary files', () => {
  for (const path of ['private/notes.txt', 'private/file.png', 'history.bundle', 'local/archive.bundle.gz', '.publication-denylist']) {
    assert.equal(privatePath(path), true);
  }
  assert.equal(privatePath('public/dao/the-dao-book.pdf'), false);
  assert.ok(allowedGuide('ai/agents/codex.md', 'Project decisions'));
  assert.ok(!allowedGuide('ai/agents/raw.md', 'Private'));
});

test('hidden attribution, session URLs and referral markers fail closed', () => {
  for (const text of [referral, attribution, sessionLink, 'Requested' + ' by **example**', 'https://chatgpt' + '.com/c/test']) {
    assert.equal(unsafeText(text), true);
  }
  assert.equal(unsafeText('One reviewed fix'), false);
  assert.equal(unsafeText('https://chatgpt' + '.com/codex/cloud/settings/general'), false);
  assert.equal(unsafeText('https://chatgpt' + '.com/codex/cloud/tasks/synthetic-marker'), true);
  assert.equal(unsafeText('`referral_' + 'code=`'), false);
  assert.equal(unsafeText('`referral_' + 'code=`…'), false);
  assert.equal(unsafeText('Co-Authored-By: Reviewer <reviewer@invalid.test>'), true);
  assert.equal(unsafeText(referral.replace('synthetic-marker', 'REMOVED')), false);
  assert.equal(unsafeText(referral.replace('synthetic-marker', 'REMOVED-later')), true);
  assert.equal(unsafeText('See https://chatgpt' + '.com/ for the product.'), false);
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
  assert.equal(run('--identity'), 0);
  env.GIT_COMMITTER_NAME = 'synthetic-marker';
  assert.equal(run('--identity'), 1);
  env.GIT_COMMITTER_NAME = 'Codex';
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
  assert.equal(run('--branches'), 0);
  mkdirSync(join(cwd, 'ai'));
  const guide = join(cwd, 'ai', 'README.md');
  writeFileSync(guide, 'Synthetic fixture. ' + 'Dict' + 'ation synthetic-marker');
  git('add', 'ai/README.md');
  git('commit', '-qm', 'Fixture guide');
  assert.equal(run('--branches'), 1);
  writeFileSync(guide, 'Public instructions');
  git('add', 'ai/README.md');
  git('commit', '-qm', 'Replace fixture');
  assert.equal(run('--branches'), 0);
  const old = before;
  check(1, referral);
  git('branch', 'stale');
  check(0, 'fixed');
  assert.equal(run('--branches'), 1);
  assert.equal(run('--range', old, before), 1);
  assert.equal(run('--range', '1'.repeat(40), before), 2);
  writeFileSync(join(cwd, 'synthetic-marker.bundle'), Buffer.from([0, 1, 0]));
  git('add', 'synthetic-marker.bundle');
  git('commit', '-qm', 'Temporary fixture');
  git('rm', '-q', 'synthetic-marker.bundle');
  git('commit', '-qm', 'Restore the tree');
  assert.equal(run('--range', before, git('rev-parse', 'HEAD')), 1);
  env.GITHUB_EVENT_NAME = 'issue_comment';
  env.GITHUB_EVENT_PATH = join(cwd, 'payload');
  writeFileSync(env.GITHUB_EVENT_PATH, JSON.stringify({ issue: { pull_request: {} }, comment: { body: sessionLink } }));
  assert.equal(run('--event'), 1);
});

test('a force push is still audited, against the whole branch, instead of failing as incomplete', t => {
  if (spawnSync('git', ['--version']).status !== 0) return t.skip('needs Git');
  const cwd = temp(t), env = { ...process.env, TZ: 'UTC', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1',
    GITHUB_EVENT_NAME: 'push', GITHUB_EVENT_PATH: join(cwd, '..', 'push-' + process.pid + '.json') };
  for (const kind of ['AUTHOR', 'COMMITTER']) {
    env['GIT_' + kind + '_NAME'] = 'Codex';
    env['GIT_' + kind + '_EMAIL'] = 'codex@openai.com';
    env['GIT_' + kind + '_DATE'] = '2026-01-01T10:00:00+0000';
  }
  t.after(() => rmSync(env.GITHUB_EVENT_PATH, { force: true }));
  const git = (...args) => execFileSync('git', args, { cwd, env, encoding: 'utf8' }).trim();
  const push = (before, forced = false) => {
    writeFileSync(env.GITHUB_EVENT_PATH, JSON.stringify({ before, after: git('rev-parse', 'HEAD'), forced,
      ref: 'refs/heads/main', repository: { default_branch: 'main' } }));
    const r = spawnSync(process.execPath, [script, '--event'], { cwd, env, encoding: 'utf8' });
    assert.doesNotMatch(r.stdout + r.stderr, /synthetic-marker/);
    return r.status;
  };
  git('init', '-q', '-b', 'main');
  writeFileSync(join(cwd, 'file'), 'start');
  git('add', 'file');
  git('commit', '-qm', 'Start');
  const gone = '1'.repeat(40);
  assert.equal(push(gone), 0);
  assert.equal(push(git('rev-parse', 'HEAD'), true), 0);
  writeFileSync(join(cwd, 'file'), referral);
  git('commit', '-qam', 'Fixture');
  assert.equal(push(gone), 1);
  assert.equal(push(git('rev-parse', 'HEAD~1'), true), 1);
});

test('GitHub review reaches later comment pages, refuses partial reads and only reports counts', t => {
  const cwd = temp(t);
  const fake = join(cwd, 'fake.mjs');
  writeFileSync(fake, `
    globalThis.fetch = async (url, opts) => {
      if (url.origin !== 'https://api.github.com' || (opts.method || 'GET') !== 'GET' ||
          opts.redirect !== 'error' || opts.headers.authorization !== 'Bearer synthetic-marker' ||
          url.searchParams.get('per_page') !== '100') throw new Error('bad request');
      const path = url.pathname.replace('/repos/test/private/', '');
      const page = url.searchParams.get('page');
      if (path === 'pulls' && url.searchParams.get('state') === 'all') return Response.json([{ number: 7 }]);
      if (path === 'issues/7/comments') return Response.json([]);
      if (path === 'pulls/7/reviews') return Response.json([{ body: null }]);
      if (path !== 'pulls/7/comments') throw new Error('unexpected path');
      if (page === '1') return Response.json(Array(100).fill({ body: 'ok' }));
      if (page !== '2') throw new Error('unexpected page');
      if (process.env.DENIED) return new Response('synthetic-marker', { status: 403 });
      return Response.json([{ body: ${JSON.stringify(sessionLink)} }]);
    };
  `);
  for (const denied of ['', '1']) {
    const r = spawnSync(process.execPath, ['--import', fake, script, '--github', 'test/private'], {
      cwd, env: { GH_TOKEN: 'synthetic-marker', DENIED: denied }, encoding: 'utf8',
    });
    assert.doesNotMatch(r.stdout + r.stderr, /synthetic-marker|session_fake/);
    assert.equal(r.status, denied ? 2 : 1);
    if (denied) assert.match(r.stderr, /audit incomplete/);
    else assert.match(r.stdout, /PR #7 has 1 flagged entries/);
  }
});
