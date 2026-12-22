import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { homeArt } from '../crossroads/homecoming-art.js';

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
