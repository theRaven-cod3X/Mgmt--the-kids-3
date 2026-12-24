import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ARTICLES } from '../public/project-articles.js';
import { addArticleLinks } from '../public/project-guides.js';

const html = readFileSync(new URL('../public/project-guides.html', import.meta.url), 'utf8');

test('all project sources, topic links and article anchors work without scripts', () => {
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const [, target] of html.matchAll(/href="(?:\?slow=1)?#([^"]+)"/g)) assert.ok(ids.includes(target), target);
  const sections = [...html.matchAll(/<section aria-labelledby="([^"]+)" data-view="\1">([\s\S]*?)<\/section>/g)];
  assert.equal(sections.length, new Set(ARTICLES.map(a => a.group)).size);
  assert.equal(ARTICLES.length, 18);
  assert.equal(html.match(/<article\b/g).length, ARTICLES.length);
  for (const { key, group, title, source } of ARTICLES) {
    const [, topic, section] = sections.find(([, , body]) => body.includes('id="' + key + '"'));
    assert.ok(html.includes('<a href="#' + topic + '">' + group + '</a>'), group);
    assert.ok(section.includes('<h2 id="' + topic + '" tabindex="-1">' + group + '</h2>'));
    const card = section.split('<article id="' + key + '" tabindex="-1">')[1].split('</article>')[0];
    assert.ok(card.includes('<a href="#' + key + '">' + title + '</a>'));
    assert.ok(card.includes('href="' + source + '" rel="noreferrer"'));
  }
  assert.equal(ARTICLES.find(a => a.key === 'community').repo, 'The-forum');
  assert.doesNotMatch(html, /href="https:\/\/wiki\.|(?:src|<link (?!rel="canonical")[^>]+href)="https?:/);
  for (const page of ['wiki', 'community', 'dao']) assert.ok(html.includes('href="' + page + '.html"'));
  assert.ok(html.includes('data-slow="1"') && html.includes('data-slow="0"'));
});

test('each GitHub edit targets its exact README and wiki access follows the community switch', () => {
  globalThis.document = { createElement: tag => ({ tag, setAttribute(name, value) { this[name] = value; } }) };
  try {
    for (const open of [false, true]) {
      const status = {};
      const rows = new Map(ARTICLES.map(({ key }) => {
        const links = [];
        return ['#' + key + ' .sources', {
          links,
          before(description) { this.intro = description.textContent; },
          append(anchor) { links.push(anchor); },
          prepend(anchor) { links.unshift(anchor); },
        }];
      }));
      addArticleLinks({ querySelector: selector => selector === '#wiki-status' ? status : rows.get(selector) }, open);
      assert.match(status.textContent, open ? /permission/ : /closed/);
      for (const { key, title, intro, repo, path, wiki } of ARTICLES) {
        const row = rows.get('#' + key + ' .sources');
        assert.equal(row.intro, intro);
        const edit = 'https://github.com/theRaven-cod3X/' + repo + '/edit/main/' + path;
        assert.deepEqual(row.links.map(link => link.href), open ? [wiki, edit] : [edit]);
        for (const link of row.links) {
          assert.equal(link.tag, 'a');
          assert.equal(link.rel, 'noreferrer');
          assert.ok(link['aria-label'].includes(title));
        }
      }
    }
  } finally { delete globalThis.document; }
});
