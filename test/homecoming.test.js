import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { homeArt } from '../crossroads/homecoming-art.js';
import { createRun } from '../crossroads/meteor-run.js';
import { openChoices } from '../crossroads/passport-pattern.js';
import { ENGLISH } from '../scripts/page-words.mjs';

Object.assign(globalThis, { matchMedia: () => ({ matches: false }) }); // tour-kit.js asks for less motion when it loads
const { goodbyePicture, street } = await import('../crossroads/goodbye.js');

const read = (/** @type {string} */ file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');

test('the three scenes are drawn, and the tree gets the presents the pilot caught', () => {
  const count = (/** @type {string} */ art) => art.split('hc-gift').length;
  for (const shot of ['crash', 'window', 'christmas']) assert.match(homeArt(shot, 3), /^\s*<svg[\s\S]*<\/svg>\s*$/);
  assert.ok(count(homeArt('christmas', 7)) > count(homeArt('christmas', 0)));
  assert.equal(count(homeArt('christmas', 0)) - 1, 3, 'one each for Bonnie, Mom and Dad, whatever the flight brought');
});

test('a child’s or teenager’s landing never opens a door to the adults’ game', () => {
  const doors = read('crossroads/crossroads.js').split('export const DOORS')[1].split('};')[0];
  for (const age of ['kids', 'teens']) {
    const line = doors.split('\n').find((row) => row.trim().startsWith(age + ':')) || '';
    assert.match(line, /malign\.(me|tech)/);
    assert.doesNotMatch(line, /gameoflife|eaderboard|shop/);
  }
});

test('the landing keeps nothing and asks nothing of a server', () => {
  for (const file of ['homecoming.js', 'homecoming-art.js']) {
    assert.doesNotMatch(read('crossroads/' + file), /localStorage|sessionStorage|fetch\(|XMLHttp|await import\(/);
  }
});

test('a flight tells which presents were caught, each once', () => {
  const run = createRun(0);
  for (let i = 0; i < 4000 && run.state.status === 'playing'; i++) {
    const next = run.state.gifts.find(({ x }) => x > run.state.x - 30);
    if (run.state.y > (next?.y ?? 200) + 6 && run.state.vy > -40 || i === 0) run.flap();
    run.step(1 / 60);
  }
  assert.ok(run.state.got.length > 0);
  assert.equal(run.state.got.length, run.state.caught);
  assert.deepEqual([...new Set(run.state.got)], run.state.got);
  assert.ok(run.state.got.every((gift) => gift >= 0 && gift < 7));
});

test('the goodbye lights one window for each screen played with, and its picture has no words', () => {
  const none = Array.from({ length: 11 }, () => false), lit = (/** @type {boolean[]} */ played) => street(played).split('fill="#ffd166"').length;
  assert.ok(lit(none.map((_, i) => i < 3)) > lit(none));
  const picture = goodbyePicture(none, openChoices({ stamps: ['pilot'], gifts: [0, 6] }));
  assert.match(picture, /^<svg xmlns=/);
  assert.doesNotMatch(picture, /<text|href="(?!#)/);
});

test('the goodbye comes only when asked, leaving is as easy as staying, and nothing calls anybody back', () => {
  const code = read('crossroads/goodbye.js').replace(/^\s*(\/\/|\*|\/\*\*).*$/gm, '');
  assert.doesNotMatch(code, /localStorage|sessionStorage|fetch\(|XMLHttp|sendBeacon|beforeunload|pagehide|visibilitychange|Notification|navigator\.share/);
  assert.doesNotMatch(code, /pressure|clientX|clientY|offsetX|pageX|radiusX|touches|timeStamp|performance\.now/, 'the glass knows that it is pressed and nothing else');
  assert.equal([...read('crossroads/tour.js').matchAll(/openGoodbye\(/g)].length, 1);
  const words = Object.entries(ENGLISH).filter(([, where]) => where.includes('crossroads/goodbye.js')).map(([text]) => text);
  assert.ok(words.length > 12);
  for (const text of words) assert.ok(code.includes(text), text);
  assert.doesNotMatch(words.join(' '), /come back|tomorrow|miss you|sad/i);
});
