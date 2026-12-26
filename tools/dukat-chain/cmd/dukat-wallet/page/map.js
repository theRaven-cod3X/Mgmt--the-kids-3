// The map of all planets, to practise on: your planet as a cube, the three offered places, and players who are made up.
// Nothing here goes to the chain. The rule is in rules/planet-atlas.js, the same file as on the website.
import { VIEW, PLANET, look, painted } from './rules/planet-map.js';
import { SIDES, around, at, commonSeed, crossings, first, lay, nextDoor, offers, planetName, readyName } from './rules/planet-atlas.js';
import { planetCube } from './rules/planet-cube.js';

const $ = (id) => document.getElementById(id), STORE = 'pip.practice-map', WAYS = ['North', 'East', 'South', 'West'], num = (n) => n.toLocaleString('en');
const still = matchMedia('(prefers-reduced-motion: reduce)'), chance = () => crypto.getRandomValues(new Uint32Array(2)).join('-');
const named = (p) => { for (let n = 0; ; n++) { const name = readyName(`${p.e} ${p.s} ${n}`); if (n > 40 || !state.map.some((q) => q.name === name)) return name; } };

// ---------- what is kept ----------
/** `own` are the places of your planets, and `here` is where your ship lies. */
const fresh = () => ({ v: 1, map: [first()], own: [], here: null, asked: null, seed: chance(), joined: 0 });
function kept() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE)), whole = Number.isInteger, place = (p) => p && whole(p.e) && whole(p.s);
    if (s?.v === 1 && Array.isArray(s.map) && s.map.length && s.map.every((p) => place(p) && planetName(p.name) && typeof p.seed === 'string' && ['common', 'player'].includes(p.kind))
      && Array.isArray(s.own) && s.own.every((p) => place(p) && at(s.map, p)) && (s.here === null || place(s.here) && at(s.map, s.here)) && typeof s.seed === 'string' && whole(s.joined)) return { ...fresh(), ...s };
  } catch { /* nothing kept, or nothing that can be read */ }
  return fresh();
}
let state = kept(), stage = state.asked ? 'place' : state.own.length ? 'home' : 'new', wide = false, busy = false;
const keep = () => { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch { /* then it lasts until the page closes */ } };

// ---------- pictures of planets, one after the other ----------
const pictures = new Map(), queue = [];
let working = false;
function work() {
  const seed = queue.shift();
  working = Boolean(seed);
  if (!seed) return;
  const job = look(seed, 0, 0, VIEW / 2, PLANET / VIEW * 2);
  const on = () => {
    const now = job.next();
    if (!now.done) { setTimeout(on); return; }
    const data = painted(now.value), c = document.createElement('canvas');
    c.width = c.height = data.width; c.getContext('2d').putImageData(data, 0, 0);
    pictures.set(seed, { n: data.width, data: data.data, c });
    show(); work();
  };
  on();
}
/** The picture of a planet, or null until it is drawn. The one that is asked for last comes first. */
function picture(seed) {
  if (!pictures.has(seed)) { pictures.set(seed, null); queue.unshift(seed); if (!working) { working = true; setTimeout(work); } }
  return pictures.get(seed);
}

// ---------- the cube ----------
const cube = planetCube($('cube'), { calm: () => still.matches, onTap: (side) => { if (side !== null && stage === 'home') sail(side); } });
let cubed = '';
function showCube() {
  const all = stage === 'new' ? [state.seed] : [at(state.map, state.here)?.seed, ...around(state.map, state.here).map((p) => p?.seed)];
  const drawn = all.map((seed) => (seed ? picture(seed) : null)), now = all.map((seed, i) => `${seed}${Boolean(drawn[i])}`).join();
  if (now === cubed || busy) return;
  cubed = now;
  cube.show(drawn[0], SIDES.map((_, i) => drawn[i + 1] || null));
}

// ---------- the flat map ----------
const chart = $('chart'), pen = chart.getContext('2d'), view = { e: 0.5, s: 0.5, size: 110 };
let ways = []; // the offered places while one is chosen
function showChart() {
  const ratio = Math.min(2, devicePixelRatio || 1), w = chart.clientWidth, h = chart.clientHeight, size = view.size;
  if (!w) return;
  if (chart.width !== Math.round(w * ratio) || chart.height !== Math.round(h * ratio)) { chart.width = Math.round(w * ratio); chart.height = Math.round(h * ratio); }
  pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  pen.fillStyle = '#142B50'; pen.fillRect(0, 0, w, h);
  pen.imageSmoothingEnabled = size < 120;
  const X = (e) => w / 2 + (e - view.e) * size, Y = (s) => h / 2 + (s - view.s) * size, seen = (p) => X(p.e) < w && Y(p.s) < h && X(p.e + 1) > 0 && Y(p.s + 1) > 0;
  pen.textAlign = 'center'; pen.textBaseline = 'alphabetic';
  const label = (text, x, y, big) => { pen.font = `800 ${big}px Nunito,sans-serif`; pen.lineWidth = 4; pen.strokeStyle = '#0B1730'; pen.lineJoin = 'round'; pen.strokeText(text, x, y); pen.fillText(text, x, y); };
  const shown = state.map.filter(seen);
  for (const p of shown) { const c = picture(p.seed)?.c; if (c) pen.drawImage(c, X(p.e), Y(p.s), size + 0.5, size + 0.5); }
  pen.strokeStyle = '#5E7FB0'; pen.lineWidth = 1; pen.setLineDash([2, 4]); // where one planet ends and the next begins
  for (const p of shown) pen.strokeRect(X(p.e), Y(p.s), size, size);
  pen.setLineDash([]);
  for (const p of state.own.filter(seen)) { pen.lineWidth = 3; pen.strokeStyle = '#FFC857'; pen.strokeRect(X(p.e) + 2, Y(p.s) + 2, size - 4, size - 4); }
  for (const p of shown) if (size >= 74) { pen.fillStyle = p.kind === 'common' ? '#9BE8E0' : '#FBF6FF'; label(p.name, X(p.e + 0.5), Y(p.s + 1) - 9, Math.min(16, size / 6)); }
  if (state.here && stage === 'home' && seen(state.here)) { // the ship
    const x = X(state.here.e + 0.5), y = Y(state.here.s) + size * 0.16, k = Math.max(5, size * 0.07);
    pen.fillStyle = '#FBF6FF'; pen.strokeStyle = '#24130A'; pen.lineWidth = 2;
    pen.beginPath(); pen.moveTo(x, y - k * 1.6); pen.lineTo(x + k * 1.2, y); pen.lineTo(x, y); pen.closePath(); pen.stroke(); pen.fill();
    pen.fillStyle = '#C6813D'; pen.beginPath(); pen.moveTo(x - k * 1.4, y + 2); pen.lineTo(x + k * 1.4, y + 2); pen.lineTo(x + k * 0.8, y + k); pen.lineTo(x - k * 0.8, y + k); pen.closePath(); pen.stroke(); pen.fill();
  }
  ways.forEach((o, i) => {
    const x = X(o.place.e), y = Y(o.place.s);
    pen.fillStyle = '#FFCC7333'; pen.fillRect(x + 3, y + 3, size - 6, size - 6);
    pen.lineWidth = 3; pen.strokeStyle = '#FFCC73'; pen.setLineDash([8, 6]); pen.strokeRect(x + 3, y + 3, size - 6, size - 6); pen.setLineDash([]);
    pen.fillStyle = '#FFCC73'; label(String(i + 1), x + size / 2, y + size / 2 + size * 0.14, size * 0.4);
  });
}
/** Moves the map so that these places are in view. */
function frame(places) {
  const e = places.map((p) => p.e), s = places.map((p) => p.s), a = Math.min(...e), b = Math.max(...e) + 1, c = Math.min(...s), d = Math.max(...s) + 1;
  Object.assign(view, { e: (a + b) / 2, s: (c + d) / 2, size: Math.max(14, Math.min(150, (chart.clientWidth || 400) / (b - a + 0.7), (chart.clientHeight || 400) / (d - c + 0.9))) });
}
const zoom = (k) => { view.size = Math.max(14, Math.min(260, view.size * k)); showChart(); };
$('near').addEventListener('click', () => zoom(1.4)); $('away').addEventListener('click', () => zoom(1 / 1.4));
chart.addEventListener('wheel', (e) => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12); }, { passive: false });
chart.addEventListener('keydown', (e) => {
  const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (way) { view.e += way[0] * 0.5; view.s += way[1] * 0.5; } else if (e.key === '+' || e.key === '=') zoom(1.4); else if (e.key === '-') zoom(1 / 1.4); else return;
  e.preventDefault(); showChart();
});
const fingers = new Map(); let moved = 0;
chart.addEventListener('pointerdown', (e) => { chart.setPointerCapture(e.pointerId); if (!fingers.size) moved = 0; fingers.set(e.pointerId, [e.clientX, e.clientY]); });
chart.addEventListener('pointermove', (e) => {
  const was = fingers.get(e.pointerId);
  if (!was) return;
  const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1], dx = e.clientX - was[0], dy = e.clientY - was[1];
  if (other) view.size = Math.max(14, Math.min(260, view.size * Math.hypot(e.clientX - other[0], e.clientY - other[1]) / Math.max(1, Math.hypot(was[0] - other[0], was[1] - other[1])))); // two fingers
  moved += Math.hypot(dx, dy) + (other ? 10 : 0);
  view.e -= dx / view.size / (other ? 2 : 1); view.s -= dy / view.size / (other ? 2 : 1);
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
  showChart();
});
chart.addEventListener('pointercancel', (e) => fingers.delete(e.pointerId));
chart.addEventListener('pointerup', (e) => {
  fingers.delete(e.pointerId);
  if (moved > 8 || fingers.size) return;
  const box = chart.getBoundingClientRect(), place = { e: Math.floor(view.e + (e.clientX - box.left - box.width / 2) / view.size), s: Math.floor(view.s + (e.clientY - box.top - box.height / 2) / view.size) };
  const way = ways.findIndex((o) => o.place.e === place.e && o.place.s === place.s), planet = at(state.map, place);
  if (way >= 0) settle(way);
  else if (planet) $('where').textContent = `${planet.name}. ${whose(planet)}, ${far(planet)}.`;
});
new ResizeObserver(() => show()).observe($('sight'));

// ---------- words ----------
const mine = (p) => state.own.some((o) => o.e === p.e && o.s === p.s);
const whose = (p) => (mine(p) ? 'Yours' : p.kind === 'common' ? 'Nobody owns it' : 'A player’s planet');
const far = (p) => { const n = crossings(p); return n ? `${n} ${n === 1 ? 'crossing' : 'crossings'} from Slovjacko` : 'the middle of the map'; };
const list = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
const OFFER = { home: ['Home', 'Near the middle'], frontier: ['Frontier', 'Far out'], middle: ['Middle', 'By a planet that nobody owns'], beside: ['Next door', 'By your own planet'] };
const tell = (text) => { $('news').textContent = text; };
const born = (planets) => (planets.length ? ` ${list(planets.map((p) => p.name))} came to life between three planets, and nobody owns ${planets.length === 1 ? 'it' : 'them'}.` : '');

// ---------- what the page shows ----------
function show() {
  const flat = stage === 'place' || wide;
  $('cube').hidden = flat; chart.hidden = $('zoom').hidden = !flat;
  if (flat) showChart(); else showCube();
}
function write(focus = false) {
  $('naming').hidden = stage !== 'new'; $('offers').hidden = stage !== 'place'; $('home').hidden = stage !== 'home';
  ways = stage === 'place' ? state.asked.ways : [];
  if (stage === 'new') {
    $('title').textContent = state.own.length ? 'Another planet of your own' : 'A planet of your own';
    $('says').textContent = `Your board has grown to ${num(PLANET)} squares each way. Now it is a planet. Give it a name.`;
    $('where').textContent = 'Drag to turn it';
  } else if (stage === 'place') {
    $('title').textContent = `Where should ${state.asked.name} lie?`;
    $('says').textContent = ways[0].kind === 'beside' ? 'These sides of your planets are free. Pick one.' : 'The chain drew three free places. Pick one. It stays there for good.';
    $('where').textContent = '';
    $('offers').replaceChildren(...ways.map((o, i) => {
      const b = document.createElement('button'), n = document.createElement('i'), name = document.createElement('b'), about = document.createElement('span');
      n.textContent = String(i + 1); name.textContent = OFFER[o.kind][0];
      const near = around(state.map, o.place).filter(Boolean), soon = o.kind === 'middle' && !near.some((p) => p.kind === 'common');
      about.textContent = `${soon ? 'A common planet comes to life beside you' : OFFER[o.kind][1]}, ${far(o.place)}. Beside ${list(near.map((p) => p.name))}.`;
      b.append(n, name, about); b.addEventListener('click', () => settle(i));
      return b;
    }));
  } else {
    const p = at(state.map, state.here), away = !mine(p);
    $('title').textContent = p.name;
    $('says').textContent = `${whose(p)}, ${far(p)}. ${state.map.length} planets lie on the map.`;
    $('where').textContent = wide ? '' : 'Tap a neighbour to sail there';
    $('view').textContent = wide ? 'See this planet' : 'See the whole map';
    $('back').hidden = !away;
    $('sides').replaceChildren(...around(state.map, p).map((q, i) => {
      const li = document.createElement('li'), way = document.createElement('span'), name = document.createElement('b'), about = document.createElement('small'), go = document.createElement('button');
      way.textContent = WAYS[i]; name.textContent = q ? q.name : 'Open sea'; about.textContent = q ? whose(q) : 'Nobody has been there'; name.append(about);
      go.textContent = 'Sail'; go.setAttribute('aria-label', `Sail ${WAYS[i].toLowerCase()}${q ? ` to ${q.name}` : ''}`); go.addEventListener('click', () => sail(i));
      li.append(way, name, go);
      return li;
    }));
  }
  show();
  if (focus) $('title').focus({ preventScroll: true });
}

// ---------- what happens ----------
function begin() { state.seed = chance(); stage = 'new'; wide = false; $('name').value = readyName(state.seed); $('wrong').hidden = true; cubed = ''; }
$('other-name').addEventListener('click', () => { $('name').value = readyName(chance()); $('wrong').hidden = true; });
$('other-planet').addEventListener('click', () => { state.seed = chance(); show(); });
$('naming').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = planetName($('name').value);
  $('wrong').hidden = Boolean(name);
  if (!name) { $('wrong').textContent = 'A name has 2 to 24 letters or digits. Spaces, hyphens and apostrophes are fine too.'; $('name').focus(); return; }
  if (state.map.length === 1) join(14); // so that there is somebody to live beside
  const draw = chance();
  state.asked = { name, ways: state.own.length ? nextDoor(state.map, state.own, draw) : offers(state.map, draw) };
  stage = 'place'; tell(''); keep();
  $('sight').scrollIntoView({ block: 'nearest' });
  show(); frame([...state.asked.ways.map((o) => o.place), ...state.map.filter((p) => crossings(p) < 3)]);
  write(true);
});
function settle(i) {
  const { place } = state.asked.ways[i], name = state.asked.name, more = lay(state.map, { ...place, kind: 'player', seed: state.seed, name }, named);
  state.own.push(place); state.here = place; state.asked = null;
  stage = 'home'; wide = false; cubed = '';
  tell(`${name} has its place.${born(more)}`);
  keep(); write(true); cube.rest();
}
/** Lets made-up players join. Each picks one of three places. */
function join(many) {
  const names = [], more = [];
  for (let n = 0; n < many; n++) {
    const draw = `player ${++state.joined} ${chance()}`, three = offers(state.map, draw), pick = three[crypto.getRandomValues(new Uint8Array(1))[0] % three.length], planet = { ...pick.place, kind: 'player', seed: draw, name: named(pick.place) };
    more.push(...lay(state.map, planet, named)); names.push(planet.name);
  }
  return { names, more };
}
function others(many) {
  const { names, more } = join(many);
  tell(many === 1 ? `${names[0]} joined.${born(more)}` : `Ten planets joined.${more.length ? ` Between them ${more.length === 1 ? 'a common one' : `${more.length} common ones`} came to life.` : ''}`);
  keep(); write();
}
$('one').addEventListener('click', () => others(1)); $('ten').addEventListener('click', () => others(10));
$('second').addEventListener('click', () => { begin(); tell(''); write(true); $('sight').scrollIntoView({ block: 'nearest' }); });
$('view').addEventListener('click', () => { wide = !wide; if (wide) { show(); frame(state.map.filter((p) => crossings(p, state.here) < 4)); } else cubed = ''; write(); });
$('back').addEventListener('click', () => { state.here = state.own.at(-1); tell(''); cubed = ''; keep(); write(true); });
/** A ship crosses to the next planet. On the chain this is a voyage through storms. */
async function sail(side) {
  if (busy) return;
  const from = state.here, to = { e: from.e + SIDES[side][0], s: from.s + SIDES[side][1] }, known = at(state.map, to);
  let more = [];
  if (!known) more = lay(state.map, { ...to, kind: 'common', seed: commonSeed(to), name: named(to) }, named);
  if (!wide) { showCube(); busy = true; await cube.toSide(side); busy = false; }
  state.here = to; cubed = '';
  const p = at(state.map, to);
  tell(known ? `Your ship reached ${p.name}.` : `Your ship found ${p.name}. Nobody owns it, and you are its finder.${born(more)}`);
  keep(); write(wide);
  if (wide) { view.e = to.e + 0.5; view.s = to.s + 0.5; showChart(); } else cube.rest(true);
}
$('anew').addEventListener('click', () => { state = fresh(); try { localStorage.removeItem(STORE); } catch { /* nothing kept */ } begin(); tell(''); write(true); cube.rest(); });

if (stage === 'new') $('name').value = readyName(state.seed);
if (stage === 'home' && !state.here) state.here = state.own.at(-1);
write();
if (stage === 'place') { frame([...ways.map((o) => o.place), ...state.map.filter((p) => crossings(p) < 3)]); show(); }
document.fonts?.ready.then(() => show());
