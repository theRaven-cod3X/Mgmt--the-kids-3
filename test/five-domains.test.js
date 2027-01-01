// The five domain welcomes, Heart and Soul, the artists' journal and the two music games (21 Dec 2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { judgeTap, tapWords, HEART_BEATS, TOLERANCE } from '../crossroads/beat.js';
import { TRACKS, signalFor, verdictFor } from '../crossroads/music.js';
import { ARTISTS, published, entryWords } from '../crossroads/artists.js';
import { blinkerAnswer, cellsFrom, nextGeneration, count, GARDEN_DEMO } from '../playground/welcome.js';

const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');

test('each domain opens with Pip’s welcome and something to do at once', () => {
  const io = read('crossroads/index.html');
  assert.match(io, /<h1>Pip’s Universe<\/h1>/);
  assert.match(io, /Hello, Earth! I’m Pip\. I see one tiny light down there\. Will you help me find who lit it\?/);
  for (const [label, href] of [['Choose a destination', '#crew'], ['Find a place', 'map.html'], ['Full project timeline', 'roadmap.html'], ['Artist dedications', 'artists.html'], ['Pip’s music', 'music.html']]) {
    assert.match(io, new RegExp(`<a href="${href}"[^>]*>${label}</a>`), label);
  }
  for (const group of ['Discover', 'Play', 'Heart and Soul', 'Meet Pip', 'Our journey']) assert.ok(io.includes('</span> ' + group + '</h2>'), group);
  assert.match(read('crossroads/crossroads.js'), /const build=!key && !topic && \(!location\.hash \|\| location\.hash==='#build'\);/, 'the rocket comes first; a link that names an age or a topic starts at the ages');
  const garden = read('playground/kids.html');
  assert.match(garden, /Plant a little animal\./);
  assert.match(garden, /id="quick-seeds"/);
  const workshop = read('playground/teens.html');
  assert.match(workshop, /Can you predict what happens next\?/);
  for (const part of ['Experiment', 'Predict', 'Twelve challenges', 'Learn how it works']) assert.ok(workshop.includes(part), part);
  assert.match(workshop, /Patterns and music/);
  const shop = read('playground/shop.html');
  assert.match(shop, /Draw an idea or make a postcard for Pip\. It stays on your device\./);
  assert.doesNotMatch(shop.split('<ul')[0], /adult/i, 'the shop opens with what a child can do');
  assert.equal((shop.match(/class="place-card activity-card"/g) || []).length, 3);
  const home = read('public/arrival.js');
  assert.match(home, /Draw a world\. Grow it into a planet\. Can you outsmart \{ai\}\?/);
  for (const place of ['Play', 'Pip’s games', 'My worlds', 'Community', 'Learn']) assert.ok(home.includes(`t('${place}')`), place);
  // No practice round on the front door: Play asks who is playing, and the games sit on the home itself.
  assert.doesNotMatch(home, /#practice|t\('Practice'\)/);
  assert.match(home, /class: 'games-sky home-games'/);
  // The game home groups its controls under five headings, in this order.
  const groups = [...home.matchAll(/group\('home-[a-z]+', (?:t\('([^']+)'\)|'([^']+)')/g)].map(m => m[1] || m[2]);
  assert.deepEqual(groups, ['Play', 'My worlds', 'Community', 'DAO', 'Learn']);
});

test('the garden demo grows three seeds into a square that stays, and the Blinker turns', () => {
  const start = cellsFrom(GARDEN_DEMO), next = nextGeneration(start, 5);
  assert.equal(count(start), 3);
  assert.equal(count(next), 4);
  assert.deepEqual(nextGeneration(next, 5), next, 'a block stays');
  const blink = blinkerAnswer();
  assert.equal(blink.answer, 'turns');
  assert.deepEqual(nextGeneration(blink.next, 5), blink.start, 'and turns back');
});

test('round one compares the prediction kindly with the real result', () => {
  const heart = signalFor(TRACKS[0]);
  assert.deepEqual([heart.start, heart.end, heart.answer], [27, 9, 'fewer']);
  assert.match(verdictFor('fewer', heart.answer), /^You predicted it!/);
  assert.match(verdictFor('more', heart.answer), /how we learn/);
  assert.equal(verdictFor('', heart.answer), '');
  for (const track of TRACKS) assert.ok(['more', 'fewer', 'same'].includes(signalFor(track).answer));
});

test('round two: the heart glows on beats 1, 5, 9 and 13 and a tap counts within 40% of a beat', () => {
  assert.deepEqual([...HEART_BEATS], [0, 4, 8, 12]);
  assert.equal(TOLERANCE, 0.4);
  const beat = 0.5;
  assert.equal(judgeTap(0, beat), 0);
  assert.equal(judgeTap(4 * beat + 0.39 * beat, beat), 1);
  assert.equal(judgeTap(8 * beat - 0.39 * beat, beat), 2);
  assert.equal(judgeTap(12 * beat, beat), 3);
  assert.equal(judgeTap(2 * beat, beat), -1, 'between hearts');
  assert.equal(judgeTap(4 * beat + 0.45 * beat, beat), -1, 'too far');
  assert.match(tapWords(4 * beat, beat, 4), /Right on the beat/);
  assert.match(tapWords(4 * beat - 0.3 * beat, beat, 4), /before/);
  const js = read('crossroads/beat.js');
  assert.doesNotMatch(js, /getUserMedia|localStorage|sessionStorage|fetch\(|sendBeacon|score\s*=/, 'no microphone, nothing kept, no score');
  const html = read('crossroads/music.html');
  for (const control of ['tap-start', 'tap-slow', 'tap-sound', 'tap-next']) assert.match(html, new RegExp(`id="${control}"`));
  assert.match(html, /id="tap-sound" aria-pressed="false"[^>]*>Sound off</, 'sound is opt-in');
});

test('Heart and Soul keeps its address, Music for SAUL and the seven parts in order', () => {
  const html = read('crossroads/music.html');
  const order = ['id="heart-title"', 'id="listen-title"', 'id="beat-invite"', 'id="playlist-title"', 'id="muse-title">Music for SAUL', 'id="recent-title"', 'id="explore-title"'];
  const at = order.map((mark) => html.indexOf(mark));
  assert.ok(at.every((i) => i > 0), 'every part is there');
  assert.deepEqual(at.filter((i) => i !== at[3]), [...at.filter((i) => i !== at[3])].sort((a, b) => a - b), 'in the planned order');
  assert.match(html, /Five tunes made by Pip’s Game of Life/);
  assert.deepEqual(TRACKS.map((t) => t.name).filter((n) => ['For SAUL', 'Pip’s lullaby', 'Mars at night'].includes(n)).length, 3);
  assert.match(read('crossroads/shell.js'), /title: 'Heart and Soul'/, 'Music stays the short label, Heart and Soul the full title');
});

test('the artists’ journal shows only approved entries and sends listeners through the adults’ path', () => {
  assert.deepEqual(published().map((a) => a.key), ['saul']);
  assert.deepEqual(published([...ARTISTS, { ...ARTISTS[0], key: 'x', name: 'Not yet', published: false }]).map((a) => a.key), ['saul']);
  assert.equal(entryWords(ARTISTS[0]).songs, 'Songs to come');
  const html = read('crossroads/artists.html'), js = read('crossroads/artists.js');
  assert.match(html, /<h1>To the artists I’ve been listening to<\/h1>/);
  assert.match(html, /Nobody named here takes part in it or stands behind it\./);
  assert.doesNotMatch(html + js, /<iframe|<audio|<video|<embed|youtube|spotify|soundcloud/i, 'no external players');
  assert.match(js, /href: '\.\/#adults-music'/, 'official listening only through Mars');
  assert.match(read('deploy/vps-setup.sh'), /for key in map music artists roadmap heroes muses; do/, 'the shared routing knows the artists’ page');
});

test('Window melody: three phases, kept notes, keys 1 to 4, a written tune in calm mode', () => {
  const js = read('public/scene-lights.js');
  for (const words of ['Watch', 'Your turn', 'Complete', 'Your right notes are kept.', 'Show me again', 'Keys 1 to 4 play the windows.', 'Game sound']) assert.ok(js.includes(`t('${words}')`), words);
  assert.match(js, /if \(right\) progress\+\+;/, 'a wrong window keeps the progress');
  assert.match(js, /written\.hidden = !calm\(\);/);
});
