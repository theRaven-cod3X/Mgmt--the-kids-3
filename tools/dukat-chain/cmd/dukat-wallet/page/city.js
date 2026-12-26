// The page of a city to try: what is chosen, how time goes by, and the view. The rules are in city-rules.js.
import { BREATH, SPARE_GRAIN, TEMPLE } from './balance.js';
import { SIGNS, WANTED, asked, away as cartBack, councilOf, meets, pause, progress } from './council.js';
import { banquet, bored, plenty, portion, repairs, waits, CARGO, GATES, GOALS, GOODS, GROUNDS, HOMES, KINDS, LANDS, SHIP, SIZE, STAGES, aim, angry, doing, feels as moods, fit, flows, found, fresh, ground, hinder, joined, landIn, landOf, moored, needed, offers, people, pile, reachOf, read as sound, stock, restore, room, send, supply, swapped, swapsOf, toolsOf, tide, tread, wants, wide, what } from './city-rules.js';
import { asksFor, MEAL, STEPS, TOOLED, TOOLS, closed, heardOf, hindered, knows, recipe, spare } from './craft.js';
import { CREW, brimful, rations, spareGrain, ORDERS, PACK, PLACES, SPARE, UNITS, along, bandOf, hold, marching, outfit, ready, shutGoal, units, untrained } from './journey.js';
import { chart } from './journey-map.js';
import { ADVISERS, LAWS, LAW_STAGE, TOLLS, TROUBLES, VOICES, asks, borders, counsel, groups, listened, polisOf, prepared, today, surge } from './polis.js';
import { daylight, nextStep, streets, suggestion, stillFrame } from './city-view.js';
import { soldier, Picture, TILTS, ZOOMS, figure, goodIcon, landscape, person } from './city-draw.js';
import { beside, doorstep, faceOf, free, greeting, mayor, route, step } from './mayor.js';
import { dog as coat, look, wardrobe } from './looks.js';
import { EXAMPLE, FLOWERS, WELCOME, accept, clean, give, giftsOf, hello, host, keepsake, open as openCode, seen, wrap } from './visit.js';
import { peace, prank } from './mischief.js';
import { CAT, DOG, VOICE } from './lines.js';
import { ANIMALS, RACE, daysLeft, everybody, guestsOf, helpOf, ringOf, spot as spotOf, yearOf } from './guests.js';
import { ZODIAC } from './zodiac.js';
import { askSoul, costumed, soul, whenSoul } from './soul.js';
import { said, speaker, story, tale } from './speaker.js';
import { deedOf, undone } from './deeds.js';
import { chainRoom } from './chain-room.js';
import { preview, sample, tilesOf } from './mosaic.js';
import { unload } from './haul.js';
import { atlas } from './world-view.js';
import { recall, uncovered, wake, written } from './world.js';
import { ROLES, deed, quarrel, roleOf, titleOf } from './roles.js';
import { about, aside, heel, nameOf as strayName, ownDog, roam, strays, thief } from './strays.js';
import { WISHES, answers, decide, due, feels, folkOf, here as named, live, livesIn, menu, nameOf, personOf, question, tie, waiting } from './folk.js';

const $ = (id) => document.getElementById(id);
const SAVE = 'dukat-city-to-try', HERE = 'dukat-city-here'; // one city on each land, and the land the player is on
const slot = (land) => (land ? `${SAVE}-${land + 1}` : SAVE);
const PACES = [['Paused', 0, '❚❚'], ['Calm', 15, '▶'], ['Quick', 60, '▶▶'], ['Very quick', 360, '▶▶▶']]; // minutes in a second
const GROUPS = [['Homes', 'home', ['home', 'well', 'orchard', 'shrine']], ['Roads', 'road', ['road']], ['Food', 'farm', ['farm', 'fishery', 'lodge', 'brewery', 'mill', 'bakehouse', 'smokehouse', 'provisions', 'granary']], ['Work', 'camp', ['camp', 'quarry', 'flax', 'bloomery', 'amber', 'sawmill', 'smithy', 'armoury']], ['Walls', 'tower', ['dike', 'spikes', 'wall', 'toll', 'tower']], ['City', 'moot', ['academy', 'quay', 'moot', 'sports', 'drill', 'masks', 'temple']]];
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const long = (m) => (m < 60 ? `${m} min` : m < 1440 ? `${+(m / 60).toFixed(1)} h` : plural(+(m / 1440).toFixed(1), 'day'));
const goodsOf = (cost) => Object.entries(cost).map(([g, n]) => `${n} ${g}`).join(', ');
const few1 = (n) => String(+n.toFixed(n < 10 ? 1 : 0));
const few = (n) => ({ 0.25: '¼', 0.5: '½' }[n] || String(n));
const read = (land) => { try { return localStorage.getItem(slot(land)); } catch { return null; } };
/** The city on a land, or null if there is none or it can't be read. */
const cityOn = (land) => { const c = sound(read(land)); return c && landIn(c) === land ? c : null; };
const store = (c) => { if (c.chain) return chain.store(); try { localStorage.setItem(slot(landIn(c)), JSON.stringify(c)); return true; } catch { return false; } };
const ATLAS = 'dukat-atlas'; let drawnMap = 0; // what the player has seen of the world, the same for all four cities
try { recall(localStorage.getItem(ATLAS) || ''); } catch { /* then fog lies everywhere */ }
const keep = () => { if (uncovered() !== drawnMap) try { recall(localStorage.getItem(ATLAS) || ''); localStorage.setItem(ATLAS, written()); drawnMap = uncovered(); } catch { /* until the page is closed */ } return store(guest ? guest.own : city); };

const known = (c) => { folkOf(c, Math.floor(Math.random() * 2 ** 31)); polisOf(c); return c; };
const first = LANDS.every((_, n) => !read(n)); // nobody has played here yet
let city = null;
try { city = cityOn(Number(localStorage.getItem(HERE))); } catch { /* then the first one */ }
city = known(tread(city || restore(read(0) || '')));
let founded = LANDS.filter((_, n) => n === landIn(city) || cityOn(n)).length;
let guest = null; // while the player visits a friend: { own: the own city, host, gift, code } and where the view was
let tool = null; // the building in hand
let spot = null; // the plot that is chosen
let group = -1; // which buildings are shown
let pace = 1, resume = 1, guided = false;
let lane = null; // the plots of a road that Pip proposes
let over = null; // the plot under the mouse
const me = { on: false, x: null, y: null, way: [1, 0], path: [], keys: new Set() }; // the player's own figure, when it walks
const chain = chainRoom({ city: () => city, whose: () => (guest ? guest.own : city), busy: () => Boolean(guest), show: () => show(), tell: (...a) => tell(...a), box: (id) => box(id), shut: () => shut(),
  held() { const no = chain.held(); if (no) tell(no); return no; }, leave() { if (me.on) rest(); keep(); chain.leave(); shut(); me.x = null; },
  enter(next) { if (guest) { guest.own = next; return; } change(next); founded = LANDS.filter((_, n) => cityOn(n)).length; show(); } }); // the cities on lands of the chain
let pets = strays(city); // the stray dog and the stray cat. Nobody's, and never saved
const dog = ownDog(coat); // the player's own dog, which is there whenever the figure walks
const animals = () => (me.on && dog.x !== null ? [...pets, dog] : pets);
const still = matchMedia('(prefers-reduced-motion: reduce)');
const picture = new Picture($('stage'));
const { view } = picture;
if (city.moved) { delete city.moved; setTimeout(() => tell('This is a new land with bigger houses. Your goods came along to a new camp.', true), 400); }
if (innerWidth < 370 || innerHeight < 480) view.zoom = 1;

const WISH = 'dukat-city-wishes';
const wishes = { night: true, motion: true, signs: true, guide: true, voices: true };
try {
  const saved = JSON.parse(localStorage.getItem(WISH) || '{}');
  for (const k of Object.keys(wishes)) if (typeof saved[k] === 'boolean') wishes[k] = saved[k];
} catch { /* then as they are */ }
let quiet = 0;
const tell = (text, grand, high) => { const t = $('told'); t.textContent = text; t.classList.toggle('grand', Boolean(grand)); t.classList.toggle('high', Boolean(high)); t.classList.add('on'); clearTimeout(quiet); quiet = setTimeout(() => t.classList.remove('on'), Math.max(grand ? 4200 : 2600, text.length * 70)); };
const el = (tag, name, ...inside) => { const e = document.createElement(tag); if (name) e.className = name; e.append(...inside); return e; };
const icon = (good, size = 52) => { const c = el('canvas'); c.width = c.height = size; c.setAttribute('aria-hidden', 'true'); goodIcon(c, good); return c; };
const face = (kind, size = 168) => { const c = el('canvas', 'face'); c.width = c.height = size; c.setAttribute('aria-hidden', 'true'); new Picture(c).portrait(kind); return c; };
const words = (el, text) => { if (el.textContent !== text) el.textContent = text; };

// ---------- what the page says ----------

const good = {}, totals = {};
for (const g of [...GOODS, 'people']) {
  const li = el('li', '', icon(g), el('span', '', cap(g)), el('b'), el('small'));
  $('goods').append(li); good[g] = li;
  if (['grain', 'timber', 'stone', 'people'].includes(g)) {
    const total = el('b');
    $('stores').append(el('span', 'total', icon(g), el('span', 'label', cap(g)), total));
    totals[g] = total;
  }
}
$('stores').append(el('span', 'expand', '›'));

const shelf = {};
for (const [kind, k] of Object.entries(KINDS)) {
  const cost = el('span', 'cost'), prices = {}, t = el('small'), b = el('button', '', face(kind), k.name, cost, t);
  for (const [g, n] of Object.entries(k.cost)) { prices[g] = el('span', '', icon(g, 40), el('span', 'unseen', `${g} `), few(n)); cost.append(prices[g]); }
  b.type = 'button'; b.addEventListener('click', () => take(kind));
  shelf[kind] = { b, t, prices };
}
GROUPS.forEach(([name, kind, kinds], i) => {
  const b = el('button', '', face(kind, 88), name); b.type = 'button';
  b.addEventListener('click', () => { if (kinds.length === 1) take(kinds[0]); else open(i === group ? -1 : i); });
  $('dock').append(b);
});
/** A row of choices of which one is taken, such as the laws or the tolls. */
const choices = (id, all, does) => all.map((a, i) => { const b = el('button', '', a.name); b.type = 'button'; b.addEventListener('click', () => { does(i); keep(); show(); }); $(id).append(b); return b; });
const lawKeys = Object.keys(LAWS), lawButtons = choices('laws', Object.values(LAWS), (i) => { const no = chain.act('law', [lawKeys[i]]); tell(no || `Now the ${LAWS[lawKeys[i]].name.toLowerCase()} counts.`, !no); });
const tollButtons = choices('tolls', TOLLS, (i) => tell(chain.act('toll', [i]) || TOLLS[i].about));
/** Opens a group of buildings, or closes them with -1. */
function open(i) {
  guided = false; lane = null; over = null; group = i;
  if (i >= 0) { tool = null; spot = null; $('tray').replaceChildren(...GROUPS[i][2].map((k) => shelf[k].b)); $('tray').scrollTop = 0; }
  show();
}
/** Takes a building in hand, or puts it down. */
function take(kind) {
  const shut = kind && closed(city, kind);
  if (shut) { tell(shut.why); return; }
  guided = false; lane = null; over = null; tool = tool === kind ? null : kind; group = -1; spot = null;
  show();
  if (tool) $('stage').focus({ preventScroll: true });
}

/** The name of whatever stands somewhere. */
const title = (i) => (i.kind === 'home' ? (i.left ? 'Home' : HOMES[doing(city, i).word].name) : i.kind === 'market' ? 'Market square' : KINDS[i.kind].name);
const keepsaid = (g) => (g.line === undefined ? `${FLOWERS[g.flower][0]}. A guest has left it here.` : `“${g.line}”`);
/** What moves the people of a home, the strongest first. */
function moodOf(i) {
  const all = moods(city, i).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])), good = all.filter(([, n]) => n > 0).map(([t]) => t), bad = all.filter(([, n]) => n < 0).map(([t]) => t);
  return [good.length && `They like: ${good.slice(0, 5).join(', ')}.`, bad.length && `It troubles them: ${bad.join(', ')}.`].filter(Boolean).join(' ');
}
function state(i) {
  const k = KINDS[i.kind];
  if (i.kind === 'market') return 'The market square. All roads begin here, and its store holds the goods of the city.';
  if (waits(i)) return `${k.name}. ${TEMPLE[i.paid - 1].name} is finished. Next comes: ${TEMPLE[i.paid].name.toLowerCase()}, for ${goodsOf(TEMPLE[i.paid].cost)}.`;
  if (portion(i) !== null) return `${k.name}. Part ${portion(i) + 1} of ${TEMPLE.length}: ${TEMPLE[portion(i)].name.toLowerCase()}. ${long(Math.ceil(i.left - k.time * (1 - i.paid / TEMPLE.length)))} of work left.`;
  if (i.left) return `${k.name}, ${long(Math.ceil(i.left))} of work left.`;
  if (i.kind === 'home') {
    const d = doing(city, i), by = supply(city, i), name = HOMES[d.word].name;
    if (!i.people) return `${name}. It stands empty. ${by ? 'Somebody will come when there is grain.' : 'It needs a road at most three plots away.'}`;
    const out = [`${name} with ${plural(i.people, 'person', 'people')}, content ${Math.round(i.mood)} of 100${Math.abs(aim(city, i) - i.mood) > 3 ? (aim(city, i) > i.mood ? ' and rising' : ' and falling') : ''}.`];
    if (angry(i)) out.push('The people are angry and do not work.');
    if (!city.party && d.word === 'lone') out.push(d.homes ? 'It has one neighbour. A well or a home beside it helps.' : 'It has no neighbour.');
    if (!city.party && d.word === 'crowded') out.push(`${d.homes} homes touch it. Three are the most it likes.`);
    if (by === 'foot') out.push('They fetch grain on foot. A road would bring everything else.');
    out.push(moodOf(i));
    const c = livesIn(city, i); if (c) out.push(`${nameOf(c)}, ${personOf(c).trade}, lives here.`);
    return out.join(' ');
  }
  if (i.hurt) return `${k.name}. It rests for ${long(i.hurt)}.`;
  if (i.kind === 'tower') return `${k.name}. The gate is ${i.shut ? 'closed. Neither carts nor travellers get through' : 'open'}.`;
  const now = recipe(city, i);
  if (now) {
    const [[good]] = Object.entries(now.gives), out = [`${k.name}. ${i.kind === 'orchard' ? 'Two more people like to live in a thriving home that touches it, and it gives fruit.' : i.bakes ? 'Three flour and two fruit make three cakes.' : k.about}`];
    if (i.rest) out.push('It rests.'); else if (plenty(city, i)) out.push(`There is enough ${good} in store, so it waits.`);
    if (city.polis.shabby && !i.rest) out.push('It looks worn and does a tenth less. Repairs are missing.');
    if (pile(i) >= 1) out.push(`${Math.floor(pile(i))} ${good} wait for a carrier.`);
    for (const g of Object.keys(now.takes || {})) if (stock(i, g) < 0.5) out.push(i.kind === 'smokehouse' && g !== 'timber' ? 'It waits for meat or fish.' : `It waits for ${g}.${city.goods[g] >= 1 && spare(city, g, i.kind) < 1 ? ` The last ${Math.floor(city.goods[g])} stay for homes and builders.` : ''}`);
    if (TOOLED.includes(i.kind) && city.goods.tools > 0) out.push('Good tools make it a quarter faster.');
    if (i.leg && !i.rest) out.push(i.cart ? `An ox cart brings it to the store in ${long(i.leg)}.` : `A worker carries it on foot, ${long(i.leg)} each way. A road all the way would let a cart do it.`);
    if (i.beast) out.push(`${/^[aeiou]/.test(k.beast) ? 'An' : 'A'} ${k.beast} helps here.`);
    return out.join(' ');
  }
  if (k.uses) {
    const road = joined(city).has(i.id), { study } = city;
    if (!road) return `${k.name}. No road joins it to the market square, so nobody comes.`;
    if (i.rest) return `${k.name}. It rests and uses nothing.`;
    if (i.kind === 'academy') return study ? `${k.name}. They learn “${STEPS[study.id].name}”, ${long(Math.ceil(study.left / 5) * 5)} left. ${i.open ? `That takes ${city.goods.bread >= 1 ? `${k.uses.bread} bread` : `${MEAL.grain} grain`} a day.` : 'They wait for bread or grain.'}` : `${k.name}. ${Object.keys(STEPS).every((s) => knows(city, s)) ? 'They know everything that can be learned today.' : 'Nobody learns anything now. Press “Research” to choose.'}`;
    if (i.kind === 'drill') { const { drill, trip } = city; return drill ? `${k.name}. ${UNITS[drill.kind].name} train here, ${long(Math.ceil(drill.left / 5) * 5)} left. ${i.open ? 'That takes 10 bread and 5 smoked food a day.' : 'They wait for bread and smoked food.'}` : `${k.name}. Nobody trains now, and it uses nothing.${trip ? ' Your company is on the way.' : ''}`; }
    return `${k.name}. ${i.open ? 'Wrestling and races are on. Homes nearby are more content, and builders work a tenth faster.' : 'It is closed and waits for goods.'} It uses ${Object.entries(k.uses).map(([g, n]) => `${n} ${g}`).join(' and ')} a day.`;
  }
  if (i.kind === 'quay') return joined(city).has(i.id) ? 'Landing place. Travellers are here and swap goods for goods.' : 'Landing place. No road joins it to the market square, so nobody lands here yet.';
  return `${k.name}. ${k.about}`;
}
/** What a building does for the ground around it, and for the city's area in the world. */
function reaches(kind, x, y) {
  const near = reachOf(city, kind, x, y), out = near ? [`It reaches the golden ground${kind === 'road' ? '' : `, with ${plural(near.homes, 'home')} on it`}.`] : [];
  if (['tower', 'toll', 'moot', 'shrine', 'academy', 'temple'].includes(kind)) out.push('It pushes your border in the world.');
  return out.join(' ');
}
let shown = '', dealt = '';
/** The card of the plot that is chosen, or of the building in hand. */
function here() {
  const item = spot && what(city, spot.x, spot.y), g = spot && ground(spot.x, spot.y);
  $('stage').setAttribute('aria-label', spot ? `City, row ${spot.y + 1}, column ${spot.x + 1}, ${GROUNDS[g.ground]}` : 'The city, seen at a slant');
  $('card').hidden = me.on || group >= 0 || (!spot && !tool);
  if ($('card').hidden) return;
  const k = tool && !item ? tool : item?.kind;
  const site = tool && spot && !item ? fit(city, tool, spot.x, spot.y) : null;
  const no = site && hinder(city, tool, ...site);
  const cost = tool && Object.entries(KINDS[tool].cost).map(([g, n]) => `${lane ? Math.ceil(n * lane.length) : few(n)} ${g}`).join(', ');
  const left = !tool && !item && seen(city).find((g) => g.x === spot.x && g.y === spot.y);
  const name = left ? 'From a guest' : item ? title(item) : tool ? KINDS[tool].name : GROUNDS[g.ground];
  words($('card-name'), name);
  words($('here'), chain.news() + (lane ? `${plural(lane.length, 'plot')} of road to the market square · ${cost}. An ox cart on it carries twice as much and goes three times as fast.` : item ? `${state(item).replace(`${name}. `, '')} ${reaches(item.kind, item.x, item.y)}`.trim() : left ? keepsaid(left) : !tool ? 'Nothing stands here yet.' : no || (spot ? `${GROUNDS[g.ground]} · ${cost}. ${reaches(tool, ...site)}`.trim() : `${KINDS[tool].about} ${KINDS[tool].line ? 'Draw it over the land.' : GATES.includes(tool) ? 'Choose a finished road.' : 'Now choose a place.'}`)));
  const preview = item || (site && !no ? { kind: tool, x: site[0], y: site[1], left: 0 } : null);
  const look = [k, preview?.id, preview?.x, preview?.y, city.best, city.folk.seed, daylight(city.minutes).season.name, !!city.party, item?.left > 0, item?.shut, item?.kind === 'home' && doing(city, item).word].join();
  $('face').hidden = !k;
  if (k && look !== shown) { shown = look; new Picture($('face')).portrait(k, city, preview || undefined); }
  $('do').hidden = !tool || !spot || Boolean(item) || Boolean(no);
  words($('do'), `${lane ? 'Build this road' : 'Build here'}${chain.price()}`); $('go-on').hidden = !waits(item); if (waits(item)) words($('go-on'), `Begin the ${TEMPLE[item.paid].name.replace(/^The /, '').toLowerCase()}${chain.price()}`);
  $('more').hidden = Boolean(tool) || Boolean(item) || ['sea', 'forest'].includes(g?.ground);
  $('rest').hidden = !item || !(recipe(city, item) || KINDS[item.kind]?.uses) || item.left > 0;
  $('research').hidden = item?.kind !== 'academy' || item.left > 0; $('set-out').hidden = item?.kind !== 'drill' || item.left > 0;
  $('bake').hidden = item?.kind !== 'bakehouse' || item.left > 0 || !knows(city, 'graft'); words($('bake'), item?.bakes ? 'Bake bread' : 'Bake cakes'); words($('rest'), item?.rest ? 'Work again' : 'Let it rest');
  $('gate').hidden = item?.kind !== 'tower' || item.left > 0; words($('gate'), item?.shut ? 'Open the gate' : 'Close the gate');
  $('trade').hidden = item?.kind !== 'quay' || item.left > 0 || !joined(city).has(item.id);
  const who = livesIn(city, item); $('visit').hidden = !who; if (who) words($('visit'), `Visit ${nameOf(who)}`);
  $('away').hidden = !item || item.kind === 'market' || Boolean(chain.held()); words($('away'), `Take away${chain.price()}`);
  $('tiles').hidden = item?.kind !== 'market'; words($('tiles'), city.mosaic ? 'Change the mosaic' : 'Lay a mosaic');
}
function bar(name, right, part, small, won) {
  const fill = el('progress'), li = el('li', won ? 'won' : '', el('b', '', name), el('span', '', right), fill);
  fill.value = Math.max(0, Math.min(1, part));
  fill.setAttribute('aria-label', name);
  if (small) li.append(el('small', '', small));
  return li;
}
function show() {
  snapshot = '';
  if (guest) { hush(); showGuest(); return; }
  if (!me.on && (spot || tool || group >= 0)) hush(); // the card of a place needs the room
  const flow = flows(city), use = wants(city), most = room(city), folk = people(city);
  for (const g of GOODS) flow[g] -= use[g];
  const heard = heardOf(city);
  for (const g of GOODS) {
    const [, , b, s] = good[g].childNodes, n = Math.floor(city.goods[g]);
    words(b, String(n)); words(s, n >= most ? 'full' : Math.abs(flow[g]) < 0.05 ? '' : `${flow[g] > 0 ? '+' : '−'}${Math.abs(flow[g]).toFixed(1)}/h`);
    good[g].classList.toggle('down', flow[g] < -0.05);
    good[g].hidden = !n && !flow[g] && GOODS.indexOf(g) > 2 && !(heard.includes(g) && GOODS.indexOf(g) > 7);
  }
  words(good.people.childNodes[2], String(folk)); words(good.people.childNodes[3], `work for ${needed(city)}`);
  words($('capacity'), `Room for ${most} of each good. Changes per hour are estimates.`);
  { const n = spareGrain(city), full = brimful(city); $('spare').hidden = !full; if (full) { words($('spare-word'), knows(city, 'watch') ? `The grain store is full. ${n} grain are spare: a company can eat them on the way, ${SPARE_GRAIN.each} for one travel food.` : 'The grain store is full. Once your academy has learned “The watch”, a company can take spare grain along.'); words($('spare-go'), knows(city, 'watch') ? 'To the expeditions' : 'To the academy'); } }
  { const { made, worn, rest } = toolsOf(city), some = city.goods.tools > 0 || made > 0; $('wearing').hidden = !some; if (some) words($('wearing'), rest ? `Tools: enough in store, so the smithies rest. About ${few1(worn)} are worn a day.` : `Tools: about ${few1(made)} made and ${few1(worn)} worn a day. ${made < worn ? 'More are worn than made, so another smithy, iron or boards would help.' : 'The rest stays in store.'}`); }
  const mend = Object.entries(repairs(city)).filter(([, n]) => n > 0); $('mending').hidden = !mend.length; if (mend.length) words($('mending'), `Repairs take ${mend.map(([g, n]) => `${Math.round(n)} ${g}`).join(' and ')} each morning. ${city.polis.shabby ? 'Today something was missing, so everything looks worn and works do a tenth less.' : 'Nothing breaks if they are missing, but works then do a tenth less.'}`);
  for (const [g, total] of Object.entries(totals)) words(total, g === 'people' ? String(folk) : String(Math.floor(city.goods[g])));
  $('stores').setAttribute('aria-label', `Stores. ${Object.entries(totals).map(([g, total]) => total.textContent + ' ' + g).join(', ')}`);
  const { day, hour, season } = daylight(city.minutes), next = STAGES[city.best + 1], events = streets(city);
  const date = `Day ${day} · ${String(Math.floor(hour)).padStart(2, '0')}:${String(city.minutes % 60).padStart(2, '0')}`;
  words($('stage-name'), `${city.chain ? chain.name().split(',')[0] : founded > 1 ? LANDS[landIn(city)].name : STAGES[city.best].name} · ${season.name}`);
  words($('date'), date);
  $('hall').setAttribute('aria-label', `Council. ${$('stage-name').textContent}. ${date}. ${events}`);
  for (const id of ['street', 'hall-street']) { $(id).hidden = !events; words($(id), events); }
  const learned = city.known?.length || 0; $('grown').value = next ? Math.min(1, folk / next.from, next.crafts ? (learned + 0.5) / next.crafts : 1) : 1;
  words($('done'), `${city.done.length}/${GOALS.length}`);
  $('goals').setAttribute('aria-label', `Goals. ${city.done.length} of ${GOALS.length} reached.`);
  words($('pace-sign'), PACES[pace][2]); words($('pace-word'), PACES[pace][0]); $('pace').setAttribute('aria-label', `Time: ${PACES[pace][0].toLowerCase()}. Press to change.`);
  $('guide').hidden = !wishes.guide; $('show-tip').hidden = wishes.guide;
  if (wishes.guide) {
    const step = nextStep(city);
    words($('next'), step.text);
    words($('hint'), step.kind ? `Find a place · ${KINDS[step.kind].name}` : step.walk ? 'Walk' : step.guest ? 'Visit' : step.item ? (step.item.kind === 'home' ? 'Visit home' : `Go there · ${title(step.item)}`) : $(step.dialog).querySelector('h2').textContent);
  }
  $('tray').hidden = group < 0;
  [...$('dock').children].forEach((b, i) => { const [, , kinds] = GROUPS[i]; if (kinds.length > 1) b.setAttribute('aria-expanded', String(i === group)); b.setAttribute('aria-pressed', String(kinds.includes(tool))); });
  for (const [kind, { b, t, prices }] of Object.entries(shelf)) {
    const shut = closed(city, kind);
    b.classList.toggle('shut', Boolean(shut));
    words(t, shut ? shut.short : long(KINDS[kind].time));
    for (const [g, n] of Object.entries(KINDS[kind].cost)) prices[g].classList.toggle('short', city.goods[g] < n);
  }
  $('needle').dataset.turn = String(view.turn);
  here(); chain.paint();
  verdict(); call();
  if (me.on) stand();
  if ($('folk-box').open) meetings();
  if ($('list-box').open) list();
  if ($('fuss-box').open) mischief();
  if ($('guests-box').open) twelve();
  if ($('role-box').open) roles();
  if ($('hall-box').open) {
    const all = city.items.filter((i) => i.kind === 'home' && !i.left);
    words($('almanac'), `${season.name} · ${date} · ${PACES[pace][0]}`);
    words($('grown-word'), `${plural(folk, 'person', 'people')} in ${plural(all.length, 'home')}. ${next ? `With ${asksFor(city.best + 1)} your ${STAGES[city.best].name.toLowerCase()} becomes a ${next.name.toLowerCase()}.${next.crafts ? ' The academy learns crafts.' : ''}` : 'All buildings are open.'}${bored(city) ? ' Many hands are idle, and that weighs on everybody. More works help.' : ''}`);
    $('next-size').hidden = !next; if (next) $('next-size').replaceChildren(...[['People', folk, next.from], ...(next.crafts ? [['Crafts', learned, next.crafts]] : [])].map(([name, far, need]) => bar(name, `${Math.min(far, need)}/${need}`, far / need, '', far >= need)));
    $('kinds').replaceChildren(...Object.entries(HOMES).map(([w, k]) => { const n = all.filter((i) => doing(city, i).word === w).length; return bar(k.name, String(n), n / Math.max(1, all.length)); }));
    council();
    words($('beer'), `In store: ${(knows(city, 'graft') ? Object.keys(banquet(city, true)) : ['beer']).map((g) => `${Math.floor(city.goods[g])} ${g}`).join(', ')}.`);
    $('feast').disabled = !!city.party || city.goods.beer < banquet(city).beer;
    words($('feast'), city.party ? 'The feast is on' : `Hold a feast, ${banquet(city).beer} beer`);
    $('banquet').hidden = !knows(city, 'graft'); $('banquet').disabled = !!city.party || Object.entries(banquet(city, true)).some(([g, n]) => city.goods[g] < n); words($('banquet'), `Great feast for three days: ${goodsOf(banquet(city, true))}`);
  }
  if ($('swap-box').open) {
    const gone = swapped(city), list = offers(city), key = JSON.stringify([list, gone, list.map((o) => city.goods[o.give] >= o.n)]);
    words($('swap-word'), gone.length < swapsOf(city) ? `${plural(swapsOf(city) - gone.length, 'swap')} left today. New merchants come at midnight.` : 'No swaps left today. New merchants come at midnight.');
    if (key !== dealt) {
      dealt = key;
      $('swaps').replaceChildren(...list.map((o, k) => {
        const b = el('button', 'go', gone.includes(k) ? 'Done' : 'Swap'); b.type = 'button'; b.disabled = gone.includes(k) || gone.length >= swapsOf(city) || city.goods[o.give] < o.n;
        b.setAttribute('aria-label', `Swap ${o.n} ${o.give} for ${o.m} ${o.get}`);
        b.addEventListener('click', () => { const no = chain.act('swap', [k]); tell(no || `${o.m} ${o.get} for ${o.n} ${o.give}. A fair swap.`); keep(); show(); });
        return el('li', '', el('span', 'deal', icon(o.give), `${o.n} ${o.give}`, el('b', '', 'for'), icon(o.get), `${o.m} ${o.get}`), b);
      }));
    }
  }
  if ($('study-box').open) school();
  if ($('trip-box').open) away();
  { const { trip } = city; $('afar').hidden = Boolean(guest) || !trip; if (trip) words($('afar'), `Your company is ${trip.back ? 'on its way home' : `on its way to ${low(PLACES[trip.goal].name)}`}`); }
  if ($('visit-box').open) gifts();
  if ($('mosaic-box').open) mosaicNow();
  if ($('city-box').open) cities();
  if ($('goal-box').open) $('goal-list').replaceChildren(...[...GOALS].sort((a, b) => city.done.includes(a.id) - city.done.includes(b.id)).map((g) => { const won = city.done.includes(g.id), far = won ? g.need : Math.min(g.need, g.far(city)); return bar(g.name, `${far}/${g.need}`, far / g.need, `${g.text} Gift: ${Object.entries(g.gift).map(([k, n]) => `${n} ${k}`).join(', ')}.`, won); }));
}
/** What the academy knows, what it can learn, and the three tools. */
let taught = '';
function school() {
  const { study } = city, all = Object.entries(STEPS), known = all.filter(([id]) => knows(city, id)).length;
  words($('study-word'), study ? `They are learning “${STEPS[study.id].name}”.` : known === all.length ? 'Your city knows everything that can be learned today.' : city.items.some((i) => i.kind === 'academy' && !i.left) ? 'Choose what your academy learns next.' : city.best ? 'Build an academy first. You find it under “City”.' : 'A village can build an academy.');
  words($('study-known'), `${known}/${all.length} learned`);
  const key = JSON.stringify([city.known, study?.id, all.map(([id, s]) => [hindered(city, id), Object.entries(s.cost).map(([g, n]) => city.goods[g] >= n)])]);
  if (key !== taught) {
    taught = key;
    const at = document.activeElement?.closest('#steps li')?.dataset.step;
    $('steps').replaceChildren(...all.map(([id, s]) => {
      const has = knows(city, id), now = study?.id === id, no = hindered(city, id), opens = Object.values(KINDS).filter((k) => k.step === id).map((k) => k.name.toLowerCase());
      const li = el('li', has ? 'won' : now ? 'now' : '', el('h3', '', s.name), el('span', 'mark', has ? 'Learned' : now ? 'Learning' : long(s.time)), el('p', '', s.about + (opens.length ? ` Opens: ${opens.join(', ')}.` : '')));
      li.dataset.step = id;
      if (now) { const p = el('progress'); p.max = s.time; p.setAttribute('aria-label', `${s.name}, how far they are`); li.append(p, el('p', 'quiet small left')); }
      if (!has && !now) {
        const cost = el('p', 'cost'), b = el('button', 'go', 'Learn this'); b.type = 'button'; b.disabled = Boolean(no); b.setAttribute('aria-label', `Learn ${s.name}`);
        for (const [g, n] of Object.entries(s.cost)) cost.append(el('span', city.goods[g] < n ? 'short' : '', icon(g, 40), `${n} ${g}`));
        b.addEventListener('click', () => { const why = chain.act('learn', [id]); tell(why || `Your academy learns “${s.name}” now.`); keep(); show(); });
        li.append(cost); if (no) li.append(el('p', 'quiet small', no)); li.append(b);
      }
      return li;
    }));
    if (at) { const li = $('steps').querySelector(`[data-step="${at}"]`), h = li.querySelector('button:not(:disabled)') || li.querySelector('h3'); h.tabIndex = h.tagName === 'H3' ? -1 : 0; h.focus({ preventScroll: true }); }
  }
  if (study) { const li = $('steps').querySelector('.now'); li.querySelector('progress').value = STEPS[study.id].time - study.left; const open = city.items.some((i) => i.kind === 'academy' && i.open); words(li.querySelector('.left'), `${long(Math.ceil(study.left / 5) * 5)} left.${open || !pace ? '' : ' They wait for a road, bread or grain.'}`); }
  words($('tool-word'), knows(city, 'smith') ? `${Math.floor(city.goods.tools)} tools in store. The smithy makes them from iron and boards, and work wears them. Without tools every work goes on as before.` : 'After “Smithing” a smithy makes them from iron and boards. Without tools every work goes on as before.');
}
$('tools').replaceChildren(...Object.values(TOOLS).map((t) => el('li', '', el('b', '', `${t.name}: `), `${t.about} go a quarter faster.`)));
/** Expeditions: who is trained, where they can go, and what the company has written home. */
const plan = { goal: 'forest', units: {}, spare: 1, order: 'safe' }, faces = new Map();
const small = (kind) => { if (!faces.has(kind)) faces.set(kind, face(kind, 150)); return faces.get(kind); };
const low = (s) => s[0].toLowerCase() + s.slice(1), several = (goods) => Object.entries(goods).map(([g, n]) => `${n} ${g}`).join(', ');
const pick = (into, list, key, after) => $(into).replaceChildren(...Object.entries(list).map(([id, o]) => { const b = el('button', '', el('b', '', o.name), el('span', '', o.about)); b.type = 'button'; b.dataset.pick = id; b.addEventListener('click', () => { plan[key] = id; away(); }); if (after) b.append(el('span', 'more')); return b; }));
/** A row with less and more. `most` says how many are there. */
function counter(into, name, get, set, most) {
  const less = el('button', '', '−'), more = el('button', '', '+'), out = el('output', ''), row = el('div', '', el('span', '', name), less, out, more);
  for (const [b, d, word] of [[less, -1, 'less'], [more, 1, 'more']]) { b.type = 'button'; b.setAttribute('aria-label', `${name}, one ${word}`); b.addEventListener('click', () => { const n = Math.max(0, Math.min(most(), get() + d)); set(n); away(); }); }
  $(into).append(row); return () => { if (get() > most()) set(most()); words(out, String(get())); less.disabled = get() <= 0; more.disabled = get() >= most(); };
}
pick('goals-far', PLACES, 'goal', true); pick('orders', ORDERS, 'order');
const counters = [...Object.entries(UNITS).map(([id, u]) => counter('who', u.name, () => plan.units[id] || 0, (n) => { plan.units[id] = n; }, () => ready(city).filter((r) => r.kind === id).length)), counter('spare', 'Spare days', () => plan.spare, (n) => { plan.spare = n; }, () => SPARE)];
const troop = Object.entries(UNITS).map(([id, u]) => {
  const has = el('b', ''), b = el('button', '', 'Train'), why = el('p', 'quiet small'), pic = el('canvas', ''); b.type = 'button'; b.setAttribute('aria-label', `Train ${u.one}`); pic.width = pic.height = 104; pic.setAttribute('aria-hidden', 'true');
  soldier(pic, id);
  b.addEventListener('click', () => { const no = chain.act('train', [id]); tell(no || `${u.name} are training now.`); keep(); show(); });
  $('crew').append(el('li', '', pic, has, el('p', '', u.about), el('p', 'quiet small', `${CREW} people. ${u.arms} arms, ${long(u.time)} of training. Finds the way ${u.way}, holds ${u.hold}.`), b, why));
  return () => { const mine = bandOf(city).filter((r) => r.kind === id), rest = mine.filter((r) => r.rest).length, no = untrained(city, id); words(has, `${u.name}: ${mine.length - rest} ready${rest ? `, ${rest} ${rest === 1 ? 'rests' : 'rest'}` : ''}`); b.disabled = Boolean(no); words(why, no || ''); why.hidden = !no; };
});
let charted = '', told2 = '';
function away() {
  const { trip, tale, drill } = city, t = trip || tale, open = knows(city, 'watch');
  words($('trip-word'), trip ? `Your company is ${trip.back ? 'on its way home from' : 'on its way to'} ${low(PLACES[trip.goal].name)}, with ${plural(+trip.food.toFixed(1), 'piece', 'pieces')} of travel food. Its order: ${low(ORDERS[trip.order].name)}.` : open ? 'A company at home works like everybody else. Send one out when you like.' : 'An expedition needs armed units and food for the way. Your academy has to learn “The watch” first.');
  const key = [plan.goal, trip?.goal, Math.round(along(city) * 200)].join(); if (key !== charted) { charted = key; chart($('chart'), city, plan.goal, small); }
  $('chart').setAttribute('aria-label', trip ? `Map: the company is ${Math.round(along(city) * 100)} percent of the way from your city to ${low(PLACES[trip.goal].name)}` : `Map: your city, and the way to ${low(PLACES[plan.goal].name)}`);
  $('trip-tale').hidden = !t;
  if (t) {
    words($('tale-name'), trip ? 'What they wrote home' : `Home from ${low(PLACES[t.goal].name)}`);
    words($('tale-sum'), trip ? '' : `${Object.keys(t.load).length ? `They brought ${several(t.load)}.` : 'They brought nothing but stories.'}${t.hurt ? ` ${plural(t.hurt, 'unit')} ${t.hurt === 1 ? 'was' : 'were'} hurt and had to rest.` : ''}${t.gone ? ` ${plural(t.gone, 'unit')} stayed in a village.` : ''}`);
    const now = JSON.stringify(t.story); if (now !== told2) { told2 = now; $('tale').replaceChildren(...t.story.map((l) => el('li', '', el('b', '', `Day ${l.day}: `), l.text))); }
  }
  words($('unit-word'), drill ? `${UNITS[drill.kind].name} are training, ${long(Math.ceil(drill.left / 5) * 5)} left.` : `You have ${plural(bandOf(city).length + (trip?.units.length || 0), 'unit')} of ${units(city)} that ${people(city)} people can send.`);
  $('unit-bar').hidden = !drill; if (drill) { $('unit-bar').max = UNITS[drill.kind].time; $('unit-bar').value = UNITS[drill.kind].time - drill.left; }
  troop.forEach((f) => f());
  $('trip-plan').hidden = Boolean(trip) || !open; $('trip-units').hidden = !open; if (trip || !open) return;
  for (const b of $('goals-far').children) { const g = PLACES[b.dataset.pick], no = shutGoal(city, b.dataset.pick); b.setAttribute('aria-pressed', String(plan.goal === b.dataset.pick)); words(b.lastChild, no || `${plural(g.days, 'day')} each way. Holds ${several(g.holds)}.${g.asks ? ` Takes ${several(g.asks)} as a gift.` : ''}`); }
  for (const b of $('orders').children) b.setAttribute('aria-pressed', String(plan.order === b.dataset.pick));
  counters.forEach((f) => f());
  const o = outfit(city, plan), g = PLACES[plan.goal], no = hold(city, plan), mark = (have, need) => (have >= need ? 'enough' : 'too little, so trouble can stop them');
  const fare = (food) => { const { packed, grain, lacks } = rations(city, plan.goal, food); return `Food: ${food}. ${[grain && `${grain} spare grain`, packed && `${packed} travel food`].filter(Boolean).join(' and ') || 'Nothing'} ${lacks ? `can go along, ${lacks} travel food ${lacks === 1 ? 'is' : 'are'} missing` : 'go along'}.`; };
  const lines = o.who.length ? [`${plural(o.who.length * CREW, 'person', 'people')}, ${plural(o.days, 'day')} there and back.`, fare(o.food), `Finding the way: ${o.way} of ${g.way}, ${mark(o.way, g.way)}.`, `Holding against wolves and raiders: ${o.hold} of ${g.hold}, ${mark(o.hold, g.hold)}.`, `They can carry ${o.carry} pieces home, ${PACK} for each unit.`] : ['Choose at least one unit.'];
  if ($('sum').textContent !== lines.join('')) $('sum').replaceChildren(...lines.map((l) => el('p', '', l)));
  words($('why-not'), o.who.length && no ? no : ''); $('depart').disabled = Boolean(no);
}
$('spare-go').addEventListener('click', () => box(knows(city, 'watch') ? 'trip-box' : 'study-box'));
$('depart').addEventListener('click', () => { const no = chain.act('depart', [plan.goal, plan.units.scouts || 0, plan.units.guards || 0, plan.units.riders || 0, plan.spare || 0, plan.order]); tell(no || 'They set out! From now on they follow their own program.'); if (!no) { plan.units = {}; shut(); $('stage').focus(); } keep(); show(); });
/** The part of the council that waits for the player: the trouble of the week, the two advisers, the families, the law and the borders. */
let sat = '';
function council() {
  const p = city.polis, said = counsel(city), t = p.trouble && TROUBLES[p.trouble.kind], b = borders(city), hasBorder = city.items.some((i) => KINDS[i.kind]?.line && i.kind !== 'road') || b.toll || b.shut;
  const button = (text, does, pressed) => { const e = el('button', '', text); e.type = 'button'; if (pressed !== undefined) e.setAttribute('aria-pressed', String(pressed)); e.addEventListener('click', () => { does(); keep(); show(); }); return e; };
  const key = JSON.stringify([p.trouble, said, p.asks, p.log.length, p.log.at(-1)]);
  if (key !== sat) {
    sat = key;
    const at = $('hall-box').contains(document.activeElement) && document.activeElement.closest('#trouble,#says,#asks');
    $('trouble').hidden = !t;
    if (t) $('trouble').replaceChildren(el('h3', '', `${t.name}, tomorrow at dawn`), el('p', '', t.tell), el('p', '', el('b', '', 'Prepare: '), t.keep), el('p', '', el('b', '', `${t.let}: `), t.does), el('div', 'acts', button(t.let, () => { const no = chain.act('letCome', [!p.trouble.yield]); if (no) tell(no); }, p.trouble.yield), button('We have prepared', () => prepared(city), Boolean(p.trouble.ready))), el('p', 'quiet small', 'Both are good answers. Nothing is ever destroyed, and nobody dies.'));
    $('says').hidden = !said && !t;
    const speak = said || (t && { stoic: t.stoic, cynic: t.cynic });
    if (speak) $('says').replaceChildren(...(said && said.moment !== 'trouble' ? [el('p', '', said.text)] : []), ...['stoic', 'cynic'].map((k) => el('p', 'said', el('b', '', `${ADVISERS[k].name}, ${ADVISERS[k].about}: `), speak[k])), ...(said && said.moment !== 'trouble' ? [el('div', 'acts', button('I have heard you both', () => listened(city, said.moment)))] : []));
    $('asks').hidden = !p.asks.length;
    $('asks').replaceChildren(el('h3', '', 'Families ask you'), ...p.asks.map((a, k) => el('div', 'block ask', el('p', '', asks(a)), el('div', 'acts',
      button('Show me the place', () => { shut(); if (me.on) rest(); picture.go(a.x + 1.5, a.y + 1.5); spot = { x: a.x + 1, y: a.y + 1 }; tool = null; $('stage').focus(); }), button('Yes', () => { const no = chain.act('answer', [k, true]); tell(no || 'The family thanks you.'); if (!no) flash('done', a.x, a.y, 3); }), button('Not now', () => { const no = chain.act('answer', [k, false]); if (no) tell(no); })))));
    $('years').replaceChildren(...(p.log.length ? p.log.slice(-12).reverse().map((l) => el('li', '', el('b', '', `Day ${l.day}: `), l.text)) : [el('li', 'quiet', 'Nothing yet.')]));
    if (at) $('hall-title').focus({ preventScroll: true });
  }
  chamber();
  $('law').hidden = city.best < LAW_STAGE;
  words($('law-word'), p.law ? `${LAWS[p.law].name}. ${LAWS[p.law].about}` : 'There is no law yet. Each has something good, and none is the right one.');
  lawButtons.forEach((e, i) => { e.setAttribute('aria-pressed', String(lawKeys[i] === p.law)); e.title = LAWS[lawKeys[i]].about; });
  $('law-list').replaceChildren(...lawKeys.filter((k) => k !== p.law).map((k) => el('li', '', el('b', '', `${LAWS[k].name}: `), LAWS[k].about)));
  { const deed = deedOf(city), no = deed && undone(city); $('deed').hidden = !deed; if (deed) { words($('deed-word'), deed.about); words($('deed-do'), deed.name); $('deed-do').disabled = Boolean(no); words($('deed-why'), no || 'Once a week, and it costs nothing else.'); } }
  $('border').hidden = city.best < 1 && !hasBorder;
  const keepUp = Object.entries(b.keep).filter(([, n]) => n > 0).map(([g, n]) => `${Math.round(n * 10) / 10} ${g}`).join(' and ');
  words($('border-word'), [b.homes && (b.wolves ? `Wolves can reach ${b.wolves} of ${b.homes} homes.` : 'No wolf can reach a home.'), b.homes && (b.people ? `Raiders can reach ${b.people}.` : 'No raider can.'), keepUp && `Repairs take ${keepUp} a day.`, b.worn && 'The borders are worn, because goods for repairs are missing.', b.toll ? `Every way in passes a toll place, and ${plural(groups(city), 'group')} of travellers come a day.` : b.way ? 'There is a way in without a toll, so travellers leave a small gift.' : 'No open road leads out of the land, so no travellers come.'].filter(Boolean).join(' '));
  $('tolls').hidden = !b.toll; tollButtons.forEach((e, i) => e.setAttribute('aria-pressed', String(i === p.toll)));
}
/** The wishes of the council: three to pick from, or the one that was picked and how far it is. */
let wished = '';
function chamber() {
  const c = councilOf(city), p = c?.pick, far = progress(city), key = JSON.stringify([c, far, p && asked(city, p.id), Math.ceil(cartBack(city) / 60)]);
  $('council').hidden = !meets(city) || !c; if ($('council').hidden || key === wished) return;
  const at = $('council').contains(document.activeElement); wished = key;
  const act = (text, does, go) => { const b = el('button', go ? 'go' : '', text); b.type = 'button'; b.addEventListener('click', () => { const news = [], no = does(news); if (no) tell(no); else if (news.length) { tell(news.at(-1)); const m = city.items.find((i) => i.kind === 'market'); flash('done', m.x, m.y, 6); } keep(); show(); }); return b; };
  const w = p && WANTED[p.id], wants = p && Object.keys(w.gives || {}).length ? asked(city, p.id) : null, days = pause(city), won = c.won.length;
  words($('council-word'), p ? `${w.name}. ${w.text} For it ${SIGNS[w.sign]} will stand on the market square. It has all the time in the world.` : days ? `The council meets again in ${plural(days, 'day')}.${won ? ` ${plural(won, 'wish', 'wishes')} came true so far.` : ''}` : 'Three things for the common good. Pick one, or none. Nothing is lost if you wait.');
  $('wish-bar').hidden = !p; if (p) $('wish-bar').replaceChildren(...(wants ? [bar('Loads on their way', `${far.far}/${far.need}`, far.far / far.need), ...Object.entries(wants).map(([g, n]) => bar(cap(g), `${Math.min(n, Math.floor(city.goods[g]))}/${n}`, city.goods[g] / n, '', city.goods[g] >= n))] : [bar(w.party ? 'Days of dancing' : w.all ? 'Good days' : w.days ? 'Good days in a row' : 'So far', `${far.far}/${far.need}`, far.far / far.need, '', far.far >= far.need)]));
  $('wishes').hidden = Boolean(p) || !c.offer.length;
  $('wishes').replaceChildren(...(p ? [] : c.offer).map((id) => { const o = WANTED[id], g = o.gives && goodsOf(asked(city, id)), b = act('', () => chain.act('wish', [id])); b.replaceChildren(el('b', '', o.name), el('span', '', `${o.text}${g ? ` Four loads of ${g}, one a day.` : ''}`), el('span', '', `${ADVISERS[o.side].name} likes this one. Thanks: ${SIGNS[o.sign]}.`)); return b; }));
  $('wish-acts').replaceChildren(...(p ? [...(wants ? [act(cartBack(city) ? `The cart is back in ${plural(Math.ceil(cartBack(city) / 60), 'hour')}` : `Send ${goodsOf(wants)}`, (news) => chain.act('give', [], news), true)] : []), act('Pick another one', () => chain.act('wish', [null]))] : []));
  if (wants) $('wish-acts').firstChild.disabled = !far.ready;
  if (at) $('council-title').focus({ preventScroll: true });
}
/** What the people think of their mayor, once for each size of the city. The sign stays until the player has looked. */
function verdict() {
  const v = city.polis.verdict, box = $('verdict-box');
  $('heard').hidden = !v;
  if (v && box.open) {
    if (!v.read) { v.read = true; keep(); }
    const said = (id, all) => { const text = all.map((k) => VOICES[k]); if ($(id).textContent !== text.map((t) => `“${t}”`).join('')) $(id).replaceChildren(...text.map((t) => el('li', '', `“${t}”`))); $(id).hidden = !all.length; };
    words($('verdict-word'), `Day ${v.day}. The people of the new ${STAGES[v.stage].name.toLowerCase()} speak about their mayor.`);
    said('praise', v.good); said('misses', v.bad); $('misses-title').hidden = !v.bad.length;
  }
  $('speech').hidden = !v || v.read || Boolean(city.polis.trouble); // a warning comes first
  const mess = city.polis.mess; $('fuss').hidden = !mess || mess.seen || !$('speech').hidden; $('court').hidden = !quarrel(city) || !$('speech').hidden || !$('fuss').hidden; if (mess) words($('fuss'), prank(city).name);
}
/** The small sign that somebody wants to speak. */
let caller = '';
function call() {
  const all = waiting(city), c = all[0];
  $('calls').hidden = !c || !$('speech').hidden || !$('fuss').hidden || !$('court').hidden; // one voice at a time
  if (!c) return;
  words($('calls-word'), all.length > 1 ? `${nameOf(c)} and ${plural(all.length - 1, 'other')} want to speak` : `${nameOf(c)} wants to speak`);
  if (caller !== c.id) { caller = c.id; person($('caller'), personOf(c).look); }
}
let told = '';
/** Everybody with a name: what they say, and what the player can answer. */
function meetings() {
  const wait = waiting(city), all = [...wait, ...named(city).filter((c) => !wait.includes(c))], f = city.folk, day = (at) => Math.floor(at / 1440) + 1;
  const key = JSON.stringify([all.map((c) => [c.id, c.now, feels(c), c.wish, c.sails > 0]), f.ties, f.log.length, f.log.at(-1)]);
  if (key === told) return;
  told = key;
  for (const id of ['tales', 'tales-title']) $(id).hidden = Boolean(guest);
  const at = document.activeElement?.closest('#folk li')?.dataset.who;
  words($('folk-word'), all.length ? `${plural(all.length, 'person', 'people')} with a name ${all.length === 1 ? 'lives' : 'live'} here. They decide for themselves.` : 'Nobody yet. The first one comes when ten people live here.');
  $('folk').replaceChildren(...all.map((c) => {
    const p = personOf(c), pic = el('canvas'), n = c.now, bonds = (good) => all.filter((o) => o !== c && (good ? tie(city, c, o) > 0 : tie(city, c, o) < 0)).map(nameOf);
    pic.width = pic.height = 128; pic.setAttribute('aria-hidden', 'true'); person(pic, p.look);
    const about = [c.sails ? 'Leaves on the next boat.' : c.wish ? `Wishes for ${WISHES[c.wish.id].text}${c.wish.promised ? ', and you promised it' : ''}.` : '', bonds(true).length ? `Friends with ${bonds(true).join(' and ')}.` : '', bonds(false).length ? `At odds with ${bonds(false).join(' and ')}.` : ''].filter(Boolean).join(' ');
    const rest = el('div', 'rest'), li = el('li', '', pic, el('div', '', el('h3', '', p.name), el('p', 'quiet', `${cap(p.trade)}, ${feels(c)}`)), rest);
    li.dataset.who = c.id;
    if (guest) rest.append(el('p', 'said', p.lines.hello)); // the game's own words, never the file's
    if (n) rest.append(el('p', 'said', n.words));
    if (n?.own) rest.append(el('p', 'quiet small', 'In the words of the language model on this computer. They can be wrong.'));
    if (n?.say) rest.append(el('p', 'you', `You: ${n.say}.`), el('p', 'said', n.end));
    if (about) rest.append(el('p', 'quiet', about));
    const can = answers(c);
    if (can.length) rest.append(el('div', 'acts', ...can.map((a) => { const b = el('button', '', a.say); b.type = 'button'; b.setAttribute('aria-label', `${a.say}, to ${p.name}`); b.addEventListener('click', () => { const no = chain.act('say', [c.id, a.id]); if (no) tell(no); keep(); show(); const h = $('folk').querySelector(`[data-who="${c.id}"] h3`); h.tabIndex = -1; h.focus({ preventScroll: true }); h.closest('li').scrollIntoView({ block: 'nearest' }); }); return b; })));
    return li;
  }));
  $('tales').replaceChildren(...(f.log.length ? f.log.slice(-15).reverse().map((l) => el('li', '', el('b', '', `Day ${day(l.at)}: `), l.text)) : [el('li', 'quiet', 'Nothing yet.')]));
  if (at) { const li = $('folk').querySelector(`[data-who="${at}"]`); (li?.querySelector('button') || $('folk-title')).focus({ preventScroll: true }); }
}
function list() {
  const at = document.activeElement?.dataset.item;
  $('list').replaceChildren(...city.items.filter((i) => i.kind !== 'road').map((i) => {
    const li = document.createElement('li'), p = document.createElement('p'), b = document.createElement('button');
    li.className = 'row block'; p.textContent = guest ? [title(i), hello(city, i).text].join('. ') : state(i); b.type = 'button'; b.textContent = me.on ? 'Walk there' : 'Go there'; b.dataset.item = i.id;
    b.addEventListener('click', () => { shut(); if (me.on) { head(i.x, i.y); $('stage').focus(); return; } guided = false; tool = null; group = -1; spot = { x: i.x, y: i.y }; picture.go(i.x + wide(i.kind) / 2, i.y + wide(i.kind) / 2); show(); $('stage').focus(); });
    li.append(p, b); return li;
  }));
  $('list').append(...pets.slice(0, 2).map(petRow));
  if (at) $('list').querySelector(`[data-item="${at}"]`)?.focus();
}
/** A line about one of the strays, with a way to it. */
function petRow(a, n) {
  const b = el('button', '', me.on ? 'Walk there' : 'Go there'), li = el('li', 'row block', el('p', '', `${strayName(a)}. ${about(a)}`), b); b.type = 'button'; b.dataset.item = n < 2 ? a.kind : `${a.kind}-${n}`;
  b.addEventListener('click', () => { shut(); if (me.on) head(Math.floor(a.x), Math.floor(a.y)); else { guided = false; tool = spot = null; group = -1; picture.go(a.x, a.y); show(); greet(a); } $('stage').focus(); });
  return li;
}
// ---------- Pip in costume ----------

const near = ['127.0.0.1', 'localhost'].includes(location.hostname); // where the wallet page and its Pip can be
let rests = 0; // until when nobody asks for a Pip that is not there
const { speak, hush } = speaker(() => !wishes.voices || guest, () => $('stage').focus({ preventScroll: true }));
$('story').replaceChildren(...story()); $('race').replaceChildren(...tale());

/** What the player has done with puzzles, which are kept apart from the city. */
function puzzled() {
  try { const all = JSON.parse(localStorage.getItem('dukat-puzzles')); return { solved: all.filter((o) => o?.solved === true).length, mine: all.filter((o) => o?.mine === true).length }; } catch { return { solved: 0, mine: 0 }; }
}
const LEADS = { mayor: ['To the city hall', 'hall-box'], ferryman: ['To your cities', 'city-box'], puzzler: ['To the puzzles'], catcher: ['To the dogs and cats', 'fuss-box'] };
/** The box in which the player chooses a role, and in which the judge hears a quarrel. */
function roles() {
  const now = roleOf(city), done = puzzled(), q = quarrel(city), at = document.activeElement?.dataset.role, key = JSON.stringify([now, q, Object.keys(ROLES).map((k) => ROLES[k].tasks.map((t) => Math.min(t.need, Math.floor(t.far(city, done)))))]);
  if (key === $('roles').dataset.key) return;
  $('roles').dataset.key = key;
  words($('role-word'), now ? `In this city you are the ${titleOf(city, now, done) || ROLES[now].name.toLowerCase()}. In the picture you carry ${ROLES[now].holds}.` : 'You have not chosen a role in this city yet.');
  $('case').hidden = !q;
  if (q) {
    words($('case-end'), ''); words($('case-word'), q.about);
    for (const k of ['a', 'b']) $(`case-${k}`).replaceChildren(el('b', '', `${q[k].name}: `), `“${q[k].says}”`);
    $('case-say').replaceChildren(...q.say.map(({ at, text }) => { const b = el('button', '', text); b.type = 'button'; b.addEventListener('click', () => { const out = [], no = chain.act('judge', [at], out), end = no || out[0]; keep(); show(); words($('case-end'), end); $('role-title').focus({ preventScroll: true }); $('role-box').scrollTop = 0; }); return b; }));
  }
  $('roles').replaceChildren(...Object.entries(ROLES).map(([k, r]) => {
    const title = titleOf(city, k, done), b = el('button', k === now ? 'go' : '', k === now ? 'This is you' : `Become ${r.name.toLowerCase()}`), c = el('canvas'), li = el('li', 'block'); b.type = 'button'; b.dataset.role = k; b.setAttribute('aria-pressed', String(k === now));
    b.addEventListener('click', () => { words($('case-end'), chain.act('role', [k]) || ''); keep(); show(); });
    c.width = 160; c.height = 200; c.setAttribute('aria-hidden', 'true'); figure(c, mayor(look, k), 1);
    li.append(c, el('div', '', el('h3', '', r.name), el('p', '', r.about), title ? el('p', 'said', `Title: ${title}`) : '', el('ul', '', ...r.tasks.map((t) => { const far = Math.min(t.need, Math.floor(t.far(city, done))); return bar(t.text, `${far}/${t.need}`, far / t.need, '', far >= t.need); })), el('div', 'acts', b)));
    if (k === now && LEADS[k]) { const [word, to] = LEADS[k], a = to ? el('button', '', word) : el('a', 'button', word); if (to) { a.type = 'button'; a.addEventListener('click', () => box(to)); } else a.href = 'puzzles.html'; li.querySelector('.acts').append(a); }
    return li;
  }));
  if (at) $('roles').querySelector(`[data-role="${at}"]`)?.focus({ preventScroll: true });
}
$('role-box').addEventListener('close', () => { words($('case-end'), ''); $('roles').dataset.key = ''; });
/** The box about dogs and cats: what they have done now, how many there are, and what each is up to. */
function mischief() {
  const now = prank(city), at = document.activeElement, kept = at?.closest('#strays') && at.dataset.item, lost = !now && at?.closest('#fuss-now');
  $('fuss-now').hidden = !now;
  if (now) {
    words($('fuss-name'), now.name); words($('fuss-word'), now.tell);
    for (const [id, voice] of [['fuss-dog', DOG], ['fuss-cat', CAT]]) { $(id).hidden = !wishes.voices; $(id).replaceChildren(...said(voice, city.polis.mess.kind)); }
    $('let-play').hidden = city.polis.mess.seen; }
  words($('peace'), peace(city));
  $('strays').replaceChildren(...pets.map(petRow));
  if (kept) $('strays').querySelector(`[data-item="${kept}"]`)?.focus({ preventScroll: true });
  if (lost) $('fuss-title').focus({ preventScroll: true });
}
$('send-dog').addEventListener('click', () => { const out = [], no = chain.act('dog', [], out), did = out[0]; if (no) { tell(no); return; } $('fuss-title').focus({ preventScroll: true }); keep(); show(); shut(); speak(DOG, 'sent', did); if (!wishes.voices) tell(did, false, true); $('stage').focus({ preventScroll: true }); });
$('let-play').addEventListener('click', () => { if (city.polis.mess) city.polis.mess.seen = true; keep(); show(); shut(); speak(CAT, 'played'); $('stage').focus({ preventScroll: true }); });
/** Where the things lie that they knocked over: at the market square, or on a road beside it. */
function mess() {
  const now = city.polis?.mess; if (!now || guest) return null;
  const m = city.items.find((i) => i.kind === 'market'), w = wide('market'), street = now.kind === 'street' && city.items.filter((i) => i.kind === 'road' && !i.left).sort((a, b) => Math.hypot(a.x - m.x - 12, a.y - m.y - 12) - Math.hypot(b.x - m.x - 12, b.y - m.y - 12))[0];
  return street ? { kind: now.kind, x: street.x + 0.5, y: street.y + 0.5 } : { kind: now.kind, x: m.x + (now.kind === 'fish' ? w - 1.2 : w / 2 + 1.2), y: m.y + w - 0.9 };
}

// ---------- what the player does ----------

function put() {
  if (lane) { // the whole road that Pip proposed, at once
    let n = 0, no = null; chain.start(); for (const [x, y] of lane) { const why = chain.act('build', ['road', x, y]); if (why) no = why; else n++; } chain.end();
    tell(n ? `${plural(n, 'plot')} of road. ${no || 'The builders begin.'}` : no); lane = null; guided = false; spot = null; tool = null; over = null;
    show(); $(wishes.guide ? 'suggest' : 'show-tip').focus({ preventScroll: true }); keep(); return;
  }
  if (!tool) { if (spot && !what(city, spot.x, spot.y)) open(0); return; }
  if (!spot || what(city, spot.x, spot.y)) return;
  const [x, y] = fit(city, tool, spot.x, spot.y), no = chain.act('build', [tool, x, y]);
  if (no) tell(no); else if (!KINDS[tool].line) flash('done', x, y, wide(tool));
  if (!no && guided) {
    guided = false; spot = null; tool = null; over = null;
    show(); $(wishes.guide ? 'suggest' : 'show-tip').focus({ preventScroll: true });
  } else show();
  keep();
}
function drop() {
  const item = spot && what(city, spot.x, spot.y);
  if (!item) return;
  const no = chain.act('clear', [item.x, item.y]); tell(no || `${KINDS[item.kind].name} taken away. ${KINDS[item.kind].line ? '' : 'Some of the goods came back.'}`);
  if (!no) flash('fall', item.x, item.y, wide(item.kind));
  keep(); show();
  if (document.activeElement === document.body) $('stage').focus();
}
const off = () => { if (me.on) { rest(); return; } guided = false; lane = null; over = null; tool = null; spot = null; group = -1; show(); $('stage').focus(); };
$('do').addEventListener('click', put); $('away').addEventListener('click', drop); $('gate').addEventListener('click', () => { const i = spot && what(city, spot.x, spot.y), no = i ? chain.act('gate', [i.x, i.y]) : 'Nothing stands here.'; tell(no || (i.shut ? 'The gate is closed.' : 'The gate is open.')); keep(); show(); }); $('rest').addEventListener('click', () => { const i = spot && what(city, spot.x, spot.y); if (i) { const no = chain.act('rest', [i.x, i.y]); if (no) tell(no); keep(); show(); } }); $('more').addEventListener('click', () => open(0)); $('card-off').addEventListener('click', off);
$('research').addEventListener('click', () => box('study-box'));
$('go-on').addEventListener('click', () => { const i = spot && what(city, spot.x, spot.y), no = chain.act('goOn', [i.x, i.y]); tell(no || `The builders begin with ${TEMPLE[i.paid - 1].name.toLowerCase()}.`); if (!no) flash('done', i.x, i.y, wide(i.kind)); keep(); show(); });
$('bake').addEventListener('click', () => { const i = spot && what(city, spot.x, spot.y), no = chain.act('bake', [i.x, i.y, !i.bakes]); tell(no || (i.bakes ? 'Now they bake cakes from flour and fruit.' : 'Now they bake bread from flour.')); keep(); show(); });
$('pace').addEventListener('click', () => { pace = (pace + 1) % PACES.length; show(); });

// ---------- the bar and its boxes ----------

const shut = () => { for (const d of document.querySelectorAll('dialog[open]')) d.close(); };
const box = (id) => { shut(); me.keys.clear(); counted = ''; $(id).showModal(); show(); $(id).scrollTop = 0; };
$('suggest').addEventListener('click', () => {
  const step = nextStep(city);
  if (step.small) { (city.polis.tried ||= []).push(step.small); city.polis.rest = city.minutes + BREATH; keep(); }
  if (step.chore) { (city.polis.did ||= {})[step.chore] = today(city); keep(); }
  if (step.guest) { see(step.guest); askGuest(step.guest); return; }
  if (step.walk) { walk(); return; }
  if (step.dialog === 'world-box') { toWorld(); return; }
  if (step.dialog) { box(step.dialog); if (step.at) { const at = $(step.at); at.scrollIntoView({ block: 'start' }); at.focus({ preventScroll: true }); } return; }
  if (!step.kind && !step.item) { tell(step.text); return; }
  over = null; group = -1; tool = step.kind || null; guided = !!tool; lane = step.path || null;
  spot = lane ? { x: lane[lane.length >> 1][0], y: lane[lane.length >> 1][1] } : tool ? suggestion(city, tool) : { x: step.item.x, y: step.item.y };
  if (spot) {
    const [x, y] = tool ? fit(city, tool, spot.x, spot.y) : [spot.x, spot.y];
    const half = wide(tool || step.item.kind) / 2;
    picture.go(x + half, y + half);
  } else tell('Choose a place on the map.');
  show(); $('card').scrollTop = 0;
  $('stage').focus({ preventScroll: true });
});
$('menu').addEventListener('click', () => { words($('menu-word'), keep() ? (city.chain ? 'This browser keeps what comes after the last save.' : 'Saved. This browser keeps the city.') : 'Saving is off. This city lasts until you leave.'); box('menu-box'); });
$('calls').addEventListener('click', () => { box('folk-box'); $('folk-box').scrollTop = 0; });
$('visit').addEventListener('click', () => { const c = livesIn(city, spot && what(city, spot.x, spot.y)); box('folk-box'); $('folk').querySelector(`[data-who="${c?.id}"]`)?.scrollIntoView({ block: 'center' }); });
$('trade').addEventListener('click', () => box('swap-box'));
$('hall').addEventListener('click', () => box('hall-box')); $('goals').addEventListener('click', () => box('goal-box'));
for (const b of document.querySelectorAll('[data-open]')) b.addEventListener('click', () => box(b.dataset.open));
$('verdict-box').addEventListener('close', () => { if ($('speech').hidden) $('hall').focus(); }); // the sign is gone
for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', shut);
for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', (e) => { if (e.target !== d) return; const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); });
function preference(k, value) {
  wishes[k] = value; $(`set-${k}`).checked = value;
  try { localStorage.setItem(WISH, JSON.stringify(wishes)); } catch { /* until the page is closed */ }
  if (k === 'voices' && !value) hush();
  show();
}
for (const k of Object.keys(wishes)) {
  const c = $(`set-${k}`); c.checked = wishes[k];
  c.addEventListener('change', () => preference(k, c.checked));
}
function respectMotion() {
  $('set-motion').disabled = still.matches;
  $('set-motion').checked = !still.matches && wishes.motion;
  $('calm-note').hidden = !still.matches;
}
still.addEventListener('change', respectMotion); respectMotion();
$('hide-tip').addEventListener('click', () => { preference('guide', false); $('show-tip').focus(); });
$('show-tip').addEventListener('click', () => { preference('guide', true); $('suggest').focus(); });
$('deed-do').addEventListener('click', () => { const no = chain.act('deed'); tell(no || city.polis.log.at(-1).text, !no); keep(); show(); if (!no) $('deed-title').focus({ preventScroll: true }); });
for (const [id, great] of [['feast', false], ['banquet', true]]) $(id).addEventListener('click', () => { const no = chain.act('feast', [great]); tell(no || (great ? 'The great feast begins!' : 'The feast begins!'), !no); if (!no) shut(); keep(); show(); });
const JOINED = 'dukat-practice-connected'; // the other pages open the wallet by themselves while this is kept
try { $('logout').hidden = !localStorage.getItem(JOINED); } catch { /* nobody is logged in */ }
$('logout').addEventListener('click', () => { keep(); localStorage.removeItem(JOINED); $('logout').hidden = true; words($('menu-word'), 'Logged out. Your wallet stays safe in Keplr, and the city is saved.'); });
$('again').addEventListener('click', () => box('reset-box'));
$('replace-city').addEventListener('click', () => {
  if (me.on) rest(); me.x = null; change(known(fresh(landIn(city))));
  picture.go(50, 46); shut(); off(); tell('A new camp', true); keep();
});
const turn = (by) => { view.turn = (view.turn + by + 4) % 4; tell(`North is ${['up', 'on the right', 'down', 'on the left'][view.turn]}.`); show(); };
const zoom = (by) => { view.zoom = Math.max(0, Math.min(ZOOMS.length - 1, view.zoom + by)); $('closer').disabled = view.zoom === ZOOMS.length - 1; $('farther').disabled = !view.zoom; };
const tilt = () => { view.tilt = (view.tilt + 1) % TILTS.length; tell(['Seen from low down.', 'Seen at a slant.', 'Seen from high up.'][view.tilt]); };
const north = () => turn(-view.turn);
const halt = () => { if (pace) { resume = pace; pace = 0; } else pace = resume; show(); };
$('left').addEventListener('click', () => turn(-1)); $('right').addEventListener('click', () => turn(1)); $('north').addEventListener('click', north);
$('closer').addEventListener('click', () => zoom(1)); $('farther').addEventListener('click', () => zoom(-1)); $('tilt').addEventListener('click', tilt);

const stage = $('stage');
const pointers = new Map();
let moved = 0, spread = 0, mid = null, drawing = false;
const point = (e) => { const r = stage.getBoundingClientRect(); return [(e.clientX - r.left) * picture.dpr, (e.clientY - r.top) * picture.dpr]; };
/** Draws a road, a dike or a wall on to the plot under the finger, without gaps. */
function pave(at) {
  const from = spot || { x: at[0], y: at[1] }; let { x, y } = from, no = null;
  for (;;) {
    if (!what(city, x, y)) no = chain.act('build', [tool, x, y]) || no;
    if (x === at[0] && y === at[1]) break;
    if (x !== at[0]) x += Math.sign(at[0] - x); else y += Math.sign(at[1] - y);
  }
  spot = { x: at[0], y: at[1] };
  if (no) tell(no);
}
stage.addEventListener('pointerdown', (e) => {
  stage.setPointerCapture(e.pointerId); pointers.set(e.pointerId, point(e));
  if (pointers.size === 1) { moved = 0; drawing = Boolean(tool && KINDS[tool].line); if (drawing) { const at = picture.pick(...point(e)); spot = at && { x: at[0], y: at[1] }; chain.start(); } } else { moved = 99; spread = 0; mid = null; drawing = false; chain.end(); }
});
stage.addEventListener('pointermove', (e) => {
  const now = point(e), was = pointers.get(e.pointerId);
  if (!was) { if (e.pointerType === 'mouse') { const at = picture.pick(...now); over = at && { x: at[0], y: at[1] }; } return; }
  pointers.set(e.pointerId, now);
  if (pointers.size > 1) {
    const [a, b] = [...pointers.values()], apart = Math.hypot(a[0] - b[0], a[1] - b[1]), middle = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (mid) picture.drag(middle[0] - mid[0], middle[1] - mid[1]);
    mid = middle;
    if (!spread) spread = apart; else if (apart > spread * 1.35) { zoom(1); spread = apart; } else if (apart < spread / 1.35) { zoom(-1); spread = apart; }
    return;
  }
  moved += Math.hypot(now[0] - was[0], now[1] - was[1]) / picture.dpr;
  if (moved <= 6) return;
  over = null;
  if (drawing) { const at = picture.pick(...now); if (at && spot && (at[0] !== spot.x || at[1] !== spot.y)) pave(at); } else picture.drag(now[0] - was[0], now[1] - was[1]);
});
let met = null, until = 0; // the stray that was asked for last has a ring around it for a while
/** The animals of the zodiac that are here now, each with its place. */
const visitors = () => guestsOf(city).map((animal) => ({ animal, ...spotOf(city, animal) })).filter((g) => g.x !== undefined);
const others = () => LANDS.map((land, n) => (!city.chain && n === landIn(city) ? null : cityOn(n))).filter(Boolean).map((c) => ({ name: LANDS[landIn(c)].name, goods: c.goods, room: room(c) }));
/** What an animal can tell now, and the button that leads to it. */
function hint(animal) {
  const h = helpOf(city, animal, others()), where = h.item || h.at;
  const go = () => { shut(); if (me.on) rest(); guided = false; over = null; group = -1; lane = h.path || null; tool = h.path ? 'road' : h.kind || null;
    const at = h.path ? { x: h.path[h.path.length >> 1][0], y: h.path[h.path.length >> 1][1] } : Array.isArray(where) ? { x: where[0], y: where[1] } : { x: where.x, y: where.y }; spot = at; picture.go(at.x, at.y); show(); $('stage').focus(); };
  return { text: h.text, act: h.link ? { word: 'To the puzzles', href: h.link } : h.dialog ? { word: 'Show me', go: () => { hush(); box(h.dialog); } } : where || h.path ? { word: 'Show me', go: () => { hush(); go(); } } : null };
}
/** Somebody presses an animal, or asks for it in the box. */
function askGuest(animal, moment = 'helps', before = '') {
  met = { animal, kind: animal }; until = performance.now() + 4000;
  const { text, act } = hint(animal), does = `${before}${ANIMALS[animal].name}. ${text}`;
  if (wishes.voices && !guest) speak(VOICE[animal], moment, does, act); else tell(does, false, true);
}
/** Lets a new guest, or the animal whose year begins, speak once, as soon as nothing else is open. */
function announce() {
  const g = city.polis?.guests, say = g?.say; if (!say || guest || document.querySelector('dialog[open]') || !$('talk').hidden) return;
  delete g.say; const a = ANIMALS[say.who], open = (word) => ({ word, go: () => { hush(); box('guests-box'); if (word !== 'See all twelve') $('race').parentElement.scrollIntoView(); } });
  if (!wishes.voices) return; // the news has already said it
  if (say.what === 'year') speak(VOICE[say.who], 'year', `The year of the ${low(a.name)} begins. ${a.gives}`);
  else if (everybody(city)) speak(DOG, 'twelve', 'All twelve animals of the zodiac are here.', open('See all twelve'));
  else speak(VOICE[say.who], 'comes', `A guest has come: the ${low(a.name)}. You find it ${a.place}.`, g.here.length === 1 ? open('Hear their story') : { word: 'Show me', go: () => { hush(); see(say.who); } });
}
/** Moves the picture to an animal. */
function see(animal) { const at = spotOf(city, animal); shut(); if (!at) return; if (me.on) { head(Math.floor(at.x), Math.floor(at.y)); $('stage').focus(); return; } guided = false; tool = spot = lane = null; group = -1; picture.go(at.x, at.y); show(); $('stage').focus(); }
/** The box that lists all twelve. */
function twelve() {
  const here = guestsOf(city), year = yearOf(city), town = city.best >= 2, key = JSON.stringify([costumed(), here, year, daysLeft(city), town, me.on, here.map((a) => hint(a).text)]); if (key === $('guests').dataset.key) return;
  const at = document.activeElement?.dataset.guest; $('guests').dataset.key = key;
  words($('guests-word'), here.length === 12 ? 'All twelve animals of the zodiac live in your city.' : `${here.length} of 12 are here. ${town ? 'Each comes by itself once its place is there, at most one every two days.' : 'They like towns. Once your city is one, they come by themselves.'}`);
  words($('guests-year'), `Year of the ${low(ANIMALS[year].name)}, ${plural(daysLeft(city), 'day')} left. ${town ? ANIMALS[year].gives : 'Its gift begins to count once your city is a town.'}${costumed() ? ` You play as the ${low(ANIMALS[costumed()].name)}, so its gift counts in every year.` : ''}`);
  $('guests-all').hidden = here.length < 12 || !wishes.voices; if (!$('guests-all').hidden) $('guests-all').replaceChildren(...[DOG, CAT].map((v) => el('p', 'said', ...said(v, 'twelve'))));
  $('guests').replaceChildren(...RACE.map((name) => {
    const a = ANIMALS[name], there = here.includes(name), c = el('canvas'), b = el('button', '', me.on ? 'Walk there' : 'Go there'), h = there && hint(name), li = el('li', there ? 'block' : 'block away'); c.width = 160; c.height = 160; c.setAttribute('aria-hidden', 'true'); figure(c, ZODIAC[name](), 0);
    b.type = 'button'; b.dataset.guest = name; b.addEventListener('click', () => { see(name); askGuest(name); });
    li.append(c, el('div', '', el('h3', '', a.name), el('p', 'quiet', `${a.is}.`), el('p', '', there ? `Lives ${a.place}.` : `Not here yet. It likes to live ${a.place}.`), h ? el('p', 'said', h.text) : '', el('p', '', el('b', '', 'In its year: '), a.gives), there && spotOf(city, name) ? el('div', 'acts', b) : ''));
    return li;
  }));
  if (at) $('guests').querySelector(`[data-guest="${at}"]`)?.focus({ preventScroll: true });
}
const greet = (a) => { met = a; until = performance.now() + 4000; const does = `${strayName(a)}. ${about(a, true)}`; if (wishes.voices && !guest) speak(a.kind === 'dog' ? DOG : CAT, 'press', does); else tell(does, false, true); };
/** If no building stands right in front of a plot, seen from here. */
const unhidden = (x, y) => { const [u, v] = picture.spin(x + 0.5, y + 0.5); return [1, 2, 3].every((k) => { const [a, b] = picture.back(u + k, v + k), i = what(city, Math.floor(a), Math.floor(b)); return !i || KINDS[i.kind]?.line; }); };
/** The stray under a finger, if there is one. */
/** The animal that somebody presses, if no house hides it. */
const petAt = (px, py) => animals().find((a) => { if (!unhidden(Math.floor(a.x), Math.floor(a.y))) return false; const [x, y] = picture.at(...picture.spin(a.x, a.y), picture.level(Math.floor(a.x), Math.floor(a.y)) * picture.lift + picture.cube * 4); return Math.hypot(px - x, py - y) < Math.max(picture.step * 0.6, 14 * picture.dpr); });
const guestAt = (px, py) => !guest && visitors().find((g) => { if (!g.over && !unhidden(Math.floor(g.x), Math.floor(g.y))) return false; const [x, y] = picture.at(...picture.spin(g.x, g.y), picture.level(Math.floor(g.x), Math.floor(g.y)) * picture.lift + picture.cube * ((g.over || 0) + 7)); return Math.hypot(px - x, py - y) < Math.max(picture.step * 1.1, 16 * picture.dpr); });
const up = (e) => {
  if (!pointers.delete(e.pointerId)) return;
  mid = null; if (!pointers.size) chain.end();
  if (drawing && moved > 6) { drawing = false; keep(); show(); return; }
  if (e.type !== 'pointerup' || moved > 6) return;
  const at = picture.pick(...point(e));
  const pet = at && !tool && petAt(...point(e)); if (pet) { spot = null; group = -1; show(); greet(pet); }
  const animal = at && !tool && !pet && guestAt(...point(e)); if (animal) { spot = null; group = -1; show(); askGuest(animal.animal); if (!me.on) return; }
  if (me.on) { if (at && !pet?.own) head(...at); return; }
  if (pet) return;
  if (!at) { off(); return; }
  const same = spot && at[0] === spot.x && at[1] === spot.y;
  if (lane) { if (lane.some(([x, y]) => x === at[0] && y === at[1])) { put(); return; } lane = null; guided = false; }
  spot = { x: at[0], y: at[1] }; group = -1;
  if (tool && ((!guided && e.pointerType === 'mouse') || same || KINDS[tool].line)) put();
  show();
};
stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
stage.addEventListener('pointerleave', () => { over = null; });
let rolled = 0;
stage.addEventListener('wheel', (e) => { e.preventDefault(); if (Date.now() - rolled > 180) { rolled = Date.now(); zoom(e.deltaY < 0 ? 1 : -1); } }, { passive: false });
stage.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (me.on) { if (walkKey(e)) e.preventDefault(); return; }
  if (e.key.startsWith('Arrow') && !spot) spot = { x: Math.min(SIZE - 1, Math.floor(view.x)), y: Math.min(SIZE - 1, Math.floor(view.y)) };
  const way = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
  if (way) {
    const [u, v] = picture.spin(spot.x + 0.5, spot.y + 0.5), [x, y] = picture.back(u + way[0], v + way[1]);
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) { e.preventDefault(); return; }
    spot = { x: Math.floor(x), y: Math.floor(y) }; over = null;
    const [px, py] = picture.at(...picture.spin(x, y), 0);
    if (px < 90 || py < 90 || px > stage.width - 90 || py > stage.height - 90) picture.go(x, y);
    show();
  } else {
    const act = { Enter: put, ' ': put, Delete: drop, Backspace: drop, q: () => turn(-1), e: () => turn(1), n: north, p: halt, '+': () => zoom(1), '=': () => zoom(1), '-': () => zoom(-1), t: tilt, w: walk, b: () => { open(0); $('tray').querySelector('button').focus(); }, Escape: off }[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (!act) return;
    act();
  }
  e.preventDefault();
});
$('mini').addEventListener('click', (e) => { const r = $('mini').getBoundingClientRect(), k = $('mini').width / r.width; const at = picture.spot($('mini'), (e.clientX - r.left) * k, (e.clientY - r.top) * k); if (me.on) head(...at.map(Math.floor)); else picture.go(...at); });

// ---------- the player's own figure ----------

const WAYS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] };
const glides = () => wishes.motion && !still.matches;
const at = (i) => { const w = wide(i.kind) / 2; return [i.x + w, i.y + w]; };
function dress() { for (const id of ['own-face', 'walk-face']) person($(id), faceOf(look)); dog.coat = coat; snapshot = ''; if (me.on) stand(); }
/** Begins a walk where the last one ended, or beside the market square. */
function walk() {
  guided = false; over = null; tool = null; group = -1;
  const door = me.x === null || !free(city, Math.floor(me.x), Math.floor(me.y)) ? doorstep(city) : me;
  Object.assign(me, { on: true, x: door.x, y: door.y, path: [], goal: null, wish: 0, far: view.zoom });
  view.zoom = Math.max(view.zoom, 3); zoom(0); $('walk-end').hidden = Boolean(guest); picture.go(me.x, me.y);
  $('sight').classList.add('walking'); $('walk').hidden = false;
  dog.x = null; dog.trail = []; arrive(); show(); $('stage').focus({ preventScroll: true });
  $('stage').setAttribute('aria-label', 'You walk through the city with your dog');
}
/** Ends the walk. The card of whatever stood beside the figure stays open. */
function rest() {
  me.on = false; me.keys.clear(); me.path = []; me.goal = null; me.walks = false;
  $('sight').classList.remove('walking'); $('walk').hidden = true;
  view.zoom = me.far; zoom(0); show(); $('stage').focus({ preventScroll: true });
}
/** Finds the way to a plot or a building. */
function head(x, y) {
  const i = what(city, x, y), w = i && wide(i.kind), far = i && picture.spin(i.x + w / 2, i.y + w / 2);
  const path = route(city, me, x, y, i && ((a, b) => { const [u, v] = picture.spin(a + 0.5, b + 0.5); return u - far[0] > w / 2 || v - far[1] > w / 2; })); // before a building rather than behind it
  if (!path) { tell(ground(x, y)?.ground === 'sea' ? 'You can’t walk on the sea.' : 'No way leads there.'); return; }
  me.wish = i && !free(city, x, y) ? i.id : 0; me.path = path; me.goal = { x, y };
  if (!glides() && path.length) { const from = path.at(-2); if (from) me.way = [path.at(-1)[0] - from[0], path.at(-1)[1] - from[1]]; [me.x, me.y] = path.at(-1).map((n) => n + 0.5); me.path = []; }
  if (!me.path.length) arrive();
}
/** Looks who is here now. */
function arrive() {
  const i = city.items.find((i) => i.id === me.wish);
  me.goal = null;
  if (i && beside(city, me, i.id) === i) { const [x, y] = at(i), a = x - me.x, b = y - me.y; me.way = Math.abs(a) > Math.abs(b) ? [Math.sign(a), 0] : [0, Math.sign(b)]; }
  stand();
}
/** What the bar below says about whatever stands beside the figure. */
function stand() {
  if (!free(city, Math.floor(me.x), Math.floor(me.y))) { Object.assign(me, doorstep(city), { path: [], goal: null }); } // a gate closed on it, or a family built its home there
  const at = (p, far) => p && !me.wish && Math.hypot(p.x - me.x, p.y - me.y) < far, left = seen(city).find((g) => at({ x: g.x + 0.5, y: g.y + 0.5 }, 0.8)), mayor = !left && guest && at(guest.host, 2.3);
  const i = mayor || left ? null : beside(city, me, me.wish), who = i && livesIn(city, i), said = mayor ? { text: WELCOME, said: true } : left ? { text: left.line === undefined ? keepsaid(left) : left.line, said: left.line !== undefined } : i && (guest ? hello : greeting)(city, i);
  spot = i ? { x: i.x, y: i.y } : null;
  me.by = beside(city, me, me.wish)?.id;
  $('walk-gift').hidden = !guest;
  words($('walk-name'), mayor ? 'The mayor of this city' : left ? 'From a guest' : i ? title(i) : 'In the open');
  words($('walk-said'), !said ? 'Press a place or a building to walk there.' : said.said ? `“${said.text}”` : said.text);
  $('walk-visit').hidden = !who; if (who) words($('walk-visit'), `Visit ${nameOf(who)}`);
  $('walk-trade').hidden = Boolean(guest) || i?.kind !== 'quay' || i.left > 0 || !joined(city).has(i.id);
  $('walk-gate').hidden = Boolean(guest) || i?.kind !== 'tower' || i.left > 0; words($('walk-gate'), i?.shut ? 'Open the gate' : 'Close the gate');
}
/** Where a key on the keyboard leads, seen from here. */
const toward = ([a, b]) => { const [u, v] = picture.spin(me.x, me.y), [x, y] = picture.back(u + a, v + b); return [x - me.x, y - me.y]; };
function walkKey(e) {
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (WAYS[k]) {
    me.path = []; me.goal = null; me.wish = 0;
    if (glides()) me.keys.add(k); else { me.way = toward(WAYS[k]); const to = step(city, me, ...me.way); if (to) Object.assign(me, to); arrive(); }
    return true;
  }
  const act = { Enter: () => ['walk-visit', 'walk-trade', 'walk-gate', 'walk-gift'].map($).find((b) => !b.hidden)?.click(), Escape: guest ? () => tell('“Go home” ends the visit.') : rest, q: () => turn(-1), e: () => turn(1), n: north, p: halt, '+': () => zoom(1), '=': () => zoom(1), '-': () => zoom(-1), t: tilt }[k];
  if (act) act();
  return Boolean(act);
}
addEventListener('keyup', (e) => me.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));
addEventListener('blur', () => me.keys.clear());
/** Moves the figure for so many seconds, and the view with it. */
function wander(seconds) {
  let left = seconds * (what(city, Math.floor(me.x), Math.floor(me.y)) ? 5 : 3.2);
  const was = [me.x, me.y];
  if (me.keys.size) {
    const [a, b] = [...me.keys].reduce(([a, b], k) => [a + WAYS[k][0], b + WAYS[k][1]], [0, 0]), long = Math.hypot(a, b);
    if (long) { const [x, y] = toward([a, b]); me.way = [x, y]; const to = step(city, me, x / long * left, y / long * left); if (to) Object.assign(me, to); }
  } else while (me.path.length && left > 0) {
    const [x, y] = me.path[0], a = x + 0.5 - me.x, b = y + 0.5 - me.y, far = Math.hypot(a, b);
    if (!free(city, x, y)) { me.path = []; break; } // somebody builds there now
    if (far > 0.01) me.way = [a / far, b / far];
    if (far <= left) { me.x = x + 0.5; me.y = y + 0.5; me.path.shift(); } else { me.x += a / far * left; me.y += b / far * left; }
    left -= far;
  }
  const walks = me.x !== was[0] || me.y !== was[1];
  if (me.walks && !walks) arrive(); else if (walks && beside(city, me, me.wish)?.id !== me.by) stand();
  me.walks = walks;
  const dx = me.x - view.x, dy = me.y - view.y;
  if (walks || me.behind) { const k = glides() && Math.hypot(dx, dy) < 30 ? Math.min(1, seconds * 5) : 1; me.behind = Math.hypot(dx, dy) > 0.05; picture.go(view.x + dx * k, view.y + dy * k); }
}
// ---------- a grown world as a mosaic ----------
const SAMPLE = 'example', worldName = (id) => (id === SAMPLE ? 'the example' : `World ${id.slice(0, 6)}`);
let looking = 0; // only the newest search may write into the list
function mosaicNow() {
  const m = city.mosaic; words($('mosaic-now'), m ? `Now ${worldName(m.id)} lies on the market square.` : 'Now the market square is bare.'); $('mosaic-off').hidden = !m;
}
/** One world to lay. */
function stone(world, tiles) {
  const li = el('li'), c = el('canvas'), b = el('button', 'go', 'Lay it'), name = world.id === SAMPLE ? 'An example, not your world' : `${worldName(world.id)}, ${world.side} by ${world.side}`;
  c.width = c.height = 208; c.setAttribute('role', 'img'); c.setAttribute('aria-label', `${name}, as a mosaic`); preview(c, tiles);
  b.type = 'button'; b.setAttribute('aria-label', `Lay ${worldName(world.id)}`);
  b.addEventListener('click', () => { city.mosaic = { id: world.id, side: world.side, tiles }; keep(); shut(); const m = city.items.find((i) => i.kind === 'market'); picture.go(m.x + 3, m.y + 3); zoom(Math.max(0, 3 - view.zoom)); tell(`${world.id === SAMPLE ? 'The example' : worldName(world.id)} lies on the market square now.`, false, true); show(); });
  li.append(c, el('span', '', name), b); return li;
}
async function findWorlds(only = '') {
  const turn = ++looking, say = (text) => { if (turn === looking) words($('mosaic-word'), text); }, list = $('mosaic-list');
  list.replaceChildren(); say('Looking for your worlds…'); $('mosaic-find').disabled = true;
  try {
    const { account, ask, fromBase64 } = await import('./sign.js'), me = await account();
    if (!me) { say('Your worlds belong to a wallet. Open this page in the Dukát app, or in a browser with Keplr.'); return; }
    const { worlds } = await ask(`game?address=${encodeURIComponent(me.address)}`);
    const mine = (worlds || []).filter((w) => w.owner === me.address && w.settled && (!only || w.id === only)).sort((a, b) => b.generations - a.generations);
    if (!mine.length) { say(only ? 'This is not one of your worlds.' : 'You have no grown world yet. Make one in “Create the block world”.'); return; }
    let laid = 0;
    for (const w of mine.slice(0, 12)) {
      const got = await ask(`world?id=${encodeURIComponent(w.id)}`).catch(() => null); if (turn !== looking) return;
      const tiles = got && tilesOf({ side: got.side, now: got.now, points: got.points && fromBase64(got.points) });
      if (tiles) { list.append(stone({ id: w.id, side: got.side }, tiles)); laid++; }
    }
    say(laid ? `${plural(laid, 'world')} to choose from.${mine.length > 12 ? ' These are the twelve that lived longest.' : ''}` : 'Nothing lives in your worlds just now, so there is nothing to lay.');
  } catch { say('The chain does not answer here. Your worlds are in the wallet page on your computer. An example shows how it looks.'); } finally { if (turn === looking) $('mosaic-find').disabled = false; }
}
$('mosaic-find').addEventListener('click', () => findWorlds());
$('mosaic-try').addEventListener('click', () => { looking++; $('mosaic-find').disabled = false; words($('mosaic-word'), 'This one is made up. It belongs to nobody.'); $('mosaic-list').replaceChildren(stone({ id: SAMPLE, side: 32 }, sample())); });
$('mosaic-off').addEventListener('click', () => { delete city.mosaic; keep(); show(); $('mosaic-title').focus({ preventScroll: true }); });
{ const from = /^#mosaic=([0-9a-zA-Z-]{1,80})$/.exec(location.hash); if (from) { history.replaceState(null, '', location.pathname); setTimeout(() => { if (!guest) { box('mosaic-box'); findWorlds(from[1]); } }, 0); } }
{ const to = /^#land=(\d{1,9})-(\d{1,9})$/.exec(location.hash); if (to) { history.replaceState(null, '', location.pathname); setTimeout(() => { box('city-box'); chain.list({ planet: Number(to[1]), land: Number(to[2]) }); }, 0); } } // from Lanterntide to the city of a land
if (location.hash === '#walk') { history.replaceState(null, '', location.pathname); setTimeout(() => { if (!me.on && !guest) walk(); }, 0); } // somebody comes in from the wide world, on foot
$('go-walk').addEventListener('click', walk); $('walk-end').addEventListener('click', rest);
for (const k of ['visit', 'trade', 'gate']) $('walk-' + k).addEventListener('click', () => $(k).click());

// ---------- the other cities of the player ----------

/** Goes to another own city. The one left behind waits, and no time goes by there. */
function travel(next) {
  { const no = chain.held(); if (no) { tell(no); return; } }
  if (me.on) rest(); keep(); chain.leave(); shut(); me.x = null;
  change(known(next)); keep(); founded = LANDS.filter((_, n) => cityOn(n)).length; try { localStorage.setItem(HERE, String(landIn(city))); } catch { /* until the page is closed */ }
  picture.go(50, 46); show(); tell(LANDS[landIn(city)].name, true); $('stage').focus({ preventScroll: true });
}
/** Another tab has saved the city of this one, or this page comes back from the browser's memory. The saved city is the newer one, so it counts here too. */
function renew() {
  if ((guest ? guest.own : city).chain) return;
  const now = cityOn(landIn(guest ? guest.own : city));
  if (!now) return;
  if (guest) { guest.own = known(now); return; }
  change(known(now)); show();
}
addEventListener('storage', (e) => {
  chain.heard(e.key);
  if (e.key === slot(landIn(guest ? guest.own : city))) renew();
  else if (e.key?.startsWith(SAVE)) { counted = ''; if (!guest) show(); }
});
addEventListener('pageshow', (e) => { if (e.persisted) renew(); cartIn(); });
/** A cart with wood and stone from a walk in the world is unloaded, once in a city day. */
function cartIn() { const text = !guest && !city.chain && unload(city); if (text) { keep(); show(); tell(text); } }
for (const g of GOODS) { const o = el('option', '', cap(g)); o.value = g; $('cargo').append(o); }
let counted = '';
function cities() {
  const here = city.chain ? -1 : landIn(city), no = city.chain ? 'Ships leave from your practice cities.' : moored(city), key = [here, no, city.best, people(city), city.goods[$('cargo').value] >= CARGO].join();
  if (key === counted) return;
  counted = key;
  const all = LANDS.map((_, n) => (n === here ? city : cityOn(n))), at = document.activeElement?.dataset.land;
  founded = all.filter(Boolean).length;
  words($('ship-word'), founded === LANDS.length ? 'You are mayor on all four lands.' : `A ship to found a city takes ${Object.entries(SHIP).map(([g, n]) => `${n} ${g}`).join(', ')}. ${no || 'It is ready to leave.'}`);
  $('cities').replaceChildren(...LANDS.map((land, n) => {
    const c = all[n], pic = el('canvas'), button = (word, does, off) => { const b = el('button', 'go', word); b.type = 'button'; b.disabled = off; b.dataset.land = n; b.addEventListener('click', does); return b; };
    pic.width = pic.height = 144; pic.setAttribute('aria-hidden', 'true'); landscape(pic, landOf(n), c?.items);
    return el('li', '', pic, el('div', '', el('h3', '', land.name), el('p', 'quiet', c ? `${STAGES[c.best].name} · ${plural(people(c), 'person', 'people')}` : 'Nobody lives here yet')), el('div', 'rest', el('p', '', land.about),
      n === here ? el('p', 'quiet', 'You are here.') : el('div', 'acts', c ? button(`Go to ${land.name}`, () => { const next = cityOn(n); if (next) travel(next); }, false) : button('Found a city', () => { if (!keep()) { words($('ship-word'), 'Saving is off in this browser, so a second city would be lost.'); return; } if (cityOn(n)) { counted = ''; cities(); return; } const next = found(city, n); if (next) { deed(city, 'found'); travel(next); } }, Boolean(no)))));
  }));
  $('boats').hidden = founded < 2 || Boolean(city.chain);
  $('boat-to').replaceChildren(...all.flatMap((c, n) => {
    if (!c || n === here) return [];
    const b = el('button', '', `Send to ${LANDS[n].name}`); b.type = 'button';
    b.addEventListener('click', () => {
      const to = cityOn(n), good = $('cargo').value, why = to ? send(city, to, good) : 'That city can’t be read.'; if (!why) deed(city, 'boat');
      if (!why) { store(to); keep(); }
      words($('boat-word'), why || `The boat brings ${CARGO} ${good} to ${LANDS[n].name}.`); show();
    });
    return [b];
  }));
  if (at) ($('cities').querySelector(`[data-land="${at}"]:not(:disabled)`) || $('city-title')).focus({ preventScroll: true });
}
$('cargo').addEventListener('change', () => words($('boat-word'), ''));

// ---------- visits ----------

/** Puts another city before the player, without anything that belonged to the last one. */
function change(next) {
  city = tread(next); taught = charted = told2 = wished = ''; walkers.length = effects.length = 0; places.clear(); before = null; flood = null; told = lastScene = lastMap = ''; owed = 0;
  pets = strays(city);
  Object.assign(me, { wish: 0, by: 0, path: [], goal: null, behind: false });
  guided = false; over = spot = tool = null; group = -1;
}
/** Lets the player walk through a friend's city. The own city waits, and nothing here is saved. */
function visit(from) {
  if (me.on) rest();
  guest = { own: city, x: me.x, y: me.y, view: { ...view }, pace, gift: null };
  shut(); me.x = null; change(from.city); guest.host = { ...host(city), look: from.look };
  pace = 1; for (const id of ['own-bar', 'guest-bar']) $(id).hidden = id === 'own-bar';
  $('sight').classList.add('guest'); $('line').value = ''; $('wrapped').hidden = true;
  walk(); tell('Welcome, guest!', true);
}
function home() {
  const { own, x, y, view: was, pace: speed } = guest;
  shut(); rest(); guest = null; change(own); Object.assign(me, { x, y }); Object.assign(view, was); pace = speed;
  for (const id of ['own-bar', 'guest-bar']) $(id).hidden = id === 'guest-bar';
  $('sight').classList.remove('guest'); zoom(0); show(); tell('Home again. Nothing has changed here.'); $('stage').focus({ preventScroll: true });
}
$('go-home').addEventListener('click', home);
function showGuest() {
  words($('guest-name'), `Visiting a ${STAGES[city.best].name.toLowerCase()} · ${daylight(city.minutes).season.name}`);
  $('needle').dataset.turn = String(view.turn); $('card').hidden = $('tray').hidden = true;
  if (me.on) stand();
  if ($('folk-box').open) meetings();
  if ($('list-box').open) list();
}
/** Copies a code, or shows it marked so that the player can copy it. */
async function copy(field, word) {
  try { await navigator.clipboard.writeText(field.value); words(word, 'Copied. Now paste it into a message to your friend.'); } catch { field.focus(); field.select(); words(word, 'Copying is off here. The code is marked, so copy it by hand.'); }
}
const old = 'This browser is too old for codes. An update helps.';
$('give-code').addEventListener('click', async () => {
  try { $('given-code').value = await give(city, look); } catch { words($('give-word'), old); return; }
  keep(); $('given').hidden = false; await copy($('given-code'), $('give-word'));
});
$('give-file').addEventListener('click', async () => {
  try {
    const a = el('a'), url = URL.createObjectURL(new Blob([await give(city, look) + '\n'], { type: 'text/plain' }));
    a.href = url; a.download = 'my-city.txt'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
    keep(); words($('give-word'), 'The file is called my-city.txt. Send it to your friend.');
  } catch { words($('give-word'), old); }
});
/** Opens whatever a friend sent. A city begins a visit, and a gift goes to its place. */
async function opened(text) {
  words($('got-word'), '');
  const got = await openCode(text);
  if (guest) return; // two quick presses open one visit, or the friend's city would be saved as the own one
  const no = got.why || (got.gift && accept(city, got.gift));
  if (no) { words($('got-word'), typeof DecompressionStream === 'undefined' ? old : no); $('got-code').focus(); return; }
  $('got-code').value = '';
  if (got.city) { visit(got.city); return; }
  keep(); show(); tell('A gift from a friend!', true); $('gifts').querySelector('button')?.focus();
}
$('open-code').addEventListener('click', () => opened($('got-code').value));
$('open-example').addEventListener('click', () => opened(EXAMPLE));
$('open-file').addEventListener('click', () => $('got-file').click());
$('got-file').addEventListener('change', async () => {
  const [file] = $('got-file').files; if (!file) return;
  let text = ''; try { text = file.size > 100000 ? 'x'.repeat(100000) : await file.text(); } catch { /* then it stays empty */ }
  $('got-file').value = ''; await opened(text);
});
/** What friends left, the newest first. Their lines are shown as plain text. */
let laid = '';
function gifts() {
  const all = giftsOf(city), key = JSON.stringify([all, all.map((g) => free(city, g.x, g.y))]);
  if (key === laid) return;
  laid = key;
  $('gifts').replaceChildren(...(all.length ? [...all].reverse().map((g) => {
    const pic = el('canvas'), text = el('p', 'said', g.line === undefined ? FLOWERS[g.flower][0] : `“${g.line}”`), button = (word, does) => { const b = el('button', '', word); b.type = 'button'; b.addEventListener('click', does); return b; };
    pic.width = pic.height = 128; pic.setAttribute('aria-hidden', 'true'); person(pic, faceOf(g.look)); text.dir = 'auto';
    return el('li', '', pic, el('div', '', text, el('p', 'quiet', free(city, g.x, g.y) ? 'From a guest' : 'From a guest. Something stands on its place now.')), el('div', 'rest acts',
      button('Show me the place', () => { shut(); if (me.on) rest(); picture.go(g.x + 0.5, g.y + 0.5); spot = { x: g.x, y: g.y }; tool = null; show(); $('stage').focus(); }),
      button('Take it away', () => { city.gifts = giftsOf(city).filter((o) => o !== g); keep(); show(); $('visit-title').focus({ preventScroll: true }); })));
  }) : [el('li', 'quiet', 'Nothing yet.')]));
}
/** Leaves a flower or a line where the guest stands, and makes the code for it. */
async function leave(what) {
  const n = guest.gift?.n ?? crypto.getRandomValues(new Uint32Array(1))[0], x = Math.floor(me.x), y = Math.floor(me.y), gift = { n, x, y, look, ...what };
  city.gifts = [...giftsOf(city).filter((g) => g !== guest.gift).slice(0, 23), gift]; guest.gift = gift;
  for (const [i, b] of [...$('flowers').children].entries()) b.setAttribute('aria-pressed', String(i === gift.flower));
  words($('copy-word'), ''); $('gift-code').value = await wrap(city, gift);
  $('wrapped').hidden = false; $('copy-gift').scrollIntoView({ block: 'nearest' }); show();
}
FLOWERS.forEach(([name], flower) => {
  const c = el('canvas'), b = el('button', '', c, name); c.width = c.height = 120; c.setAttribute('aria-hidden', 'true'); figure(c, keepsake({ flower }));
  b.type = 'button'; b.addEventListener('click', () => { words($('line-word'), ''); leave({ flower }); }); $('flowers').append(b);
});
$('leave-line').addEventListener('click', () => {
  const line = clean($('line').value); $('line').value = line;
  words($('line-word'), line ? '' : 'Write something first.');
  if (line) leave({ line }); else $('line').focus();
});
$('copy-gift').addEventListener('click', () => copy($('gift-code'), $('copy-word')));

// ---------- time ----------

const walkers = [];
const COATS = ['#2C62B4', '#C8352F', '#3F8F4B', '#8F5FA8', '#C98A2C'];
function stroll(seconds) {
  const roads = city.items.filter((i) => i.kind === 'road' && !i.left), wish = Math.min(18, Math.floor(roads.length / 6), Math.floor(people(city) / 24));
  while (walkers.length > wish) walkers.pop();
  while (walkers.length < wish) { const r = roads[Math.floor(Math.random() * roads.length)]; walkers.push({ x: r.x + 0.5, y: r.y + 0.5, to: null, way: [1, 0], n: walkers.length * 5, coat: COATS[walkers.length % 5] }); }
  named(city).forEach((c, i) => { if (walkers[i]) walkers[i].coat = personOf(c).look[1]; });
  if (!walkers.length) return;
  const on = new Set(roads.map((r) => r.y * SIZE + r.x));
  for (const a of walkers) {
    if (!a.to) {
      const x = Math.floor(a.x), y = Math.floor(a.y), ways = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([u, v]) => x + u >= 0 && x + u < SIZE && on.has((y + v) * SIZE + x + u));
      const on2 = ways.filter(([u, v]) => !a.last || u !== -a.last[0] || v !== -a.last[1]), way = (on2.length ? on2 : ways)[Math.floor(Math.random() * (on2.length || ways.length))];
      if (!way) { const r = roads[Math.floor(Math.random() * roads.length)]; a.x = r.x + 0.5; a.y = r.y + 0.5; continue; }
      a.last = a.way = way; a.to = [x + way[0] + 0.5, y + way[1] + 0.5];
    }
    const dx = a.to[0] - a.x, dy = a.to[1] - a.y, far = Math.hypot(dx, dy), step = seconds * 2.7;
    if (far <= step) { [a.x, a.y] = a.to; a.to = null; } else { a.x += dx / far * step; a.y += dy / far * step; }
  }
}
/** Carriers glide from the plot where they were to the one where the rules have them. */
const places = new Map();
function busy(seconds, motion) {
  const out = [], here = new Set();
  for (const w of city.walkers) {
    const [x, y] = w.trail.at(-1), to = [x + 0.5, y + 0.5], key = w.kind + w.from;
    let at = places.get(key); if (!at) places.set(key, at = [...to]);
    const dx = to[0] - at[0], dy = to[1] - at[1], far = Math.hypot(dx, dy), step = seconds * 3 * PACES[pace][1] / (w.cart ? 5 : 15) * (far > 4 ? 2 : 1);
    if (!motion || far <= step || far > 18) [at[0], at[1]] = to; else { at[0] += dx / far * step; at[1] += dy / far * step; }
    if (far > 0.01) at.way = [dx / far, dy / far];
    here.add(key); out.push({ x: at[0], y: at[1], coat: '#B0713A', n: w.from, cart: w.cart, way: at.way || [0, 1], load: Object.keys(w.load)[0] });
  }
  for (const w of marching(city)) { // a company on its way out or home
    const to = [w.x + 0.5, w.y + 0.5], key = `march${w.kind}${w.n}`; let at = places.get(key); if (!at) places.set(key, at = [...to]);
    const dx = to[0] - at[0], dy = to[1] - at[1], far = Math.hypot(dx, dy), step = seconds * PACES[pace][1] / 5 * (far > 3 ? 2 : 1);
    if (!motion || far <= step || far > 18) [at[0], at[1]] = to; else { at[0] += dx / far * step; at[1] += dy / far * step; }
    if (far > 0.01) at.way = [dx / far, dy / far];
    here.add(key); out.push({ x: at[0], y: at[1], unit: w.kind, n: w.n, way: at.way || [0, 1] });
  }
  for (const key of places.keys()) if (!here.has(key)) places.delete(key);
  return out;
}
/** A Pip on this computer may decide for the citizens and find their words. The game's own rule does it where there is none. */
let thinks = false;
async function think() {
  const c = due(city), whose = city;
  if (thinks || !c) return;
  thinks = true;
  const moves = menu(city, c);
  let said = {};
  if (moves.length > 1) {
    try { const { ask } = await import('./sign.js'); said = await ask('realm/scene', question(city, c, moves)); } catch { /* the seed picks */ }
    if (!said.move) rests = Date.now() + 300000; // no Pip here, so ask again in five minutes
  }
  thinks = false;
  if (city !== whose) return;
  decide(city, moves.find((m) => m.id === said.move), said.words); keep(); show();
}
/** What changed since the last look, as small moments in the picture. */
const effects = [];
const flash = (kind, x, y, w = 1) => { if (wishes.motion && !still.matches && pace && effects.length < 60) effects.push({ kind, x: x + w / 2, y: y + w / 2, at: elapsed }); };
let before = null;
function moments() {
  const now = new Map(city.items.map((i) => [i.id, [i.kind === 'home' && !i.left && !city.party ? doing(city, i).word === 'thrives' : null, i.left > 0]]));
  if (before) {
    for (const i of city.items) {
      const was = before.items.get(i.id); if (!was) continue;
      if (was[1] && !i.left && !KINDS[i.kind].line) flash('done', i.x, i.y, wide(i.kind));
      if (was[0] === false && now.get(i.id)[0]) flash('grow', i.x, i.y, 3);
    }
  }
  before = { items: now };
}
/** How far the next high water comes in, or where it stands now. It shows when it is near, when somebody builds a dike and when asked for. */
let flood = null, showWater = false;
function sea() {
  const p = city.polis, now = p.flood > city.minutes;
  if (!now && p.trouble?.kind !== 'water' && tool !== 'dike' && !showWater) return null;
  const guards = city.items.reduce((n, i) => (['dike', 'wall', 'tower'].includes(i.kind) ? Math.imul(n, 31) + i.id * 4 + (i.left ? 1 : 0) + (i.shut ? 2 : 0) | 0 : n), 7), most = now ? surge(city) - (p.tides < 6 ? 2 : 0) : surge(city), key = [now, most, guards].join();
  if (flood?.key !== key) flood = { key, now, most, far: tide(city) };
  return flood;
}
$('show-water').addEventListener('click', () => { showWater = !showWater; $('show-water').setAttribute('aria-pressed', String(showWater)); if (showWater) { shut(); tell('The blue ground lies in the way of the next high water.'); $('stage').focus(); } show(); });
let lastScene = '', lastMap = '', changed = true, elapsed = 0, snapshot = '';
let last = performance.now(), owed = 0, drawn = 0, fresher = 0, saved = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (now - drawn < 45 || document.hidden) return;
  const seconds = Math.max(0, Math.min(0.25, (now - last) / 1000));
  last = drawn = now;
  owed += seconds * PACES[pace][1];
  const passed = Math.floor(owed / 5) * 5, minutes = guest ? passed : chain.time(passed); owed -= passed - minutes;
  if (minutes && guest) { owed -= minutes; city.minutes += minutes; changed = true; } // only the sun moves on a visit
  else if (minutes) {
    owed -= minutes; changed = true; snapshot = '';
    const slow = !city.chain && near && Date.now() > rests, news = live(city, minutes, !city.chain && (slow || thinks));
    if (slow) think();
    moments();
    if (news.length) {
      const big = news.find((n) => /is now a|Goal reached|great temple is|tomorrow at dawn|High water/.test(n));
      tell(big || news.at(-1), big); fresher = 0;
    }
  }
  announce();
  if (changed && now - fresher > 250) { fresher = now; changed = false; show(); }
  if (pace && now - saved > 5000) { saved = now; keep(); cartIn(); }
  const animate = wishes.motion && !still.matches && !!pace;
  if (animate) { elapsed += seconds; stroll(seconds); }
  else { walkers.length = 0; effects.length = 0; }
  while (effects.length && elapsed - effects[0].at > 1.9) effects.shift();

  if (me.on) { wander(seconds); heel(city, dog, me, seconds, !animate, unhidden); }
  const wet = (x, y) => Boolean(flood?.now && flood.far[y * SIZE + x] > 0 && flood.far[y * SIZE + x] <= flood.most);
  if (animate) { const { hour, season } = daylight(city.minutes); roam(city, pets, seconds, { walkers, me: me.on ? me : null, hour, winter: season.name === 'Winter', wet, shown: unhidden }); } else aside(city, pets, wet);

  if (thief(pets, !guest && city.polis?.mess?.kind === 'fish', me.on ? me : null, animate)) { const out = [], no = chain.act('caught', [], out); pets[1].fish = pets[1].thief = false; if (!no) { keep(); show(); tell(out[0], false, true); } }

  if ($('world-box').open) { globe.draw(now, seconds); return; }
  picture.fit();
  const map = [stage.width, stage.height, picture.dpr, view.x, view.y, view.zoom, view.turn, view.tilt, city.items.length, city.next, me.on].join();
  const at = me.on ? me.goal || spot : (tool && !guided && over) || spot;
  const calls = waiting(city).map((c) => city.items.find((i) => i.id === c.home)).filter(Boolean);
  // A paused or reduced-motion city needs paint only after a visible change.
  if (!animate && !snapshot) snapshot = stillFrame(city, wishes.night);
  const water = guest ? null : sea();
  const canPay = tool && at && Object.entries(KINDS[tool].cost).every(([g, n]) => city.goods[g] >= n);
  const scene = animate ? '' : [city.mosaic?.tiles, map, tool, lane?.length, city.trips, city.polis.council?.won.length, at?.x, at?.y, spot?.x, spot?.y, wishes.signs, !guest && city.gifts?.map((g) => [g.n, g.flower, g.x, g.y]), guest?.gift?.flower, guest?.gift?.x, guest?.gift?.y, calls.map((i) => i.id), canPay, water?.key, picture.unfinished, snapshot, animals().map((a) => [a.x, a.y, a.coat]), !guest && visitors().map((g) => [g.x, g.y]), !guest && city.polis?.mess?.kind, met && now < until && met.kind, me.on && [me.x, me.y, me.way, me.goal?.x, me.goal?.y]].join('|');
  if (scene && scene === lastScene && !picture.unfinished) return;
  lastScene = scene;
  const item = at && what(city, at.x, at.y);
  const place = at && !item && (tool ? fit(city, tool, at.x, at.y) : [at.x, at.y]);
  const mark = lane || !at ? null : item ? { x: item.x, y: item.y, w: wide(item.kind) }
    : { x: place[0], y: place[1], w: tool ? wide(tool) : 1, good: tool ? !hinder(city, tool, ...place) : undefined };
  picture.draw(city, mark, [...walkers, ...busy(seconds, animate)],
    { ...wishes, reach: mark && !guest && reachOf(city, item?.kind || tool, mark.x, mark.y)?.far, signs: wishes.signs && !guest, motion: animate, time: elapsed, ghost: tool, lane, effects, calls, water, asks: city.polis.asks, gifts: seen(city), strays: animals(), guests: guest ? [] : visitors(), ring: guest ? null : ringOf(city), mess: mess(), met: met && now < until ? met : null, host: guest?.host, me: me.on && { ...me, look, role: guest ? null : roleOf(city) } });
  if (map !== lastMap) { lastMap = map; picture.map($('mini'), city, me.on && me); }
}
const globe = atlas({ city: () => city, keep, pace: () => pace, halt: () => halt(), motion: () => wishes.motion && !still.matches, light: () => daylight(Math.floor(city.minutes / 1440) * 1440 + 720), others: () => LANDS.map((_, n) => n).filter((n) => n !== landIn(city) && cityOn(n)) });
function toWorld() { box('world-box'); globe.visit(); }
$('out').addEventListener('click', toWorld);
addEventListener('pagehide', keep);
wardrobe(dress); dress(); show(); zoom(0);
if (first) { // told once, here or in the wide world
  let told = null; try { told = localStorage.getItem('dukat-world-story'); localStorage.setItem('dukat-world-story', 'told'); } catch { /* then it is told again */ }
  if (!told) { box('story-box'); if (!soul) $('story-box').addEventListener('close', () => askSoul(() => $('stage').focus({ preventScroll: true })), { once: true }); } else if (!soul) askSoul();
} else if (!soul) askSoul(() => $('stage').focus({ preventScroll: true }));
whenSoul(() => { counted = ''; show(); });
requestAnimationFrame(frame);
