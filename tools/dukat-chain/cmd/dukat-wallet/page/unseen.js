// A hidden way on the page of the world: a small map to choose the end of the next walk on. dukat-wallet makes the proof on
// this computer, and the chain learns only that somebody walked over open ground.
import { $, ask, carry, page, tell, whyNot } from './keplr.js';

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

/** Within the reach of one walk. */
export const reach = (n) => Math.max(-FAR, Math.min(FAR, n));

/** "with" gives the page's own things: the view of the world, the planet, a piece of the map, and prices in words. */
export function hiding({ seen, planet, piece, land, price }) {
  const box = $('unseen'), map = $('unseen-map'), pen = map.getContext('2d'), go = $('unseen-go'), wrong = $('unseen-wrong');
  let goal = [0, 0], at = null, busy = false;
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
    ring(0, 0, 6, '#fff');
    if (goal[0] || goal[1]) ring(...goal, 10, '#ffd34d');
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
    const wish = { address: page.me, planet: planet(), x: at.x + goal[0], y: at.y + goal[1] };
    try {
      $('unseen-words').textContent = 'This computer works out your proof. The first one can take a minute, later ones a few seconds.';
      let got;
      while ((got = await ask('realm/unseen', wish)).making) await pause(1500);
      $('unseen-words').textContent = 'The proof is ready. Your wallet asks you to sign.';
      await carry({ do: 'walk_hidden', planet: wish.planet }, (_, fee) => { goal = [0, 0]; tell('You went on unseen', 'You walked ' + got.steps + ' steps. The network’s fee was at most ' + fee + '.'); });
    } catch (e) {
      wrong.textContent = whyNot(e);
      wrong.hidden = false;
    } finally { busy = false; draw(); }
  };

  /** Shows the way, if one is under way. */
  return () => {
    const { unseen, place, state } = seen().setOut || {};
    box.hidden = !unseen || state !== 'ready' || !place || $('chance').hidden || !unseen.left;
    if (box.hidden) { at = null; return; }
    if (at?.x !== place.x || at?.y !== place.y) { goal = [0, 0]; at = place; }
    $('unseen-left').textContent = (unseen.walks ? 'You have gone on ' + unseen.walks + (unseen.walks === 1 ? ' time. ' : ' times. ') : '') + 'You can go on ' + unseen.left + (unseen.left === 1 ? ' more time.' : unseen.walks ? ' more times.' : ' times.');
    go.textContent = 'Go there unseen for ' + price(unseen.fee);
    draw();
  };
}
