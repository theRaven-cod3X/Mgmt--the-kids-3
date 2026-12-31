// The maker's shelves (21 Dec 2026): names and genres on the public journal, official YouTube links only on
// Euterpe's adult page behind an age confirmation, and nothing on the kids' and teens' sites.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { SHELVES, shelved } from '../crossroads/artists.js';
import { LISTENING } from '../public/listening.js';

const read = (/** @type {string} */ f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('every shelved artist has a unique key and verified official links, and no link waits for a missing artist', () => {
  const keys = shelved().map((a) => a.key);
  assert.equal(new Set(keys).size, keys.length);
  assert.deepEqual([...keys].sort(), Object.keys(LISTENING).sort());
  for (const shelf of SHELVES) assert.ok(shelf.artists.length, shelf.genre);
  for (const [key, l] of Object.entries(LISTENING)) {
    for (const href of [l.channel, ...l.songs.map((s) => s.url)]) {
      const url = new URL(href);
      assert.equal(url.origin, 'https://www.youtube.com', `${key}: ${href}`);
    }
    for (const s of l.songs) assert.match(new URL(s.url).searchParams.get('v') || '', /^[\w-]{11}$/, key);
  }
});

test('the public journal shows names by genre with no external links or players', () => {
  const html = read('crossroads/artists.html'), js = read('crossroads/artists.js');
  assert.match(html, /<h2 id="shelves-title">On my shelves<\/h2>/);
  assert.match(html, /href="https:\/\/malign\.io\/#adults-music"/);
  assert.doesNotMatch(html + js, /<iframe|<audio|<video|<embed|youtube|spotify|soundcloud/i);
  assert.match(js, /published: true, emblem: SAUL/, 'SAUL keeps the first dedication');
  assert.match(html, /Nobody named here takes part in it or stands behind it\./);
});

test('Euterpe keeps the links in a template until the birth year is told, and never embeds them', () => {
  const html = read('public/patron-music.html');
  const template = html.slice(html.indexOf('<template id="listening-shelves">'), html.indexOf('</template>'));
  for (const a of shelved()) assert.ok(template.includes(LISTENING[a.key].songs[0].url), a.key);
  assert.equal(html.indexOf('youtube.com'), html.indexOf('youtube.com', html.indexOf('<template id="listening-shelves">')), 'every YouTube link is inside the template');
  assert.match(html, /id="age-door"/);
  assert.doesNotMatch(html, /I’m 18 or older/, 'the birth-year question is the only one');
  assert.match(html, /<script type="module" src="listening-gate\.js"><\/script>/);
  assert.match(html, /Nobody named here takes part in it or stands behind it\./);
  assert.doesNotMatch(html, /<iframe|<audio|<video|<embed/i);
  const gate = read('public/listening-gate.js');
  assert.match(gate, /adultVisit\(adultAnswer,/);
  assert.doesNotMatch(gate, /localStorage|sessionStorage|cookie|fetch\(/);
  for (const other of ['patron-stage.html', 'patron-literature.html']) assert.doesNotMatch(read(`public/${other}`), /youtube\.com|listening-gate/, other);
});

test('no kids’ or teens’ page links to YouTube music', () => {
  for (const file of readdirSync(new URL('../playground/', import.meta.url)).filter((f) => f.endsWith('.html') || f.endsWith('.js'))) {
    assert.doesNotMatch(read(`playground/${file}`), /www\.youtube\.com\/(watch|@)/, file);
  }
});
