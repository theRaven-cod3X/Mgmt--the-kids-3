// The book of the Game of Life DAO (scripts/dao-book.mjs): the newest edition is built from today's sources, its
// fingerprint is published, older editions stay, and the notice says how the book changes through the DAO.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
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

test('the notice: the book changes through the DAO once the Senate’s seats are filled, and every edition is announced', () => {
  const words = NOTICE.join(' ');
  for (const must of ['will change', 'Senate’s seats are filled', 'one for each field of work, science and art', 'Assembly votes', 'one member, one vote', 'initiative', 'announced on the DAO page', 'older editions stay']) assert.ok(words.includes(must), must);
  const html = bookHtml({ texts: SOURCES.map(read), edition: 'abcdef123456', date: '2026-12-15' });
  assert.ok(html.includes('A notice to every member'));
  assert.ok(html.includes('grab, take, give'));
  assert.ok(html.includes('RTPP'));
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
