// Pip's heroes on malign.io and the muse and the music: the heroes are the game's own list, each with a page written
// from crossroads/heroes.js, a symbol drawn in cells (never a likeness), and the sentence that nobody named takes part.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PIP_FRIENDS } from '../public/config.js';
import { HEROES, INK, NOTE, LEAD, SAUL, dedication } from '../crossroads/heroes.js';
import { PAGES } from '../scripts/heroes.mjs';
import { MUSES } from '../crossroads/muses.js';
import { TRACKS, lifeStep } from '../crossroads/music.js';
import { behindDoor } from './support/age-door.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('the heroes are exactly the game’s PIP_FRIENDS, in order, with names never changed', () => {
  assert.deepEqual(HEROES.map((h) => [h.icon, h.who, h.title, !!h.memory, !!h.office, !!h.reached]),
    PIP_FRIENDS.map((f) => [f.icon, f.who, f.title, !!f.memory, !!f.office, !!f.reached]));
  assert.deepEqual(HEROES.map((h) => h.key), ['tesla', 'musk', 'zelenskyy', 'trump', 'un', 'eu', 'cz']);
  assert.match(PAGES['heroes.html'], /<h1>Unsung Heroes<\/h1>/);
  assert.ok(PAGES['heroes.html'].includes(LEAD));
  for (const h of HEROES) {
    assert.ok(PAGES['heroes.html'].includes(`href="hero-${h.key}.html"`));
    assert.ok(PAGES[`hero-${h.key}.html`].includes(dedication(h)));
  }
});

test('every hero’s symbol is a 16 by 16 board of known colours, and says it is a symbol', () => {
  for (const h of [...HEROES, SAUL, ...MUSES]) {
    const rows = h.art.trim().split('\n');
    assert.equal(rows.length, 16, h.key);
    for (const row of rows) { assert.equal(row.length, 16, h.key); for (const c of row) assert.ok(c === '.' || INK[c], `${h.key}: ${c}`); }
    assert.doesNotMatch(h.drawn, /face|portrait|photo|likeness/i, h.key);
  }
});

test('the heroes’ pages are written from the list (node scripts/heroes.mjs) and carry the dedication’s note', () => {
  assert.equal(Object.keys(PAGES).length, HEROES.length + 1 + MUSES.filter((m) => !m.page).length + 2);
  for (const [name, html] of Object.entries(PAGES)) {
    assert.equal(read(`crossroads/${name}`), html, `${name} is older than crossroads/heroes.js: run node scripts/heroes.mjs`);
    assert.ok(html.includes(NOTE), name);
    assert.match(html, /<script type="module" src="shell\.js"><\/script>/, name);
    assert.doesNotMatch(html, name === 'people.html' ? /<img(?![^>]*(?:wolf|raven)\.svg)/ : /<img(?![^>]*wolf\.svg)/, `${name}: no pictures but the drawn cells, the wolf and the author’s Raven`);
  }
  for (const h of HEROES) assert.match(PAGES[`hero-${h.key}.html`], new RegExp(`<h1>${h.who.replace(/\./g, '\\.')}</h1>`));
  // the kids' and teens' pages never lead to the heroes
  for (const f of ['playground/kids.html', 'playground/teens.html', 'playground/shop.html']) assert.doesNotMatch(read(f), /heroes?\.html|hero-/, f);
});

test('Pip’s five tunes each start from a living 8 by 16 board', () => {
  assert.equal(TRACKS.length, 5);
  for (const t of TRACKS) {
    const rows = t.seed.split('|');
    assert.equal(rows.length, 8, t.name); for (const r of rows) assert.equal(r.length, 16, t.name);
    assert.ok(rows.join('').includes('#'), t.name);
    assert.equal(t.scale.length, 8, t.name);
  }
  const blinker = new Uint8Array(128); blinker[16 + 1] = blinker[16 + 2] = blinker[16 + 3] = 1;
  assert.deepEqual([...lifeStep(lifeStep(blinker))], [...blinker]);
  const js = read('crossroads/music.js');
  assert.doesNotMatch(js, /autoplay|\.mp3|\.ogg|https?:/);
});

test('SAUL has a shrine on the music page and his songs remain separate from Pip’s tunes', () => {
  const html = read('crossroads/music.html');
  assert.match(html, /<h1 id="heart-title">Heart and Soul<\/h1>/, 'the page is Heart and Soul, at the same address');
  assert.match(html, /<h2 id="muse-title">Music for SAUL<\/h2>/, 'the featured dedication keeps its name');
  assert.match(html, /<figure class="m-shrine" id="shrine">/);
  assert.match(html, /R\.P\.T\.P 🙏❤️/);
  assert.match(html, /playlist of SAUL’s songs is still to come/);
  assert.ok(html.includes(MUSES[0].letter));
  assert.equal(SAUL.who, 'SAUL');
  assert.equal(MUSES[0].who, SAUL.who);
  assert.match(html, /href="heroes\.html">⭐ Unsung Heroes/);
  assert.ok(html.includes(NOTE));
  assert.match(read('crossroads/music.js'), /artSvg\(SAUL, /);
  assert.equal(HEROES.some((h) => h.key === 'saul'), false, 'Saul has his shrine on the music page; the game’s heroes stay the owner’s list');
});

test('the dedications all lead to music and patron links wait for an adult choice on Mars', () => {
  const music = read('crossroads/music.html');
  for (const [file, html] of Object.entries({ ...PAGES, 'music.html': music })) {
    assert.match(html, /PIP THE BOT LLM<\/title>/, file);
    if (file !== 'music.html') assert.match(html, /^(?:muse|people)/.test(file) ? /href="https:\/\/malign\.io\/music\.html"/ : /href="music\.html"/, file);
    // All gallery pages have a fixed, all-ages Raven roadmap. Only two link to a chapter of the public letter.
    const roadmap = '<a href="https://raven.malign.io/roadmap.html" data-raven-roadmap rel="noreferrer">Roadmap</a>';
    assert.ok(html.includes(roadmap), file);
    const chapter = file === 'heroes.html' ? 'dedications' : file === 'music.html' ? 'listen' : '', letter = chapter || file === 'people.html';
    const anchor = '<a href="https://raven.malign.io/author.html' + (chapter && '#' + chapter) + '" data-raven-letter rel="noreferrer">';
    if (letter) assert.ok(html.includes(anchor),file);
    // The muses live on malign.me and the rest on malign.io, so a page may name the other site, by its fixed address only.
    const rest = html.replace(/<a (class="h-card" )?href="https:\/\/malign\.(?:io\/(?:music|heroes|map)\.html|io\/#adults-(?:earth|music)|me\/makers\/muses\.html)"/g, '<a');
    assert.doesNotMatch((letter ? rest.replace(anchor, '') : rest).replace(roadmap, ''), /gameoflife\.digital|autoplay|<iframe|<audio|<video|<embed|(?:src|href)="(?:https?:)?\/\//i, file);
  }
  assert.match(music, /href="https:\/\/malign\.io\/#adults-music"/);
  assert.match(PAGES['muse-gaia.html'], /href="https:\/\/malign\.io\/#adults-earth"/);
});

test('the forum’s and the guide’s demos: plain pages for adults that say they are demos, ask for nothing and send nothing', () => {
  for (const f of ['public/forum.html', 'public/wiki.html']) {
    const html = behindDoor(read(f));
    assert.match(html, /<p class="demo-banner"><b>Demo\.<\/b>/, f);
    assert.doesNotMatch(html, /<script|<form|<input|<textarea/, f);
    assert.doesNotMatch(html, /href="https:\/\/(forum|wiki)\.gameoflife\.digital/, `${f}: no link to the real places until they run`);
  }
  assert.match(read('public/community.html'), /href="forum\.html".*href="wiki\.html"/);
  assert.match(read('public/app.js'), /el\('a', \{ href: 'community\.html', 'data-tip': t\(handbookText\('nav\.community'\)\) \}/);
  assert.match(read('crossroads/music.html'), /<h2 id="memes-title">Memes<\/h2>/);
});

test('every muse has a page that says why, and the mythic ones get a letter from one myth to another', () => {
  assert.equal(MUSES[0].key, 'saul'); assert.equal(MUSES[0].page, 'music.html');
  for (const m of MUSES) {
    assert.ok(m.why.length > 40 && m.letter.length > 20, m.key);
    if (m.page) continue;
    const html = PAGES[`muse-${m.key}.html`];
    assert.match(html, /<h2 id="why-title">Why a muse<\/h2>/, m.key);
    assert.equal(/A letter, from one myth to another/.test(html), !!m.mythic, m.key);
  }
  assert.deepEqual(MUSES.filter((m) => m.mythic).map((m) => m.key), ['odin', 'gaia']);
  assert.match(PAGES['muses.html'], /href="https:\/\/malign\.io\/music\.html"/);
  for (const [file, html] of Object.entries(PAGES)) {
    assert.ok(html.includes(`<meta property="og:url" content="https://malign.${/^(?:muse|people)/.test(file) ? 'me/makers' : 'io'}/${file}">`), file);
  }
});

test('malign.me’s front page shows the author by pseudonym, every muse, and no profile but the one on this device', () => {
  const html = PAGES['people.html'], js = read('crossroads/people.js');
  for (const m of MUSES) assert.ok(html.includes(`<b>${m.who}</b>`), m.key);
  assert.match(html, /R\.P\.T\.P 🙏❤️/);
  assert.match(html, /<div class="h-board" data-grown>/, 'the board is for grown-ups');
  assert.ok(read('raven/crossroads/author.html').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').includes('I have a dream for this game. Two people, years apart, pull their chairs a little closer to see what three tiny squares will do.'), 'the author’s own words, unchanged');
  assert.equal(read('crossroads/raven.svg'), read('brand/raven/raven.svg'), 'the Raven’s profile picture');
  assert.doesNotMatch(js, /fetch|XMLHttp|sendBeacon|setItem|stampKept|keepPassport/, 'it only reads');
});

test('the forum’s demo has a room for every Senate seat and three ages; the guide is filled from the project’s sources', async () => {
  const { demos } = await import('../scripts/community-demo.mjs');
  const { SEATS } = await import('../public/governance.js');
  const { ROOMS } = await import('../public/rooms.js');
  assert.deepEqual(Object.keys(ROOMS), SEATS.map((s) => s.key));
  for (const [name, html] of Object.entries(demos())) assert.equal(read(`public/${name}`), html, `public/${name} is older than its sources: run node scripts/community-demo.mjs`);
  const forum = read('public/forum.html');
  for (const s of SEATS) assert.match(forum, new RegExp(`<li id="room-${s.key}">`), s.key);
  for (const age of ['adults', 'youngsters', 'kids']) assert.match(forum, new RegExp(`<section id="${age}"`), age);
  assert.equal((forum.match(/AI · demo/g) || []).length, SEATS.length * 2, 'every AI line says so');
});

test('the talk corners for kids and teenagers: questions to talk about, nowhere to type, nothing about money', () => {
  for (const f of ['playground/kids-talk.html', 'playground/teens-talk.html']) {
    const html = read(f), words = html.replace(/<[^>]+>/g, ' ').toLowerCase();
    for (const never of ['wallet', 'crypto', 'coin', 'dukát', 'dao', 'sign in', 'price', 'pay ', 'gameoflife.digital', 'forum']) assert.equal(words.includes(never), false, `${f}: ${never}`);
    assert.doesNotMatch(html, /<input|<textarea|<form|<script(?! type="module" src="shell\.js")/, f);
    assert.match(html, /keeps nothing and sends nothing/, f);
  }
  assert.match(read('playground/teens.html'), /<a href="teens-talk\.html">Talk corner<\/a>/);
});

test('the patrons: a page for every seat that has one, linked from its forum room and the guide, never a vote', async () => {
  const { PATRONS } = await import('../public/patrons.js');
  const { SEATS } = await import('../public/governance.js');
  const withPatron = SEATS.filter((s) => s.patron).map((s) => s.key);
  assert.deepEqual(Object.keys(PATRONS).sort(), [...withPatron].sort(), 'one entry in patrons.js for each seat with a patron, and no other');
  const forum = read('public/forum.html'), wiki = read('public/wiki.html'), index = read('public/patrons.html');
  for (const key of withPatron) {
    const page = read(`public/patron-${key}.html`);
    assert.match(page, /A letter, from one myth to another/, key);
    assert.match(page, new RegExp(`href="forum\\.html#room-${key}"`), key);
    // Euterpe alone adds the script for the maker's official listening links (test/listening.test.js).
    const gate = key === 'music' ? '<script type="module" src="listening-gate.js"></script>' : '';
    assert.doesNotMatch(behindDoor(page).replace('<script type="module" src="turn.js"></script>', '').replace(gate, ''), /<script|<form|<input/, `${key}: only the page-turning script`);
    for (const html of [forum, wiki, index]) assert.match(html, new RegExp(`href="patron-${key}\\.html"`), key);
  }
  assert.match(index, /no patron has a vote/);
});
