// Display choices only. No extra fields in the saved city and no use of the simulation's random stream.
import { deedOf, undone } from './deeds.js';
import { POST, mostPosts, outside } from './world.js';
import { FOLK, PLENTY, REPAIRS, TEMPLE } from './balance.js';
import { GOALS, GOODS, KINDS, landed, room, swapped, swapsOf, SIZE, STAGES, angry, bored, doing, banquet, idle, fed, fit, flows, ground, hinder, holds, larder, needed, network, people, repairs, supply, waits, wants, what, wide } from './city-rules.js';
import { waiting } from './folk.js';
import { ANIMALS, guestsOf, spot } from './guests.js';
import { WANTED, asked, away, councilOf, progress } from './council.js';
import { STEPS, closed, hindered, knows, spare } from './craft.js';
import { PLACES, UNITS, brimful, rations, ready, shutGoal, untrained } from './journey.js';
import { TROUBLES, today } from './polis.js';

const seasons = [
  { name: 'Spring', rise: 6, grass: '#8CC05E', slope: '#A8BE68', forest: '#639551', leaves: ['#558B58', '#7CAD63', '#A1CA70'] },
  { name: 'Summer', rise: 5, grass: '#7FB04F', slope: '#A9BB59', forest: '#618646', leaves: ['#3E7448', '#60904F', '#8DAE55'] },
  { name: 'Autumn', rise: 6.5, grass: '#B5A458', slope: '#CB944F', forest: '#926E42', leaves: ['#A2482B', '#D46B2D', '#F6AE41'] },
  { name: 'Winter', rise: 8, grass: '#D5E4E6', slope: '#A9C3CE', forest: '#809E9B', leaves: ['#607F84', '#93B3BD', '#FFFFFF'] },
];
const smooth = (x) => { const f = Math.max(0, Math.min(1, x)); return f * f * (3 - 2 * f); };

export function daylight(minutes, enabled = true) {
  const day = Math.floor(minutes / 1440), season = seasons[Math.floor(day / 7) % seasons.length] || seasons[0];
  const hour = enabled ? minutes / 60 % 24 : 12;
  const sun = Math.min(hour, 24 - hour) - season.rise;
  const dark = 1 - smooth((sun + 1.5) / 3);
  const warmth = smooth((sun + 1.5) / 1.8) * (1 - smooth((sun - 0.3) / 3));
  return { day: day + 1, season, hour, dark, warmth, west: hour > 12 };
}

/** What the streets show now, in a few words. */
export function streets(city) {
  const homes = city.items.filter(angry).length, resting = city.items.filter((i) => i.hurt).length, trouble = city.polis?.trouble;
  return [city.party && 'Feast', trouble && `${TROUBLES[trouble.kind].name} tomorrow at dawn`, city.polis?.flood > city.minutes && 'High water', homes && `${homes} angry ${homes === 1 ? 'home' : 'homes'}`,
    resting && `${resting} ${resting === 1 ? 'work rests' : 'works rest'}`].filter(Boolean).join(' · ');
}

const CRAFTS = [['mill', 'Build a mill. Flour is the way to bread.'], ['bakehouse', 'Build a bakehouse and bake bread.'], ['sawmill', 'Build a sawmill for boards.'], ['smithy', 'Build a smithy for tools.'], ['lodge', 'Build a hunting lodge beside the forest.'], ['smokehouse', 'Build a smokehouse. The sports hall needs its food.'], ['sports', 'Build a sports hall.'], ['armoury', 'Build an armoury for your first unit.'], ['provisions', 'Build a provisions house. Travellers must eat.'], ['drill', 'Build a training yard.']];
// The first suggestions lead to a preview. An inspection never buys or removes anything.
export function nextStep(city) {
  const step = advice(city), p = city.polis; if (!step.wait || city.best > 1 || city.minutes < (p?.rest || 0)) return step;
  const small = Object.entries(SMALL).find(([k, s]) => !p?.tried?.includes(k) && city.best >= (s.from || 0) && !(city.chain && k === 'world')); return small ? { ...small[1], small: small[0] } : step;
}
/** What the city needs next. `wait` is set if the player can only wait for it. */
function advice(city) {
  const has = (kind) => city.items.some((i) => i.kind === kind), homes = city.items.filter((i) => i.kind === 'home'), done = homes.filter((h) => !h.left), p = city.polis, folk = people(city);
  const rate = flows(city), use = wants(city), mend = repairs(city), begun = (kind) => city.items.some((i) => i.kind === kind && i.left), busy = needed(city);
  /** The goods that are missing: a work that wins them if they come too slowly, or how long it takes. */
  const missing = (name, cost) => {
    const [good, much] = Object.entries(cost).find(([g, n]) => city.goods[g] < n), short = Math.ceil(much - city.goods[good]), more = rate[good] - use[good] - (mend[good] || 0) / 24;
    let kind = WINS[good]; const chain = [good]; // a maker that waits for its own goods is helped by whoever wins those
    while (has(kind) && !begun(kind) && KINDS[kind].takes) { const lack = Object.keys(KINDS[kind].takes).find((g) => spare(city, g, kind) < 3); if (!lack || chain.includes(lack)) break; chain.push(lack); kind = WINS[lack]; }
    if (kind === 'farm' && larder(city) >= PLENTY) kind = null; // there is enough, and time brings the rest
    if (kind && !begun(kind) && city.items.filter((i) => i.kind === kind).length <= folk / (kind === 'farm' ? 25 : 40) && !closed(city, kind) && more * 36 < short && busy < folk && Object.entries(KINDS[kind].cost).every(([g, n]) => city.goods[g] >= n) && suggestion(city, kind)) return { kind, text: `${name} ${name === 'Repairs' ? 'need' : 'needs'} ${short} more ${good}. ${chain.length > 1 ? `The makers wait for ${chain.at(-1)}. ` : ''}${has(kind) ? `One more ${KINDS[kind].name.toLowerCase()} helps.` : KINDS[kind].about}` };
    return { wait: true, text: `${name} ${name === 'Repairs' ? 'need' : 'needs'} ${short} more ${good}. ${kind && begun(kind) ? `The builders are at work on the ${KINDS[kind].name.toLowerCase()}.` : more > 0.05 ? `That takes about ${more * 24 < short ? plural(Math.ceil(short / more / 24), 'day') : plural(Math.ceil(short / more), 'hour')}.` : chain.length > 1 ? `The makers wait for ${chain.at(-1)}.` : 'Look at what you win and use.'}`, dialog: 'store-box' };
  };
  const pays = (cost) => Object.entries(cost).every(([g, n]) => city.goods[g] >= n);
  const work = (kind, text) => {
    if (!pays(KINDS[kind].cost)) return missing(KINDS[kind].name, KINDS[kind].cost);
    if (['academy', 'sports', 'drill'].includes(kind) && !suggestion(city, kind)) return { text: `No road can reach a place for ${{ academy: 'an academy', sports: 'a sports hall', drill: 'a training yard' }[kind]}. Take down something beside the road.`, dialog: 'list-box' };
    if (kind === 'home' && !suggestion(city, 'home')) { const plot = quarter(city); return (plot && join(plot, 'No room is left beside your roads. Build one to new ground.')) || { text: 'No room is left for homes. Take something down or move it.', dialog: 'list-box' }; }
    return { kind, text };
  };
  /** A road from an item to the market square, if one can be built. */
  const join = (i, text) => { const path = lane(city, i); return path?.length ? (city.goods.stone < path.length * KINDS.road.cost.stone ? missing('This road', { stone: Math.ceil(path.length * KINDS.road.cost.stone) }) : { kind: 'road', path, text }) : null; };
  const met = network(city).met, cut = city.items.find((i) => i.kind !== 'home' && KINDS[i.kind]?.hands && i.kind !== 'orchard' && !met.has(i.id));
  const road = (i) => join(i, `Build a road from the ${KINDS[i.kind].name.toLowerCase()} to the market square. An ox cart carries twice as much.`);
  /** The next real step for the wish that was picked. `now` is set if the player can do something about it. */
  const wanted = (pick) => {
    const w = WANTED[pick.id], place = { dialog: 'hall-box', at: 'council-title' }, base = pick.base || 0, baker = city.items.find((i) => i.kind === 'bakehouse' && !i.left);
    const goods = w.party ? (city.party ? {} : banquet(city, true)) : asked(city, pick.id), short = Object.entries(goods).filter(([g, n]) => city.goods[g] < n);
    if (short.length) {
      const [good, n] = short[0];
      if (good === 'bread' && baker?.bakes) return { item: baker, text: 'Tap the bakehouse and bake bread again. The council wishes for it.' };
      if (good === 'cakes' && baker) {
        if (!baker.bakes) return { item: baker, text: `Tap the bakehouse and bake cakes. The council wishes for them.` };
        if (city.goods.fruit < 3 && has('orchard') && city.items.filter((i) => i.kind === 'orchard').length < 12 && !begun('orchard')) return work('orchard', 'Cakes need fruit. Plant one more orchard.');
        return { ...place, text: `The bakehouse bakes cakes for the council: ${Math.floor(city.goods.cakes)} of ${n}.` };
      }
      return { ...place, ...missing(`“${w.name}”`, Object.fromEntries(short)) };
    }
    if (away(city)) return { ...place, text: `The cart for “${w.name}” is on its way. The next load can go in ${plural(Math.ceil(away(city) / 60), 'hour')}.` };
    if (w.party && city.party) return { ...place, text: 'The city dances for the council. Let the feast go on.' };
    if (w.party) return { text: 'Everything for a great feast is in store. The council wants to dance.', dialog: 'hall-box', at: 'feast', now: true };
    if (w.build && city.items.filter((i) => i.kind === w.build[0]).length < (pick.id === 'painted' ? (w.holds(city, base) ? 0 : homes.length + 1) : base + w.build[1])) return pick.id === 'painted' && space >= 4 ? { ...place, text: 'New homes for the council’s wish wait for newcomers.' } : work(w.build[0], `The council wishes: ${low(w.text)}`);
    if (pick.id === 'busy' && idle(city) > 0.1) { const kind = ['fishery', 'flax', 'quarry', 'amber', 'camp', 'lodge'].filter((k) => !closed(city, k) && suggestion(city, k)).sort((a, b) => city.items.filter((i) => i.kind === a).length - city.items.filter((i) => i.kind === b).length)[0]; if (kind && !begun(kind)) return work(kind, `The council wants work for every hand. Build one more: ${KINDS[kind].name.toLowerCase()}.`); }
    if (pick.id === 'calm') { const sad = done.filter((h) => h.people).sort((a, b) => a.mood - b.mood)[0]; if (sad && sad.mood <= 50 && !w.holds(city)) return { item: sad, text: 'The council wants good days for all. See why this home is not content.' }; }
    if (pick.id === 'trip' && !city.trip) { if (ready(city).length) return { text: 'The council wants stories from far away. Send a company out.', dialog: 'trip-box', now: true }; if (Object.keys(UNITS).some((u) => !untrained(city, u))) return { text: 'The council wants stories from far away. Train a unit.', dialog: 'trip-box', now: true }; }
    return { ...place, text: `The council wishes: ${low(w.text)}` };
  };
  if (!has('farm')) return work('farm', 'Grow grain on fertile soil.');
  if (cut?.kind === 'farm') { const way = road(cut); if (way) return way; }
  if (p?.trouble && !p.trouble.yield && !p.trouble.ready) return { text: `${TROUBLES[p.trouble.kind].name} tomorrow. Two people have advice.`, dialog: 'hall-box' };
  const far = done.find((h) => !supply(city, h));
  if (far) return join(far, 'No road leads to this home. Build one.') || { item: far, text: 'No road leads to this home.' };
  const eaten = use.grain + use.bread * 1.5, won = rate.grain + rate.bread * 1.5 + Math.max(0, -Math.min(0, rate.flour)); // flour on its way to the oven is not lost
  if (done.length && won < eaten && larder(city) < 30 && !begun('farm') && (people(city) > FOLK.stay || !has('farm'))) { // so few can't work on a second field
    const field = work('farm', larder(city) < 12 ? 'The grain runs out. Add a field.' : 'Your people eat more than your fields give. Add a field.'); if (!field.kind || suggestion(city, field.kind)) return field;
  }
  const unhappy = done.find(angry);
  if (unhappy && people(city) > FOLK.stay) return { item: unhappy, text: 'See why this home is angry.' };
  if (!has('camp')) return work('camp', 'Cut timber beside the forest.');
  if (!has('quarry')) return work('quarry', 'Quarry stone on bare rock.');
  if (cut) { const way = road(cut); if (way) return way; }
  if (p?.asks.length) return { text: p.asks.length > 1 ? 'Two families ask you for something.' : 'A family asks you for something.', dialog: 'hall-box' };
  const fix = Object.fromEntries(Object.entries(mend).map(([g, n]) => [g, Math.ceil(n) + REPAIRS.spare]));
  if (p?.shabby && !pays(fix)) return missing('Repairs', fix);
  if (!city.best && homes.length < 6) return work('home', 'Give each home two or three neighbours.');
  if (!has('well')) return work('well', 'Dig a well near the homes.');
  if (city.best && !p?.law) return { text: 'Your people wait for a law.', dialog: 'hall-box' };
  if (Object.keys(STEPS).some((s) => !hindered(city, s))) return { text: 'Your academy can learn something new.', dialog: 'study-box' };
  const space = homes.reduce((n, h) => n + (h.left ? 4 : holds(city, h)), 0) - folk; // places for newcomers
  if (space < 4 && larder(city) >= 24 && (busy > folk * 0.8 || !city.best)) return work('home', city.best ? 'Every home is full. Newcomers need a place.' : 'Give each home two or three neighbours.');
  if (city.best && !has('academy')) return work('academy', 'Build an academy. A town needs people and crafts.');
  if (busy < folk * 1.05) { // there are hands for more
    if (!has('fishery')) return work('fishery', 'Many hands are idle. Build a fishing house on the beach.');
    if (city.best) {
      if (!has('flax')) return work('flax', 'Plant flax. Homes like linen.');
      if (!has('brewery')) return work('brewery', 'Build a brewhouse. Homes and feasts want beer.');
      for (const [kind, text] of CRAFTS) if (!has(kind) && !closed(city, kind) && (!['lodge', 'smokehouse'].includes(kind) || knows(city, 'games')) && (!['armoury', 'provisions', 'drill'].includes(kind) || city.best > 2)) return work(kind, text);
      if (knows(city, 'saw') && !has('bloomery')) return work('bloomery', 'Build iron works on the dark rock. Tools need iron.');
    }
  }
  if (!has('orchard')) return work('orchard', 'Plant an orchard between painted houses.');
  if (city.best && city.study && !rate.bread && city.goods.grain + city.goods.bread < 1) return { text: 'The academy waits for bread or grain.', dialog: 'store-box' };
  if (city.best && !city.study) { // the next craft that can be learned, and what it still needs
    const next = Object.keys(STEPS).filter((s) => !knows(city, s) && STEPS[s].needs.every((n) => knows(city, n))), school = city.items.find((i) => i.kind === 'academy');
    if (next.length && school && !school.left) {
      const baker = city.items.find((i) => i.kind === 'bakehouse' && !i.left), cakes = STEPS.games.cost.cakes;
      if (baker && knows(city, 'graft') && next.includes('games') && !baker.bakes && city.goods.cakes < cakes) return { item: baker, text: `Tap the bakehouse and bake ${cakes} cakes. The academy wants them for “Games”.` };
      return missing(`“${STEPS[next[0]].name}”`, STEPS[next[0]].cost);
    }
  }
  const trips = today(city) % 2 === 0; // every other day, so that Pip also has something for those who send nobody out
  if (trips && !city.trips && !city.trip && ready(city).length && !rations(city, 'forest', 15).lacks) return { text: 'Your first company can set out.', dialog: 'trip-box' };
  if (trips && !city.trips && !city.band?.length && !untrained(city, 'scouts')) return { text: 'Train your first unit.', dialog: 'trip-box' };
  if (trips && !city.trip && brimful(city) && knows(city, 'watch') && Object.keys(PLACES).some((g) => !shutGoal(city, g))) {
    if (ready(city).length) return { text: 'The grain store is full. Send a company out: spare grain feeds it.', dialog: 'trip-box' };
    if (Object.keys(UNITS).some((u) => !untrained(city, u))) return { text: 'The grain store is full. Train a unit, and spare grain feeds it on the way.', dialog: 'trip-box' };
  }
  const baker = city.items.find((i) => i.kind === 'bakehouse' && !i.left), council = councilOf(city);
  const forWish = council?.pick && (WANTED[council.pick.id].party ? banquet(city, true).cakes : asked(city, council.pick.id).cakes) || 0; // cakes that the council waits for
  if (baker?.bakes && knows(city, 'games') && (city.goods.cakes >= Math.max(60, forWish) || (city.goods.fruit < 2 && !forWish))) return { item: baker, text: 'Cakes enough. Tap the bakehouse and bake bread again.' };
  const temple = city.items.find((i) => i.kind === 'temple'), wish = progress(city);
  if (temple && waits(temple)) return pays(TEMPLE[temple.paid].cost) ? { item: temple, text: `The great temple can go on: ${low(TEMPLE[temple.paid].name)}.` } : missing(TEMPLE[temple.paid].name, TEMPLE[temple.paid].cost);
  if (city.best > 2 && !temple) return work('temple', 'Begin the great temple. It grows in three parts.');
  if (wish?.ready) return { text: `A load for “${WANTED[council.pick.id].name}” is ready. Send the cart.`, dialog: 'hall-box', at: 'council-title' };
  if (council?.offer.length && !council.pick) return { text: 'The council has three wishes.', dialog: 'hall-box', at: 'council-title' };
  const hope = council?.pick && wanted(council.pick); if (hope && (hope.kind || hope.item || hope.now)) return hope;
  if (city.best && !has('granary')) return work('granary', 'Build a granary. It holds 300 more of every good.');
  if (bored(city)) { // more people than work
    const kind = ['fishery', 'flax', 'quarry', 'amber', 'camp', 'lodge'].filter((k) => !closed(city, k)).sort((a, b) => city.items.filter((i) => i.kind === a).length - city.items.filter((i) => i.kind === b).length)[0];
    if (kind) return work(kind, `Many hands are idle. ${has(kind) ? 'One more' : 'Here is a place for one'}: ${KINDS[kind].name.toLowerCase()}.`);
  }
  if (city.best > 1 && !has('masks')) return work('masks', 'Build a ring of masks.');
  const grown = STAGES[city.best + 1];
  if (grown && folk < grown.from && space < 10 && larder(city) >= 24) return work('home', `A ${low(grown.name)} needs ${grown.from} people. Build one more home.`);
  const due = chores(city, work, pays), chore = due[Math.floor(city.minutes / 720) % due.length]; // two different ones a day, so that nobody has to follow
  if (grown && folk < grown.from) return (chore && { ...chore, wait: city.best < 2 }) || { text: `A ${low(grown.name)} needs ${grown.from} people${grown.crafts ? ` and ${grown.crafts} crafts` : ''}. ${larder(city) < FOLK.larder ? 'Newcomers want to see more food in the store.' : 'Newcomers are on their way.'}`, dialog: 'hall-box', wait: true };
  if (chore) return chore;
  if (hope) return hope;
  const goal = GOALS.find((g) => !city.done.includes(g.id));
  return goal ? { text: goal.text, dialog: 'goal-box' } : { text: 'Meet your citizens.', dialog: 'folk-box' };
}
/** What a city can do again and again while it waits. A village saves its goods, so it only gets what costs little. `chore` is the name under which the page notes the day it was done. */
function chores(city, work, pays) {
  if (!city.best) return [];
  const has = (kind) => city.items.some((i) => i.kind === kind), did = city.polis?.did || {}, now = today(city), all = [], most = room(city);
  const add = (chore, days, step) => { if (step && (city.best > 1 || ['talk', 'world', 'deed', 'mosaic', 'stroll'].includes(chore)) && !(now - (did[chore] ?? -99) < days)) all.push({ ...step, chore }); };
  for (const [kind, text] of [['quay', 'Build a landing place. Travellers come there to swap.'], ['moot', 'Build a moot under the linden. A quarrel ends sooner there.'], ['shrine', 'Build a shrine. The homes around it like it.']]) if (!has(kind) && !closed(city, kind) && pays(KINDS[kind].cost) && suggestion(city, kind)) add(kind, 2, work(kind, text));
  for (const a of guestsOf(city)) if (spot(city, a)) add(`guest-${a}`, 14, { guest: a, text: `The ${low(ANIMALS[a].name)} lives in your city. Hear what it knows.` });
  if (city.folk?.all && waiting(city).length) add('talk', 1, { text: 'Somebody wants to speak with you.', dialog: 'folk-box' });
  if (!city.trip && ready(city).length && !shutGoal(city, 'forest') && !rations(city, 'forest', 15).lacks) add('trip', 2, { text: 'Your company is rested. Choose where it goes next.', dialog: 'trip-box' });
  if (Object.keys(UNITS).some((u) => !untrained(city, u))) add('train', 3, { text: 'Your city can train one more unit.', dialog: 'trip-box' });
  if (!city.party && pays(banquet(city))) add('feast', 6, { text: 'There is beer enough for a feast.', dialog: 'hall-box', at: 'feast' });
  const full = GOODS.find((g) => city.goods[g] >= most * 0.9); if (full && landed(city) && swapped(city).length < swapsOf(city)) add('swap', 2, { text: `Your store is full of ${full}. See what travellers give for it.`, dialog: 'swap-box' });
  if (city.polis?.fair?.held && !city.polis.fair.until) add('market', 7, { item: city.items.find((i) => i.kind === 'market'), text: 'See what the neighbours left on the market square.' });
  if (!city.chain && outside(city).posts.length < mostPosts(city) && pays(POST.cost)) add('outpost', 4, { text: 'Your city can look after one more outpost. It pushes your border and finds goods.', dialog: 'world-box' });
  if (!city.chain && !outside(city).away.length) add('world', 1, { text: 'Fog lies over the world. Send somebody out to look.', dialog: 'world-box' });
  if (!undone(city) && larder(city) > 3) add('deed', 3, { text: `Your law has a deed of its own: ${low(deedOf(city).name)}.`, dialog: 'hall-box', at: 'deed-title' });
  const next = city.best === 2 && GOALS.filter((g) => !city.done.includes(g.id)); if (next?.length) add('goal', 1, { text: next[now % next.length].text, dialog: 'goal-box' });
  if (!city.mosaic) add('mosaic', 8, { text: 'One of your grown worlds can lie on the market square as a mosaic.', dialog: 'mosaic-box' });
  add('stores', 2, { text: 'Look into the store. It shows what comes in and what goes out.', dialog: 'store-box' });
  if (!city.chain) add('code', 9, { text: 'Show your city to a friend. A code is enough for a visit.', dialog: 'visit-box' });
  add('stroll', 1, { walk: true, text: 'Take a walk through your city and greet the people.' });
  const crowded = !city.party && city.items.find((i) => i.kind === 'home' && !i.left && doing(city, i).word === 'crowded'); if (crowded) add('crowded', 7, { item: crowded, text: 'Too many homes touch this one.' });
  return all;
}
/** Small things to do while a camp or a village has to wait for people or goods, once each and some hours apart. */
export const SMALL = {
  folk: { text: 'The first people have moved in. Say hello to them.', dialog: 'folk-box' },
  dog: { text: 'Your dog wants to look nice. Choose its colour, and your own hat.', dialog: 'look-box' },
  walk: { text: 'Take a walk through your camp.', walk: true },
  role: { text: 'Who do you want to be here? Choose a role.', dialog: 'role-box' },
  stores: { text: 'See what your city wins and uses.', dialog: 'store-box', from: 1 },
  goals: { text: 'Look at your goals. Each one brings a gift.', dialog: 'goal-box', from: 1 },
  study: { text: 'See what an academy can learn.', dialog: 'study-box', from: 1 },
  names: { text: 'Look who lives here now. Some have a wish.', dialog: 'folk-box', from: 1 },
  list: { text: 'See all your buildings in one list.', dialog: 'list-box', from: 1 },
  world: { text: 'Open the world map. Fog lies over all that nobody has seen, and you can send people into it.', dialog: 'world-box', from: 1 },
  linden: { text: 'Go to the council under the linden. It shows how your village grows.', dialog: 'hall-box', from: 1 },
  stroll: { text: 'Walk through your village. It has grown.', walk: true, from: 1 },
};
const low = (s) => s[0].toLowerCase() + s.slice(1), plural = (n, one) => (n === 1 ? `one ${one}` : `${n} ${one}s`);
/** The work that wins a good, or makes it. */
const WINS = { timber: 'camp', stone: 'quarry', fish: 'fishery', flax: 'flax', beer: 'brewery', iron: 'bloomery', amber: 'amber', grain: 'farm', meat: 'lodge', flour: 'mill', bread: 'bakehouse', boards: 'sawmill', tools: 'smithy', 'smoked food': 'smokehouse', arms: 'armoury', 'travel food': 'provisions' };
/** Level ground for a few new homes, as close to the market square as there is, to which a road can be built. */
function quarter(city) {
  const free = (x, y) => { for (let v = 0; v < 7; v += 3) for (let u = 0; u < 7; u += 3) if (hinder(city, 'home', x + u, y + v, true)) return false; return true; };
  const all = []; for (let y = 3; y < SIZE - 9; y++) for (let x = 3; x < SIZE - 9; x++) all.push([Math.hypot(x - 45, y - 45), x, y]);
  for (const [, x, y] of all.sort((a, b) => a[0] - b[0])) if (free(x, y) && lane(city, { kind: 'home', x, y })?.length) return { kind: 'home', x, y };
  return null;
}
/** The plots for a road from an item to the nearest road that leads to the market square, or null if there is no way. */
export function lane(city, item) {
  const { roads } = network(city), w = wide(item.kind), from = new Map(), list = [], free = (x, y) => x >= 0 && y >= 0 && x < SIZE && y < SIZE && (roads[y * SIZE + x] || what(city, x, y)?.kind === 'road' || !hinder(city, 'road', x, y, true));
  const far = item.kind === 'home' ? 3 : 0; // a home only wants a road close by
  for (let k = 0; k < w; k++) for (const [x, y] of [[item.x + k, item.y - 1], [item.x + k, item.y + w], [item.x - 1, item.y + k], [item.x + w, item.y + k]]) if (!from.has(y * SIZE + x) && free(x, y)) { from.set(y * SIZE + x, null); list.push([x, y]); }
  const square = city.items.find((i) => i.kind === 'market'), m = wide('market'), beside = (x, y) => (x >= square.x && x < square.x + m && (y === square.y - 1 || y === square.y + m)) || (y >= square.y && y < square.y + m && (x === square.x - 1 || x === square.x + m));
  for (let n = 0; n < list.length; n++) {
    const [x, y] = list[n], at = y * SIZE + x;
    if (roads[at] || beside(x, y)) { const out = []; for (let k = at; k != null; k = from.get(k)) if (!roads[k] && !what(city, k % SIZE, Math.floor(k / SIZE))) out.push([k % SIZE, Math.floor(k / SIZE)]); return far ? out.slice(0, Math.max(1, out.length - far)) : out; }
    for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (free(a, b) && !from.has(b * SIZE + a)) { from.set(b * SIZE + a, at); list.push([a, b]); }
  }
  return null;
}

// Prefer the market road and the missing corner of the starting block. Always go through
// the same snap and placement checks as a press on the map, including in an older city.
const sites = {
  farm: [[50, 66]], camp: [[28, 41]], lodge: [[28, 41]], quarry: [[31, 14]],
  home: [[55, 48], [58, 48], [58, 45]], // with the first three a ring, and room for an orchard inside
  well: [[52, 49]], orchard: [[55, 45]],
  ...Object.fromEntries(['academy', ...CRAFTS.map(([k]) => k)].filter((k) => k !== 'lodge').map((k) => [k, [[47, 53]]])), // beside a road, as close to the market square as there is room
};
/** Where a road to the market square is, or could still be built. */
function reach(city) {
  const seen = new Uint8Array(SIZE * SIZE), { roads } = network(city), todo = []; roads.forEach((r, k) => { if (r) { seen[k] = 1; todo.push(k); } });
  while (todo.length) { const k = todo.pop(), x = k % SIZE, y = Math.floor(k / SIZE); for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (a >= 0 && b >= 0 && a < SIZE && b < SIZE && !seen[b * SIZE + a] && !hinder(city, 'road', a, b)) { seen[b * SIZE + a] = 1; todo.push(b * SIZE + a); } }
  return seen;
}
/** The five plots after each end of a road. Pip keeps them free, so that a road can always go on. */
function onward(city) {
  const { roads } = network(city), on = (x, y) => x >= 0 && y >= 0 && x < SIZE && y < SIZE && (roads[y * SIZE + x] || city.items.some((i) => i.kind === 'market' && x >= i.x && y >= i.y && x < i.x + wide('market') && y < i.y + wide('market'))), out = [];
  roads.forEach((r, k) => { if (!r) return; const x = k % SIZE, y = Math.floor(k / SIZE), from = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => on(x + a, y + b)); if (from.length === 1) for (let n = 1; n < 6; n++) out.push([x - from[0][0] * n, y - from[0][1] * n]); });
  return out;
}
/** If a building there would touch one of these roads. */
function roadside(roads, kind, x, y) { const w = wide(kind); for (let k = 0; k < w; k++) for (const [a, b] of [[x + k, y - 1], [x + k, y + w], [x - 1, y + k], [x + w, y + k]]) if (a >= 0 && b >= 0 && a < SIZE && b < SIZE && roads[b * SIZE + a]) return true; return false; }
/** A good place for a home: `least` to three others touch it, it can be reached, and nobody there gets too many neighbours. */
function neighbourly(city, x, y, least) {
  const homes = city.items.filter((i) => i.kind === 'home'), touch = (h, u, v) => Math.abs(h.x - u) <= 3 && Math.abs(h.y - v) <= 3, near = homes.filter((h) => touch(h, x, y));
  return near.length >= least && near.length < 4 && supply(city, { x, y }) && near.every((h) => homes.filter((o) => touch(o, h.x, h.y)).length < 4); // it touches itself
}
const found = new WeakMap();
/** A good place for a building, or null. It is looked for once and kept until something is built or learned. */
export function suggestion(city, kind) {
  const key = [city.items.length, city.next, city.best, city.known?.length, Object.entries(KINDS[kind].cost).every(([g, n]) => city.goods[g] >= n)].join(); let kept = found.get(city.items);
  if (kept?.key !== key) found.set(city.items, kept = { key }); if (!(kind in kept)) kept[kind] = seek(city, kind); return kept[kind];
}
function seek(city, kind) {
  const anchors = sites[kind] || [[47, 53]], crafts = ['academy', 'brewery', 'granary'].includes(kind) || (kind !== 'lodge' && CRAFTS.some(([k]) => k === kind)), half = Math.floor(wide(kind) / 2);
  const roads = crafts && network(city).roads, ends = kind === 'road' ? [] : onward(city), w = wide(kind);
  const test = (x, y, least = 1, by = roads) => {
    if (kind === 'farm' && least && ground(x, y)?.ground !== 'soil') return null;
    if (hinder(city, kind, x - half, y - half)) return null;
    const [a, b] = fit(city, kind, x, y);
    if (kind === 'farm' && least && ground(a + half, b + half).ground !== 'soil') return null;
    if (kind === 'home' && !neighbourly(city, a, b, least)) return null;
    if (ends.some(([u, v]) => u >= a && v >= b && u < a + w && v < b + w)) return null;
    if (crafts && !roadside(by, kind, a, b)) return null;
    return { x, y };
  };
  for (const [x, y] of anchors) {
    const spot = test(x, y);
    if (spot) return spot;
  }
  const [[cx, cy]] = anchors;
  for (const [least, by] of kind === 'home' ? [[2], [1], [0]] : crafts ? [[1, () => roads], [1, () => reach(city)]] : kind === 'farm' ? [[1], [0]] : [[1]]) for (let r = 1, near = by?.(); r < SIZE; r++) for (let k = -r; k <= r; k++) {
    for (const [x, y] of [[cx + k, cy - r], [cx + k, cy + r], [cx - r, cy + k], [cx + r, cy + k]]) {
      const spot = test(x, y, least, near);
      if (spot) return spot;
    }
  }
  return null;
}

// Skip even the main canvas blit when time passes but nothing visible has changed.
export function stillFrame(city, night) {
  const { season, dark, warmth, west, hour } = daylight(city.minutes, night);
  const light = [season.name, dark, warmth, warmth && west, dark && hour > 16 && hour < 23];
  const items = city.items.map((i) => [i.id, i.left, !!i.people, angry(i), !!i.hurt, !!i.rest, !!i.beast, !!i.shut].join());
  const walkers = city.walkers.map((w) => [w.kind, w.from, w.trail.at(-1), w.cart, w.load && Object.keys(w.load)[0]].join());
  return [light, city.best, !fed(city), city.polis?.flood > city.minutes, city.polis?.trouble?.kind, city.polis?.asks.length, city.folk?.seed, !!city.party, items, walkers].join('|');
}
