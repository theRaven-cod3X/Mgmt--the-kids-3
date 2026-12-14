// Pip's garden (kids), Pip's workshop (teenagers) and the crossroads: the rules they play by, where each path
// lands, and the promise that these pages keep nothing and send nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { step, living, settle, stamp, SHAPES } from '../playground/life-toy.js';
import { step as gameStep } from '../public/life.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const empty = (n) => Array(n * n).fill(0);

test('the toy plays by the same rules as the game', () => {
  // any board, one generation: the toy and the game's own engine agree, square for square
  let seed = 11;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let round = 0; round < 20; round++) {
    const n = 32, cells = Array.from({ length: n * n }, () => (rand() < 0.35 ? 1 : 0));
    assert.deepEqual(step(cells, n), Array.from(gameStep(Uint8Array.from(cells), n), (v) => (v ? 1 : 0)));
  }
});

test('the shapes do what their words say', () => {
  const end = (key, n = 16, cap = 300) => settle(stamp(empty(n), n, SHAPES[key].cells), n, cap);
  assert.deepEqual([end('block').ending, end('block').alive], ['still', true]);
  assert.deepEqual([end('blinker').ending, end('blinker').generations], ['loop', 2]);
  assert.equal(end('toad').ending, 'loop');
  assert.deepEqual([end('pulsar').ending, end('pulsar').generations], ['loop', 3]);
  assert.equal(SHAPES.pulsar.cells.length, 48);
  // a glider walks: after four generations it is the same shape, one square down and one to the right
  const n = 8, start = stamp(empty(n), n, SHAPES.glider.cells, [1, 1]);
  let now = start;
  for (let i = 0; i < 4; i++) now = step(now, n);
  assert.deepEqual(now, stamp(empty(n), n, SHAPES.glider.cells, [2, 2]));
  // and on a board that wraps, it comes back to where it started
  assert.deepEqual([end('glider', 8).ending, end('glider', 8).generations], ['loop', 32]);
  assert.equal(end('ship', 16).ending, 'loop');
  assert.equal(end('rpent', 16, 50).ending === 'restless' || end('rpent', 16, 50).generations > 10, true, 'five squares, a long story');
  // every shape fits the teenagers' board, and the kids' shapes fit theirs
  for (const s of Object.values(SHAPES)) assert.ok(Math.max(...s.cells.flat()) < 16, s.name);
  for (const key of ['block', 'blinker', 'glider', 'toad']) assert.ok(Math.max(...SHAPES[key].cells.flat()) < 8, key);
});

test('an empty board is empty, one seed dies, and a board at the cap is still alive', () => {
  assert.deepEqual(settle(empty(8), 8), { ending: 'empty', generations: 0, alive: false });
  const one = empty(8); one[27] = 1;
  assert.deepEqual(settle(one, 8), { ending: 'empty', generations: 1, alive: false });
  assert.equal(living(stamp(empty(8), 8, SHAPES.block.cells)), 4);
  assert.deepEqual(settle(stamp(empty(16), 16, SHAPES.rpent.cells), 16, 3), { ending: 'restless', generations: 3, alive: true });
});

const files = (dir) => readdirSync(path.join(ROOT, dir)).map((f) => [`${dir}/${f}`, readFileSync(path.join(ROOT, dir, f), 'utf8')]);
const ALLOWED = ['https://malign.io', 'https://malign.me', 'https://malign.tech', 'https://gameoflife.digital', 'https://github.com/theRaven-cod3X/mgmt--the-kids-3'];

test('these pages keep nothing and send nothing', () => {
  for (const [name, text] of [...files('playground'), ...files('crossroads')]) {
    for (const word of ['localStorage', 'sessionStorage', 'indexedDB', 'document.cookie', 'fetch(', 'XMLHttpRequest', 'sendBeacon', 'WebSocket', 'EventSource', 'serviceWorker', 'navigator.geolocation', 'getUserMedia', 'import(']) {
      assert.equal(text.includes(word), false, `${name} uses ${word}`);
    }
    // nothing is loaded from anywhere else: no outside script, stylesheet, picture or font
    for (const m of text.matchAll(/(?:src|href)="([^"]+)"/g)) {
      const address = m[1];
      if (/^https?:/.test(address)) assert.ok(ALLOWED.includes(address), `${name} points at ${address}`);
      else assert.doesNotMatch(address, /^\/\/|^data:text|^javascript:/i, `${name}: ${address}`);
    }
    assert.doesNotMatch(text, /<script(?![^>]*\bsrc=")[^>]*>[^<]/, `${name} has an inline script`);
    assert.doesNotMatch(text, /@import|url\(\s*['"]?https?:/i, `${name} loads a style or font from outside`);
    assert.doesNotMatch(text, /<form|<input type="(?:text|email|password|tel)"/i, `${name} asks the visitor to type something`);
  }
});

test('every path of the crossroads lands: kids on malign.me, teenagers on malign.tech, adults on gameoflife.digital', () => {
  const source = readFileSync(path.join(ROOT, 'crossroads', 'crossroads.js'), 'utf8');
  const paths = [...source.matchAll(/\{ key: '(\w+)', name: '[^']+', who: '[^']+', colour: '#[0-9A-F]{6}', to: (null|'[^']+'), place: '[^']+' \}/g)].map((m) => [m[1], m[2].replace(/'/g, '')]);
  assert.deepEqual(paths, [['kids', 'https://malign.me'], ['teens', 'https://malign.tech'], ['adults', 'https://gameoflife.digital'], ['seniors', 'https://gameoflife.digital']]);
  // and with scripts off, the same three places are plain links
  const page = readFileSync(path.join(ROOT, 'crossroads', 'index.html'), 'utf8');
  const plain = page.slice(page.indexOf('<noscript>'), page.indexOf('</noscript>'));
  for (const address of ['https://malign.me', 'https://malign.tech', 'https://gameoflife.digital']) assert.ok(plain.includes(`href="${address}"`), address);
  // a page that comes back from the browser's memory puts Pip back on Mars
  assert.match(source, /addEventListener\('pageshow'/);
});

test('the kids’ page is small and plain: few words, big buttons, nothing to buy or sign', () => {
  const page = readFileSync(path.join(ROOT, 'playground', 'kids.html'), 'utf8');
  const words = page.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  for (const never of ['wallet', 'crypto', 'coin', 'dukát', 'DAO', 'sign in', 'price', 'pay ', 'gameoflife.digital', 'github']) assert.equal(words.toLowerCase().includes(never.toLowerCase()), false, never);
  assert.equal((page.match(/<a /g) || []).length, 1, 'one link only: back to Mars');
  assert.ok(page.includes('href="https://malign.io"'));
  assert.match(page, /keeps nothing and sends nothing/);
});
