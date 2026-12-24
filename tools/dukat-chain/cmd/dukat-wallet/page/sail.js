// The harbour, and the voyage from planet to planet. dukat-wallet moves the storms and writes the log, and the chain plays
// it again. This page draws, and says where the player steers.
import { $, arrows, ask, begin, block, el, fromBase64, landed, NAMED, page, replace, sends, tell, typing, WAYS, whyNot } from './keplr.js';

const TICK = 150; // milliseconds
const AHEAD = 0.72; // how far down the ship is drawn: most of the view lies before it
const WINDS = ['', 'up', 'up and right', 'right', 'down and right', 'down', 'down and left', 'left', 'up and left'];

let seen = null; // the last answer to "ships"
let trip = null; // the voyage under way, or one that waits to be handed in
let storms = null, next = null; // its squares, and those after the next step of life
let paused = false;
let given = null;

const count = (n) => Number(n).toLocaleString('en');
const plural = (n, one, more) => count(n) + ' ' + (n === 1 ? one : more);
const named = (id) => seen.planets.find((p) => p.id === id)?.name || 'planet ' + id;
const sailing = () => trip && !trip.over;
const say = (words) => { $('news').textContent = words; };

// ---------- drawing ----------

const map = $('map'), pen = map.getContext('2d', { alpha: false });
const still = matchMedia('(prefers-reduced-motion: reduce)');
let from = null; // where the ship was a tick ago
let drawing = false;
function again() { if (!drawing) { drawing = true; requestAnimationFrame(draw); } }
new ResizeObserver(again).observe(map);

const SHIP = ['...s....', '..wsw...', '.wwsww..', '.wrsrw..', '.wwsww..', 'B..s...B', 'BBBBBBBB', '.bbbbbb.'];
const INK = { s: '#5C6670', w: '#FFFFFF', r: '#D9434A', B: '#C98F55', b: '#8A5A33' };
const ship = el('canvas', { width: 8, height: 8 });
SHIP.forEach((row, y) => [...row].forEach((ink, x) => { if (ink !== '.') { const p = ship.getContext('2d'); p.fillStyle = INK[ink]; p.fillRect(x, y, 1, 1); } }));

function draw(now) {
  drawing = false;
  if (!trip) return;
  const ratio = devicePixelRatio || 1;
  const w = Math.round(map.clientWidth * ratio), h = Math.round(map.clientHeight * ratio);
  if (map.width !== w || map.height !== h) { map.width = w; map.height = h; }
  let me = trip;
  if (from) {
    const part = Math.min(1, (now - from.at) / TICK);
    me = { x: from.x + (trip.x - from.x) * part, y: from.y + (trip.y - from.y) * part };
    if (part < 1) again(); else from = null;
  }
  const size = Math.min(w / trip.wide, h / 40); // the whole width, and at least 40 squares of the way
  const left = (w - trip.wide * size) / 2, top = me.y + 0.5 - h * AHEAD / size;
  const X = (x) => Math.round(left + x * size), Y = (y) => Math.round((y - top) * size);
  pen.fillStyle = '#122B4C';
  pen.fillRect(0, 0, w, h);
  pen.fillStyle = '#1B3F6B';
  pen.fillRect(X(0), 0, X(trip.wide) - X(0), h);
  const first = Math.max(0, Math.floor(top)), last = Math.min(trip.length, Math.ceil(top + h / size));
  for (let y = first; y < last; y++) for (let x = 0; x < trip.wide; x++) {
    const i = y * trip.wide + x;
    const colour = storms[i] ? '#19C6D8' : next[i] ? '#3C7F9E' : (Math.imul(x + 7, 0x9E3779B1) ^ Math.imul(y + 13, 0x85EBCA77)) >>> 27 === 0 ? '#24507F' : null;
    if (colour) { pen.fillStyle = colour; pen.fillRect(X(x), Y(y), X(x + 1) - X(x), Y(y + 1) - Y(y)); }
  }
  pen.fillStyle = '#E8D59E'; // both coasts
  if (top < 4) pen.fillRect(X(0), 0, X(trip.wide) - X(0), Math.max(0, Y(4)));
  if (Y(trip.length) < h) pen.fillRect(X(0), Y(trip.length), X(trip.wide) - X(0), h);
  const s = Math.max(size * 3, 26 * ratio);
  if (now < struck) { pen.fillStyle = '#FF5A5A99'; pen.fillRect(X(me.x + 0.5) - s / 2, Y(me.y + 0.5) - s / 2, s, s); again(); }
  pen.imageSmoothingEnabled = false;
  pen.drawImage(ship, X(me.x + 0.5) - s / 2, Y(me.y + 0.5) - s * 0.8, s, s);
  pen.strokeStyle = '#FFC857'; // the one square a storm can hit
  pen.lineWidth = 2 * ratio;
  pen.strokeRect(X(me.x), Y(me.y), X(me.x + 1) - X(me.x), Y(me.y + 1) - Y(me.y));
}
let struck = 0; // until when a hit is shown

/** The squares of the voyage, and those that come to life next, to draw them pale. */
function weather() {
  const bits = fromBase64(trip.storms), { wide, length } = trip;
  storms = Uint8Array.from({ length: wide * length }, (_, i) => bits[i >> 3] >> (i & 7) & 1);
  next = new Uint8Array(wide * length);
  for (let y = 1; y < length - 1; y++) for (let x = 0; x < wide; x++) {
    let n = 0;
    for (let dy = -wide; dy <= wide; dy += wide) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && x + dx >= 0 && x + dx < wide) n += storms[y * wide + x + dy + dx];
    next[y * wide + x] = !storms[y * wide + x] && n === 3 ? 1 : 0;
  }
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
  const under = trip.name + ' sails to ' + named(trip.to) + '. The wind blows ' + WINDS[trip.wind] + '.';
  if ($('under').textContent !== under) $('under').textContent = under;
  for (const b of $('stage').querySelectorAll('.pad button')) b.classList.toggle('go', trip.takes[b.value] === 1);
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
    if (now.storms !== was.storms) weather();
    if (now.said.includes('hit')) struck = performance.now() + 400;
    const words = now.said.map((s) => TELLS[s]).filter(Boolean);
    if (words.length) say(words.join(' '));
    status();
    again();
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
  const size = Math.min(map.clientWidth / trip.wide, map.clientHeight / 40);
  const dx = e.offsetX - map.clientWidth / 2 - (trip.x + 0.5 - trip.wide / 2) * size, dy = e.offsetY - map.clientHeight * AHEAD;
  const turn = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI / 4;
  push = Math.hypot(dx, dy) < 12 ? null : [Math.round(Math.cos(turn)), Math.round(Math.sin(turn))];
};
map.addEventListener('pointerdown', (e) => { map.setPointerCapture(e.pointerId); held = true; if (sailing()) toward(e); });
map.addEventListener('pointermove', (e) => { if (held && sailing()) toward(e); });
for (const end of ['pointerup', 'pointercancel']) map.addEventListener(end, () => { held = false; push = null; });

function ended() {
  const t = trip;
  say('');
  $('end-title').textContent = t.arrived ? 'Land ahead!' : t.planks ? 'Your time is over' : 'The ship broke';
  $('end-words').textContent = t.arrived ? t.name + ' reached ' + named(t.to) + ' with ' + plural(t.planks, 'plank', 'planks') + ' whole. The chain sails the voyage again, and then the ship lies there. It costs the network’s fee.'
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
  tell(t.name + ' lies at ' + named(t.to), (result.first ? 'From now on you can walk there. ' : '') + landed(result, fee));
}]; });

// ---------- the page ----------

$('begin').onsubmit = async (e) => {
  e.preventDefault();
  const wrong = $('begin').querySelector('.wrong');
  wrong.hidden = true;
  try {
    trip = await ask('ships/sail', { address: page.me.address, ship: Number($('ship').value), to: Number($('to').value) });
    paused = left = false; from = null; tap = 0;
    weather();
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
let wanted = Number(new URLSearchParams(location.hash.slice(1)).get('to')) || 0;
/** Where the chosen ship can go. */
function ways() {
  const one = seen.ships.find((s) => s.id === Number($('ship').value));
  if (!one) return;
  options($('to'), seen.planets.filter((p) => p.id !== one.planet).map((p) => [p.id, p.name]));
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
  ways();
  const waits = trip?.arrived ? [el('li', { className: 'block nft' }, el('div', {}, el('h3', { textContent: trip.name + ' has arrived' }), el('p', { className: 'quiet', textContent: 'Hand the voyage in before you begin another one, or it is gone.' })), el('div', { className: 'acts' }, button('Look at it', ended)))] : [];
  if ($('waits').children.length !== waits.length) $('waits').replaceChildren(...waits);
  replace2($('ships'), JSON.stringify([seen.ships, seen.planets.length]), () => (seen.ships.length ? seen.ships.map((s) => {
    const picture = el('canvas', { width: 10, height: 10 }), p = picture.getContext('2d');
    picture.setAttribute('aria-hidden', 'true');
    p.fillStyle = '#1B3F6B'; p.fillRect(0, 0, 10, 10); p.drawImage(ship, 1, 1);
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
    trip = got.voyage; weather();
    if (sailing()) { paused = true; say('Your voyage waited for you.'); again(); }
  }
  show();
}

await begin(look);
