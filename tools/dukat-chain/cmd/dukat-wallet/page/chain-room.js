// The player's cities on lands of the chain, as the city's page shows them (docs/CITY-ON-CHAIN.md). The city is played here,
// in the browser. Each building is a transaction at once, one after the other in the order of the player, and the city plays
// on meanwhile. Everything else is written down (moves.js) and goes along with the next one, or with a save. What the chain
// then says counts: if it refuses a step, the page takes it back, and all that was played after it.
import { act as play, begin, counted, finished, logOf, movesIn } from './moves.js';
import { alike, found, revive, turnAt } from './chain-city.js';
import { KINDS, STAGES, landFrom, people, settleOn } from './city-rules.js';
import { landscape } from './city-draw.js';

const DAY = 1440, KEPT = 'dukat-land', MOST = 20, // so many steps may be on their way at once
  BUILDS = new Set(['build', 'goOn', 'clear']);
const WAIT = 'Steps of yours are on their way into a block. One moment.', HELD = 'A step of yours is not in a block yet. Look under “Not taken in”.', MANY = `${MOST} steps are on their way into a block. One moment.`;
const $ = (id) => document.getElementById(id);
const words = (e, text) => { if (e.textContent !== text) e.textContent = text; };
const el = (tag, name, ...inside) => { const e = document.createElement(tag); if (name) e.className = name; e.append(...inside); return e; };
const button = (text, does, go) => { const b = el('button', go ? 'go' : '', text); b.type = 'button'; b.addEventListener('click', does); return b; };
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** The road of a transaction (sign.js) is loaded when it is needed, so the city also opens without a wallet. */
const wallet = () => import('./sign.js');

/**
 * `page` is what the city's page lends: city() and whose() (the player's own city, also while they visit somebody), enter(city),
 * show(), tell(text, grand), box(id), and busy() if the player is on a visit.
 */
export function chainRoom(page) {
  let on = null; // the land that is played: { key, address, planet, land, title, fee, days, ahead, saves, from, turn, due }
  // What waits for its block, in the order of the player: { log, before, after, builds, what }. `before` is the city before it.
  let queue = [], signs = false, busy = false, trouble = null, batch = null; // trouble: { text, undo, unclear }
  let mark = 0; // since when the last step is in a block
  let listing = 0, sure = false, full = false, slip = ''; // slip: what the chain refused, or why going back did not work
  const own = () => page.whose(), chained = () => Boolean(on && own().chain);
  const coins = () => { const n = Math.round(parseFloat(on.fee) * 100); return plural(n, 'groš', 'groše'); };
  const frozen = () => busy || Boolean(trouble?.undo || trouble?.unclear);
  /** A new number for the city's luck counts only some days after the block that draws it. Until the page has it, it plays up to that day. */
  const turning = (city) => { if (!on.turn) return; if (!city.turn && city.minutes <= on.turn.at) city.turn = { ...on.turn }; if (on.due === on.turn.at) on.due = null; };
  const snap = () => ({ city: JSON.stringify(own()), log: [...logOf()], since: counted() });
  /** How much time that is, in words. */
  const span = (m) => (m < 60 ? `${m} minutes` : m < DAY ? plural(Math.round(m / 60), 'hour') : plural(+(m / DAY).toFixed(1), 'day'));
  const base64 = (bytes) => btoa(bytes.reduce((s, b) => s + String.fromCharCode(b), ''));

  /** Keeps what was played since the last save in this browser. A step that no block has yet is not kept, and nothing after it. */
  function store() {
    const now = queue[0]?.before || snap();
    try { localStorage.setItem(on.key, JSON.stringify({ saves: on.saves, from: on.from, ...now, city: JSON.parse(now.city) })); return true; } catch { return false; }
  }
  const kept = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  const keyOf = (me, v) => [KEPT, me.chainId, me.address, v.planet, v.land].join('-');
  const nameOf = (v) => v.name[0].toUpperCase() + v.name.slice(1), titleOf = (v) => `${nameOf(v)}${v.place ? `, ${v.place}` : ''}`;
  const seedOf = (v) => (v.city ? revive({ planet: v.planet, land: v.land }, v.city) : found({ planet: v.planet, land: v.land }, v.seed));

  /** Begins to play a land, from this browser if it holds what came after the last save, or else from the chain. */
  function go(me, v, all) {
    const fresh = seedOf(v); if (!fresh) { page.tell('This page is older than that city. Start "dukat-wallet page" again.'); return; }
    page.leave();
    const key = keyOf(me, v), old = kept(key), mine = old && old.saves === v.saves && old.from === fresh.minutes && Array.isArray(old.log) && revive(fresh.chain, old.city);
    on = { key, address: me.address, planet: v.planet, land: v.land, title: titleOf(v), fee: all.fee, days: all.days, ahead: all.ahead, saves: v.saves, from: fresh.minutes, turn: v.city?.turn || null, due: null };
    trouble = batch = null; queue = []; mark = 0; turning(mine || fresh); sure = full = false; settleOn(landFrom(v.kinds, v.heights));
    if (mine) begin(mine, old.log, old.since); else begin(fresh);
    page.enter(mine || fresh); store();
    page.tell(old && !mine && old.log?.length ? 'The chain has a newer city than this browser, and that one counts.' : on.title, true);
  }
  async function look({ ask }) {
    const { lands: [v] } = await ask(`cities?address=${encodeURIComponent(on.address)}&planet=${on.planet}&land=${on.land}`);
    if (!v) throw new Error('This land is not in your wallet any more.');
    return v;
  }
  /** Puts a step at the end of what waits. The city plays on. */
  function push(step) {
    const city = own(); slip = ''; queue.push({ ...step, log: finished(city), after: JSON.stringify(city) }); begin(city);
    if (!city.turn && !on.due) on.due = turnAt(city.minutes, on.ahead);
    store(); page.show(); work();
  }
  /** The first step is in a block. The chain's city has to be the one that the page had then. */
  function taken(v) {
    const [step] = queue, city = own(); Object.assign(on, { saves: v.saves, from: v.city.minutes, turn: v.city.turn || null }); trouble = null; full = false; mark = Date.now();
    if (alike(JSON.parse(step.after), v.city)) { queue.shift(); turning(city); } else {
      queue = []; batch &&= {}; const next = seedOf(v); if (city.mosaic) next.mosaic = city.mosaic; if (city.gifts) next.gifts = city.gifts;
      on.due = null; begin(next); page.enter(next); page.tell('The chain has another city than this page, and that one counts.');
    }
    store(); setTimeout(() => page.show(), 3100);
  }
  /** Goes back to the city before the first step that waits, or before `step`. What came after it goes too. */
  function back(to) { const city = JSON.parse(to.city); queue = []; batch &&= {}; trouble = null; on.due = null; turning(city); begin(city, to.log, to.since); page.enter(city); store(); }
  /** The chain says no to the first step. */
  function refused(text) {
    const [step, next] = queue, more = queue.length - 1;
    if (step.builds) { back(step.before); slip = `Not taken in: ${step.what}. ${text} It is taken back${more ? `, and ${plural(more, 'later step')} with it` : ''}.`; page.tell(slip); return; }
    // A save changes nothing in the city, so what was in it only waits for the next one.
    const now = next ? next.before : snap(), log = [...step.log, ...now.log];
    if (next) back({ ...now, log }); else { queue = []; on.due = null; begin(own(), log, now.since); store(); }
    trouble = { text: next ? `${text} What you built after that save is taken back.` : text }; if (!page.busy()) { page.box('save-box'); $('save-again').focus(); }
  }
  /** Hands in the first step: with the key of the day on this computer, or with the wallet, which lets such a key act from then on. */
  async function hand(road, step) {
    const what = { planet: on.planet, land: on.land, number: on.saves, log: base64(step.log) }, out = await road.ask('cities', { address: on.address, step: what });
    if (out.refused) return road.sentence(out.refused);
    if (!out.ended) return null;
    const me = await road.account();
    if (!me) throw new Error('Your wallet is not here. Open this page in the Dukát app, or in a browser with Keplr.');
    if (me.address !== on.address) throw new Error('This land belongs to another account of your wallet. Switch back to it, then try again.');
    signs = true; page.tell('Your wallet asks you to sign once. Then your steps go in by themselves for a day.'); page.show();
    try { const { result } = await road.sign(me, { do: 'save_city', appoint: true, ...what }); return result.code ? road.sentence(result.error) : null; } finally { signs = false; }
  }
  let working = false;
  /** Hands in one step after the other, until none waits. */
  async function work() {
    if (working) return; working = true;
    try {
      const land = on, road = await wallet();
      while (on === land && queue.length && !trouble) {
        const [step] = queue; let text = null;
        try {
          const late = step.unclear && await look(road); // it may have come in after all
          if (late && late.saves > on.saves) { taken(late); page.show(); continue; }
          const no = await hand(road, step), now = await look(road).catch((e) => { if (no) return null; throw e; });
          if (no && !(now?.saves > on.saves)) { refused(no); page.show(); continue; } // with more saves there, somebody has played on elsewhere
          taken(now);
        } catch (e) {
          text = e.message; let unclear = false;
          try { const v = await look(road); if (v.saves > on.saves) { taken(v); text = null; } } catch { unclear = true; text = `${text} It is not clear if the chain has it. “Try again” looks first.`; }
          if (text) { step.unclear = true; trouble = { text, undo: step.builds ? step.before : null, unclear }; }
        }
        page.show(); if (text && !page.busy()) { page.box('save-box'); $('save-again').focus(); }
      }
    } finally { working = false; }
  }
  /** The player tries again what was not taken in. */
  function again() { if (busy || !trouble) return; trouble = null; slip = ''; if (queue.length) work(); else save(); page.show(); }
  function save() { if (busy || !finished(own()).length) return; sure = false; slip = ''; trouble = null; push({ before: snap() }); }
  /** Goes back to how the city was before the step that was not taken in. */
  function takeBack() { if (busy || working || !trouble?.undo || trouble.unclear) return; back(queue[0].before); page.shut(); page.tell('Taken back. It cost nothing.'); }
  /** Drops everything since the last save. */
  async function reset() {
    if (queue.length) return; if (!sure) { sure = true; paint(); return; }
    sure = false; busy = 'look'; slip = ''; paint();
    try { const v = await look(await wallet()); trouble = null; full = false; Object.assign(on, { saves: v.saves, from: (v.city || seedOf(v)).minutes, turn: v.city?.turn || null, due: null }); const next = seedOf(v); begin(next); page.enter(next); store(); page.tell('This is your city as the chain has it.'); } catch (e) { slip = e.message; }
    busy = false; page.show();
  }

  /** What the player holds, one land each. With `to` the player goes there at once. */
  async function list(to = null) {
    const turn = ++listing, say = (text) => words($('land-word'), text), go1 = $('land-show');
    go1.disabled = true; words($('land-no'), ''); say('Looking at your wallet…');
    try {
      const road = await wallet(), me = await road.account(); if (turn !== listing) return;
      if (!me) { say('Lands belong to a wallet. Open this page in the Dukát app, or in a browser with Keplr.'); return; }
      const all = await road.ask(`cities?address=${encodeURIComponent(me.address)}`); if (turn !== listing) return;
      const there = to && all.lands.find((v) => v.planet === to.planet && v.land === to.land); if (there && !(there.asleep && !there.saves) && !page.held()) { say(''); go(me, there, all); return; }
      say(to ? 'This land is not in your wallet, or its camp sleeps under water.' : all.lands.length ? `${plural(all.lands.length, 'land')} in your wallet.` : 'There is no land in your wallet yet. You win one on a walk through Lanterntide.');
      $('lands').replaceChildren(...all.lands.map((v) => {
        const pic = el('canvas'), here = on && own().chain && on.key === keyOf(me, v), old = kept(keyOf(me, v)), stage = v.city && `${STAGES[v.city.best].name} · ${plural(people(v.city), 'person', 'people')} · ${plural(v.saves, 'save')}`;
        pic.width = pic.height = 144; pic.setAttribute('aria-hidden', 'true'); landscape(pic, landFrom(v.kinds, v.heights), v.city?.items);
        const b = button(v.city ? 'Go to this city' : 'Begin a city here', () => { if (page.held()) return; go(me, v, all); }, true); b.setAttribute('aria-label', `${b.textContent}, ${titleOf(v)}`);
        return el('li', '', pic, el('div', '', el('h3', '', nameOf(v)), el('p', 'quiet', [v.place, stage || 'No city yet'].filter(Boolean).join(' · '))), el('div', 'rest',
          ...(old?.log?.length && old.saves === v.saves ? [el('p', '', 'This browser holds more than the last save.')] : []),
          here ? el('p', 'quiet', 'You are here.') : v.asleep && !v.saves ? el('p', 'quiet', 'Its camp sleeps under water. Build a new one higher up first, in Lanterntide.') : el('div', 'acts', b)));
      }));
    } catch (e) { if (turn === listing) { say(''); words($('land-no'), e.message); } } finally { if (turn === listing) { go1.disabled = false; words(go1, 'Look again'); } }
  }

  /** The button on the picture and its box. */
  function paint() {
    const here = chained(); $('saving').hidden = !here; $('practice').hidden = here; $('out').hidden = here; $('again').hidden = here; $('show-city').hidden = here;
    for (const e of document.querySelectorAll('[data-only]')) e.hidden = (e.dataset.only === 'chain') !== here;
    if (!here) return;
    const city = own(), log = finished(city), gone = city.minutes - on.from, moves = movesIn(logOf()), open = log.length > 0;
    const way = queue.length, fresh = Date.now() - mark < 3000;
    words($('saving'), busy ? 'Looking…' : trouble ? 'Not taken in' : signs ? 'Please sign' : way ? `Writing down ${way}…` : full ? 'Save to go on' : fresh ? 'In a block ✓' : open ? `Save, ${coins()}` : 'Saved'); $('saving').classList.toggle('go', !busy && Boolean(trouble || full));
    if (!$('save-box').open) return;
    words($('save-title'), on.title);
    words($('save-word'), busy === 'look' ? 'Looking at the chain…' : trouble?.undo ? `Your step is not in a block yet, and the city waits: ${queue[0].what}.${way > 1 ? ` ${plural(way - 1, 'later step')} would be taken back with it.` : ''}` : way ? `${plural(way, 'step')} of yours ${way === 1 ? 'is' : 'are'} on the way into a block. You can play on.` : `${on.saves ? `Saved ${plural(on.saves, 'time')} so far.` : 'The chain has no city here yet. Your first step founds it.'} ${open ? `Not saved yet: ${[gone && span(gone), moves && plural(moves, 'decision')].filter(Boolean).join(' and ')}.` : on.saves ? 'Everything is saved.' : ''}`.trim());
    words($('save-no'), trouble?.text || slip); $('save-no').hidden = !$('save-no').textContent;
    words($('save-price'), `Each building and each save costs ${coins()}, and the network’s fee, about a tenth of that. Your wallet signs once a day: it lets a key on this computer hand your steps in, which can do nothing else.`);
    words($('save-full'), full ? `One save holds ${on.days} days. Time stands still until you save.` : ''); $('save-full').hidden = !full;
    const no = Boolean(trouble); $('save-now').hidden = no; $('save-again').hidden = !no; $('save-undo').hidden = busy || !trouble?.undo || trouble.unclear;
    $('save-now').disabled = busy || way > 0 || !open; $('save-again').disabled = busy;
    $('save-back').hidden = way > 0 || !open || !on.saves; $('save-back').disabled = busy; words($('save-back'), sure ? 'Yes, drop what is not saved' : 'Go back to the last save');
  }
  $('land-show').addEventListener('click', () => list()); $('save-now').addEventListener('click', save); $('save-undo').addEventListener('click', takeBack); $('save-back').addEventListener('click', reset);
  $('save-again').addEventListener('click', again); $('save-box').addEventListener('close', () => { sure = false; });

  return {
    paint, list, store, chained,
    /** What the card of a place says while steps are on their way. */
    news: () => (chained() && queue.length && !trouble ? `${plural(queue.length, 'step')} on the way into a block. ` : ''),
    price: () => (chained() ? `, ${coins()}` : ''),
    name: () => on.title,
    /** Why the player can't leave the city now, or null. */
    held: () => (!chained() ? null : trouble?.undo || trouble?.unclear ? HELD : busy || queue.length ? WAIT : null),
    leave() { if (chained()) store(); on = null; queue = []; trouble = null; listing++; },
    /** Does a move. Returns why not, or null. */
    act(name, args, out) {
      const city = page.city(); if (!city.chain) return play(city, name, args, out);
      if (busy) return WAIT; if (frozen()) return HELD;
      if (!BUILDS.has(name)) return batch ? WAIT : play(city, name, args, out);
      if (queue.length >= MOST) return MANY;
      const what = name === 'build' ? KINDS[args[0]].name.toLowerCase() : name === 'clear' ? 'taking something away' : 'the next part of the temple';
      const before = batch?.before || snap(), no = play(city, name, args, out); if (no) return no;
      if (batch) Object.assign(batch, { before, what }); else push({ before, what, builds: true });
      return null;
    },
    /** A road or a wall that is laid in one go is one transaction. Time stands still from start() to end(). */
    start() { if (chained() && !frozen()) batch = {}; },
    end() { const { before, what } = batch || {}; batch = null; if (before) push({ before, what, builds: true }); },
    /** How many of these minutes may go by. */
    time(minutes) {
      if (!chained()) return minutes; if (frozen() || batch) return 0;
      const left = on.from + on.days * DAY - own().minutes; if (left <= 0 && !full && !queue.length) { full = true; page.tell(`One save holds ${on.days} days. Save, and time goes on.`, true); page.show(); }
      return Math.min(minutes, Math.max(0, left), on.due ? Math.max(0, on.due - own().minutes) : Infinity);
    },
    /** Another tab has played on this land. */
    heard(key) {
      if (!chained() || key !== on.key || frozen() || batch || queue.length) return; const old = kept(key), city = old && revive(own().chain, old.city); if (!city) return;
      Object.assign(on, { saves: old.saves, from: old.from }); trouble = null; full = false; on.turn = city.turn || null; begin(city, old.log, old.since); page.enter(city);
    },
  };
}
