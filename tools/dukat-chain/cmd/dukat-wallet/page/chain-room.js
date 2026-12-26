// The player's cities on lands of the chain, as the city's page shows them (docs/CITY-ON-CHAIN.md). The city is played here,
// in the browser. Each building is a transaction at once: the page waits until a block has taken it in. Everything else is
// written down (moves.js) and goes along with the next one, or with a save. What the chain then says counts.
import { act as play, begin, counted, finished, logOf, movesIn } from './moves.js';
import { alike, found, revive } from './chain-city.js';
import { STAGES, landFrom, people, settleOn } from './city-rules.js';
import { landscape } from './city-draw.js';

const DAY = 1440, KEPT = 'dukat-land', BUILDS = new Set(['build', 'goOn', 'clear']);
const WAIT = 'A block is taking in your last step. One moment.', HELD = 'Your last step is not in a block yet. Look under “Not taken in”.';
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
  let on = null; // the land that is played: { key, address, planet, land, title, fee, days, saves, from }
  let busy = false, trouble = null, batch = null; // trouble: { text, undo, unclear }
  let listing = 0, sure = false, full = false, slip = ''; // slip: why going back did not work
  const own = () => page.whose(), chained = () => Boolean(on && own().chain);
  const coins = () => { const n = Math.round(parseFloat(on.fee) * 100); return plural(n, 'groš', 'groše'); };
  const frozen = () => busy || Boolean(trouble?.undo || trouble?.unclear);
  const snap = () => ({ city: JSON.stringify(own()), log: [...logOf()], since: counted() });
  /** How much time that is, in words. */
  const span = (m) => (m < 60 ? `${m} minutes` : m < DAY ? plural(Math.round(m / 60), 'hour') : plural(+(m / DAY).toFixed(1), 'day'));
  const base64 = (bytes) => btoa(bytes.reduce((s, b) => s + String.fromCharCode(b), ''));

  /** Keeps what was played since the last save in this browser. A step that no block has taken in yet is not kept. */
  function store() {
    const now = trouble?.undo || snap();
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
    on = { key, address: me.address, planet: v.planet, land: v.land, title: titleOf(v), fee: all.fee, days: all.days, saves: v.saves, from: fresh.minutes };
    trouble = batch = null; sure = full = false; settleOn(landFrom(v.kinds, v.heights));
    if (mine) begin(mine, old.log, old.since); else begin(fresh);
    page.enter(mine || fresh); store();
    page.tell(old && !mine && old.log?.length ? 'The chain has a newer city than this browser, and that one counts.' : on.title, true);
  }
  /** Takes over what the chain says after a save. */
  function settle(v) {
    const city = own();
    if (alike(city, v.city)) { city.polis.seed = v.city.polis.seed; if (v.city.spirit) city.spirit = v.city.spirit; else delete city.spirit; } else {
      const next = seedOf(v); if (city.mosaic) next.mosaic = city.mosaic; if (city.gifts) next.gifts = city.gifts;
      page.enter(next); page.tell('The chain has another city than this page, and that one counts.');
    }
    Object.assign(on, { saves: v.saves, from: v.city.minutes }); trouble = null; full = false; begin(own()); store();
  }
  async function look({ ask }) {
    const { lands: [v] } = await ask(`cities?address=${encodeURIComponent(on.address)}&planet=${on.planet}&land=${on.land}`);
    if (!v) throw new Error('This land is not in your wallet any more.');
    return v;
  }
  /** Hands in what was played. `undo` is the city before a building, which needs its own block. */
  async function hand(undo = null) {
    if (busy) return;
    const again = trouble; busy = 'sign'; sure = false; slip = ''; trouble = undo ? { undo } : null; page.show();
    let road = null, said = null;
    try {
      road = await wallet(); const me = await road.account();
      if (!me) throw new Error('Your wallet is not here. Open this page in the Dukát app, or in a browser with Keplr.');
      if (me.address !== on.address) throw new Error('This land belongs to another account of your wallet. Switch back to it, then try again.');
      const before = again?.unclear ? await look(road) : null; // it may have come in late
      if (before && before.saves > on.saves) settle(before); else {
        const { result } = await road.sign(me, { do: 'save_city', planet: on.planet, land: on.land, number: on.saves, log: base64(finished(own())) });
        if (result.code) throw new Error(road.sentence(result.error));
        settle(await look(road));
      }
      said = undo ? `In block. This was save ${on.saves} of your city.` : 'Saved on the chain.';
    } catch (e) {
      let text = e.message, unclear = false;
      try { const v = await look(road); if (v.saves > on.saves) { settle(v); said = 'The chain has it.'; } } catch { unclear = true; text = `${text} It is not clear if the chain has it. “Try again” looks first.`; }
      if (!said) trouble = { text, undo, unclear };
    }
    busy = false; if (said) page.tell(said); page.show();
    if (trouble && !page.busy()) { page.box('save-box'); $('save-again').focus(); }
  }
  /** Goes back to how the city was before the last building. */
  function takeBack() {
    if (busy || !trouble?.undo) return;
    const { undo } = trouble, city = JSON.parse(undo.city); trouble = null; begin(city, undo.log, undo.since); page.enter(city); store(); page.shut(); page.tell('Taken back. It cost nothing.');
  }
  /** Drops everything since the last save. */
  async function reset() {
    if (!sure) { sure = true; paint(); return; }
    sure = false; busy = 'look'; slip = ''; paint();
    try { const v = await look(await wallet()); trouble = null; full = false; Object.assign(on, { saves: v.saves, from: (v.city || seedOf(v)).minutes }); const next = seedOf(v); begin(next); page.enter(next); store(); page.tell('This is your city as the chain has it.'); } catch (e) { slip = e.message; }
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
      say(to ? 'This land is not in your wallet, or its camp sleeps under water.' : all.lands.length ? `${plural(all.lands.length, 'land')} in your wallet.` : 'There is no land in your wallet yet. You win one on a walk through the Block Worlds.');
      $('lands').replaceChildren(...all.lands.map((v) => {
        const pic = el('canvas'), here = on && own().chain && on.key === keyOf(me, v), old = kept(keyOf(me, v)), stage = v.city && `${STAGES[v.city.best].name} · ${plural(people(v.city), 'person', 'people')} · ${plural(v.saves, 'save')}`;
        pic.width = pic.height = 144; pic.setAttribute('aria-hidden', 'true'); landscape(pic, landFrom(v.kinds, v.heights), v.city?.items);
        const b = button(v.city ? 'Go to this city' : 'Begin a city here', () => { if (page.held()) return; go(me, v, all); }, true); b.setAttribute('aria-label', `${b.textContent}, ${titleOf(v)}`);
        return el('li', '', pic, el('div', '', el('h3', '', nameOf(v)), el('p', 'quiet', [v.place, stage || 'No city yet'].filter(Boolean).join(' · '))), el('div', 'rest',
          ...(old?.log?.length && old.saves === v.saves ? [el('p', '', 'This browser holds more than the last save.')] : []),
          here ? el('p', 'quiet', 'You are here.') : v.asleep && !v.saves ? el('p', 'quiet', 'Its camp sleeps under water. Build a new one higher up first, in the Block Worlds.') : el('div', 'acts', b)));
      }));
    } catch (e) { if (turn === listing) { say(''); words($('land-no'), e.message); } } finally { if (turn === listing) { go1.disabled = false; words(go1, 'Look again'); } }
  }

  /** The button on the picture and its box. */
  function paint() {
    const here = chained(); $('saving').hidden = !here; $('practice').hidden = here; $('out').hidden = here; $('again').hidden = here; $('show-city').hidden = here;
    for (const e of document.querySelectorAll('[data-only]')) e.hidden = (e.dataset.only === 'chain') !== here;
    if (!here) return;
    const city = own(), log = finished(city), gone = city.minutes - on.from, moves = movesIn(logOf()), open = log.length > 0;
    words($('saving'), busy === 'look' ? 'Looking…' : busy ? 'In a block soon…' : trouble ? 'Not taken in' : full ? 'Save to go on' : open ? `Save, ${coins()}` : 'Saved'); $('saving').classList.toggle('go', !busy && Boolean(trouble || full));
    if (!$('save-box').open) return;
    words($('save-title'), on.title);
    words($('save-word'), busy === 'look' ? 'Looking at the chain…' : busy ? 'Your wallet asks you to sign. Then a block takes it in, about five seconds later.' : trouble?.undo ? 'Your last step is not in a block yet, and the city waits.' : `${on.saves ? `Saved ${plural(on.saves, 'time')} so far.` : 'The chain has no city here yet. Your first step founds it.'} ${open ? `Not saved yet: ${[gone && span(gone), moves && plural(moves, 'decision')].filter(Boolean).join(' and ')}.` : on.saves ? 'Everything is saved.' : ''}`.trim());
    words($('save-no'), trouble?.text || slip); $('save-no').hidden = !$('save-no').textContent;
    words($('save-price'), `Each building and each save costs ${coins()}, and the network’s fee. Your wallet shows both before you sign.`);
    words($('save-full'), full ? `One save holds ${on.days} days. Time stands still until you save.` : ''); $('save-full').hidden = !full;
    const again = Boolean(trouble); $('save-now').hidden = again; $('save-again').hidden = !again; $('save-undo').hidden = busy || !trouble?.undo || trouble.unclear;
    $('save-now').disabled = busy || !open; $('save-again').disabled = busy;
    $('save-back').hidden = Boolean(trouble?.undo) || !open || !on.saves; $('save-back').disabled = busy; words($('save-back'), sure ? 'Yes, drop what is not saved' : 'Go back to the last save');
  }
  $('land-show').addEventListener('click', () => list()); $('save-now').addEventListener('click', () => hand()); $('save-undo').addEventListener('click', takeBack); $('save-back').addEventListener('click', reset);
  $('save-again').addEventListener('click', () => hand(trouble?.undo || null)); $('save-box').addEventListener('close', () => { sure = false; });

  return {
    paint, list, store, chained,
    /** What the card of a place says while a block takes it in. */
    news: () => (busy === 'sign' && chained() ? 'A block is taking it in. ' : ''),
    price: () => (chained() ? `, ${coins()}` : ''),
    name: () => on.title,
    /** Why the player can't leave the city now, or null. */
    held: () => (!chained() ? null : busy ? WAIT : trouble?.undo || trouble?.unclear ? HELD : null),
    leave() { if (chained()) store(); on = null; listing++; },
    /** Does a move. Returns why not, or null. */
    act(name, args, out) {
      const city = page.city(); if (!city.chain) return play(city, name, args, out);
      if (busy) return WAIT; if (frozen()) return HELD;
      if (!BUILDS.has(name)) return batch ? WAIT : play(city, name, args, out);
      const before = batch?.undo || snap(), no = play(city, name, args, out); if (no) return no;
      if (batch) batch.undo = before; else hand(before);
      return null;
    },
    /** A road or a wall that is laid in one go is one transaction. Time stands still from start() to end(). */
    start() { if (chained() && !frozen()) batch = {}; },
    end() { const undo = batch?.undo; batch = null; if (undo) hand(undo); },
    /** How many of these minutes may go by. */
    time(minutes) {
      if (!chained()) return minutes; if (frozen() || batch) return 0;
      const left = on.from + on.days * DAY - own().minutes; if (left <= 0 && !full) { full = true; page.tell(`One save holds ${on.days} days. Save, and time goes on.`, true); page.show(); }
      return Math.min(minutes, Math.max(0, left));
    },
    /** Another tab has played on this land. */
    heard(key) {
      if (!chained() || key !== on.key || frozen() || batch) return; const old = kept(key), city = old && revive(own().chain, old.city); if (!city) return;
      Object.assign(on, { saves: old.saves, from: old.from }); trouble = null; full = false; begin(city, old.log, old.since); page.enter(city);
    },
  };
}
