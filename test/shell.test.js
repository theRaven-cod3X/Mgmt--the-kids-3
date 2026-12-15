// One look for every site: the game's top bar, wave and bottom bar (shell.css, shell.js) on each of Pip's pages,
// the same file in both folders, in the game's own colours, and never a way from a kids' page to the adults' game.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const PAGES = ['crossroads/index.html', 'crossroads/roadmap.html', 'crossroads/community.html', 'playground/kids.html', 'playground/teens.html', 'playground/shop.html', 'playground/community.html'];

test('every page of Pip’s sites wears the game’s shell, and both folders hold the same shell', () => {
  for (const f of ['shell.css', 'shell.js', 'ring.svg']) assert.equal(read(`crossroads/${f}`), read(`playground/${f}`), f);
  for (const page of PAGES) {
    const html = read(page);
    assert.match(html, /<link rel="stylesheet" href="shell\.css">/, page);
    assert.match(html, /<script type="module" src="shell\.js"><\/script>/, page);
    assert.ok(html.indexOf('shell.js') < html.lastIndexOf('<script type="module"'), `${page}: the shell is built before the page's own script runs`);
  }
});

test('the shell uses the game’s colours and name, and leads only to Pip’s own places', () => {
  const css = read('playground/shell.css'), js = read('playground/shell.js'), game = read('public/styles.css');
  for (const hex of ['#FBF6EA', '#1E2A44', '#1F5FA8', '#E39B1C', '#0F1B3D', '#17254D']) { assert.ok(css.includes(hex), hex); assert.ok(game.includes(hex), `${hex} is the game's`); }
  assert.match(js, /Violent Night/);
  assert.doesNotMatch(js, /gameoflife\.digital/, 'no link to the adults’ game from the shell');
  assert.doesNotMatch(js, /fetch\(|localStorage|sessionStorage|cookie/, 'the shell keeps nothing and sends nothing');
  assert.match(read('playground/playground.css'), /--paper: #FBF6EA; --ink: #1E2A44/);
});

test('the garden and the workshop speak the game’s words', () => {
  for (const f of ['playground/kids.html', 'playground/teens.html']) assert.match(read(f), />Wake it up<\/button>/, f);
});
