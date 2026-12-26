// The bridges that need three members (realm/bridge.go): where they lie, who built them, and the form for each role.
import { $, ask, el, landed, press, sends, tell, whyNot } from './keplr.js';
import { Blocks } from './blocks.js';
import { BARK, GOLD, PINE, RED, STONE } from './slavic-works.js';

const ACROSS = 1; // squares on each side of its middle
const GOODS = ['wood', 'ore', 'fish', 'grain'];
const names = (b) => new Intl.ListFormat('en-GB').format(b.builders.map((one) => one.name));

/** Whether a square lies under a bridge. */
export function covers({ x, y, long, east }, u, v) {
  const [along, across] = east ? [u - x, v - y] : [v - y, u - x];
  return along >= 0 && along < long && Math.abs(across) <= ACROSS;
}
/** The bridges one can walk on: all that stand, or on a trip those that stood when it began. */
export const standing = (seen, trip) => (seen.bridges || []).filter((b) => b.stands && (!trip || b.age < trip.bridges));
/** The one of this age, or nothing. */
export const present = (seen) => (seen.bridges || []).find((b) => b.age === seen.bridge);
/** Its stone, beside its first square. */
export const stoneOf = ({ x, y, east }) => (east ? { x, y: y - ACROSS - 1 } : { x: x - ACROSS - 1, y });
export const middleOf = ({ x, y, long, east }) => (east ? { x: x + Math.floor(long / 2), y } : { x, y: y + Math.floor(long / 2) });
/** What a wallet with these goods pays: { goods, swap }, or nothing if it has too little. */
export function price(role, has) {
  const able = (cost) => GOODS.every((k) => Number(has[k] || 0) >= Number(cost[k] || 0));
  return able(role.cost) ? { goods: role.cost, swap: false } : able(role.swap) ? { goods: role.swap, swap: true } : null;
}
/** The squares of an answer, as the chain reads them. */
export const written = (added) => btoa(String.fromCharCode(...added.map(([x, y]) => x + 16 * y)));

function post() { const m = new Blocks(3, 3, 11); m.box(1, 1, 0, 1, 1, 9, BARK); m.box(0, 0, 9, 3, 3, 1, PINE); m.set(1, 1, 10, GOLD); return m; }
function stone() { const m = new Blocks(11, 5, 18); m.box(0, 0, 0, 11, 5, 2, STONE); m.box(1, 1, 2, 9, 3, 13, STONE); m.box(2, 1, 15, 7, 3, 2, STONE); for (const z of [5, 8, 11]) m.box(3, 0, z, 5, 5, 1, null); for (const z of [5, 8, 11]) m.box(3, 1, z, 5, 3, 1, BARK); return m; }
function stake() { const m = new Blocks(9, 3, 18); m.box(1, 1, 0, 1, 1, 17, BARK); m.box(2, 1, 11, 6, 1, 5, RED); return m; }

/** What stands beside the bridges near a place, as models for the country. */
export function beside(seen, trip, near, isDeck) {
  const now = present(seen), all = standing(seen, trip), models = [];
  for (const { span } of all) {
    if (!near(middleOf(span))) continue;
    models.push({ name: 'bridge stone', make: stone, ...centre(stoneOf(span)), deep: 5, wide: 11 });
    for (let k = 0; k < span.long; k += 3) for (const side of [-ACROSS, ACROSS]) {
      const [x, y] = span.east ? [span.x + k, span.y + side] : [span.x + side, span.y + k]; if (!isDeck(x, y)) continue;
      const out = 0.5 + side * 0.4; models.push({ name: 'bridge post', make: post, x: x + (span.east ? 0.5 : out), y: y + (span.east ? out : 0.5), deep: 3 });
    }
  }
  if (now && !all.includes(now) && near(middleOf(now.span))) for (const end of ends(now.span)) models.push({ name: 'bridge stake', make: stake, ...centre(end), deep: 3, wide: 9 });
  return models;
}
const centre = ({ x, y }) => ({ x: x + 0.5, y: y + 0.5 });
const ends = ({ x, y, long, east }) => [{ x, y }, east ? { x: x + long - 1, y } : { x, y: y + long - 1 }];

/** The part of the page about them. `world` is what realm.js knows: { seen, trip, planet, goods, landName, days, say, show(at), pose(puzzle, title, words, give) }. */
export function bridging(world) {
  const form = $('build').querySelector('form');
  let taking = null; // { role, answer } of the open form

  function open(n, answer) {
    const { roles, goods } = world.seen(), role = roles[n], pays = price(role, goods);
    taking = { n, answer, pays };
    form.reset(); form.querySelector('.wrong').hidden = true;
    $('build-title').textContent = `Be the ${role.name.toLowerCase()}`;
    const some = GOODS.some((k) => Number(role.cost[k]));
    $('build-cost').textContent = !some ? 'You have found the squares. This role takes no goods.'
      : `You give ${world.goods(pays.goods)} from your store${pays.swap ? `, because it does not have ${world.goods(role.cost)}. What it lacks costs twice as much of something else` : ''}. If the bridge is not finished, you can take your goods back at any time.`;
    $('build').showModal();
  }
  sends(form, (f) => {
    const { n, answer, pays } = taking, s = world.seen(), role = s.roles[n];
    return [{ do: 'help_bridge', planet: world.planet(), age: s.bridge, role: n + 1, name: f.name, swap: Boolean(pays?.swap), ...(n === 0 && { land: role.with }), ...(n === 1 && { ship: role.with }), ...(answer && { answer }) },
      (result, fee) => tell(result.finished ? 'The bridge stands' : `You are the ${role.name.toLowerCase()}`, (result.finished ? `Its stone says: ${names(present(world.seen()))}. From your next trip on you can walk over it.` : 'Now it needs the other roles, from other members.') + ' ' + landed(result, fee))];
  });
  async function solve(n) {
    const about = { address: world.walker(), planet: world.planet(), age: world.seen().bridge };
    try {
      world.pose(await ask('realm/bridge', about), 'The middle of the bridge', 'Two squares are missing in the plan. Put them back, and the Game of Life has to settle into the shape beside it. This puzzle is yours alone, and you can try as often as you like.', async (added) => {
        try { if (!(await ask('realm/bridge', { ...about, added })).solved) return { why: 'it does not settle into the shape' }; } catch (e) { return { why: whyNot(e).replace(/\.$/, '') }; }
        setTimeout(() => open(n, written(added))); // after the puzzle has closed
        return {};
      });
    } catch (e) { world.say(whyNot(e)); }
  }

  function row(role, n, b) {
    const s = world.seen(), has = b.builders.find((one) => one.role === n + 1), pays = role && price(role, s.goods);
    const no = !role ? '' : role.why ? `You cannot take it yet: ${role.why}.` : !pays ? `It takes ${world.goods(role.cost)}. Your store has ${world.goods(s.goods)}.` : '';
    const does = ['Gives wood and ore, and needs an own land', 'Gives fish, and needs an own ship at this planet', 'Solves a puzzle, and needs an animal led home here'][n];
    const li = el('li', { className: has ? 'done' : '' }, el('div', {}, el('b', { textContent: ['Mayor', 'Ferryman', 'Puzzle master'][n] }),
      el('p', { className: 'quiet', textContent: has ? has.name + (has.mine ? ', that is you' : ' has this role') + '.' : no || does + '.' })));
    if (!has && role && s.votes && !no) li.append(el('button', { type: 'button', textContent: n === 2 ? 'Solve the puzzle' : `Give ${world.goods(pays.goods)}`, ariaLabel: `Be the ${role.name.toLowerCase()}`, onclick: () => (n === 2 ? solve(n) : open(n)) }));
    return li;
  }
  const back = (b) => el('button', { type: 'button', textContent: 'Leave, and take my goods back', onclick: press({ do: 'leave_bridge', planet: world.planet(), age: b.age }, (result, fee) => tell('You left the bridge', `${GOODS.some((k) => Number(result.goods?.[k])) ? 'Back in your store: ' + world.goods(result.goods) + '. ' : ''}${landed(result, fee)}`)) });
  const mine = (b) => !b.stands && b.builders.some((one) => one.mine);

  let drawn = '';
  function show() {
    const s = world.seen(), b = present(s), old = (s.bridges || []).filter((one) => one !== b && (one.stands || mine(one))), walks = world.trip() && !world.trip().over;
    $('bridge').hidden = $('bridge-jump').hidden = !s.bridges || (!b && !old.length);
    if (walks) $('bridge').hidden = true;
    if ($('bridge').hidden) return;
    const key = JSON.stringify([world.planet(), s.bridges, s.roles, s.votes, s.goods, s.nextAge && world.days(s.nextAge), Boolean(world.member())]);
    if (key === drawn) return; // nobody loses a button under the finger
    drawn = key;
    $('bridge-now').hidden = !b;
    if (b) {
      const left = 3 - b.builders.length;
      $('bridge-state').textContent = b.stands ? `It stands. Its stone says: ${names(b)}.` : `It needs ${left === 3 ? 'three different members' : left === 2 ? 'two more members' : 'one more member'}${s.nextAge ? `, and ${world.days(s.nextAge)} are left` : ''}.`;
      $('bridge-where').textContent = `${world.landName(b.land)}, ${b.span.long} squares long.`;
      $('bridge-show').onclick = () => world.show(middleOf(b.span));
      $('bridge-roles').hidden = b.stands;
      $('bridge-roles').replaceChildren(...[0, 1, 2].map((n) => row(s.roles?.[n], n, b)), ...(mine(b) ? [el('li', { className: 'leave' }, back(b))] : []));
      $('bridge-who').hidden = b.stands || mine(b) || (world.member() && s.votes);
      $('bridge-who').textContent = world.member() ? 'Only members of the Assembly whose vote counts already can help to build it. Everybody can walk over it.' : 'Members of the Assembly build it. Connect your wallet to see what you can do.';
    }
    $('bridge-old').replaceChildren(...old.map((one) => el('li', {}, el('div', {}, el('b', { textContent: s.ages[one.age] || 'An earlier age' }), el('p', { className: 'quiet', textContent: one.stands ? `Built by ${names(one)}.` : 'It was never finished.' })),
      one.stands ? el('button', { type: 'button', textContent: 'Show it', ariaLabel: `Show the bridge of ${names(one)}`, onclick: () => world.show(middleOf(one.span)) }) : back(one))));
  }
  /** What can be done beside a stone or a building site: { words, does }, or nothing. */
  function near() {
    const trip = world.trip(), s = world.seen(); if (!trip || trip.over || !s) return null;
    const close = (at, far) => Math.max(Math.abs(at.x - trip.x), Math.abs(at.y - trip.y)) <= far;
    const b = standing(s, trip).find((one) => close(stoneOf(one.span), 3)); if (b) return { words: 'Read the stone', does: () => world.say(`${names(b)} built this bridge together, in the age of the ${s.ages[b.age].toLowerCase()}.`) };
    const now = present(s); if (!now || standing(s, trip).includes(now) || !ends(now.span).some((at) => close(at, 3))) return null;
    return { words: 'Look at the building site', does: () => world.say(now.stands ? 'This bridge was finished while you were on your way. You can walk over it on your next trip.' : `A bridge belongs here. It needs three members, and ${['nobody has', 'one has', 'two have'][now.builders.length]} a role so far.`) };
  }
  /** What to say about a land that was touched on the map. */
  const about = (land) => { const b = (world.seen().bridges || []).find((one) => one.land === land && (one.stands || one.age === world.seen().bridge)); return !b ? '' : b.stands ? ` The bridge of ${names(b)} stands here.` : ' The bridge of this age belongs here. It needs three members.'; };
  return { show, near, about };
}
