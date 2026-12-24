import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SEATS } from '../public/governance.js';
import { fieldPaths, pageFor, practiceCount } from '../public/dao.js';

const read = path => readFileSync(new URL('../public/' + path, import.meta.url), 'utf8');

test('DAO guide follows all 27 fields to and from the adult guide and forum in both text sizes', () => {
  const wiki = read('wiki.html'), forum = read('forum.html');
  for (const [index, seat] of SEATS.entries()) {
    const fragment = '#senate-' + seat.key;
    assert.deepEqual(pageFor(fragment), { section: 'senate', index });
    for (const large of [true,false]) {
      const paths = fieldPaths(seat.key,large);
      assert.equal(paths.forum, 'forum.html' + (large ? '?slow=1' : '') + '#room-' + seat.key);
      assert.equal(paths.wiki, 'wiki.html' + (large ? '?slow=1' : '') + '#field-' + seat.key);
      assert.equal(paths.seat, 'senator-' + seat.key + '.html' + (large ? '?slow=1' : ''));
      assert.ok(read(paths.seat.split('?')[0]).includes('dao.html' + fragment));
      for (const [html,target] of [[wiki, paths.wiki],[forum,paths.forum]]) {
        assert.ok(html.includes('id="' + target.split('#')[1] + '"'));
        assert.ok(html.includes('dao.html' + fragment));
      }
    }
  }
  for (const input of ['#senate-unknown','#admin','#owner','#<x>','#constructor','#18+','']) {
    assert.equal(pageFor(input).section, 'overview');
  }
  assert.equal(fieldPaths('../', true).wiki,'wiki.html?slow=1#field-music');
  assert.equal(fieldPaths('../', true).seat,'senator-music.html?slow=1');
});

test('the practice ballot uses Charter turnout and replaces the previous choice', () => {
  const empty = practiceCount('none');
  assert.equal(empty.turnout,.11);
  assert.equal(empty.yesShare,.6);
  assert.equal(practiceCount('yes').yes,13);
  assert.equal(practiceCount('no').no,9);
  assert.equal(practiceCount('abstain').turnout,.115);
  assert.equal(practiceCount('abstain').yesShare,empty.yesShare);
  assert.deepEqual(practiceCount('constructor'),empty);
});

test('a visit to the guide neither selects a player nor collects account data', () => {
  const hub = read('dao.html');
  for (const route of ['#identity','#membership','#assembly','#office','#directory','#wallet','#founder','#treasury']) {
    assert.ok(hub.includes('id="' + pageFor(route).section + '"'));
  }
  for (const link of ['./#wallet','./#players','office.html','project-guides.html','wiki.html#charter','community.html']) {
    assert.ok(hub.includes('href="' + link + '"'));
  }
  assert.doesNotMatch(read('dao.js'), /localStorage|sessionStorage|document\.cookie|fetch\(|innerHTML|\.\/api\.js|\.\/store\.js/);
  assert.doesNotMatch(hub, /<form|<iframe|<script(?! type="module" src="(?:age-door|page-views|dao)\.js")/);
  for (const asset of ['dao.html','dao.css','dao.js','rooms.js','economy.js','dao-coast.webp','project-guides.html','project-articles.js']) {
    assert.ok(read('sw.js').includes("'" + asset + "'"));
  }
});
