// Every link in every menu has a little picture, and the menus of all the sites keep the same shelves in the same order.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { PLACE_ICONS } from '../scripts/menu-icons.mjs';

/** @param {string} path */
const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const ORDER = ['Play', 'All of Pip’s games', 'Discover', 'Community', 'DAO', 'Music', 'Raven'];
const pages = [
  ...['dao', 'tokenomics', 'chamber', 'office', 'community', 'codes', 'project-guides', 'books', 'support', 'with-pip', 'forum', 'wiki', 'patrons', 'senate'].map((name) => 'public/' + name + '.html'),
  ...readdirSync(new URL('../raven/', import.meta.url), { withFileTypes: true }).filter((entry) => entry.isDirectory() && entry.name !== 'common')
    .flatMap((entry) => ['index', 'roadmap', 'author'].map((name) => 'raven/' + entry.name + '/' + name + '.html')),
];

test('every link in the whole list has its picture, on the grown-ups’ pages and on all the Raven maps', () => {
  for (const page of pages) {
    const menus = read(page).match(/<div popover class="pip-menu"[^\n]*/g) || [];
    assert.ok(menus.length, page + ' has the menu');
    for (const menu of menus) {
      const shelves = [...menu.matchAll(/class="pip-shelf[^"]*" role="group" aria-label="([^"]+)"/g)].map(([, name]) => name);
      const young = page.startsWith('raven/') && !/#game-stars/.test(menu);
      assert.deepEqual(shelves, ORDER.filter((name) => !young || name !== 'DAO'), page);
      // One link says where you are. The DAO page marks its own section when it opens, and a section has no link of its own.
      // No menu links to Ask Pip together until the cross is passed (test/pip-kids.test.js).
      if (!page.endsWith('/dao.html')) assert.equal((menu.match(/<a [^>]*aria-current="true"/g) || []).length, page.endsWith('/with-pip.html') ? 0 : 1, page + ' marks its own link');
      const links = menu.match(/<a [^>]*>/g) || [];
      const drawn = menu.match(/<a [^>]*><i aria-hidden="true">(?:<svg |\p{Extended_Pictographic})/gu) || [];
      assert.equal(drawn.length, links.length, page);
      const games = menu.split('pip-games')[1].split('</div>')[0];
      assert.equal((games.match(/<svg /g) || []).length, (games.match(/<a /g) || []).length, page + ': games keep their own drawings');
    }
  }
});

test('the menus drawn in the browser use the same shelves and the same picture for the same place', () => {
  const shell = read('crossroads/shell.js'), stage = read('public/stage.js');
  const groups = shell.slice(shell.indexOf('const groups = ['), shell.indexOf('];', shell.indexOf('const groups = [')));
  assert.deepEqual([...groups.matchAll(/^ {2}\['([^']+)'/gm)].map(([, name]) => name), ORDER);
  assert.match(stage, /\[play, games, discover, community, \.\.\.\(dao \? \[council\] : \[\]\), music, raven, settings\]/);

  const pictures = shell.slice(shell.indexOf('const PLACES = ['), shell.indexOf('];', shell.indexOf('const PLACES = [')))
    + shell.slice(shell.indexOf('const pictures = {'), shell.indexOf('};', shell.indexOf('const pictures = {')));
  const inStage = stage.slice(stage.indexOf('MENU_PICTURES = {'), stage.indexOf('};', stage.indexOf('MENU_PICTURES = {')));
  for (const [name, key, onMars] of [
    ['Mars', 'mars', ''], ['Map', 'map', ''], ['Books', 'books', 'Books'], ['Pip’s games', 'games', "'Pip’s games'"], ['Leaderboard', 'leaderboard', 'Leaderboard'],
    ['Community', 'community', ''], ['Forum', 'forum', 'Forum'], ['Wiki', 'wiki', 'Wiki'], ['Artists', 'artists', ''], ['Music', 'music', ''],
    ['DAO chamber', 'chamber', "'DAO chamber'"], ['The Senate', 'senate', 'Senate'], ['Wallet', 'wallet', 'Wallet'], ['Overview', 'dao', 'DAO'],
    ['Project map', 'raven', "'Raven map'"], ['Roadmap', 'roadmap', 'Roadmap'], ['Author', 'author', 'Author'], ['Treasury', 'treasury', 'Treasury'], ['Tokenomics', 'tokenomics', 'Tokenomics'],
    ['The patrons', 'patrons', "'The patrons'"], ['Pip’s office', 'office', "'Pip’s office'"], ['Ask Pip together', "'with-pip'", "'Ask Pip together'"],
  ]) {
    assert.ok(inStage.includes(`${key}: '${PLACE_ICONS[name]}'`), 'the game: ' + name);
    assert.ok(onMars ? pictures.includes(`${onMars}: '${PLACE_ICONS[name]}'`) : pictures.includes(`'${PLACE_ICONS[name]}'`), 'Mars: ' + name);
  }
});
