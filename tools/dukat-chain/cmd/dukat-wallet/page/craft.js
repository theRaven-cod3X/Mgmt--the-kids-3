// Goods that are made in steps, the academy that learns how, and the places that use goods and give something back.
// Grain becomes flour, flour becomes bread, and bread feeds the academy, which opens the next building. city-rules.js calls
// this while time goes by. Everybody can learn every step, so a choice is only about the order. Nothing here is on the
// chain or can be had for coins, nothing gets faster for money, and all numbers are first proposals.
import { MAKES } from './balance.js';
import { GOODS, KINDS, STAGES, joined, room } from './city-rules.js';
import { exercise } from './journey.js';

/** What the academy can learn. `needs` are the steps before it, and `time` is in minutes of the city. */
export const STEPS = {
  wheel: { name: 'Water wheel', about: 'Water turns the stone, and grain becomes flour.', needs: [], cost: { grain: 40, timber: 40 }, time: 360 },
  oven: { name: 'Oven', about: 'Flour becomes bread. One bread feeds as much as one and a half grain.', needs: ['wheel'], cost: { flour: 20, stone: 40 }, time: 480 },
  saw: { name: 'Saw', about: 'Timber becomes boards, for finer buildings and for tools.', needs: [], cost: { timber: 60, beer: 20 }, time: 480 },
  smith: { name: 'Smithing', about: 'Iron and boards become axes, picks and sickles.', needs: ['saw'], cost: { boards: 40, iron: 10 }, time: 720 },
  graft: { name: 'Grafting', about: 'Every orchard gives fruit, and a bakehouse can bake cakes.', needs: [], cost: { fish: 30, flax: 15 }, time: 480 },
  games: { name: 'Games', about: 'Wrestling and races, in a hall of their own.', needs: ['oven'], cost: { cakes: 20, beer: 30 }, time: 600 },
  watch: { name: 'The watch', about: 'Arms, travel food and a yard to train in. Then a company can set out.', needs: ['oven', 'smith'], cost: { tools: 12, boards: 40 }, time: 720 },
  maps: { name: 'Maps', about: 'The way to the old walls and over the snowy pass.', needs: ['watch'], cost: { 'smoked food': 40, bread: 20 }, time: 720 },
};
/** The three tools. Each makes its works a quarter faster while there are tools in store, and work wears them. */
export const TOOLS = {
  axe: { name: 'Axe', works: ['camp'], about: 'Timber yards' },
  pick: { name: 'Pick', works: ['quarry', 'bloomery'], about: 'Quarries and iron works' },
  sickle: { name: 'Sickle', works: ['farm', 'flax'], about: 'Fields and flax fields' },
};
export const TOOLED = Object.values(TOOLS).flatMap((t) => t.works);
/** What makers leave in the store, for the homes and the builders. */
export const LEFT = { grain: 30, timber: 30, bread: 20 };
const SAWN = 40; // a sawmill leaves enough timber for a home and the repairs
export const spare = (city, good, kind) => Math.max(0, city.goods[good] - (kind === 'sawmill' ? SAWN : LEFT[good] || 0));
const CAKES = { takes: { flour: 3, fruit: 2 }, gives: { cakes: 3 } };
const smoked = (good) => ({ takes: { [good]: MAKES.smokehouse[0].meat, timber: MAKES.smokehouse[0].timber }, gives: MAKES.smokehouse[1] }), SMOKED = { meat: smoked('meat'), fish: smoked('fish') };

export const knows = (city, step) => Boolean(city.known?.includes(step));
/** What a work makes now and from what, in an hour with all hands, or null if it makes nothing. */
export function recipe(city, i) {
  const k = KINDS[i.kind];
  if (!k?.gives || (i.kind === 'orchard' && !knows(city, 'graft'))) return null;
  if (i.kind === 'bakehouse' && i.bakes) return CAKES;
  if (i.kind === 'smokehouse') { const has = (g) => (i.stock?.[g] || 0) * 100 + city.goods[g]; return SMOKED[has('fish') > has('meat') ? 'fish' : 'meat']; } // what lies there already goes first
  return k;
}
/** Lets a bakehouse bake cakes, or bread again. What is ready goes to the store first. Returns why not, or null. */
export function bake(city, i, cakes) {
  if (i?.kind !== 'bakehouse' || i.left) return 'Only a finished bakehouse can do that.';
  if (cakes && !knows(city, 'graft')) return 'Cakes need fruit. Your academy has to learn “Grafting” first.';
  if (Boolean(i.bakes) === Boolean(cakes)) return null;
  const [good] = Object.keys(recipe(city, i).gives);
  city.goods[good] = Math.max(city.goods[good], Math.min(room(city), city.goods[good] + (i.pile || 0))); i.pile = 0;
  if (cakes) i.bakes = 'cakes'; else delete i.bakes;
  return null;
}
/** What a size of a city asks for, in words. */
export const asksFor = (stage) => `${STAGES[stage].from} people${STAGES[stage].crafts ? ` and ${STAGES[stage].crafts} crafts` : ''}`;
/** Why a building is not open yet, as a sentence and in short, or null if it is. */
export function closed(city, kind) {
  const { name, stage = 0, step } = KINDS[kind];
  if (stage > city.best) return { why: `${name} opens when your camp has grown into a ${STAGES[stage].name.toLowerCase()}, with ${asksFor(stage)}.`, short: `Opens as a ${STAGES[stage].name.toLowerCase()}` };
  if (step && !knows(city, step)) return { why: `${name} opens when your academy has learned “${STEPS[step].name}”.`, short: `Learn “${STEPS[step].name}”` };
  return null;
}
/** The goods that people have heard of here. Travellers offer no others. */
export const FROM = { meat: 'oven', fruit: 'graft', flour: 'wheel', bread: 'oven', cakes: 'graft', 'smoked food': 'oven', boards: 'saw', tools: 'smith', arms: 'watch', 'travel food': 'watch' };
export const heardOf = (city) => GOODS.filter((g) => !FROM[g] || knows(city, FROM[g]));

// ---------- the academy ----------

const academy = (city) => city.items.find((i) => i.kind === 'academy' && !i.left);
/** Why the academy can't learn a step now, as a sentence, or null if it can. */
export function hindered(city, id) {
  const s = Object.hasOwn(STEPS, id) && STEPS[id], school = academy(city);
  if (!s) return 'Nobody knows this step.';
  if (knows(city, id)) return 'Your city knows this already.';
  if (!school) return 'It takes a finished academy.';
  if (!joined(city).has(school.id)) return 'The academy needs a road to the market square.';
  if (city.study) return city.study.id === id ? 'They are learning this now.' : `They are learning “${STEPS[city.study.id].name}” now. One step at a time.`;
  const before = s.needs.filter((n) => !knows(city, n)); if (before.length) return `First comes ${before.map((n) => `“${STEPS[n].name}”`).join(' and ')}.`;
  const short = Object.entries(s.cost).filter(([g, n]) => city.goods[g] < n);
  return short.length ? `You need ${short.map(([g, n]) => `${Math.ceil(n - city.goods[g])} more ${g}`).join(' and ')}.` : null;
}
/** Begins to learn a step. Returns why not, or null. */
export function learn(city, id) {
  const no = hindered(city, id); if (no) return no;
  for (const [g, n] of Object.entries(STEPS[id].cost)) city.goods[g] -= n;
  city.study = { id, left: STEPS[id].time };
  return null;
}

// ---------- places that use goods ----------

export const MEAL = { grain: 15 }; // what the academy eats in a day while there is no bread
/** What a place uses in a day as things are now, or null if it uses nothing now. */
export function uses(city, i) {
  const u = KINDS[i.kind]?.uses;
  if (!u || i.left || i.rest || i.hurt || (i.kind === 'academy' && (!city.study || i !== academy(city))) || (i.kind === 'drill' && (!city.drill || i !== city.items.find((o) => o.kind === 'drill' && !o.left)))) return null;
  return i.kind === 'academy' && city.goods.bread < 1 ? MEAL : u;
}
/** If a place that uses goods has all it needs. Without them it waits, and nothing is lost. */
export const open = (city, kind) => city.items.some((i) => i.kind === kind && i.open);
/** Lets the places use their goods for so many minutes, and the academy learn. */
export function serve(city, minutes, news) {
  for (const i of city.items) {
    if (!KINDS[i.kind]?.uses) continue;
    const u = joined(city).has(i.id) && uses(city, i), part = minutes / 1440;
    i.open = Boolean(u) && Object.entries(u).every(([g, n]) => city.goods[g] >= n * part);
    if (!i.open) continue;
    for (const [g, n] of Object.entries(u)) city.goods[g] -= n * part;
    if (i.kind === 'drill') { exercise(city, minutes, news); if (!city.drill) i.open = false; }
    if (i.kind !== 'academy') continue;
    city.study.left -= minutes; if (city.study.left > 0) continue;
    const { id } = city.study, opened = Object.values(KINDS).filter((k) => k.step === id).map((k) => k.name.toLowerCase());
    (city.known ||= []).push(id); delete city.study; i.open = false;
    news.push(`Your academy has learned “${STEPS[id].name}”.${opened.length ? ` You can build a ${opened.join(' and a ')} now.` : ` ${STEPS[id].about}`}`);
  }
}
/** If what a saved city says about all this can be used. */
export function schooled(c) {
  const known = c.known ?? [];
  return Array.isArray(known) && new Set(known).size === known.length && known.every((s) => typeof s === 'string' && Object.hasOwn(STEPS, s))
    && (c.study === undefined || Boolean(c.study && typeof c.study.id === 'string' && Object.hasOwn(STEPS, c.study.id) && !known.includes(c.study.id) && Number.isFinite(c.study.left) && c.study.left > 0 && c.study.left <= STEPS[c.study.id].time))
    && c.items.every((i) => (i.bakes === undefined || (i.kind === 'bakehouse' && i.bakes === 'cakes')) && ['boolean', 'undefined'].includes(typeof i.open));
}
