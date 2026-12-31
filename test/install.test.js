// Pip on the home screen (install.js and the four manifests), and the page where speakers check Pip's words.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { CODES, ENGLISH } from '../scripts/page-words.mjs';
import { appFor } from '../crossroads/install.js';

const url = (file) => new URL('../' + file, import.meta.url), read = (file) => readFileSync(url(file), 'utf8');
const setup = read('deploy/vps-setup.sh');
const APPS = [['crossroads', 'mars', '/', '/'], ['crossroads', 'passport', '/makers/passport.html', '/makers/'], ['playground', 'garden', '/garden/', '/garden/'], ['playground', 'workshop', '/', '/']];

test('every app has a manifest of its own, icons that are there and an address without a tail', () => {
  for (const [dir, app, start, scope] of APPS) {
    const manifest = JSON.parse(read(`${dir}/${app}.webmanifest`));
    assert.equal(manifest.start_url, start, 'nothing in the address says that it came from the icon');
    assert.equal(manifest.scope, scope);
    assert.equal(manifest.display, 'standalone');
    for (const purpose of ['any', 'maskable']) for (const size of [192, 512]) {
      const icon = manifest.icons.find((one) => one.purpose === purpose && one.sizes === `${size}x${size}`);
      const png = readFileSync(url(`${dir}/${icon.src}`));
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [size, size], icon.src);
    }
  }
});

test('a page offers the app it belongs to, and the shops and talk corners offer none', () => {
  assert.equal(appFor('malign.io', '/', 'io'), 'mars');
  assert.equal(appFor('malign.me', '/makers/music.html', 'music'), 'passport');
  assert.equal(appFor('malign.tech', '/garden/', 'garden'), 'garden');
  assert.equal(appFor('malign.tech', '/', 'workshop'), 'workshop');
  for (const [host, page] of [['malign.shop', 'shop'], ['shop.malign.me', 'ideas'], ['malign.me', 'talk'], ['malign.me', 'little-books'], ['malign.io', 'rooftop'], ['shop.gameoflife.digital', undefined]]) assert.equal(appFor(host, '/', page), '', `${host} ${page}`);
});

test('the offer waits in the menu, keeps nothing and is the same file on both sites', () => {
  const js = read('crossroads/install.js');
  assert.equal(read('playground/install.js'), js);
  assert.doesNotMatch(js, /localStorage|sessionStorage|fetch\(|sendBeacon|setTimeout|showModal/);
  assert.match(js, /event\.preventDefault\(\)/);
  for (const dir of ['crossroads', 'playground']) assert.match(read(`${dir}/shell.js`), /el\('script', \{ type: 'module', src: 'install\.js' \}\)/, 'a script of its own: a server with an older list still shows the menu');
  for (const words of ['On your home screen', 'Put Pip on the home screen', 'Tap Share, then Add to Home Screen.']) {
    assert.ok(js.includes(`'${words}'`), words);
    for (const site of ['crossroads', 'playground']) assert.ok(ENGLISH[words].includes(`${site}/install.js`), words);
  }
});

test('the server hands out the apps’ files on every site that offers one', () => {
  const makers = setup.match(/@makers path ([^\n]+)/)[1].split(' ');
  for (const file of ['install.js', 'passport.webmanifest', 'app-passport-192.png', 'app-passport-512.png']) assert.ok(makers.includes('/makers/' + file), file);
  assert.match(setup, /local shared="[^"]* \/install\.js /);
  for (const app of ['garden', 'workshop']) assert.ok(setup.includes(`/${app}.webmanifest /app-${app}-192.png /app-${app}-512.png`), app);
});

test('the speakers’ page has every sentence of its round in every language, and sends and keeps nothing', async () => {
  const { PARTS, ROUND } = await import('../crossroads/check-words-list.js');
  const total = PARTS.reduce((sum, part) => sum + part.sentences.length, 0);
  assert.ok(ROUND && total);
  for (const code of CODES) {
    const said = JSON.parse(read(`crossroads/check-words-${code}.js`).match(/PIP_CHECK_WORDS: (\[.*\]) \}\);\n$/)[1]);
    assert.equal(said.length, total, code);
    assert.ok(said.every((one) => typeof one === 'string' && one.trim()), code);
  }
  const js = read('crossroads/check-words.js'), html = read('crossroads/check-words.html');
  assert.doesNotMatch(js, /localStorage|sessionStorage|fetch\(|sendBeacon|XMLHttp|innerHTML/);
  assert.match(html, /<meta name="robots" content="noindex">/);
  assert.match(html, /Nothing you write here is sent or kept\./);
  assert.ok(!read('crossroads/sw.js').includes('check-words'), 'it is no part of the offline copy');
  assert.ok(existsSync(url('scripts/check-words.mjs')));
});
