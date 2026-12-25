// The page of a city to try: what is chosen, how time goes by, and the view. The rules are in city-rules.js.
import { FESTIVAL, GOALS, GOODS, GROUNDS, HOMES, KINDS, NEEDS, PLOTS, SIZE, STAGES, SWAPS, TAXES, advice, angry, build, clear, doing, feast, fit, flows, fresh, ground, hinder, joined, lacks, needed, offers, people, pile, stock, restore, room, ruined, swap, swapped, tax, wants, wide, what } from './city-rules.js';
import { daylight, nextStep, streets, suggestion, stillFrame } from './city-view.js';
import { Picture, TILTS, ZOOMS, goodIcon, person } from './city-draw.js';
import { WISHES, answers, decide, due, feels, folkOf, here as named, live, livesIn, menu, nameOf, personOf, question, reply, tie, waiting } from './folk.js';

const $ = (id) => document.getElementById(id);
const SAVE = 'dukat-city-to-try';
const PACES = [['Paused', 0, '❚❚'], ['Calm', 15, '▶'], ['Quick', 60, '▶▶'], ['Very quick', 360, '▶▶▶']]; // minutes in a second
const GROUPS = [['Homes', 'home', ['home', 'well', 'garden', 'shrine']], ['Roads', 'road', ['road']], ['Food', 'stall', ['stall', 'farm', 'fishery', 'bakery', 'granary']], ['Land', 'vineyard', ['camp', 'quarry', 'pasture', 'grove', 'vineyard', 'claypit', 'marble', 'copper', 'iron', 'gold']], ['Craft', 'pottery', ['sawmill', 'weavery', 'oilpress', 'winepress', 'pottery', 'forge', 'smithy']], ['City', 'theatre', ['quay', 'watch', 'theatre', 'temple']]];
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const long = (m) => (m < 60 ? `${m} min` : m < 1440 ? `${+(m / 60).toFixed(1)} h` : plural(+(m / 1440).toFixed(1), 'day'));
const read = () => { try { return localStorage.getItem(SAVE); } catch { return null; } };
const keep = () => { try { localStorage.setItem(SAVE, JSON.stringify(city)); return true; } catch { return false; } };

const known = (c) => { folkOf(c, Math.floor(Math.random() * 2 ** 31)); return c; };
let city = known(restore(read() || ''));
let tool = null; // the building in hand
let spot = null; // the plot that is chosen
let group = -1; // which buildings are shown
let pace = 1, resume = 1, guided = false;
let over = null; // the plot under the mouse
const still = matchMedia('(prefers-reduced-motion: reduce)');
const picture = new Picture($('stage'));
const { view } = picture;
if (city.moved) { delete city.moved; setTimeout(() => tell('The land is finer now, with room for bigger buildings. Your goods and goals came along to a new camp.', true), 400); }
if (innerWidth < 370 || innerHeight < 480) view.zoom = 2;

const WISH = 'dukat-city-wishes';
const wishes = { night: true, motion: true, signs: true, guide: true };
try {
  const saved = JSON.parse(localStorage.getItem(WISH) || '{}');
  for (const k of Object.keys(wishes)) if (typeof saved[k] === 'boolean') wishes[k] = saved[k];
} catch { /* then as they are */ }
let quiet = 0;
const tell = (text, grand) => { const t = $('told'); t.textContent = text; t.classList.toggle('grand', Boolean(grand)); t.classList.add('on'); clearTimeout(quiet); quiet = setTimeout(() => t.classList.remove('on'), grand ? 4200 : 2600); };
const el = (tag, name, ...inside) => { const e = document.createElement(tag); if (name) e.className = name; e.append(...inside); return e; };
const icon = (good, size = 52) => { const c = el('canvas'); c.width = c.height = size; c.setAttribute('aria-hidden', 'true'); goodIcon(c, good); return c; };
const face = (kind, level, size = 168) => { const c = el('canvas', 'face'); c.width = c.height = size; c.setAttribute('aria-hidden', 'true'); new Picture(c).portrait(kind, level); return c; };
const words = (el, text) => { if (el.textContent !== text) el.textContent = text; };

// ---------- what the page says ----------

const good = {}, totals = {};
for (const g of [...GOODS, 'people']) {
  const li = el('li', '', icon(g), el('span', '', cap(g)), el('b'), el('small'));
  $('goods').append(li); good[g] = li;
  if (['grain', 'lumber', 'stone', 'people'].includes(g)) {
    const total = el('b');
    $('stores').append(el('span', 'total', icon(g), el('span', 'label', cap(g)), total));
    totals[g] = total;
  }
}
$('stores').append(el('span', 'expand', '›'));

const shelf = {};
for (const [kind, k] of Object.entries(KINDS)) {
  const cost = el('span', 'cost'), prices = {}, t = el('small'), b = el('button', '', face(kind), k.name, cost, t);
  for (const [g, n] of Object.entries(k.cost)) { prices[g] = el('span', '', icon(g, 40), el('span', 'unseen', `${g} `), n === 0.25 ? '¼' : String(n)); cost.append(prices[g]); }
  b.type = 'button'; b.addEventListener('click', () => take(kind));
  shelf[kind] = { b, t, prices };
}
GROUPS.forEach(([name, kind, kinds], i) => {
  const b = el('button', '', face(kind, 4, 88), name); b.type = 'button';
  b.addEventListener('click', () => { if (kinds.length === 1) take(kinds[0]); else open(i === group ? -1 : i); });
  $('dock').append(b);
});
TAXES.forEach((t, i) => { const b = el('button', '', t.name); b.type = 'button'; b.addEventListener('click', () => { city.tax = i; tell(['No taxes. People are glad.', 'Fair taxes.', 'Heavy taxes. Twice the gold, and people grumble.'][i]); keep(); show(); }); $('taxes').append(b); });
/** Opens a group of buildings, or closes them with -1. */
function open(i) {
  guided = false; over = null; group = i;
  if (i >= 0) { tool = null; spot = null; $('tray').replaceChildren(...GROUPS[i][2].map((k) => shelf[k].b)); $('tray').scrollTop = 0; }
  show();
}
/** Takes a building in hand, or puts it down. */
function take(kind) {
  const shut = kind && (KINDS[kind].stage || 0) > city.best;
  if (shut) { tell(hinder(city, kind, 0, 0)); return; }
  guided = false; over = null; tool = tool === kind ? null : kind; group = -1; spot = null;
  show();
  if (tool) $('stage').focus({ preventScroll: true });
}

function state(i) {
  const k = KINDS[i.kind];
  if (i.kind === 'market') return 'The great market. All roads begin here, and a seller sets out from it.';
  if (i.left) return `${k.name}, ${long(Math.ceil(i.left))} of work left.`;
  if (i.kind === 'home') {
    if (ruined(i)) return 'A shack in ruins. If a seller brings food here again, people come back.';
    const d = doing(city, i), days = i.people ? i.larder.grain / (i.people * 1.2) : 3, out = [`${HOMES[i.level].name} with ${plural(i.people, 'person', 'people')}, content ${Math.round(i.mood)} of 100.`];
    if (!i.larder.grain) out.push('The larder is empty. No seller comes by, or the market has no grain.');
    else out.push(days < 1 ? 'Food for less than a day.' : `Food for ${plural(Math.min(3, Math.floor(days)), 'day')}.`);
    if (angry(i)) out.push('The people are angry.');
    if (!city.party && d.word === 'fades') out.push(`${d.homes ? 'Only one neighbour' : 'No neighbour'}, that is lonely.`);
    if (!city.party && d.word === 'crowded') out.push(`${d.homes} neighbours, that is crowded.`);
    const missing = lacks(city, i, i.level), next = HOMES[i.level + 1], wish = next ? lacks(city, i, i.level + 1) : [];
    if (missing.length) out.push(`It decays without ${missing.map((n) => NEEDS[n]).join(' and ')}.`);
    else if (next) out.push(wish.length ? `To become a ${next.name.toLowerCase()} it needs ${wish.map((n) => NEEDS[n]).join(' and ')}.` : `It is growing into a ${next.name.toLowerCase()}.`);
    const c = livesIn(city, i); if (c) out.push(`${nameOf(c)}, ${personOf(c).trade}, lives here.`);
    return out.join(' ');
  }
  if (i.kind === 'road') return i.post ? 'Sellers, guards and players turn back at this signpost. Carts go on.' : k.about;
  if (i.hurt) return `${k.name}. A troublemaker damaged it. It stands still for ${long(i.hurt)}.`;
  if (k.gives) {
    const [[good]] = Object.entries(k.gives), out = [`${k.name}. ${k.about}`];
    if (i.rest) out.push('It rests.');
    if (pile(i) >= 1) out.push(`${Math.floor(pile(i))} ${good} wait for a carrier.`);
    for (const g of Object.keys(k.takes || {})) if (stock(i, g) < 0.5) out.push(`It waits for ${g}.`);
    if (i.leg && !i.rest) out.push(i.cart ? `A cart brings it to the store in ${long(i.leg)}.` : `A worker carries it on foot, ${long(i.leg)} each way. A road all the way would let a cart do it.`);
    return out.join(' ');
  }
  if (i.kind === 'quay') return joined(city).has(i.id) ? 'Quay. Merchants are here and swap goods for goods.' : 'Quay. No road joins it to the great market, so no merchant lands here yet.';
  if (i.kind === 'stall' && !joined(city).has(i.id)) return 'Food market. No road joins it to the great market, so its seller has nothing to carry.';
  return `${k.name}. ${k.about}`;
}
let shown = '', dealt = '';
/** The card of the plot that is chosen, or of the building in hand. */
function here() {
  const item = spot && what(city, spot.x, spot.y), g = spot && ground(spot.x, spot.y);
  $('stage').setAttribute('aria-label', spot ? `City, row ${spot.y + 1}, column ${spot.x + 1}, ${GROUNDS[g.ground]}` : 'The city, seen at a slant');
  $('card').hidden = group >= 0 || (!spot && !tool);
  if ($('card').hidden) return;
  const k = tool && !item ? tool : item?.kind;
  const site = tool && spot && !item ? fit(city, tool, spot.x, spot.y) : null;
  const no = site && hinder(city, tool, ...site);
  const cost = tool && Object.entries(KINDS[tool].cost).map(([g, n]) => `${n === 0.25 ? '¼' : n} ${g}`).join(', ');
  const name = item ? (item.kind === 'home' ? (ruined(item) ? 'Ruined shack' : HOMES[item.level].name) : item.kind === 'market' ? 'Great market' : KINDS[item.kind].name) : tool ? KINDS[tool].name : GROUNDS[g.ground];
  words($('card-name'), name);
  words($('here'), item ? state(item).replace(`${name}. `, '') : !tool ? 'Nothing stands here yet.' : no || (spot ? `${GROUNDS[g.ground]} · ${cost}` : `${KINDS[tool].about} ${tool === 'road' ? 'Draw it over the land.' : 'Now choose a place.'}`));
  const preview = item || (site && !no ? { kind: tool, x: site[0], y: site[1], level: 0, people: 1, mood: 60 } : null);
  const look = [k, preview?.level, preview?.x, preview?.y, city.best, city.folk.seed, daylight(city.minutes).season.name, !!city.party,
    !!item?.hurt, !!item?.post, !!item?.rest, item && angry(item), item?.kind === 'home' && doing(city, item).word].join();
  $('face').hidden = !k;
  if (k && look !== shown) { shown = look; new Picture($('face')).portrait(k, 1, city, preview); }
  $('do').hidden = !tool || !spot || Boolean(item) || Boolean(no);
  words($('do'), 'Build here');
  $('more').hidden = Boolean(tool) || Boolean(item) || ['sea', 'forest'].includes(g?.ground);
  $('rest').hidden = !KINDS[item?.kind]?.gives || item.left > 0; words($('rest'), item?.rest ? 'Work again' : 'Let it rest');
  $('post').hidden = item?.kind !== 'road' || item.left > 0; words($('post'), item?.post ? 'Remove the signpost' : 'Set a signpost');
  $('trade').hidden = item?.kind !== 'quay' || item.left > 0 || !joined(city).has(item.id);
  const who = livesIn(city, item); $('visit').hidden = !who; if (who) words($('visit'), `Visit ${nameOf(who)}`);
  $('away').hidden = !item || item.kind === 'market';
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
  const flow = flows(city), use = wants(city), most = room(city), folk = people(city);
  for (const g of GOODS) flow[g] -= use[g];
  flow.gold += tax(city) / 24;
  for (const g of GOODS) {
    const [, , b, s] = good[g].childNodes, n = Math.floor(city.goods[g]);
    words(b, String(n)); words(s, n >= most ? 'full' : Math.abs(flow[g]) < 0.05 ? '' : `${flow[g] > 0 ? '+' : '−'}${Math.abs(flow[g]).toFixed(1)}/h`);
    good[g].classList.toggle('down', flow[g] < -0.05);
    good[g].hidden = !n && !flow[g] && GOODS.indexOf(g) > 2;
  }
  words(good.people.childNodes[2], String(folk)); words(good.people.childNodes[3], `work for ${needed(city)}`);
  words($('capacity'), `Room for ${most} of each good. Changes per hour are estimates.`);
  for (const [g, total] of Object.entries(totals)) words(total, g === 'people' ? String(folk) : String(Math.floor(city.goods[g])));
  $('stores').setAttribute('aria-label', `Stores. ${Object.entries(totals).map(([g, total]) => total.textContent + ' ' + g).join(', ')}`);
  const { day, hour, season } = daylight(city.minutes), next = STAGES[city.best + 1], events = streets(city);
  const date = `Day ${day} · ${String(Math.floor(hour)).padStart(2, '0')}:${String(city.minutes % 60).padStart(2, '0')}`;
  words($('stage-name'), STAGES[city.best].name + ' · ' + season.name);
  words($('date'), date);
  $('hall').setAttribute('aria-label', `Town hall. ${$('stage-name').textContent}. ${date}. ${events}`);
  for (const id of ['street', 'hall-street']) { $(id).hidden = !events; words($(id), events); }
  $('grown').value = next ? Math.min(1, folk / next.from) : 1;
  words($('done'), `${city.done.length}/${GOALS.length}`);
  $('goals').setAttribute('aria-label', `Goals. ${city.done.length} of ${GOALS.length} reached.`);
  words($('pace-sign'), PACES[pace][2]); words($('pace-word'), PACES[pace][0]); $('pace').setAttribute('aria-label', `Time: ${PACES[pace][0].toLowerCase()}. Press to change.`);
  $('guide').hidden = !wishes.guide; $('show-tip').hidden = wishes.guide;
  if (wishes.guide) {
    const step = nextStep(city);
    words($('next'), step.text);
    words($('hint'), step.kind ? `Find a place · ${KINDS[step.kind].name}` : step.item ? 'Visit home' : $(step.dialog).querySelector('h2').textContent);
  }
  $('tray').hidden = group < 0;
  [...$('dock').children].forEach((b, i) => { const [, , kinds] = GROUPS[i]; if (kinds.length > 1) b.setAttribute('aria-expanded', String(i === group)); b.setAttribute('aria-pressed', String(kinds.includes(tool))); });
  for (const [kind, { b, t, prices }] of Object.entries(shelf)) {
    const shut = (KINDS[kind].stage || 0) > city.best;
    b.classList.toggle('shut', shut);
    words(t, shut ? `Opens as a ${STAGES[KINDS[kind].stage].name.toLowerCase()}` : long(KINDS[kind].time));
    for (const [g, n] of Object.entries(KINDS[kind].cost)) prices[g].classList.toggle('short', city.goods[g] < n);
  }
  $('needle').dataset.turn = String(view.turn);
  here();
  call();
  if ($('folk-box').open) meetings();
  if ($('list-box').open) list();
  if ($('hall-box').open) {
    const all = city.items.filter((i) => i.kind === 'home' && !i.left);
    words($('advice'), advice(city));
    words($('almanac'), `${season.name} · ${date} · ${PACES[pace][0]}`);
    words($('grown-word'), `${plural(folk, 'person', 'people')} in ${plural(all.length, 'home')}. ${next ? `With ${next.from} people your ${STAGES[city.best].name.toLowerCase()} becomes a ${next.name.toLowerCase()}.` : 'Your city has all its buildings open.'}`);
    $('kinds').replaceChildren(...HOMES.map((k, l) => { const n = all.filter((i) => i.level === l).length; return bar(k.name, String(n), n / Math.max(1, all.length)); }));
    words($('paid'), `They bring ${tax(city).toFixed(1)} gold at midnight. Content people in fine homes give most.`);
    [...$('taxes').children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === city.tax)));
    words($('wine'), `${Math.floor(city.goods.wine)} wine in store.`);
    $('feast').disabled = !!city.party || city.goods.wine < FESTIVAL;
    words($('feast'), city.party ? 'The festival is on' : `Hold a festival, ${FESTIVAL} wine`);
  }
  if ($('swap-box').open) {
    const gone = swapped(city), list = offers(city), key = JSON.stringify([list, gone, list.map((o) => city.goods[o.give] >= o.n)]);
    words($('swap-word'), gone.length < SWAPS ? `${plural(SWAPS - gone.length, 'swap')} left today. New merchants come at midnight.` : 'No swaps left today. New merchants come at midnight.');
    if (key !== dealt) {
      dealt = key;
      $('swaps').replaceChildren(...list.map((o, k) => {
        const b = el('button', 'go', gone.includes(k) ? 'Done' : 'Swap'); b.type = 'button'; b.disabled = gone.includes(k) || gone.length >= SWAPS || city.goods[o.give] < o.n;
        b.setAttribute('aria-label', `Swap ${o.n} ${o.give} for ${o.m} ${o.get}`);
        b.addEventListener('click', () => { const no = swap(city, k); tell(no || `${o.m} ${o.get} for ${o.n} ${o.give}. A fair swap.`); keep(); show(); });
        return el('li', '', el('span', 'deal', icon(o.give), `${o.n} ${o.give}`, el('b', '', 'for'), icon(o.get), `${o.m} ${o.get}`), b);
      }));
    }
  }
  if ($('goal-box').open) $('goal-list').replaceChildren(...[...GOALS].sort((a, b) => city.done.includes(a.id) - city.done.includes(b.id)).map((g) => { const won = city.done.includes(g.id), far = won ? g.need : Math.min(g.need, g.far(city)); return bar(g.name, `${far}/${g.need}`, far / g.need, `${g.text} Gift: ${Object.entries(g.gift).map(([k, n]) => `${n} ${k}`).join(', ')}.`, won); }));
}
/** The small sign that somebody wants to speak. */
let caller = '';
function call() {
  const all = waiting(city), c = all[0];
  $('calls').hidden = !c;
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
  const at = document.activeElement?.closest('#folk li')?.dataset.who;
  words($('folk-word'), all.length ? `${plural(all.length, 'person', 'people')} with a name ${all.length === 1 ? 'lives' : 'live'} here. They decide for themselves.` : 'Nobody yet. The first one comes when ten people live here.');
  $('folk').replaceChildren(...all.map((c) => {
    const p = personOf(c), pic = el('canvas'), n = c.now, bonds = (good) => all.filter((o) => o !== c && (good ? tie(city, c, o) > 0 : tie(city, c, o) < 0)).map(nameOf);
    pic.width = pic.height = 128; pic.setAttribute('aria-hidden', 'true'); person(pic, p.look);
    const about = [c.sails ? 'Leaves on the next ship.' : c.wish ? `Wishes for ${WISHES[c.wish.id].text}${c.wish.promised ? ', and you promised it' : ''}.` : '', bonds(true).length ? `Friends with ${bonds(true).join(' and ')}.` : '', bonds(false).length ? `At odds with ${bonds(false).join(' and ')}.` : ''].filter(Boolean).join(' ');
    const rest = el('div', 'rest'), li = el('li', '', pic, el('div', '', el('h3', '', p.name), el('p', 'quiet', `${cap(p.trade)}, ${feels(c)}`)), rest);
    li.dataset.who = c.id;
    if (n) rest.append(el('p', 'said', n.words));
    if (n?.own) rest.append(el('p', 'quiet small', 'In the words of the language model on this computer. They can be wrong.'));
    if (n?.say) rest.append(el('p', 'you', `You: ${n.say}.`), el('p', 'said', n.end));
    if (about) rest.append(el('p', 'quiet', about));
    const can = answers(c);
    if (can.length) rest.append(el('div', 'acts', ...can.map((a) => { const b = el('button', '', a.say); b.type = 'button'; b.setAttribute('aria-label', `${a.say}, to ${p.name}`); b.addEventListener('click', () => { reply(city, c, a.id); keep(); show(); const h = $('folk').querySelector(`[data-who="${c.id}"] h3`); h.tabIndex = -1; h.focus({ preventScroll: true }); h.closest('li').scrollIntoView({ block: 'nearest' }); }); return b; })));
    return li;
  }));
  $('tales').replaceChildren(...(f.log.length ? f.log.slice(-15).reverse().map((l) => el('li', '', el('b', '', `Day ${day(l.at)}: `), l.text)) : [el('li', 'quiet', 'Nothing yet.')]));
  if (at) { const li = $('folk').querySelector(`[data-who="${at}"]`); (li?.querySelector('button') || $('folk-title')).focus({ preventScroll: true }); }
}
function list() {
  const at = document.activeElement?.dataset.item;
  $('list').replaceChildren(...city.items.filter((i) => i.kind !== 'road').map((i) => {
    const li = document.createElement('li'), p = document.createElement('p'), b = document.createElement('button');
    li.className = 'row block'; p.textContent = state(i); b.type = 'button'; b.textContent = 'Go there'; b.dataset.item = i.id;
    b.addEventListener('click', () => { shut(); guided = false; tool = null; group = -1; spot = { x: i.x, y: i.y }; picture.go(i.x + wide(i.kind) / 2, i.y + wide(i.kind) / 2); show(); $('stage').focus(); });
    li.append(p, b); return li;
  }));
  if (at) $('list').querySelector(`[data-item="${at}"]`)?.focus();
}

// ---------- what the player does ----------

function put() {
  if (!tool) { if (spot && !what(city, spot.x, spot.y)) open(0); return; }
  if (!spot || what(city, spot.x, spot.y)) return;
  const [x, y] = fit(city, tool, spot.x, spot.y), no = build(city, tool, x, y);
  if (no) tell(no); else if (tool !== 'road') flash('done', x, y, wide(tool));
  if (!no && guided) {
    guided = false; spot = null; tool = null; over = null;
    show(); $(wishes.guide ? 'suggest' : 'show-tip').focus({ preventScroll: true });
  } else show();
  keep();
}
function drop() {
  const item = spot && what(city, spot.x, spot.y);
  if (!item) return;
  const no = clear(city, item); tell(no || `${KINDS[item.kind].name} taken away. ${item.kind === 'road' ? '' : 'Some of the goods came back.'}`);
  if (!no) flash('fall', item.x, item.y, wide(item.kind));
  keep(); show();
  if (document.activeElement === document.body) $('stage').focus();
}
const off = () => { guided = false; over = null; tool = null; spot = null; group = -1; show(); $('stage').focus(); };
$('do').addEventListener('click', put); $('away').addEventListener('click', drop); $('post').addEventListener('click', () => { const i = spot && what(city, spot.x, spot.y); if (i) { i.post = !i.post; keep(); show(); } }); $('rest').addEventListener('click', () => { const i = spot && what(city, spot.x, spot.y); if (i) { i.rest = !i.rest; keep(); show(); } }); $('more').addEventListener('click', () => open(0)); $('card-off').addEventListener('click', off);
$('pace').addEventListener('click', () => { pace = (pace + 1) % PACES.length; show(); });

// ---------- the bar and its boxes ----------

const shut = () => { for (const d of document.querySelectorAll('dialog[open]')) d.close(); };
const box = (id) => { shut(); $(id).showModal(); show(); $(id).scrollTop = 0; };
$('suggest').addEventListener('click', () => {
  const step = nextStep(city);
  if (step.dialog) { box(step.dialog); return; }
  over = null; group = -1; tool = step.kind || null; guided = !!tool;
  spot = tool ? suggestion(city, tool) : { x: step.item.x, y: step.item.y };
  if (spot) {
    const [x, y] = tool ? fit(city, tool, spot.x, spot.y) : [spot.x, spot.y];
    const half = wide(tool || step.item.kind) / 2;
    picture.go(x + half, y + half);
  } else tell('Choose a place on the map.');
  show(); $('card').scrollTop = 0;
  $('stage').focus({ preventScroll: true });
});
$('menu').addEventListener('click', () => { words($('menu-word'), keep() ? 'Saved. This browser keeps the city.' : 'Saving is off. This city lasts until you leave.'); box('menu-box'); });
$('calls').addEventListener('click', () => { box('folk-box'); $('folk-box').scrollTop = 0; });
$('visit').addEventListener('click', () => { const c = livesIn(city, spot && what(city, spot.x, spot.y)); box('folk-box'); $('folk').querySelector(`[data-who="${c?.id}"]`)?.scrollIntoView({ block: 'center' }); });
$('trade').addEventListener('click', () => box('swap-box'));
$('hall').addEventListener('click', () => box('hall-box')); $('goals').addEventListener('click', () => box('goal-box'));
for (const b of document.querySelectorAll('[data-open]')) b.addEventListener('click', () => box(b.dataset.open));
for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', shut);
for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', (e) => { if (e.target !== d) return; const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); });
function preference(k, value) {
  wishes[k] = value; $(`set-${k}`).checked = value;
  try { localStorage.setItem(WISH, JSON.stringify(wishes)); } catch { /* until the page is closed */ }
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
$('feast').addEventListener('click', () => { const no = feast(city); tell(no || 'The festival begins!', !no); if (!no) shut(); keep(); show(); });
const JOINED = 'dukat-practice-connected'; // the other pages open the wallet by themselves while this is kept
try { $('logout').hidden = !localStorage.getItem(JOINED); } catch { /* nobody is logged in */ }
$('logout').addEventListener('click', () => { keep(); localStorage.removeItem(JOINED); $('logout').hidden = true; words($('menu-word'), 'Logged out. Your wallet stays safe in Keplr, and the city is saved.'); });
$('again').addEventListener('click', () => box('reset-box'));
$('replace-city').addEventListener('click', () => {
  city = known(fresh()); walkers.length = effects.length = 0; places.clear(); before = null;
  picture.go(50, 46); shut(); off(); tell('A new camp', true); keep();
});
const turn = (by) => { view.turn = (view.turn + by + 4) % 4; tell(`North is ${['up', 'on the right', 'down', 'on the left'][view.turn]}.`); show(); };
const zoom = (by) => { view.zoom = Math.max(0, Math.min(ZOOMS.length - 1, view.zoom + by)); $('closer').disabled = view.zoom === ZOOMS.length - 1; $('farther').disabled = !view.zoom; };
const tilt = () => { view.tilt = (view.tilt + 1) % TILTS.length; tell(['Seen from low down.', 'Seen at a slant.', 'Seen from high up.'][view.tilt]); };
const north = () => turn(-view.turn);
$('left').addEventListener('click', () => turn(-1)); $('right').addEventListener('click', () => turn(1)); $('north').addEventListener('click', north);
$('closer').addEventListener('click', () => zoom(1)); $('farther').addEventListener('click', () => zoom(-1)); $('tilt').addEventListener('click', tilt);

const stage = $('stage');
const pointers = new Map();
let moved = 0, spread = 0, mid = null, drawing = false;
const point = (e) => { const r = stage.getBoundingClientRect(); return [(e.clientX - r.left) * picture.dpr, (e.clientY - r.top) * picture.dpr]; };
/** Draws the road on to the plot under the finger, without gaps. */
function pave(at) {
  const from = spot || { x: at[0], y: at[1] }; let { x, y } = from, no = null;
  for (;;) {
    if (!what(city, x, y)) no = build(city, 'road', x, y) || no;
    if (x === at[0] && y === at[1]) break;
    if (x !== at[0]) x += Math.sign(at[0] - x); else y += Math.sign(at[1] - y);
  }
  spot = { x: at[0], y: at[1] };
  if (no) tell(no);
}
stage.addEventListener('pointerdown', (e) => {
  stage.setPointerCapture(e.pointerId); pointers.set(e.pointerId, point(e));
  if (pointers.size === 1) { moved = 0; drawing = tool === 'road'; if (drawing) { const at = picture.pick(...point(e)); spot = at && { x: at[0], y: at[1] }; } } else { moved = 99; spread = 0; mid = null; drawing = false; }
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
const up = (e) => {
  if (!pointers.delete(e.pointerId)) return;
  mid = null;
  if (drawing && moved > 6) { drawing = false; keep(); show(); return; }
  if (e.type !== 'pointerup' || moved > 6) return;
  const at = picture.pick(...point(e));
  if (!at) { off(); return; }
  const same = spot && at[0] === spot.x && at[1] === spot.y;
  spot = { x: at[0], y: at[1] }; group = -1;
  if (tool && ((!guided && e.pointerType === 'mouse') || same || tool === 'road')) put();
  show();
};
stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
stage.addEventListener('pointerleave', () => { over = null; });
let rolled = 0;
stage.addEventListener('wheel', (e) => { e.preventDefault(); if (Date.now() - rolled > 180) { rolled = Date.now(); zoom(e.deltaY < 0 ? 1 : -1); } }, { passive: false });
stage.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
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
    const act = { Enter: put, ' ': put, Delete: drop, Backspace: drop, q: () => turn(-1), e: () => turn(1), n: north, p: () => { if (pace) { resume = pace; pace = 0; } else pace = resume; show(); }, '+': () => zoom(1), '=': () => zoom(1), '-': () => zoom(-1), t: tilt, b: () => { open(0); $('tray').querySelector('button').focus(); }, Escape: off }[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (!act) return;
    act();
  }
  e.preventDefault();
});
$('mini').addEventListener('click', (e) => { const r = $('mini').getBoundingClientRect(), k = $('mini').width / r.width; picture.go(...picture.spot($('mini'), (e.clientX - r.left) * k, (e.clientY - r.top) * k)); });

// ---------- time ----------

const walkers = [];
const COATS = ['#D8733A', '#3F8F86', '#7A5AA0', '#FFF2D8', '#3B7EA8'];
function stroll(seconds) {
  const roads = city.items.filter((i) => i.kind === 'road' && !i.left), wish = Math.min(18, Math.floor(roads.length / 6), Math.floor(people(city) / 24));
  while (walkers.length > wish) walkers.pop();
  while (walkers.length < wish) { const r = roads[Math.floor(Math.random() * roads.length)]; walkers.push({ x: r.x + 0.5, y: r.y + 0.5, to: null, coat: COATS[walkers.length % 5], load: walkers.length % 3 === 0 }); }
  named(city).forEach((c, i) => { if (walkers[i]) walkers[i].coat = personOf(c).look[1]; });
  if (!walkers.length) return;
  const on = new Set(roads.map((r) => r.y * SIZE + r.x));
  for (const a of walkers) {
    if (!a.to) {
      const x = Math.floor(a.x), y = Math.floor(a.y), ways = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([u, v]) => x + u >= 0 && x + u < SIZE && on.has((y + v) * SIZE + x + u));
      const on2 = ways.filter(([u, v]) => !a.last || u !== -a.last[0] || v !== -a.last[1]), way = (on2.length ? on2 : ways)[Math.floor(Math.random() * (on2.length || ways.length))];
      if (!way) { const r = roads[Math.floor(Math.random() * roads.length)]; a.x = r.x + 0.5; a.y = r.y + 0.5; continue; }
      a.last = way; a.to = [x + way[0] + 0.5, y + way[1] + 0.5];
    }
    const dx = a.to[0] - a.x, dy = a.to[1] - a.y, far = Math.hypot(dx, dy), step = seconds * 2.7;
    if (far <= step) { [a.x, a.y] = a.to; a.to = null; } else { a.x += dx / far * step; a.y += dy / far * step; }
  }
}
/** Sellers, guards and troublemakers glide from the plot where they were to the one where the rules have them. */
const places = new Map();
const LOOKS = { seller: '#2F8F83', guard: '#3B4F8A', trouble: '#5A2430', player: '#C8553D', carrier: '#B0713A' };
const LOADS = { fish: '#8FB9CE', wool: '#FFFDF6', cloth: '#D8455A', clay: '#B5734A', vases: '#D8733A', grain: '#E9B23C', bread: '#DB9A4B', lumber: '#B27A45', planks: '#E8BE86', stone: '#B9B2A5', grapes: '#8B4A9C', wine: '#7A2F5B', olives: '#7D8F35', oil: '#D5CE6A', marble: '#FFFFFF', copper: '#D07A3E', bronze: '#C58A2B', iron: '#808896', tools: '#AEB6C4', gold: '#FFD23F' };
function busy(seconds, motion) {
  const out = [], here = new Set();
  for (const w of city.walkers) {
    const [x, y] = w.trail.at(-1), to = [x + 0.5, y + 0.5], key = w.kind + w.from;
    let at = places.get(key); if (!at) places.set(key, at = [...to]);
    const dx = to[0] - at[0], dy = to[1] - at[1], far = Math.hypot(dx, dy), step = seconds * PLOTS * PACES[pace][1] / (w.kind !== 'carrier' ? 10 : w.cart ? 5 : 15) * (far > 4 ? 2 : 1);
    if (!motion || far <= step || far > 18) [at[0], at[1]] = to; else { at[0] += dx / far * step; at[1] += dy / far * step; }
    if (far > 0.01) at.way = [dx / far, dy / far];
    here.add(key); out.push({ x: at[0], y: at[1], coat: LOOKS[w.kind], kind: w.kind, trail: w.trail, cart: w.cart, way: at.way || [0, 1], load: w.load && LOADS[Object.keys(w.load)[0]] });
  }
  for (const key of places.keys()) if (!here.has(key)) places.delete(key);
  return out;
}
/** A Pip on this computer may decide for the citizens and find their words. The game's own rule does it where there is none. */
const near = ['127.0.0.1', 'localhost'].includes(location.hostname);
let rests = 0, thinks = false;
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
  const now = new Map(city.items.map((i) => [i.id, [i.level, i.left > 0]]));
  if (before) {
    for (const i of city.items) {
      const was = before.items.get(i.id); if (!was) continue;
      if (was[1] && !i.left && i.kind !== 'road') flash('done', i.x, i.y, wide(i.kind));
      if (i.level > was[0]) flash('grow', i.x, i.y, 3); else if (i.level < was[0]) flash('fall', i.x, i.y, 3);
      if (i.kind === 'home' && i.level && i.mood >= 35 && city.tax && Math.floor(city.minutes / 1440) > before.day) flash('gold', i.x, i.y, 3);
    }
  }
  before = { items: now, day: Math.floor(city.minutes / 1440) };
}
let lastScene = '', lastMap = '', changed = true, elapsed = 0, snapshot = '';
let last = performance.now(), owed = 0, drawn = 0, fresher = 0, saved = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (now - drawn < 45 || document.hidden) return;
  const seconds = Math.max(0, Math.min(0.25, (now - last) / 1000));
  last = drawn = now;
  owed += seconds * PACES[pace][1];
  const minutes = Math.floor(owed / 5) * 5;
  if (minutes) {
    owed -= minutes; changed = true; snapshot = '';
    const slow = near && Date.now() > rests, news = live(city, minutes, slow || thinks);
    if (slow) think();
    moments();
    if (news.length) {
      const big = news.find((n) => /is now a|Goal reached|great temple is/.test(n));
      tell(big || news.at(-1), big); fresher = 0;
    }
  }
  if (changed && now - fresher > 250) { fresher = now; changed = false; show(); }
  if (pace && now - saved > 5000) { saved = now; keep(); }
  const animate = wishes.motion && !still.matches && !!pace;
  if (animate) { elapsed += seconds; stroll(seconds); }
  else { walkers.length = 0; effects.length = 0; }
  while (effects.length && elapsed - effects[0].at > 1.9) effects.shift();

  picture.fit();
  const map = [stage.width, stage.height, picture.dpr, view.x, view.y, view.zoom, view.turn, view.tilt, city.items.length, city.next].join();
  const at = (tool && !guided && over) || spot;
  const calls = waiting(city).map((c) => city.items.find((i) => i.id === c.home)).filter(Boolean);
  // A paused or reduced-motion city needs paint only after a visible change.
  if (!animate && !snapshot) snapshot = stillFrame(city, wishes.night);
  const canPay = tool && at && Object.entries(KINDS[tool].cost).every(([g, n]) => city.goods[g] >= n);
  const route = spot && what(city, spot.x, spot.y)?.route;
  const scene = animate ? '' : [map, tool, at?.x, at?.y, spot?.x, spot?.y, wishes.signs, calls.map((i) => i.id), route, canPay, snapshot].join('|');
  if (scene && scene === lastScene) return;
  lastScene = scene;
  const item = at && what(city, at.x, at.y);
  const place = at && !item && (tool ? fit(city, tool, at.x, at.y) : [at.x, at.y]);
  const mark = !at ? null : item ? { x: item.x, y: item.y, w: wide(item.kind) }
    : { x: place[0], y: place[1], w: tool ? wide(tool) : 1, good: tool ? !hinder(city, tool, ...place) : undefined };
  picture.draw(city, mark, [...walkers, ...busy(seconds, animate)], route,
    { ...wishes, motion: animate, time: elapsed, ghost: tool, effects, calls });
  if (map !== lastMap) { lastMap = map; picture.map($('mini'), city); }
}
addEventListener('pagehide', keep);
show(); zoom(0);
requestAnimationFrame(frame);
