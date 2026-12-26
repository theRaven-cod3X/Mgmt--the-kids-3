// A hidden way on the page of the world: a small map to choose the end of the next walk on. dukat-wallet makes the proof on
// this computer, or the player picks a validator whose computer makes it and so learns the walk. The chain learns only that
// somebody walked over open ground.
import { $, ask, carry, el, page, press, tell, whyNot } from './keplr.js';

export const FAR = 224; // so many steps has a walk at most
const WIDE = 2 * FAR + 1, SEA = 1, SNOW = 7;
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

/** A place beside another one in words. */
export function beside(dx, dy) {
  const far = Math.max(Math.abs(dx), Math.abs(dy)), side = (Math.abs(dy) * 2 > Math.abs(dx) ? (dy < 0 ? 'north' : 'south') : '') + (Math.abs(dx) * 2 > Math.abs(dy) ? (dx < 0 ? 'west' : 'east') : '');
  return far ? far + (far === 1 ? ' step' : ' steps') + ' to the ' + side : 'where you stand';
}

/** What keeps a player from walking to a square, or nothing. */
export const barred = (tile) => (tile === undefined ? 'The map is still coming.' : tile <= SEA ? 'That is water. Nobody can walk there.' : tile === SNOW ? 'That is snow. Nobody can walk there.' : '');

/** A helper's name. One that helps no longer has none. */
export const named = (operator, helpers) => helpers?.find((h) => h.operator === operator)?.name || 'the validator you asked';

/** Within the reach of one walk. */
export const reach = (n) => Math.max(-FAR, Math.min(FAR, n));

const KINDS = ['wood', 'ore', 'fish', 'grain'];

/** Goods in words. */
export const pieces = (goods) => KINDS.filter((k) => goods[k]).map((k) => goods[k].toLocaleString('en') + ' ' + k).join(', ');

/** The secret store, and what lies beside the player on a hidden way. Proofs keep both from everybody else. */
export function finding({ seen, planet }) {
  const box = $('stash'), out = $('stash-out'), wrong = $('stash-wrong');
  const fields = KINDS.map((k) => { const i = Object.assign(el('input'), { type: 'number', inputMode: 'numeric', min: 0, step: 1, value: 0, id: 'stash-' + k }), l = el('label', {}, k[0].toUpperCase() + k.slice(1)); l.append(i); out.append(l); return i; });
  let busy = false;
  $('found-take').onclick = (event) => press({ do: 'take_find', planet: planet(), fresh: Boolean(seen().setOut.store?.lost) }, (_, fee) => tell('It is in your secret store', 'Nobody else knows where you are or what you found. The network’s fee was at most ' + fee + '.'))(event);
  box.onsubmit = async (event) => {
    event.preventDefault();
    if (busy) return;
    const goods = Object.fromEntries(fields.map((f, i) => [KINDS[i], Math.floor(Number(f.value))]).filter(([, n]) => n > 0));
    wrong.hidden = true;
    if (!pieces(goods)) { wrong.textContent = 'Write how much to bring out first.'; wrong.hidden = false; return; }
    busy = $('stash-open').disabled = true;
    try {
      await carry({ do: 'open_store', planet: planet(), goods }, (_, fee) => { for (const f of fields) f.value = 0; tell('It is in your ordinary store', 'You brought out ' + pieces(goods) + '. The network’s fee was at most ' + fee + '.'); });
    } catch (e) {
      wrong.textContent = whyNot(e);
      wrong.hidden = false;
    } finally { busy = $('stash-open').disabled = false; }
  };
  return () => {
    const { unseen, store } = seen().setOut || {}, found = unseen?.found, shown = !$('chance').hidden;
    const put = (id, words) => { if ($(id).textContent !== words) $(id).textContent = words; };
    $('found').hidden = !shown || !found?.good || Boolean(unseen.wish);
    if (!$('found').hidden) put('found-words', 'A forgotten chest holds ' + found.pieces + ' ' + found.good + '. Taking it costs only the network’s fee.' + (store?.lost ? ' What is in your secret store stands on another computer. If you take this one here, you begin a new store, and what was in the old one is lost.' : ''));
    put('found-take', store?.lost ? 'Take it and begin a new store' : 'Put it into my secret store');
    box.hidden = !shown || !store;
    if (box.hidden) return;
    const none = store.lost || !pieces(store.goods);
    put('stash-words', store.lost ? 'What is in it stands on another computer, so only that one can open it.' : none ? 'It is empty. More lies along hidden ways.' : 'In it are ' + pieces(store.goods) + '. Only you and this computer know that. Everybody else sees a sealed store.');
    out.hidden = $('stash-who').hidden = $('stash-open').hidden = none;
    fields.forEach((f, i) => { const most = store.goods[KINDS[i]] || 0; f.max = most; f.parentElement.hidden = !most; if (!most) f.value = 0; });
  };
}

/** "with" gives the page's own things: the view of the world, the planet, a piece of the map, and prices in words. */
export function hiding({ seen, planet, piece, land, price }) {
  const box = $('unseen'), map = $('unseen-map'), pen = map.getContext('2d'), go = $('unseen-go'), wrong = $('unseen-wrong');
  const by = $('unseen-who'), learns = $('unseen-learns');
  let goal = [0, 0], at = null, busy = false;
  const sign = $('unseen-sign'), signs = () => seen().setOut?.unseen?.found?.signs || [];
  sign.onclick = () => { const [to] = signs(); if (to && at) { choose(to.x - at.x, to.y - at.y); map.focus({ preventScroll: true }); } };
  const pay = (amount) => price((parseFloat(amount) || 0) + ' DUKT');

  /** The choice of who makes the proof, and what a helper learns. */
  function helped() {
    const { helpers = [], fee, helpFee } = seen().setOut.unseen, was = by.value;
    const items = [['', 'This computer'], ...helpers.map((h) => [h.operator, h.name])];
    if (by.options.length !== items.length || items.some(([v, n], i) => by.options[i].value !== v || by.options[i].text !== n)) {
      by.replaceChildren(...items.map(([value, n]) => Object.assign(el('option', {}, n), { value })));
      by.value = helpers.some((h) => h.operator === was) ? was : '';
    }
    $('unseen-by').hidden = !helpers.length;
    learns.hidden = !by.value;
    const words = by.value ? 'The computer of ' + named(by.value, helpers) + ' learns where you walk, from the first step to the last' + (seen().setOut.unseen.walks ? '' : ', and can work out what you find on this way') + '. Nobody else does. It gets ' + pay(helpFee) + ' once the network has accepted its proof. If none comes for ten minutes, you can take everything back.' : '';
    if (learns.textContent !== words) learns.textContent = words;
    go.textContent = by.value ? 'Ask for the proof, ' + pay(parseFloat(fee) + parseFloat(helpFee)) : 'Go there unseen for ' + price(fee);
  }
  by.onchange = () => { wrong.hidden = true; helped(); };
  $('wish-drop').onclick = (event) => press({ do: 'drop_proof', planet: planet() }, (_, fee) => tell('Your wish is back', 'So is what waited for the proof. The network’s fee was at most ' + fee + '.'))(event);
  const tile = (x, y) => piece(Math.floor(x / land) * land, Math.floor(y / land) * land, 1)?.tiles[(y % land) * land + (x % land)];

  function draw() {
    if (box.hidden || !at) return;
    const { x, y } = at, left = x - FAR, top = y - FAR;
    let all = true;
    pen.fillStyle = '#123';
    pen.fillRect(0, 0, WIDE, WIDE);
    for (let v = Math.floor(top / land) * land; v <= y + FAR; v += land) for (let u = Math.floor(left / land) * land; u <= x + FAR; u += land) {
      if (u < 0 || v < 0) continue;
      const p = piece(u, v, 1);
      if (p) pen.drawImage(p.picture, u - left, v - top); else all = false;
    }
    const ring = (dx, dy, r, color) => { for (const [w, c] of [[6, '#000'], [3, color]]) { pen.beginPath(); pen.lineWidth = w; pen.strokeStyle = c; pen.arc(FAR + dx + 0.5, FAR + dy + 0.5, r, 0, 7); pen.stroke(); } };
    pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.font = 'bold 26px sans-serif'; pen.lineJoin = 'round';
    for (const s of signs()) { pen.lineWidth = 6; pen.strokeStyle = '#000'; pen.strokeText('?', FAR + s.x - x, FAR + s.y - y); pen.fillStyle = '#ffd34d'; pen.fillText('?', FAR + s.x - x, FAR + s.y - y); }
    ring(0, 0, 6, '#fff');
    if (goal[0] || goal[1]) ring(...goal, 18, '#ffd34d');
    const no = goal[0] || goal[1] ? barred(tile(x + goal[0], y + goal[1])) : 'Choose a place on the map, or use the arrow keys.';
    if (!busy) $('unseen-words').textContent = no || 'You go ' + beside(...goal) + '. If the way around is longer than one walk, you stop on it.';
    go.disabled = busy || Boolean(no);
    if (!all) setTimeout(draw, 400);
  }
  const choose = (dx, dy) => { if (!busy) { goal = [reach(Math.round(dx)), reach(Math.round(dy))]; wrong.hidden = true; draw(); } };
  map.onclick = (e) => { const r = map.getBoundingClientRect(); choose((e.clientX - r.left) / r.width * WIDE - FAR - 0.5, (e.clientY - r.top) / r.height * WIDE - FAR - 0.5); };
  map.onkeydown = (e) => {
    const way = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key], far = e.shiftKey ? 1 : 8;
    if (way) { e.preventDefault(); choose(goal[0] + way[0] * far, goal[1] + way[1] * far); }
  };
  go.onclick = async () => {
    if (busy) return;
    busy = go.disabled = true;
    wrong.hidden = true;
    const wish = { address: page.me, planet: planet(), x: at.x + goal[0], y: at.y + goal[1], helper: by.value }, helper = by.value && named(by.value, seen().setOut.unseen.helpers);
    try {
      $('unseen-words').textContent = helper ? 'Your walk is being sealed for ' + helper + '.' : 'This computer works out your proof. The first one can take a minute, later ones a few seconds.';
      let got;
      while ((got = await ask('realm/unseen', wish)).making) await pause(1500);
      $('unseen-words').textContent = (helper ? 'Your walk is sealed.' : 'The proof is ready.') + ' Your wallet asks you to sign.';
      await carry({ do: 'walk_hidden', planet: wish.planet }, (_, fee) => { goal = [0, 0]; if (helper) tell('Your walk is with ' + helper, 'You go on as soon as its proof is there. The network’s fee was at most ' + fee + '.'); else tell('You went on unseen', 'You walked ' + got.steps + ' steps. The network’s fee was at most ' + fee + '.'); });
    } catch (e) {
      wrong.textContent = whyNot(e);
      wrong.hidden = false;
    } finally { busy = false; draw(); }
  };

  /** Shows the way, if one is under way. */
  return () => {
    const { unseen, place, state } = seen().setOut || {};
    const wish = !$('chance').hidden && unseen?.wish;
    $('wish').hidden = !wish;
    if (wish) {
      const words = 'The computer of ' + named(wish.operator, unseen.helpers) + ' works out the proof of your walk. That can take a few minutes.' + (wish.again ? ' If it doesn’t come, you can take your wish back in ' + Math.ceil(wish.again / 60) + (wish.again > 60 ? ' minutes.' : ' minute.') : ' You can wait on, or take your wish back with all you paid for it.');
      if ($('wish-words').textContent !== words) $('wish-words').textContent = words;
      $('wish-drop').hidden = wish.again > 0;
    }
    box.hidden = !unseen || Boolean(wish) || state !== 'ready' || !place || $('chance').hidden || !unseen.left;
    if (box.hidden) { at = null; return; }
    if (at?.x !== place.x || at?.y !== place.y) { goal = [0, 0]; at = place; }
    $('unseen-left').textContent = (unseen.walks ? 'You have gone on ' + unseen.walks + (unseen.walks === 1 ? ' time. ' : ' times. ') : '') + 'You can go on ' + unseen.left + (unseen.left === 1 ? ' more time.' : unseen.walks ? ' more times.' : ' times.');
    const [near] = signs();
    sign.hidden = !near;
    if (near) sign.textContent = 'Choose the nearest find, ' + beside(near.x - at.x, near.y - at.y);
    helped();
    draw();
  };
}
