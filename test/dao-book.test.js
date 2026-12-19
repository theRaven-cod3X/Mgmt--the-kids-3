// The book of the Game of Life DAO (scripts/dao-book.mjs): the newest edition is built from today's sources, its
// fingerprint is published, older editions stay, and the notice says how the book changes through the DAO.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SOURCES, editionOf, markdown, inline, NOTICE, bookHtml } from '../scripts/dao-book.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (f) => readFileSync(path.join(ROOT, f), 'utf8');
const list = JSON.parse(read('public/dao/editions.json'));

test('the newest edition is built from today’s Charter, tokenomics and chain, and its fingerprint is published', () => {
  const edition = editionOf(SOURCES.map(read));
  assert.equal(list.latest, edition, 'run node scripts/dao-book.mjs after changing docs/CHARTER.md, docs/TOKENOMICS.md or docs/CHAIN.md');
  assert.equal(list.editions[0].edition, edition);
  for (const e of list.editions) {
    const file = path.join(ROOT, 'public', 'dao', e.file);
    assert.ok(existsSync(file), e.file);
    assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'), e.sha256, `${e.file}: the published fingerprint`);
    assert.match(e.changes, /\S/);
  }
  assert.equal(createHash('sha256').update(readFileSync(path.join(ROOT, 'public', 'dao', 'the-dao-book.pdf'))).digest('hex'), list.editions[0].sha256, 'the-dao-book.pdf is the newest');
  assert.ok(list.editions.some((e) => e.edition === 'c18236fdcc13'), 'the first draft stays');
});

test('printing cannot replace a current or older edition, even with an incomplete archive', (t) => {
  // Exercise the real CLI on disposable fixture data. A refusal must happen before the optional renderer loads.
  const root = mkdtempSync(path.join(tmpdir(), 'dao-book-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const out = path.join(root, 'public', 'dao'), script = path.join(root, 'scripts', 'dao-book.mjs');
  for (const dir of [out, path.dirname(script), path.join(root, 'docs')]) mkdirSync(dir, { recursive: true });
  copyFileSync(path.join(ROOT, 'scripts', 'dao-book.mjs'), script);
  for (const source of SOURCES) writeFileSync(path.join(root, source), source);
  const edition = editionOf(SOURCES), file = `the-dao-book-${edition}.pdf`;
  const target = path.join(out, file), alias = path.join(out, 'the-dao-book.pdf'), index = path.join(out, 'editions.json');
  const run = (...args) => spawnSync(process.execPath, [script, ...args], { cwd: root, encoding: 'utf8' });
  writeFileSync(alias, 'newest');
  for (const [latest, editions, present] of [
    [edition, [{ edition, file }], true], // reprinting the latest edition
    ['other', [{ edition, file: 'old-name.pdf' }], false], // a renamed file still reserves the edition ID
    ['other', [{ edition: 'other', file }], false], // another entry reserves a missing file
    ['other', [], true], // the numbered file survived a lost index entry
  ]) {
    const archive = JSON.stringify({ latest, editions });
    writeFileSync(index, archive);
    if (present) writeFileSync(target, 'published'); else rmSync(target, { force: true });
    if (latest === edition) assert.equal(run('--check').status, 0);
    const result = run('--changes', 'A different cover');
    assert.equal(result.status, 1, result.stderr);
    assert.ok(result.stderr.includes(`Edition ${edition} already exists`), result.stderr);
    assert.equal(readFileSync(index, 'utf8'), archive);
    assert.equal(readFileSync(alias, 'utf8'), 'newest');
    if (present) assert.equal(readFileSync(target, 'utf8'), 'published');
    else assert.equal(existsSync(target), false);
  }
});

test('the notice: the book changes through the DAO once the Senate’s seats are filled, and every edition is announced', () => {
  const words = NOTICE.join(' ');
  for (const must of ['will change', 'Senate’s seats are filled', 'one for each field of work, science and art', 'Assembly votes', 'one member, one vote', 'initiative', 'announced on the DAO page', 'older editions stay']) assert.ok(words.includes(must), must);
  const html = bookHtml({ texts: SOURCES.map(read), edition: 'abcdef123456', date: '2026-12-15' });
  assert.match(html.split('</section>')[0], /<p>PIP THE BOT LLM, gameoflife\.digital<\/p>/);
  assert.ok(html.includes('A notice to every member'));
  assert.ok(html.includes('grab, take, give'));
  assert.ok(html.includes('R.P.T.P'));
  assert.doesNotMatch(html, /olympi/i, 'the protected words stay out');
});

test('the small Markdown reader: headings, tables, lists, quotes and inline marks, with everything escaped', () => {
  const { html, headings } = markdown('# Title\n\nA **bold** and *soft* `code` [link](https://example.org).\n\n| A | B |\n|---|---:|\n| x | 1 |\n\n- one\n  more\n- two\n\n> quoted\n\n1. first\n2. second\n\n<script>', 'p');
  assert.deepEqual(headings, [{ level: 1, text: 'Title', id: 'p-title' }]);
  for (const must of ['<strong>bold</strong>', '<em>soft</em>', '<code>code</code>', '<a href="https://example.org">link</a>', '<td class="num">1</td>', '<li>one more</li>', '<blockquote><p>quoted</p></blockquote>', '<ol><li>first</li>', '&lt;script&gt;']) assert.ok(html.includes(must), must);
  assert.equal(inline('[local](docs/X.md)'), 'local');
});

test('the DAO page shows the book, and a new edition is noticed', () => {
  const app = read('public/app.js');
  assert.ok(app.includes("fetch('dao/editions.json'"));
  assert.ok(app.includes("t('New edition')"));
  assert.ok(app.includes('box.append(daoBook());'));
});
