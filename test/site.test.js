// The game's address is written in ten files. They must always agree, and one script moves them together.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { siteNow, cleanSite, moveSite, SITE_FILES } from '../scripts/site.mjs';
import { SITE_URL, SITES } from '../public/config.js';

const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');

test('the page, the sitemap and the robots file all carry the address in the settings', () => {
  assert.equal(siteNow(), SITE_URL);
  const page = read('public/index.html');
  assert.match(page, new RegExp(`<link rel="canonical" href="${SITE_URL}/">`));
  assert.match(page, new RegExp(`<meta property="og:url" content="${SITE_URL}/">`));
  assert.equal(JSON.parse(page.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]).url, SITE_URL + '/');
  assert.match(read('public/sitemap.xml'), new RegExp(`<loc>${SITE_URL}/</loc>`));
  assert.match(read('public/robots.txt'), new RegExp(`^Sitemap: ${SITE_URL}/sitemap\\.xml$`, 'm'));
});

test('one move changes every file, and nothing else in them', () => {
  const moved = moveSite('https://example.org');
  assert.deepEqual(moved.map((f) => f.file), SITE_FILES);
  assert.deepEqual(moved.map((f) => f.changes), [1, 6, 1, 7, ...SITE_FILES.slice(4).map(() => 3)]); // the page: canonical, og:url, og:image, twitter:image, the JSON-LD url and its licence; each other page: canonical, og:url, og:image
  for (const f of moved) {
    if (f.file !== 'public/config.js') assert.equal(f.after.includes(SITE_URL), false, f.file + ' still names the old address');
    assert.equal(f.after.split('https://example.org').join(SITE_URL), f.before, f.file + ' changed only where the address was');
  }
  // the other sites named in the settings are left alone
  const config = moved[0].after;
  assert.match(config, /export const SITE_URL = 'https:\/\/example\.org';/);
  for (const other of Object.values(SITES)) assert.ok(config.includes(`'${other}'`), other + ' is still in the settings');
});

test('every page people share has its own link preview, the same words as its title and description', () => {
  for (const file of SITE_FILES.filter((f) => f.endsWith('.html') && f !== 'public/index.html')) {
    const page = read(file), url = SITE_URL + '/' + file.slice('public/'.length);
    const get = (/** @type {RegExp} */ find) => page.match(find)?.[1];
    assert.equal(get(/<link rel="canonical" href="([^"]+)">/), url, file);
    assert.equal(get(/<meta property="og:url" content="([^"]+)">/), url, file);
    assert.equal(get(/<meta property="og:title" content="([^"]+)">/), get(/<title>([^<]+)<\/title>/), file);
    assert.equal(get(/<meta property="og:description" content="([^"]+)">/), get(/<meta name="description" content="([^"]+)">/), file);
    assert.equal(get(/<meta property="og:image" content="([^"]+)">/), SITE_URL + (file.endsWith('/tokenomics.html') ? '/og-dukat.jpg' : '/og.jpg'), file); // the coin has a picture that says it is a draft
  }
});

test('only a plain https address is taken', () => {
  assert.equal(cleanSite(' https://Malign.IO/ '), 'https://malign.io');
  for (const bad of ['', 'malign.io', 'http://malign.io', 'https://malign.io/play', 'https://malign.io:8443', 'https://localhost', 'https://1.2.3', 'https://user@malign.io', 'https://malign.io/?x=1', 'javascript:alert(1)']) assert.throws(() => cleanSite(bad), /address/, bad);
});
