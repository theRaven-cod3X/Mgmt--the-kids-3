// The harbour, and the voyage from planet to planet. dukat-wallet moves the storms and writes the log, and the chain plays
// it again. This page draws, and says where the player steers.
import { $, arrows, ask, begin, block, el, fromBase64, landed, NAMED, page, sends, tell, typing, WAYS, whyNot } from './keplr.js';
import { bay, galley, gradient, mural, sailcloth } from './harbour.js';
import { chart, ocean, weather } from './sea.js';

const TICK = 150; // milliseconds
const WINDS = ['', 'up', 'up and right', 'right', 'down and right', 'down', 'down and left', 'left', 'up and left'];

let seen = null; // the last answer to "ships"
let trip = null; // the voyage under way, or one that waits to be handed in
let field = null; // its squares, and those after the next step of life
let paused = false;
let given = null;

const count = (n) => Number(n).toLocaleString('en');
const plural = (n, one, more) => count(n) + ' ' + (n === 1 ? one : more);
const named = (id) => seen.planets.find((p) => p.id === id)?.name || 'planet ' + id;
const EDGES = [[0, -1, 'northern'], [1, 0, 'eastern'], [0, 1, 'southern'], [-1, 0, 'western']]; // as in voyages, from 1
const goal = (t) => (t.beyond && t.goal) || named(t.to);
const sailing = () => trip && !trip.over;
const say = (words) => { $('news').textContent = words; };

// ---------- drawing ----------

const map = $('map'), pen = map.getContext('2d', { alpha: false });
const still = matchMedia('(prefers-reduced-motion: reduce)');
let from = null; // where the ship was a tick ago
let drawing = false;
function again() { if (!drawing) { drawing = true; requestAnimationFrame(draw); } }
new ResizeObserver(again).observe(map);

mural($('harbour'), bay);
mural($('landfall'), (p, width, night) => bay(p, width, night, { arrived: trip?.arrived, ship: trip?.ship }));
const forecast = () => weather(fromBase64(trip.storms), trip.wide, trip.length);
let struck = 0;
still.addEventListener('change', () => { from = null; struck = 0; again(); });

function draw(now) {
  drawing = false;
  if (!sailing() || !map.clientWidth || !map.clientHeight) return;
  const ratio = devicePixelRatio || 1;
  const w = Math.round(map.clientWidth * ratio), h = Math.round(map.clientHeight * ratio);
  if (map.width !== w || map.height !== h) { map.width = w; map.height = h; }
  let me = trip;
  if (from) {
    const part = Math.min(1, (now - from.at) / TICK);
    me = { x: from.x + (trip.x - from.x) * part, y: from.y + (trip.y - from.y) * part };
    if (part < 1) again(); else from = null;
  }
  ocean(pen, trip, me, field, now < struck, ratio);
  if (now < struck) again();
}

function status() {
  const on = sailing();
  $('stage').hidden = !on;
  $('begin').hidden = !page.me || on || !seen?.ships.length;
  if (!on) return;
  $('planks').textContent = '▮'.repeat(trip.planks) + '▯'.repeat(trip.most - trip.planks);
  $('planks').setAttribute('aria-label', plural(trip.planks, 'plank', 'planks') + ' of ' + trip.most);
  $('far').textContent = plural(Math.max(0, trip.y - 3), 'square', 'squares') + ' to go';
  $('wind').textContent = 'Wind ' + ' ↑↗→↘↓↙←↖'[trip.wind];
  const s = Math.ceil((trip.maxTicks - trip.tick) * TICK / 1000);
  $('left').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  const under = trip.name + ' sails to ' + goal(trip) + '. The wind blows ' + WINDS[trip.wind] + '.';
  if ($('under').textContent !== under) $('under').textContent = under;
  for (const b of $('stage').querySelectorAll('.pad button')) {
    const fast = trip.takes[b.value] === 1;
    if (b.classList.contains('go') !== fast) {
      b.classList.toggle('go', fast);
      b.setAttribute('aria-label', WINDS[b.value] + (fast ? ', with the wind' : ''));
    }
  }
  $('paused').hidden = !paused;
  $('pause').firstChild.textContent = paused ? 'Go on' : 'Pause';
}

// ---------- sailing ----------

const keys = new Set(); // the directions held down
let push = null; // a direction from the pointer or the pad
let tap = 0; // one step from a button pressed on the keyboard
const TELLS = { wind: 'The wind turns.', storm: 'New storms ahead.', hit: 'A storm broke a plank.' };

function way() {
  const at = [0, 0];
  for (const k of keys) { at[0] += NAMED[k][0]; at[1] += NAMED[k][1]; }
  const [x, y] = keys.size ? at.map(Math.sign) : push || [0, 0];
  return WAYS[x + ',' + y] || 0;
}

let busy = false;
const idle = () => paused || document.hidden || page.busy || Boolean(document.querySelector('dialog[open]'));
setInterval(async () => {
  if (!sailing() || idle() || busy) return;
  busy = true;
  try {
    const was = trip;
    const now = await ask('ships/steer', { address: page.me.address, way: way() || tap, times: 1 });
    if (was !== trip) return;
    const moved = now.x !== was.x || now.y !== was.y;
    if (moved) tap = 0; // a slow way takes some ticks before the ship can move again
    if (!still.matches && moved) from = { x: was.x, y: was.y, at: performance.now() };
    trip = now;
    if (now.storms !== was.storms) field = forecast();
    if (!still.matches && now.said.includes('hit')) struck = performance.now() + 400;
    const words = now.said.map((s) => TELLS[s]).filter(Boolean);
    if (words.length) say(words.join(' '));
    status();
    if (moved || now.storms !== was.storms || now.said.includes('hit')) again();
    if (now.over) ended();
  } catch (e) { say(whyNot(e) + (e.away ? ' Your voyage is kept. Then press “Go on”.' : '')); paused = true; status(); } finally { busy = false; }
}, TICK);

arrows($('stage').querySelector('.pad'), (to) => { push = to; }, (to) => { tap = to; });
$('pause').onclick = () => { paused = !paused; if (!paused) say(''); status(); };
$('turn').onclick = () => { trip = null; seen.voyage = null; left = true; show(); $('ship').focus(); };
let left = false; // the player gave this voyage up

addEventListener('keydown', (e) => {
  if (typing(e) || !sailing()) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (NAMED[k]) { e.preventDefault(); keys.add(k); } else if (k === 'p' && !e.repeat) $('pause').click();
});
addEventListener('keyup', (e) => keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));
addEventListener('blur', () => { keys.clear(); push = null; });

let held = false;
const toward = (e) => { // from the ship to the finger
  const { cx, cy } = chart(map.clientWidth, map.clientHeight, trip.wide, trip.x, trip.y);
  const dx = e.offsetX - cx, dy = e.offsetY - cy;
  const turn = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI / 4;
  push = Math.hypot(dx, dy) < 12 ? null : [Math.round(Math.cos(turn)), Math.round(Math.sin(turn))];
};
map.addEventListener('pointerdown', (e) => { map.setPointerCapture(e.pointerId); held = true; if (sailing()) toward(e); });
map.addEventListener('pointermove', (e) => { if (held && sailing()) toward(e); });
for (const end of ['pointerup', 'pointercancel']) map.addEventListener(end, () => { held = false; push = null; });

function ended() {
  const t = trip;
  say('');
  $('end-title').textContent = t.arrived ? 'Landfall at ' + goal(t) : t.planks ? 'Your time is over' : 'The ship broke';
  $('end-words').textContent = t.arrived ? t.name + ' reached shore with ' + plural(t.planks, 'plank', 'planks') + ' whole. The chain sails the voyage again, and then the ship lies there. It costs the network’s fee.'
    : t.name + ' drifts back to ' + named(t.from) + '. Nothing is lost. Repairs are free, and you can set sail again.';
  $('end-acts').classList.toggle('one', !t.arrived);
  $('end-acts').querySelector('.go').hidden = !t.arrived;
  $('end-acts').querySelector('.cancel').textContent = t.arrived ? 'Later' : 'Done';
  $('end').querySelector('.wrong').hidden = true;
  show();
  $('end').showModal();
  $('end-title').focus();
}
sends($('end').querySelector('form'), () => { const t = trip; return [{ do: 'sail' }, (result, fee) => {
  trip = null;
  show();
  tell(t.name + ' lies at ' + goal(t), (result.found ? 'Nobody had been there before, and you are remembered as the finder. ' : '') + (result.first ? 'From now on you can walk there. ' : '') + landed(result, fee));
}]; });

// ---------- the page ----------

$('begin').onsubmit = async (e) => {
  e.preventDefault();
  const wrong = $('begin').querySelector('.wrong');
  wrong.hidden = true;
  try {
    trip = await ask('ships/sail', { address: page.me.address, ship: Number($('ship').value), ...($('to').value.startsWith('past-') ? { beyond: Number($('to').value.slice(5)) } : { to: Number($('to').value) }) });
    paused = left = false; from = null; tap = 0;
    field = forecast();
    say('You leave the coast of ' + named(trip.from) + '.');
    show();
    again();
    map.focus({ preventScroll: true });
    $('stage').scrollIntoView({ block: 'start' });
  } catch (error) { wrong.textContent = whyNot(error); wrong.hidden = false; }
};

function options(select, all) {
  const key = JSON.stringify(all), was = select.value;
  if (select.dataset.key === key) return;
  select.dataset.key = key;
  select.replaceChildren(...all.map(([value, textContent]) => el('option', { value, textContent })));
  if (all.some(([v]) => String(v) === was)) select.value = was;
}
const link = new URLSearchParams(location.hash.slice(1)), past = Number(link.get('past')) || 0; // as map.html writes it
let wanted = past ? 'past-' + past : Number(link.get('to')) || 0, first = Number(link.get('ship')) || 0;
/** Where the chosen ship can go. */
function ways() {
  const one = seen.ships.find((s) => s.id === Number($('ship').value));
  if (!one) return;
  const here = seen.planets.find((p) => p.id === one.planet);
  const fresh = !seen.endless || !here ? [] : EDGES.map(([x, y, name], i) => ({ i, name, x: here.east + x, y: here.south + y })).filter((e) => !seen.planets.some((p) => p.of === here.of && p.east === e.x && p.south === e.y))
    .filter((e) => !here.joined || !seen.base || Math.max(Math.abs(e.x - seen.base.e), Math.abs(e.y - seen.base.s)) < 2); // the others are still hidden
  options($('to'), [...seen.planets.filter((p) => p.id !== one.planet).map((p) => [p.id, p.name]), ...fresh.map((e) => ['past-' + (e.i + 1), 'Past the ' + e.name + ' edge, where nobody has been'])]);
  if (wanted && wanted !== one.planet) { $('to').value = wanted; wanted = 0; }
  $('begin').querySelector('.go').disabled = !$('to').value;
  $('way').textContent = $('to').value ? one.name + ' lies at ' + named(one.planet) + '. A voyage takes two to five minutes.' : 'There is only one planet yet. Whoever grows a game to 256 × 256 squares can open another one.';
}
$('ship').onchange = ways;

function give(one) {
  given = one;
  const form = $('give').querySelector('form');
  form.reset();
  form.querySelector('.wrong').hidden = true;
  $('give-title').textContent = 'Give ' + one.name + ' away';
  $('give').showModal();
}
sends($('give').querySelector('form'), (f) => [{ do: 'give_ship', ship: given.id, to: f.to }, 'Given']);
const button = (textContent, onclick) => el('button', { type: 'button', textContent, onclick });

function show() {
  block(seen.height);
  $('closed').hidden = Boolean(page.me);
  $('own').hidden = !page.me || sailing();
  $('price').textContent = 'A ship takes ' + seen.cost.wood + ' wood and ' + seen.cost.fish + ' fish from your harvest on one planet, and the fee for a new NFT. Build it in the map room of that planet.';
  options($('ship'), seen.ships.map((s) => [s.id, s.name + ', at ' + named(s.planet)]));
  if (first && seen.ships.some((s) => s.id === first)) { $('ship').value = first; first = 0; }
  ways();
  const waits = trip?.arrived ? [el('li', { className: 'block nft' }, el('div', {}, el('h3', { textContent: trip.name + ' has arrived' }), el('p', { className: 'quiet', textContent: 'Hand the voyage in before you begin another one, or it is gone.' })), el('div', { className: 'acts' }, button('Look at it', ended)))] : [];
  if ($('waits').children.length !== waits.length) $('waits').replaceChildren(...waits);
  replace2($('ships'), JSON.stringify([seen.ships, seen.planets.length]), () => (seen.ships.length ? seen.ships.map((s) => {
    const picture = el('canvas', { width: 220, height: 200 }), p = picture.getContext('2d');
    picture.setAttribute('aria-hidden', 'true');
    p.fillStyle = gradient(p, 0, 200, '#1a3157', '#398996', '#162e4e');
    p.fillRect(0, 0, 220, 200);
    galley(p, 104, 173, .9, sailcloth(s.id));
    return el('li', { className: 'block nft' }, picture, el('div', {}, el('h3', { textContent: s.name }), el('p', { className: 'quiet', textContent: 'It lies at ' + named(s.planet) + '.' }),
      el('p', { className: 'quiet', textContent: s.voyages ? plural(s.voyages, 'voyage', 'voyages') + ', ' + plural(s.hits, 'hit', 'hits') + ' by storms, ' + count(s.longest) + ' squares at the longest' : 'It has not sailed yet.' })),
    el('div', { className: 'acts' }, el('a', { className: 'button', href: 'realm.html' + (s.planet ? '#planet=' + s.planet : ''), textContent: 'Visit this planet' }), button('Give it away', () => give(s))));
  }) : [el('li', { className: 'block quiet' }, 'No ship yet. One takes ' + seen.cost.wood + ' wood and ' + seen.cost.fish + ' fish from the harvest of your lands. Build it in the ', el('a', { href: 'realm.html', textContent: 'map room' }), ', or let another player give you one.')]));
  status();
}
function replace2(list, key, make) { // a list is made anew only when what it shows has changed
  if (list.dataset.key === key) return;
  list.dataset.key = key;
  list.replaceChildren(...make());
}

async function look() {
  const who = page.me?.address;
  const got = await ask('ships' + (who ? '?address=' + who : ''));
  if (who !== page.me?.address) return;
  if (page.me && got.chainId !== page.me.chainId) { page.me = null; trip = null; return look(); } // another chain began: connect again
  seen = got;
  if (!got.voyage) { if (!busy) trip = null; } else if (!trip && !left && (got.voyage.arrived || !got.voyage.over)) {
    trip = got.voyage; field = forecast();
    if (sailing()) { paused = true; say('Your voyage waited for you.'); again(); }
  }
  show();
}

await begin(look);
