import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { ARTICLES } from '../public/project-articles.js';
import { projectPages } from '../scripts/project-to-wiki.mjs';
import { guidePages, openPages } from '../scripts/guide-to-wiki.mjs';

const root = new URL('../', import.meta.url);
const read = file => readFileSync(new URL(file, root), 'utf8');

test('the editable library covers the public README set and stays separate from the protected guide', () => {
  const local = ARTICLES.filter(a => a.repo === 'Mgmt--the-kids-3').map(a => a.path);
  // Release copies include no Git metadata. Read only the source directories in this publication review.
  const paths = ['', 'ai/', 'ai/agents/', 'brand/dukat/', 'brand/raven/', 'brand/wolf/', 'bridge/', 'contracts/',
    'contracts/book-nft/', 'docs/', 'meta/', 'meta/future-project-x/', 'meta/hosting/', 'tools/library/', 'tools/wallets/', 'tools/worldchain/'];
  const expected = paths.flatMap(path => readdirSync(new URL(path, root))
    .filter(name => /^README(?:-AI)?\.md$/.test(name)).map(name => path + name));
  assert.deepEqual(local.sort(), expected.sort());
  assert.equal(ARTICLES.filter(a => a.repo === 'The-forum').length, 1);
  assert.deepEqual(new Set(ARTICLES.map(a => a.repo)), new Set(['Mgmt--the-kids-3','The-forum']));
  const project = projectPages(), [index] = project;
  assert.equal(index.title, 'Project');
  assert.equal(project.length, 19);
  const links = project.map(p => p.text).join('\n');
  for (const dir of ['ai', 'contracts/book-nft', 'contracts/dukat-token', 'contracts/dukat-vesting',
    'contracts/dao-members', 'contracts/dao-assembly', 'contracts/dao-timelock', 'contracts/dao-common', 'contracts/dao-tests']) {
    assert.ok(links.includes('/tree/main/' + dir + '/ '), dir);
  }
  const guides = guidePages(read('public/wiki.html'));
  assert.ok(guides.find(p => p.title === 'Main Page').text.includes('[[Project|'));
  const editable = openPages();
  assert.equal(new Set(editable.map(p => p.title)).size, editable.length);
  for (const [i,a] of ARTICLES.entries()) {
    const page = project[i+1];
    assert.equal(a.wiki, 'https://wiki.gameoflife.digital/wiki/' + page.title.replaceAll(' ', '_'));
    assert.ok(index.text.includes('[[' + page.title + '|'));
    assert.ok(page.text.includes('[' + a.source + ' '));
    assert.ok(page.text.includes('[' + a.source.replace('/blob/', '/edit/') + ' '));
    assert.ok(page.text.length > a.intro.length + 380 && page.text.includes('[[Project|'));
    assert.doesNotMatch(page.text, /\{\{|<script|<iframe|\[\[(?:File|Image|Media):|__NOTOC__|[\w.%+-]+@[\w.-]+\.[a-z]+/i);
  }
  for (const {title,text} of project) {
    assert.ok(editable.some(p => p.title === title && p.text === text));
    assert.ok(!guides.some(p => p.title === title));
  }
});

test('MediaWiki setup seeds community articles with create-only writes, even after a failed existence read', () => {
  const setup = read('deploy/community-setup.sh').split('import_guide() {')[1].split('\n}')[0];
  const open = setup.slice(setup.indexOf('--open-out'));
  assert.match(open, /getText\.php/);
  assert.match(open, /edit\.php" --createonly/);
  assert.doesNotMatch(open, /protect\.php|importDump\.php/);
});
