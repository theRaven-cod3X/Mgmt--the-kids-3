// The world map in the city: it shows the planet as far as anybody of the city has seen it, whose ground each field is, and
// who is on the way. A press on a field says what is there and what the people could do. The rules are in world.js.
import { MAP } from './city-draw.js';
import { Blocks } from './blocks.js';
import { Country } from './country.js';
import { landIn } from './city-rules.js';
import { UNITS, ready } from './journey.js';
import * as S from './slavic.js';
import * as W from './slavic-works.js';
import { WILD } from './wild.js';
import * as X from './world.js';

const $ = (id) => document.getElementById(id), { N } = X;
const STEPS = [0, 16, 28, 48, 76]; // points for a field, and 0 for the whole planet from above
const COAST = 81, FLAT = 3.2, SIDE = 32; // heights are drawn lower than they are, and the ground comes in pieces of 32 fields
const MINE = '#FFC857', THEIRS = ['#C8553D', '#7A5AA0', '#2C62B4', '#2F8F83'];
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const list = (o) => Object.entries(o).map(([g, n]) => `${n} ${g}`).join(', ');
const time = (h) => (h < 1 ? 'less than an hour' : h < 24 ? plural(Math.round(h), 'hour') : plural(+(h / 24).toFixed(1), 'day'));
const el = (tag, name, ...inside) => { const e = document.createElement(tag); if (name) e.className = name; e.append(...inside); return e; };

/** The coat of a town, always the same. */
const coat = (p) => THEIRS[p.n % THEIRS.length];
const tent = () => { const m = new Blocks(20, 20, 14); for (const [x, y] of [[1, 2], [10, 9]]) for (let z = 0; z < 9; z++) { const r = Math.floor((9 - z) / 2); m.box(x + 4 - r, y, z, r * 2 + 1, 8, 1, z % 3 ? '#8E6B4A' : '#7A2E1C'); } m.box(3, 13, 0, 3, 3, 1, '#4A4038'); m.box(4, 14, 1, 1, 1, 3, '#F08A3C'); return m; };
const stone = () => { const m = new Blocks(9, 9, 22); for (let z = 0; z < 19; z++) { const r = z < 6 ? 3 : z < 14 ? 2 : 1; m.box(4 - r, 4 - r, z, r * 2 + 1, r * 2 + 1, 1, z % 4 ? '#B1A998' : '#8F8778'); } return m; };

/** Sets the map up. `say` tells `{ city() , look(), keep(), pace(), halt(), motion(), light(), out }` of the page around it. */
export function atlas(say) {
  const canvas = $('globe'), land = new Country(canvas), { view } = land, tiles = new Map();
  let zoom = 2, eye = null, spot = null, plan = null, dirty = true, words = '', drag = null, moved = 0, spread = 0, painted = 0, last = '', whole = null, before = null, quiet = 0, listed = false;
  const open = () => $('world-box').open, city = () => say.city();
  const piece = (x, y) => {
    const key = `${x},${y}`; if (tiles.has(key)) return tiles.get(key);
    const from = X.planet(), p = { tiles: new Uint8Array(SIDE * SIDE), heights: new Uint8Array(SIDE * SIDE) };
    for (let b = 0; b < SIDE; b++) for (let a = 0; a < SIDE; a++) { const i = (y + b) * N + x + a, h = from.heights[i]; p.tiles[b * SIDE + a] = from.tiles[i]; p.heights[b * SIDE + a] = h < COAST ? h : COAST + (h - COAST) / FLAT; }
    tiles.set(key, p); return p;
  };
  const tell = (text) => { const t = $('world-told'); t.textContent = text; t.classList.add('on'); clearTimeout(quiet); quiet = setTimeout(() => t.classList.remove('on'), 3200); };

  // ---------- fog and areas ----------
  let light = new Uint8Array(N * N), lit = '';
  function look() { // what somebody sees at this moment
    const eyes = X.eyes(city()), key = JSON.stringify(eyes) + X.uncovered(); if (key === lit) return; lit = key;
    light = new Uint8Array(N * N);
    for (const [x, y, r] of eyes) for (let v = Math.max(0, y - r); v <= Math.min(N - 1, y + r); v++) for (let u = Math.max(0, x - r); u <= Math.min(N - 1, x + r); u++) if (Math.hypot(u - x, v - y) <= r + 0.3) light[v * N + u] = 1;
    whole = null; dirty = true;
  }
  const fog = (x, y) => (!X.known(x, y) ? 0 : light[y * N + x] ? 2 : 1);
  let marks = { key: '' };
  function areas() {
    const a = X.area(city()), key = `${a.key} ${X.uncovered()}`; if (marks.key === key) return marks;
    const tint = [], edges = [], colour = (o) => (o === 1 ? MINE : coat(a.towns[o - 2]));
    for (let i = 0; i < a.owner.length; i++) { const o = a.owner[i]; if (!o) continue; const x = i % N, y = i / N | 0; if (!X.known(x, y)) continue; tint.push([x, y, colour(o), o === 1 ? 0.2 : 0.24]); [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(([dx, dy], k) => { if (X.ownerAt(city(), x + dx, y + dy) !== o) edges.push([x, y, k, colour(o)]); }); }
    whole = null; return (marks = { key, tint, edges });
  }

  // ---------- what stands there ----------
  function things() {
    const c = city(), w = X.outside(c), out = [], full = [], marksUp = [], [hx, hy] = X.seat(c);
    const clear = (x, y, r) => { for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) full.push([x + a, y + b]); };
    const put = (name, make, x, y, deep, wide, more) => out.push({ name, make, x, y, deep, wide, ...more });
    clear(hx, hy, 2);
    [[0, 0], [2.6, -0.4], [-2.4, 0.8], [0.4, 2.8], [2.6, 2.4], [-2.2, -2]].slice(0, 2 + c.best + (c.best > 1 ? 1 : 0)).forEach(([a, b], i) => (i ? put(`home ${i}`, () => S.home('thrives', i * 3), hx + a, hy + b, 27) : put('atlas tower', () => S.tower(false, 'y'), hx + 0.5, hy + 0.5, 27)));
    put('flag', WILD.flag, hx + 1.9, hy + 1.5, 3, 12, { high: 6 });
    say.others().forEach((n) => { const [x, y] = X.seats()[n]; if (X.known(x, y)) { clear(x, y, 1); put(`home ${n}`, () => S.home('thrives', n * 3), x + 0.5, y + 0.5, 27); put('flag', WILD.flag, x + 2.1, y + 1.4, 3, 12); } });
    for (const p of w.posts) {
      clear(p.x, p.y, 1);
      if (p.left) { put('atlas site', WILD.ruin, p.x + 0.5, p.y + 0.5, 18); continue; }
      put('home 7', () => S.home('lone', 7), p.x + 0.5, p.y + 0.3, 27); put('flag', WILD.flag, p.x + 1.9, p.y + 1.2, 3, 12);
      if (p.has.tower === 0) put('atlas tower', () => S.tower(false, 'y'), p.x - 1.2, p.y + 1.6, 27); if (p.has.shrine === 0) put('shrine', () => W.shrine(1), p.x + 2, p.y - 1.2, 36); if (p.has.works === 0) put('atlas yard', () => W.timber(0), p.x - 1.6, p.y - 1.6, 36);
    }
    for (const p of X.placesNear(view.x, view.y, 60)) {
      if (!X.known(p.x, p.y)) continue; const gone = p.n in w.been, alpha = gone && p.kind !== 'town' ? 0.55 : 1;
      if (p.kind === 'town') { clear(p.x, p.y, 1); [[0.5, 0.5], [2.6, 1.2], [-1.4, 1.8]].forEach(([a, b], i) => put(`home ${(p.n + i) % 12}`, () => S.home('thrives', (p.n + i) % 12), p.x + a, p.y + b, 27)); put('well', S.well, p.x + 1.4, p.y + 2.6, 18); }
      if (p.kind === 'ruins') { full.push([p.x, p.y]); put('ruin', WILD.ruin, p.x + 0.5, p.y + 0.5, 18, 18, { alpha }); put('atlas stone', stone, p.x + 1.7, p.y + 0.6, 9, 9, { alpha }); }
      if (p.kind === 'den' && !gone) { clear(p.x, p.y, 1); put('atlas tent', tent, p.x + 0.5, p.y + 0.5, 20); put('banner', WILD.banner, p.x + 1.8, p.y + 1.2, 3, 12); }
      if (p.kind === 'herd' && !X.restsFor(c, p)) { full.push([p.x, p.y]); put('wild boar', WILD.boar, p.x + 0.5, p.y + 0.5, 7, 10); put('wild hind', WILD.hind, p.x + 1.4, p.y - 0.2, 7, 10); }
      if (p.kind === 'stones') { full.push([p.x, p.y]); put('atlas stone', stone, p.x + 0.5, p.y + 0.5, 9); }
      if (!gone && zoom > 1 && !(plan || spot && spot[0] === p.x && spot[1] === p.y)) marksUp.push({ x: p.x + 0.5, y: p.y + 0.5, text: p.kind === 'den' ? '!' : '?', high: 40, back: p.kind === 'den' ? '#B3262B' : '#FFD25C', ink: p.kind === 'den' ? '#FFFFFF' : '#24130A' });
    }
    for (const m of w.away) {
      const [x, y] = m.at, boat = X.planet().tiles[y * N + x] < 2, who = m.units.length ? m.units : ['scouts'];
      if (boat) put('atlas boat', S.boat, x + 0.5, y + 0.5, 7, 24);
      who.slice(0, 3).forEach((k, i) => put(`walk ${k}`, () => S.person(UNITS[k].coat), x + 0.3 + i * 0.4, y + 0.6 - i * 0.3, 3, 3, { high: boat ? 3 : 0 })); put('flag', WILD.flag, x + 0.7, y + 0.2, 3, 12, { high: boat ? 3 : 0 });
    }
    return { models: out, full, marks: marksUp };
  }

  // ---------- drawing ----------
  function trail() { // the way of a plan, and those of everybody on the way
    const c = city(), w = X.outside(c); return [...(plan?.sum.way ? [[MINE, plan.sum.way]] : []), ...w.away.map((m) => ['#FFFFFF', X.wayOf(c, m)])];
  }
  function above() { // the whole planet, a point for each field
    const { width, height } = canvas, p = land.pen, size = Math.min(width, height) / N;
    if (!whole) {
      whole = document.createElement('canvas'); whole.width = whole.height = N; const q = whole.getContext('2d'), dots = q.createImageData(N, N), { tiles: kinds } = X.planet(), a = X.area(city());
      const paint = ['#256B9F', '#3D86BB', MAP.beach, MAP.grass, MAP.forest, '#6F8A52', MAP.rock, '#F2F5F7'].map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
      for (let i = 0; i < kinds.length; i++) { const f = fog(i % N, i / N | 0), o = a.owner[i], dark = (i + (i / N | 0)) % 2 ? 0 : 5; let c = f ? paint[kinds[i]].map((n) => n * (f === 1 ? 0.72 : 1)) : [112 + dark, 133 + dark, 154 + dark]; if (f && o) { const k = o === 1 ? [255, 200, 87] : [200, 85, 61]; c = c.map((n, j) => n * 0.5 + k[j] * 0.5); } dots.data.set([...c, 255], i * 4); }
      q.putImageData(dots, 0, 0);
    }
    p.setTransform(1, 0, 0, 1, 0, 0); p.globalAlpha = 1; p.fillStyle = '#5B6F86'; p.fillRect(0, 0, width, height); p.imageSmoothingEnabled = false;
    const ox = (width - N * size) / 2, oy = (height - N * size) / 2; p.drawImage(whole, ox, oy, N * size, N * size);
    const dot = ([x, y], c, r) => { p.beginPath(); p.arc(ox + (x + 0.5) * size, oy + (y + 0.5) * size, r * land.dpr, 0, 7); p.fillStyle = c; p.fill(); p.strokeStyle = '#24130A'; p.lineWidth = 2 * land.dpr; p.stroke(); };
    for (const m of X.outside(city()).away) dot(m.at, '#FFFFFF', 4); for (const o of X.outside(city()).posts) dot([o.x, o.y], MINE, 3.5); dot(X.seat(city()), MINE, 7);
    if (spot) { p.strokeStyle = '#FFFFFF'; p.lineWidth = 3 * land.dpr; p.strokeRect(ox + spot[0] * size - 6 * land.dpr, oy + spot[1] * size - 6 * land.dpr, 12 * land.dpr + size, 12 * land.dpr + size); }
  }
  /** Draws the map if something has changed. The page calls it for every picture while the map is open. */
  function draw(now, seconds) {
    if (!open()) return;
    look(); land.fit();
    const c = city(), w = X.outside(c), motion = say.motion(), key = [canvas.width, canvas.height, view.turn, zoom, eye, spot, plan && [plan.to, plan.task, plan.units], w.away.map((m) => m.at), X.area(c).key, X.uncovered(), Math.floor(c.minutes / (motion ? 20 : 180)), Object.keys(w.been).length].join('|');
    show();
    if (!dirty && key === last && !land.unfinished && !(motion && zoom && now - painted > 90)) return; last = key; dirty = false; painted = now;
    if (!STEPS[zoom]) return above();
    const mine = areas(), { models, full, marks: up } = things(), dots = [];
    for (const [colour, way] of trail()) way.forEach(([x, y], i) => { if (i % 2 === way.length % 2 || i === way.length - 1) dots.push([x, y, colour]); });
    land.show({ key: `atlas ${lit.length}`, side: N, land: SIDE, piece, tide: 0, towns: [], fog }, { at: [eye[0] + 0.5, eye[1] + 0.5], step: STEPS[zoom], time: now / 1000, motion, seconds, first: false, light: say.light(), tint: mine.tint, edges: mine.edges, models, full, marks: up, dots, chosen: spot });
  }

  // ---------- what the page says ----------
  const button = (text, does, go) => { const b = el('button', go ? 'go' : '', text); b.type = 'button'; b.addEventListener('click', does); return b; };
  /** What is on a field, in words. */
  function describe([x, y]) {
    const c = city(), w = X.outside(c); if (x < 0 || y < 0 || x >= N || y >= N) return ['The edge of the map', 'The world goes on there, but nobody has drawn it yet.'];
    const [hx, hy] = X.seat(c), post = w.posts.find((p) => p.x === x && p.y === y), p = X.placeAt(x, y), a = X.area(c), o = a.owner[y * N + x], there = w.away.find((m) => m.at[0] === x && m.at[1] === y);
    if (x === hx && y === hy) return ['Your city', `Its area comes from ${X.pushes(c).map(([what, n]) => `${what} (${n})`).join(', ')}. Everything you build there pushes the border further.`];
    if (!X.known(x, y)) return ['Fog', 'Nobody from your city has been there. Send somebody, and the fog lifts.'];
    const ground = X.GROUND[X.planet().tiles[y * N + x]], whose = o === 1 ? 'This is your area.' : o ? `This is the area of ${a.towns[o - 2].name}.` : 'Nobody’s ground.';
    if (post) return ['Your outpost', post.left ? `It stands in ${time(post.left / 60)}.` : `It pushes the border with ${X.postPower(post)} and sees ${X.postSight(post)} fields.${Object.keys(post.has).length ? ` It has: ${Object.entries(post.has).map(([k, left]) => X.ADDS[k].name.toLowerCase() + (left ? ` (ready in ${time(left / 60)})` : '')).join(', ')}.` : ''}`];
    if (there) return [there.units.length ? 'Your company' : 'Your volunteers', `${there.back ? 'They are on the way home' : `They are on the way: ${X.TASKS[there.task].toLowerCase()}`}, and have food for ${time(there.food / (3 * Math.max(1, there.units.length)) * 24)}. They decide by themselves.`];
    if (p) { const s = X.SITES[p.kind], rest = X.restsFor(c, p); return [p.name, `${s.about} ${whose}${s.hold ? ` It takes strength ${s.hold}.` : ''}${rest === Infinity ? ' Your people have been there.' : rest ? ` Come again in ${plural(rest, 'day')}.` : ''}`]; }
    return [ground, whose];
  }
  let shown = '', summed = '';
  function show() {
    const c = city(), w = X.outside(c), sum = `${(X.uncovered() / (N * N) * 100).toFixed(1)} percent seen · area ${X.area(c).size} · outposts ${w.posts.length}/${X.mostPosts(c)}`;
    if (sum !== summed) $('world-sum').textContent = summed = sum;
    $('world-pace').textContent = say.pace() ? '❚❚' : '▶'; $('world-pace').setAttribute('aria-label', say.pace() ? 'Pause' : 'Go on');
    if (listed) return; const key = JSON.stringify([spot, plan && [plan.to, plan.task, plan.units], w, Math.floor(c.minutes / 60), ready(c).length, X.uncovered(), landIn(c), Math.floor(c.goods.timber), Math.floor(c.goods.stone), Math.floor(c.goods.grain)]); if (key === shown) return; shown = key;
    const home = X.seat(c), at = spot || home, [name, about] = describe(at); if ($('field-name').textContent !== name) $('field-name').textContent = name; if ($('field-about').textContent !== about) $('field-about').textContent = about;
    const focus = document.activeElement?.closest?.('.spot') ? document.activeElement.textContent : null;
    $('field-acts').replaceChildren(...acts(at)); $('field-plan').hidden = !plan; if (plan) $('field-plan').replaceChildren(...planning());
    if (focus) [...document.querySelectorAll('.spot button')].find((b) => b.textContent === focus)?.focus({ preventScroll: true });
  }
  function acts(at) {
    const c = city(), [x, y] = at, post = X.outside(c).posts.find((p) => p.x === x && p.y === y), p = X.placeAt(x, y), out = [], home = X.seat(c);
    if (plan) return [];
    if (x === home[0] && y === home[1]) return [el('p', 'quiet', X.outside(c).last ? `Last trip: ${X.outside(c).last.story.join(' ')}` : 'Press a field on the map to send somebody there.')];
    if (post) return Object.entries(X.ADDS).filter(([k]) => !(k in post.has)).map(([k, a]) => { const no = X.noAdd(c, post, k), b = button(`${a.name}: ${list(a.cost)}`, () => { const why = X.add(c, post, k); tell(why || `${a.name}: they have begun.`); if (!why) { say.keep(); shown = ''; } }); b.title = a.about; b.setAttribute('aria-description', `${a.about} ${no || ''}`); b.disabled = Boolean(no); return b; });
    if (x < 0 || y < 0 || x >= N || y >= N) return [];
    if (p && X.known(x, y) && !X.restsFor(c, p)) out.push(button(X.SITES[p.kind].task, () => begin('site'), true));
    if (!p && X.known(x, y) && X.dry(x, y) && !X.noPost(c, x, y)) out.push(button('Build an outpost', () => begin('post'), true));
    out.push(button('Send somebody to look', () => begin('look'), !out.length)); const no = !p && X.known(x, y) && X.dry(x, y) && X.noPost(c, x, y); if (no) out.push(el('p', 'quiet small', `No outpost here: ${no}`));
    return out;
  }
  function begin(task) { plan = { to: [...(spot || X.seat(city()))], task, units: [] }; const home = ready(city()); if (task === 'site' && X.SITES[X.placeAt(...plan.to)?.kind]?.hold) plan.units = home.slice(0, 3).map((u) => u.kind); count(); if (plan.sum.why && !plan.units.length && home.length) { const no = plan.sum; plan.units = [home[0].kind]; count(); if (plan.sum.why) { plan.units = []; plan.sum = no; } } shown = ''; show(); document.querySelector('.spot').scrollTop = 0; $('field-plan').querySelector('button:not(:disabled)')?.focus({ preventScroll: true }); }
  const count = () => { plan.sum = X.planned(city(), plan); dirty = true; };
  function planning() {
    const c = city(), home = ready(c).map((u) => u.kind); count(); const { sum } = plan, out = [el('p', '', el('b', '', X.TASKS[plan.task === 'site' ? 'site' : plan.task] + '. '), sum.way ? `About ${time(sum.hours)} to get there${sum.boat ? ', by boat' : ''}. They take ${list(X.luggage(c, plan, sum)) || 'nothing'}.` : '')], pick = el('div', 'acts');
    const who = (text, units) => { const b = button(text, () => { plan.units = units; shown = ''; show(); }); b.setAttribute('aria-pressed', String(JSON.stringify(units) === JSON.stringify(plan.units))); return b; };
    pick.append(who('Volunteers', [])); for (const k of Object.keys(UNITS)) { const n = home.filter((h) => h === k).length; if (n) pick.append(who(`A company of ${UNITS[k].one}`, [k])); } if (home.length > 1) pick.append(who(`All ${home.length} units`, home));
    if (sum.why) out.push(el('p', 'wrong', sum.why));
    const go = button('Send them', () => { if (!plan) return; const no = X.send(c, { to: plan.to, task: plan.task, units: plan.units }); if (no) { tell(no); return; } plan = null; dirty = true; shown = ''; say.keep(); if (!say.pace()) tell('They leave as soon as time goes on.'); else tell('They are on the way. From now on they decide by themselves.'); show(); canvas.focus({ preventScroll: true }); }, true); go.disabled = Boolean(sum.why);
    const row = el('div', 'acts', go, button('Not now', () => { plan = null; dirty = true; shown = ''; show(); canvas.focus({ preventScroll: true }); })); out.push(row, el('p', 'quiet', 'Who goes?'), pick); return out;
  }
  /** All places that somebody has seen, the nearest first. */
  function places() {
    const c = city(), w = X.outside(c), [hx, hy] = X.seat(c), rows = [...w.away.map((m) => [m.units.length ? 'Your company' : 'Your volunteers', m.at]), ...w.posts.map((p, i) => [`Outpost ${i + 1}`, [p.x, p.y]]), ...X.placesNear(hx, hy, 400).filter((p) => X.known(p.x, p.y)).sort((a, b) => Math.hypot(a.x - hx, a.y - hy) - Math.hypot(b.x - hx, b.y - hy)).slice(0, 30).map((p) => [p.name + (X.restsFor(c, p) ? ' (visited)' : ''), [p.x, p.y]])];
    const far = ([x, y]) => { const n = Math.round(Math.hypot(x - hx, y - hy)); if (!n) return 'in your city'; const way = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'][(Math.round(Math.atan2(y - hy, x - hx) / Math.PI * 4) + 8) % 8]; return `${plural(n, 'field')} ${way}`; };
    return rows.length ? rows.map(([name, at]) => button(`${name}, ${far(at)}`, () => { listing(false); go(at); })) : [el('p', 'quiet', 'Nobody has found a place yet. Send somebody into the fog.')];
  }
  function listing(yes) { $('world-places').setAttribute('aria-expanded', String(yes)); plan = null; listed = yes; shown = ''; if (yes) { $('field-name').textContent = 'Places you know'; $('field-about').textContent = ''; $('field-plan').hidden = true; $('field-acts').replaceChildren(...places()); $('field-acts').querySelector('button')?.focus(); } }
  function go(at, near = true) { spot = [...at]; eye = [...at]; if (near && !STEPS[zoom]) reach(2); plan = null; shown = ''; dirty = true; show(); canvas.focus({ preventScroll: true }); }

  // ---------- hands ----------
  const point = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * land.dpr, (e.clientY - r.top) * land.dpr]; };
  /** The field under a point: the one in front, if a mountain hides another. */
  function under(px, py) {
    if (!STEPS[zoom]) { const size = Math.min(canvas.width, canvas.height) / N, x = Math.floor((px - (canvas.width - N * size) / 2) / size), y = Math.floor((py - (canvas.height - N * size) / 2) / size); return x >= 0 && y >= 0 && x < N && y < N ? [x, y] : null; }
    for (let l = 12; l >= 0; l--) { const at = land.spot(px, py + l * land.lift - land.low).map(Math.floor); if (land.world && land.step1(...at) === l) return at; }
    return land.spot(px, py).map(Math.floor);
  }
  const hold = () => { eye = eye.map((n) => Math.max(0, Math.min(N - 1, n))); dirty = true; };
  function reach(z) { zoom = Math.max(0, Math.min(STEPS.length - 1, z)); $('world-closer').disabled = zoom === STEPS.length - 1; $('world-farther').disabled = !zoom; $('world-left').disabled = $('world-right').disabled = !zoom; dirty = true; }
  const turn = (by) => { if (!STEPS[zoom]) return; view.turn = (view.turn + by + 4) % 4; tell(`North is ${['up', 'on the right', 'down', 'on the left'][view.turn]}.`); dirty = true; };
  const fingers = new Map();
  canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, point(e)); moved = fingers.size > 1 ? 99 : 0; spread = 0; drag = point(e); });
  canvas.addEventListener('pointermove', (e) => {
    if (!fingers.has(e.pointerId)) return; const now = point(e), was = fingers.get(e.pointerId); fingers.set(e.pointerId, now);
    if (fingers.size > 1) { const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (!spread) spread = d; if (d > spread * 1.4) { reach(zoom + 1); spread = d; } else if (d < spread / 1.4) { reach(zoom - 1); spread = d; } return; }
    moved += Math.abs(now[0] - was[0]) + Math.abs(now[1] - was[1]); if (moved < 8 * land.dpr || !STEPS[zoom]) return;
    const [a, b] = land.spot(...was), [c, d] = land.spot(...now); eye = [eye[0] + a - c, eye[1] + b - d]; hold();
  });
  for (const kind of ['pointerup', 'pointercancel']) canvas.addEventListener(kind, (e) => {
    const was = fingers.delete(e.pointerId); if (!was || fingers.size || kind === 'pointercancel' || moved >= 8 * land.dpr) return;
    const at = under(...point(e)); if (!at) return; listing(false); if (!STEPS[zoom]) { go(at); return; } spot = at; plan = null; shown = ''; dirty = true; show();
  });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); const now = performance.now(); if (now - (before || 0) < 160) return; before = now; reach(zoom + (e.deltaY < 0 ? 1 : -1)); }, { passive: false });
  canvas.addEventListener('keydown', (e) => {
    const way = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key], key = e.key.toLowerCase(); if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (way) { const [a, b] = STEPS[zoom] ? land.heads(...way) : way, k = e.shiftKey ? 5 : 1, at = spot || X.seat(city()); spot = [Math.max(0, Math.min(N - 1, at[0] + a * k)), Math.max(0, Math.min(N - 1, at[1] + b * k))]; eye = [...spot]; plan = null; listing(false); show(); dirty = true; }
    else if (e.key === 'Enter' || e.key === ' ') document.querySelector('#field-acts button:not(:disabled)')?.click();
    else if (key === '+' || key === '=') reach(zoom + 1); else if (key === '-') reach(zoom - 1); else if (key === 'q') turn(-1); else if (key === 'x') turn(1); else if (key === 'n') turn(-view.turn); else if (key === 'h') go(X.seat(city())); else return;
    e.preventDefault(); e.stopPropagation();
  });
  $('world-closer').addEventListener('click', () => reach(zoom + 1)); $('world-farther').addEventListener('click', () => reach(zoom - 1)); $('world-left').addEventListener('click', () => turn(-1)); $('world-right').addEventListener('click', () => turn(1));
  $('world-home').addEventListener('click', () => { listing(false); go(X.seat(city())); }); $('world-places').addEventListener('click', () => listing($('world-places').getAttribute('aria-expanded') !== 'true'));
  $('world-pace').addEventListener('click', () => { say.halt(); shown = ''; show(); });
  $('world-box').addEventListener('close', () => { listing(false); plan = null; });
  return {
    draw, tell,
    /** Opens the map on the own city, or on a field. */
    visit(at) { X.wake(city()); say.keep(); spot = null; plan = null; eye = [...(at || X.seat(city()))]; view.turn = 0; shown = words = last = ''; whole = null; land.base = null; reach(Math.min(innerWidth, innerHeight) < 500 ? 2 : 3); listing(false); if (at) spot = [...at]; show(); canvas.focus({ preventScroll: true }); },
    changed() { shown = ''; dirty = true; },
    state: () => ({ spot, eye, zoom, plan }),
  };
}
