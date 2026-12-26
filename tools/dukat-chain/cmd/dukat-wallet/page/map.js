// The map of all planets. With a wallet it is the one on the chain (../atlas.go): name a planet, pick its place, and conquer
// the eight around it. Without one, or on request, it is a map to practise on with players who are made up, and nothing of
// that goes to the chain. The rule is in rules/planet-atlas.js, the same file as on the website, and realm/atlas.go has the
// same for the chain.
import { ask, begin as start, block, landed, page, press, tell as told, whyNot } from './keplr.js';
import { adultName, rudeText } from './rules/nickname.js';
import { VIEW, PLANET, look, painted } from './rules/planet-map.js';
import { SIDES, around, at, commonSeed, crossings, first, lay, left, nextDoor, offers, planetName, readyName, ring } from './rules/planet-atlas.js';
import { planetCube } from './rules/planet-cube.js';

const $ = (id) => document.getElementById(id), STORE = 'pip.practice-map', WAYS = ['North-west', 'North', 'North-east', 'West', 'East', 'South-west', 'South', 'South-east'], num = (n) => n.toLocaleString('en');
const still = matchMedia('(prefers-reduced-motion: reduce)'), chance = () => crypto.getRandomValues(new Uint32Array(2)).join('-');
const named = (p) => { for (let n = 0; ; n++) { const name = readyName(`${p.e} ${p.s} ${n}`); if (n > 40 || !state.map.some((q) => q.name === name)) return name; } };

// ---------- what is kept ----------
/** `own` are the places of your planets, `flags` those you conquered, `base` is where you stand for now, and `here` is where your ship lies. */
const fresh = () => ({ v: 1, map: [first()], own: [], flags: [], seen: [], base: null, here: null, asked: null, seed: chance(), joined: 0 });
function kept() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE)), whole = Number.isInteger, place = (p) => p && whole(p.e) && whole(p.s);
    if (s?.v === 1 && Array.isArray(s.map) && s.map.length && s.map.every((p) => place(p) && planetName(p.name) && typeof p.seed === 'string' && ['common', 'player'].includes(p.kind))
      && Array.isArray(s.own) && s.own.every((p) => place(p) && at(s.map, p)) && (s.here === null || place(s.here) && at(s.map, s.here)) && typeof s.seed === 'string' && whole(s.joined)) {
      const all = { ...fresh(), ...s }, known = (list) => Array.isArray(list) && list.every(place);
      if (!known(all.flags) || !known(all.seen)) return fresh();
      if (!place(all.base)) { all.base = all.own.at(-1) || null; all.here = all.base; } // kept before there were bases
      return all;
    }
  } catch { /* nothing kept, or nothing that can be read */ }
  return fresh();
}
const same = (a, b) => a.e === b.e && a.s === b.s, among = (list, p) => list.some((q) => same(p, q));
/** Own worlds from the lantern game that still have the name the chain gave them. Their owner may name each once. */
const nameless = (got) => got.spots.filter((p) => p.mine && p.world && !p.adult && p.name === readyName(p.world)).map((p) => p.world);
/** What the chain says about this wallet's map, or null on the practice map. @type {any} */
let real = null;
const linked = new URLSearchParams(location.hash.slice(1)).get('world'); // from the game's page
let practising = false, naming = Boolean(linked); // on request, though there is a wallet; and whether the form for a name is open
let state = kept(), stage = state.asked ? 'place' : state.own.length ? 'home' : 'new', wide = false, busy = false;
const keep = () => { if (real) return; try { localStorage.setItem(STORE, JSON.stringify(state)); } catch { /* then it lasts until the page closes */ } };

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
const cube = planetCube($('cube'), { calm: () => still.matches, onTap: (side) => { if (side !== null && stage === 'home') { const to = { e: state.here.e + SIDES[side][0], s: state.here.s + SIDES[side][1] }; if (reach(to)) sail(to); else tell(HIDDEN); } } });
let cubed = '';
function showCube() {
  const all = stage === 'new' ? [state.seed] : [at(state.map, state.here)?.seed, ...around(state.map, state.here).map((p) => (p && visible(p) ? p.seed : undefined))];
  const drawn = all.map((seed) => (seed ? picture(seed) : null)), now = all.map((seed, i) => `${seed}${Boolean(drawn[i])}`).join();
  if (now === cubed || busy) return;
  cubed = now;
  cube.show(drawn[0], SIDES.map((_, i) => drawn[i + 1] || null));
}

// ---------- the flat map ----------
const chart = $('chart'), pen = chart.getContext('2d'), view = { e: 0.5, s: 0.5, size: 110 };
/** Only the places around the base, and those around earlier ones, can be seen. */
const reach = (p) => Math.abs(p.e - state.base.e) <= 1 && Math.abs(p.s - state.base.s) <= 1;
const visible = (p) => Boolean(real) || stage !== 'home' || reach(p) || among(state.seen, p) || among(state.own, p);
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
  if (stage === 'home') { // the fog, and the nine places that can be reached
    pen.fillStyle = '#0A1226'; pen.fillRect(0, 0, w, h);
    pen.fillStyle = '#142B50';
    for (const p of [state.base, ...ring(state.base), ...state.seen, ...state.own]) pen.fillRect(X(p.e), Y(p.s), size + 0.5, size + 0.5);
  }
  const shown = state.map.filter((p) => seen(p) && visible(p));
  for (const p of shown) { const c = picture(p.seed)?.c; if (c) pen.drawImage(c, X(p.e), Y(p.s), size + 0.5, size + 0.5); }
  pen.strokeStyle = '#5E7FB0'; pen.lineWidth = 1; pen.setLineDash([2, 4]); // where one planet ends and the next begins
  for (const p of shown) pen.strokeRect(X(p.e), Y(p.s), size, size);
  pen.setLineDash([]);
  for (const p of state.own.filter(seen)) { pen.lineWidth = 3; pen.strokeStyle = '#FFC857'; pen.strokeRect(X(p.e) + 2, Y(p.s) + 2, size - 4, size - 4); }
  for (const p of shown) if (size >= 74) { pen.fillStyle = p.kind === 'common' ? '#9BE8E0' : '#FBF6FF'; label(p.name, X(p.e + 0.5), Y(p.s + 1) - 9, Math.min(16, size / 6)); }
  if (stage === 'home') {
    pen.lineWidth = 4; pen.strokeStyle = '#79E8BE'; pen.strokeRect(X(state.base.e - 1), Y(state.base.s - 1), size * 3, size * 3);
    for (const p of state.flags.filter(seen)) { // a flag
      const x = X(p.e) + size * 0.14, y = Y(p.s) + size * 0.12, k = Math.max(7, size * 0.17);
      pen.fillStyle = '#FBF6FF'; pen.fillRect(x, y, Math.max(2, k / 7), k * 1.6); pen.fillStyle = '#79E8BE'; pen.fillRect(x + Math.max(2, k / 7), y, k, k * 0.7);
    }
    for (const p of ring(state.base)) if (size >= 60 && !at(state.map, p)) { pen.fillStyle = '#9FC3E8'; label('?', X(p.e + 0.5), Y(p.s + 0.62), size * 0.3); }
  }
  if (state.here && stage === 'home' && seen(state.here) && !(real && !real.ships.length)) { // the ship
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
  else if (stage === 'home' && reach(place) && !same(place, state.here)) sail(place);
  else if (planet && visible(planet)) $('where').textContent = `${planet.name}. ${whose(planet)}, ${far(planet)}.`;
});
let sized = 0;
new ResizeObserver(() => { if (real && stage === 'place' && chart.clientWidth !== sized) framed(); sized = chart.clientWidth; show(); }).observe($('sight'));

// ---------- words ----------
const mine = (p) => state.own.some((o) => o.e === p.e && o.s === p.s);
const whose = (p) => (mine(p) ? 'Yours' : p.kind === 'common' ? 'Nobody owns it' : 'A player’s planet');
const far = (p) => { const n = crossings(p); return n ? `${n} ${n === 1 ? 'crossing' : 'crossings'} from Slovjacko` : 'the middle of the map'; };
const list = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
const OFFER = { home: ['Home', 'Near the middle'], frontier: ['Frontier', 'Far out'], middle: ['Middle', 'By a planet that nobody owns'], beside: ['Next door', 'By your own planet'] };
const tell = (text) => { $('news').textContent = text; };
const HIDDEN = 'That place is still hidden. Conquer the eight around your base first.';
const born = (planets) => (planets.length ? ` ${list(planets.map((p) => p.name))} came to life between three planets, and nobody owns ${planets.length === 1 ? 'it' : 'them'}.` : '');

// ---------- what the page shows ----------
function show() {
  const flat = stage === 'place' || wide;
  $('cube').hidden = flat; chart.hidden = $('zoom').hidden = !flat;
  if (flat) showChart(); else showCube();
}
function write(focus = false) {
  $('naming').hidden = stage !== 'new'; $('offers').hidden = stage !== 'place'; $('home').hidden = stage !== 'home';
  $('kick').textContent = real ? 'The map of all planets' : 'Practice map';
  for (const n of document.querySelectorAll('[data-practice]')) n.hidden = Boolean(real);
  for (const n of document.querySelectorAll('[data-real]')) n.hidden = !real;
  $('switch').hidden = !page.me; $('switch').textContent = real ? 'Practice map' : 'Your real map';
  $('closed').hidden = Boolean(page.me);
  ways = stage === 'place' ? state.asked.ways : [];
  if (stage === 'wait') {
    $('title').textContent = state.waits.name;
    $('says').textContent = 'The chain looks for good land and for three free places. That takes a minute or two.';
    $('where').textContent = '';
  } else if (stage === 'new') {
    const lies = real && real.spots.find((q) => q.mine && q.world === state.world);
    $('instead').textContent = readyName(state.world || state.seed);
    $('title').textContent = lies ? lies.name : state.own.length ? 'Another planet of your own' : 'A planet of your own';
    $('says').textContent = lies ? `Block ${num(lies.block)} recorded this world, and the transaction chose its place on the map. You can give it a name of your own, once.` : `Your board has grown to ${num(PLANET)} squares each way. Now it is a planet. Give it a name.`;
    $('give').textContent = lies ? 'Give it this name' : 'Find its place';
    $('cost').textContent = lies ? 'It costs the network’s fee.' : 'It costs a hundredth of a test dukát for the first land, and the network’s fee.';
    $('where').textContent = 'Drag to turn it';
  } else if (stage === 'place') {
    $('title').textContent = `Where should ${state.asked.name} lie?`;
    $('says').textContent = real && state.waits.taken ? 'Somebody has taken one of these places. Pick another one, or ask for new ones.' : ways[0].kind === 'beside' ? 'These sides of your planets are free. Pick one.' : 'The chain drew three free places. Pick one. It stays there for good.';
    $('where').textContent = '';
    $('offers').replaceChildren(...ways.map((o, i) => {
      const b = document.createElement('button'), n = document.createElement('i'), name = document.createElement('b'), about = document.createElement('span');
      n.textContent = String(i + 1); name.textContent = OFFER[o.kind][0];
      const near = o.beside || around(state.map, o.place).filter(Boolean), soon = o.kind === 'middle' && !near.some((p) => p.kind === 'common');
      about.textContent = `${soon ? 'A common planet comes to life beside you' : OFFER[o.kind][1]}, ${far(o.place)}. Beside ${list(near.map((p) => p.name))}.`;
      b.append(n, name, about); b.addEventListener('click', () => settle(i));
      return b;
    }), ...(real && (state.waits.taken || !state.waits.stale) ? [again()] : []));
  } else {
    const p = at(state.map, state.here), todo = left([...state.own, ...state.flags], state.base), done = 8 - todo.length, on = !todo.length;
    $('title').textContent = p.name;
    $('says').textContent = `${whose(p)}, ${far(p)}.${p.block ? ` Recorded in block ${num(p.block)}.` : ''}${among(state.flags, p) ? ' Your flag stands here.' : ''}`;
    $('where').textContent = wide ? '' : 'Tap a neighbour to sail there';
    $('view').textContent = wide ? 'See this planet' : 'See the map';
    $('back').hidden = Boolean(real) || same(state.here, state.base);
    if (real) bases();
    const guarded = todo.some((q) => same(q, state.here));
    $('fight').hidden = !guarded && !real; $('fight').textContent = guarded ? 'Free a land here' : 'Walk here';
    $('count').textContent = on ? 'All eight are conquered. Choose where to move on to.' : `${done} of 8 conquered around ${at(state.map, state.base).name}. With all 8 you can move on.`;
    const cell = (q, i) => {
      const known = at(state.map, q), won = !among(todo, q), box = document.createElement(q === state.base ? 'div' : 'button'), name = document.createElement('b'), about = document.createElement('small');
      name.textContent = known ? known.name : '?';
      about.textContent = q === state.base ? 'Your base' : on ? 'Move here' : mine(q) ? 'Yours' : won ? 'Conquered' : known ? 'Guarded' : 'Open sea';
      box.className = q === state.base ? 'base' : won ? 'won' : '';
      if (same(q, state.here)) box.setAttribute('aria-current', 'location');
      if (q !== state.base) { box.setAttribute('aria-label', `${WAYS[i]}: ${known ? known.name : 'open sea'}, ${about.textContent}`); box.addEventListener('click', () => (on ? (real ? baseAt(q, box) : move(q)) : same(q, state.here) ? null : sail(q))); }
      box.append(name, about);
      return box;
    };
    const eight = ring(state.base).map(cell);
    $('eight').replaceChildren(...eight.slice(0, 4), cell(state.base), ...eight.slice(4));
  }
  show();
  if (focus) $('title').focus({ preventScroll: true });
}

// ---------- what happens ----------
function begin() { state.seed = chance(); stage = 'new'; wide = false; $('name').value = readyName(state.seed); $('adult').checked = false; $('wrong').hidden = true; cubed = ''; }
$('other-name').addEventListener('click', () => { $('name').value = readyName(chance()); $('wrong').hidden = true; $('adult').checked = false; });
$('name').addEventListener('input', () => { if (adultName($('name').value)) $('adult').checked = true; });
/** Whether 18+ names are shown. The program keeps it for all its pages. */
let adults = false;
const switched = ({ adult }) => { adults = $('adults').checked = adult; shown = ''; };
ask('names').then(switched, () => { $('adults').disabled = true; });
$('adults').addEventListener('change', async () => {
  try { switched(await ask('names', { adult: $('adults').checked })); tell(''); await page.look(); } catch (e) { $('adults').checked = adults; tell(whyNot(e)); }
});
$('other-planet').addEventListener('click', () => { state.seed = chance(); show(); });
$('naming').addEventListener('submit', (e) => {
  e.preventDefault();
  const own = planetName($('name').value), rude = Boolean(own) && rudeText(own) && !$('adult').checked;
  $('wrong').hidden = Boolean(own) && !rude;
  if (!own || rude) { $('wrong').textContent = rude ? 'This name counts as one for adults. Tick 18+, or choose another one.' : 'A name has 2 to 24 letters or digits. Spaces, hyphens and apostrophes are fine too.'; $(rude ? 'adult' : 'name').focus(); return; }
  const adult = $('adult').checked, name = adult && !adults ? readyName(state.world || state.seed) : own;
  if (real) { sign($('naming').querySelector('.go'), { do: 'join_map', world: state.world, name: own, adult }, () => { const lies = nameless(real).includes(state.world); naming = false; if (lies) { cubed = ''; told(name + ' has its name', 'Everyone sees it on the map from now on.'); } else told(name + ' has its name', 'Now the chain looks for good land and three free places.'); }); return; }
  if (state.map.length === 1) join(14); // so that there is somebody to live beside
  const draw = chance();
  state.asked = { name, ways: state.own.length ? nextDoor(state.map, state.own, draw) : offers(state.map, draw) };
  stage = 'place'; tell(''); keep();
  $('sight').scrollIntoView({ block: 'nearest' });
  show(); frame([...state.asked.ways.map((o) => o.place), ...state.map.filter((p) => crossings(p) < 3)]);
  write(true);
});
function settle(i) {
  if (real) { const { place } = ways[i], { name } = state.waits; sign($('offers').querySelectorAll('button')[i], { do: 'take_place', world: state.waits.world, offer: i + 1, east: place.e, south: place.s }, (result, fee) => { cubed = ''; wide = false; told(name, 'It has its place on the map, and you have a camp on its first land. ' + landed(result, fee)); }); return; }
  const { place } = state.asked.ways[i], name = state.asked.name, more = lay(state.map, { ...place, kind: 'player', seed: state.seed, name }, named);
  state.own.push(place); state.here = state.base = place; state.asked = null;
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
$('view').addEventListener('click', () => { wide = !wide; if (wide) { show(); frame(ring(state.base)); } else cubed = ''; write(); });
$('back').addEventListener('click', () => { state.here = state.base; tell(''); cubed = ''; keep(); write(true); });
/** A ship finds a common planet where nobody has been. Returns what was born beside it. */
const find = (p) => lay(state.map, { ...p, kind: 'common', seed: commonSeed(p), name: named(p) }, named);
/** A ship crosses to a place around the base, one planet at a time. On the chain each crossing is a voyage through storms. */
async function sail(to) {
  if (busy) return;
  if (real) { voyage(to); return; }
  const known = at(state.map, to), more = [];
  while (!same(state.here, to)) {
    const e = Math.sign(to.e - state.here.e), s = Math.sign(to.s - state.here.s), byWater = e && s && !at(state.map, { e: state.here.e + e, s: state.here.s }) && at(state.map, { e: state.here.e, s: state.here.s + s });
    const [x, y] = e && !byWater ? [e, 0] : [0, s], next = { e: state.here.e + x, s: state.here.s + y }; // to a corner by way of a planet, if there is one
    if (!at(state.map, next)) more.push(...find(next));
    if (!wide) { showCube(); busy = true; await cube.toSide(SIDES.findIndex(([u, v]) => u === x && v === y)); busy = false; }
    state.here = next; cubed = '';
    if (!wide && !same(next, to)) { showCube(); busy = true; await cube.ahead(); busy = false; }
  }
  const p = at(state.map, to);
  tell(known ? `Your ship reached ${p.name}.` : `Your ship found ${p.name}. Nobody owns it, and you are its finder.${born(more)}`);
  keep(); write();
  if (!wide) cube.rest(true);
}
$('fight').addEventListener('click', () => {
  if (real) { location.href = 'realm.html#planet=' + at(state.map, state.here).planet; return; }
  const p = at(state.map, state.here);
  state.flags.push({ ...state.here });
  tell(`You beat the guards, and one land on ${p.name} is free. Your flag stands there.${p.kind === 'player' ? ' It still belongs to its owner.' : ''}`);
  keep(); write(true);
});
$('skip').addEventListener('click', () => {
  for (const p of left([...state.own, ...state.flags], state.base).sort((a, b) => crossings(a, state.base) - crossings(b, state.base))) { // corners last, by way of the sides
    if (!at(state.map, p)) find(p);
    state.flags.push(p);
  }
  tell('Your flag stands on all eight.'); cubed = ''; keep(); write();
});
/** On to the next base. What was seen stays on the map. */
function move(to) {
  const met = [state.base, ...ring(state.base)];
  state.seen.push(...met.filter((p) => !among(state.seen, p)));
  state.base = { e: to.e, s: to.s }; state.here = state.base; cubed = '';
  const todo = left([...state.own, ...state.flags], state.base).length;
  tell(`You moved on to ${at(state.map, to).name}.${todo ? ` ${todo} new places lie around it.` : ''}`);
  keep(); if (wide) frame(ring(state.base)); write(true); cube.rest(true);
}
$('anew').addEventListener('click', () => { state = fresh(); try { localStorage.removeItem(STORE); } catch { /* nothing kept */ } begin(); tell(''); write(true); cube.rest(); });

// ---------- the real map ----------
/** Signs for one button. What went wrong stands beside it. */
async function sign(button, intent, done) {
  button.disabled = true;
  try { await press(intent, done)({ currentTarget: button }); } finally { button.disabled = false; }
}
const baseAt = (q, button) => sign(button, { do: 'move_on', east: q.e, south: q.s }, () => { cubed = ''; told(at(state.map, q)?.name || 'Your base', 'You stand here now, and see the eight places around it.'); });
const again = () => {
  const b = document.createElement('button');
  b.className = 'again'; b.textContent = 'Ask for other places';
  b.addEventListener('click', () => sign(b, { do: 'join_map', world: state.waits.world, name: state.waits.own, adult: Boolean(state.waits.adult) }, 'The chain looks for other places'));
  return b;
};
/** The other places where this player may stand, and boards that could join. */
function bases() {
  const list = [...real.own, ...real.seen].filter((p, i, all) => !same(p, state.base) && all.findIndex((q) => same(p, q)) === i);
  const key = JSON.stringify([list, state.base, real.ready, nameless(real), real.joining.map((j) => j.name)]);
  if ($('bases').dataset.key === key) return;
  $('bases').dataset.key = key;
  const button = (text, act) => { const b = document.createElement('button'); b.textContent = text; b.addEventListener('click', () => act(b)); return b; };
  $('bases').replaceChildren(...real.joining.slice(0, 1).map((j) => button('Find a place for ' + j.name, () => { later = false; follow(real); write(true); })),
    ...(real.ready.length ? [button('Name a finished world', () => { naming = true; follow(real); write(true); })] : []),
    ...nameless(real).map((world) => button('Name ' + readyName(world), () => { naming = world; follow(real); write(true); })),
    ...list.map((p) => button('Back to ' + (at(state.map, p)?.name || 'an earlier base'), (b) => baseAt(p, b))));
}
/** A voyage begins in the harbour. */
function voyage(to) {
  const ship = real.ships.find((s) => { const p = state.map.find((q) => q.planet === s.planet); return p && same(p, state.here); }) || real.ships[0], known = at(state.map, to);
  if (!ship) { tell('You have no ship yet. Build one in the map room, from the harvest of your lands, or let another player give you one.'); return; }
  const from = state.map.find((p) => p.planet === ship.planet), edge = from ? SIDES.findIndex(([x, y]) => from.e + x === to.e && from.s + y === to.s) : -1;
  if (known) location.href = `sail.html#ship=${ship.id}&to=${known.planet}`;
  else if (edge >= 0) location.href = `sail.html#ship=${ship.id}&past=${edge + 1}`;
  else tell('Nobody has been there yet. Sail to a place beside it first, and from there past the edge.');
}
const framed = () => frame([...state.asked.ways.map((o) => o.place), ...state.asked.ways.flatMap((o) => o.beside)]);
let later = false; // the player looks at the map although a planet waits for its place
/** Takes over what the chain says. */
function follow(got) {
  const whose = (p) => ({ ...p, name: !adults && rudeText(p.name) ? `Planet ${p.planet}` : p.name }); // a name that its owner did not mark
  const was = JSON.stringify([stage, state.base, state.here, state.waits?.world]), map = got.spots.map(whose), waits = !later && !naming ? got.joining[0] : null;
  real = got;
  const ship = got.ships.map((s) => map.find((p) => p.planet === s.planet)).find((p) => p && Math.abs(p.e - got.base.e) <= 1 && Math.abs(p.s - got.base.s) <= 1);
  const asked = waits?.offers.length ? { name: waits.name, ways: waits.offers.map((o) => ({ ...o, beside: o.beside.map(whose) })) } : null;
  if (asked) for (const p of asked.ways.flatMap((o) => o.beside)) if (!at(map, p)) map.push(p); // the neighbours of an offered place can be seen
  const own = got.own, flags = got.around.filter((p) => p.conquered), may = [...got.ready, ...nameless(got)], world = naming ? [naming, linked].find((w) => may.includes(w)) || got.ready[0] || null : null;
  state = { v: 1, map, own, flags, seen: [...got.seen, ...own].flatMap((p) => [p, ...ring(p)]), base: got.base, here: ship ? { e: ship.e, s: ship.s } : got.base, asked, waits, world, seed: waits?.seed || got.spots.find((p) => p.mine && p.world === world)?.seed || 'a world of ' + (world || waits?.world || '') };
  stage = world ? 'new' : asked ? 'place' : waits ? 'wait' : 'home';
  if (JSON.stringify([stage, state.base, state.here, state.waits?.world]) !== was) {
    cubed = '';
    if (stage === 'new') { $('name').value = readyName(world); $('wrong').hidden = true; $('adult').checked = false; }
    if (stage === 'place') { show(); framed(); }
    if (stage === 'home' && wide) frame(ring(state.base));
  }
}
$('later').addEventListener('click', () => { later = true; naming = false; follow(real); write(true); });
function practise() { real = null; state = kept(); stage = state.asked ? 'place' : state.own.length ? 'home' : 'new'; wide = false; cubed = ''; if (stage === 'new') $('name').value = readyName(state.seed); }
$('switch').addEventListener('click', async () => { practising = !practising; tell(''); if (practising) { practise(); write(true); placed(); } else await page.look(); });
const placed = () => { if (stage === 'place') { frame([...ways.map((o) => o.place), ...state.map.filter((p) => crossings(p) < 3)]); show(); } };
let shown = '';
async function read() {
  const who = page.me?.address;
  let got = null;
  try { got = await ask('map' + (who ? '?address=' + who : '')); } catch (e) {
    if (!/no map of all planets/.test(whyNot(e))) throw e; // an older chain has only the map to practise on
    if (who) $('switch').disabled = true;
  }
  if (who !== page.me?.address) return;
  if (got) block(got.height);
  if (got && who && got.chainId !== page.me.chainId) { page.me = null; return read(); } // another chain began: connect again
  const now = got && who && !practising ? JSON.stringify([who, { ...got, height: 0, joining: got.joining.map((j) => ({ ...j, stale: Boolean(j.stale) })) }, later, naming]) : 'practice' + who;
  if (now === shown) return;
  shown = now;
  if (got && who && !practising) { later &&= got.joining.length > 0; if (naming && !got.ready.length && !nameless(got).some((w) => w === naming || w === linked)) naming = false; follow(got); } else if (real) practise();
  write();
}

if (stage === 'new') $('name').value = readyName(state.seed);
write();
placed();
document.fonts?.ready.then(() => show());
await start(read);
