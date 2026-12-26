// Optional local check of the balance: a player who does nothing but what Pip says, once an hour, in the practice city.
// node scripts/try-city.mjs [days] [land 1-4] [law: stoic, cynic, mixed or none] [spirit animal or none] [stays, if nobody is sent out] prints on
// which day each step is reached. At the calm pace a day is 96 seconds. With `wishes` as a last word it also measures how many days each wish of
// the council takes. With `own` the animal is the one of the player's own year. The numbers behind it are named at the top of page/balance.js.
import { BREATH } from '../tools/dukat-chain/cmd/dukat-wallet/page/balance.js';
const page = new URL('../tools/dukat-chain/cmd/dukat-wallet/page/', import.meta.url).href;
const [city, craft, view, polis, folk, journey, council, guests, deeds] = await Promise.all(['city-rules', 'craft', 'city-view', 'polis', 'folk', 'journey', 'council', 'guests', 'deeds'].map((n) => import(`${page}${n}.js`)));

function atTheHall(c, law) {
  if (c.polis.trouble) polis.letCome(c, true);
  if (c.polis.asks.length && polis.answer(c, 0, true)) polis.answer(c, 0, false);
  if (c.best && !c.polis.law && law !== 'none') polis.decree(c, law);
  const wishes = council.councilOf(c);
  if (wishes?.offer.length && !wishes.pick) council.pickWish(c, wishes.offer[0]);
  if (council.progress(c)?.ready) council.give(c);
}
/** Sends the whole company as far as it can pass every trouble, or trains one more unit. */
function sendOut(c) {
  const units = {}; for (const u of journey.ready(c)) units[u.kind] = (units[u.kind] || 0) + 1;
  for (const goal of Object.keys(journey.PLACES).reverse()) {
    const plan = { goal, units, spare: 2, order: 'safe' }, o = journey.outfit(c, plan), g = journey.PLACES[goal];
    if ((goal === 'forest' || (o.way >= g.way && o.hold >= g.hold)) && !journey.depart(c, plan)) return;
  }
  journey.train(c, (c.band?.length || 0) % 2 ? 'guards' : 'scouts');
}
export function follow(c, step, law) {
  if (step.path) { for (const [x, y] of step.path) city.build(c, 'road', x, y); return; }
  if (step.kind) { const at = view.suggestion(c, step.kind); if (at) city.build(c, step.kind, ...city.fit(c, step.kind, at.x, at.y)); return; }
  if (step.small) { (c.polis.tried ||= []).push(step.small); c.polis.rest = c.minutes + BREATH; }
  if (step.chore) (c.polis.did ||= {})[step.chore] = polis.today(c);
  if (step.item?.kind === 'temple') city.goOn(c, step.item);
  if (step.at === 'deed-title') deeds.act(c);
  if (step.at === 'feast') city.feast(c, !step.chore);
  if (step.dialog === 'hall-box') atTheHall(c, law);
  if (step.dialog === 'study-box') { const next = Object.keys(craft.STEPS).find((id) => !craft.hindered(c, id)); if (next) craft.learn(c, next); }
  if (step.dialog === 'trip-box') sendOut(c);
  if (/Tap the bakehouse/.test(step.text)) craft.bake(c, c.items.find((i) => i.kind === 'bakehouse'), !/bread again/.test(step.text));
}
/** What Pip says now. To a city that wants no law he speaks as if it had one, or he would ask for nothing else. */
function asked(c, law) { if (law !== 'none' || !c.best) return view.nextStep(c); c.polis.law = 'mixed'; const step = view.nextStep(c); c.polis.law = null; return step; }
/** Days that a player who follows Pip needs for one wish, from a city as it is, or null after `most` days. */
export function wish(saved, id, law, most = 20) {
  const c = structuredClone(saved), k = council.councilOf(c); k.offer = [id]; council.pickWish(c, id); const had = k.won.length;
  for (let hour = 1; hour <= most * 24; hour++) { follow(c, view.nextStep(c), law); follow(c, view.nextStep(c), law); city.pass(c, 60); if (k.won.length > had) return +(hour / 24).toFixed(1); }
  return null;
}
export function play(land, days, law = 'mixed', soul = null, stays = false, test = null, own = false) {
  guests.playAs(soul, own);
  const c = city.tread(city.fresh(land)), first = {}, full = {}; let hungry = 0;
  folk.folkOf(c, 137); polis.polisOf(c);
  const note = (what, is) => { if (is && !(what in first)) first[what] = +(c.minutes / 1440 + 1).toFixed(1); };
  for (let hour = 0; hour < days * 24; hour++) {
    for (let k = 0; k < 2; k++) { const step = asked(c, law); if (!stays || step.dialog !== 'trip-box') follow(c, step, law); }
    city.pass(c, 60);
    if (city.larder(c) <= 0) hungry++;
    for (const g of city.GOODS) if (c.goods[g] >= city.room(c) * 0.98) full[g] = (full[g] || 0) + 1;
    note('village', c.best >= 1); note('town', c.best >= 2); note('stronghold', c.best >= 3); note('temple', city.stands(c, 'temple'));
    if (test) test(c, hour);
  }
  return { trips: c.trips || 0, first, hungry, people: city.people(c), crafts: c.known?.length || 0, wishes: council.councilOf(c)?.won.length || 0, full: Object.fromEntries(Object.entries(full).map(([g, n]) => [g, Math.round(n / days / 24 * 100)]).filter(([, n]) => n)) };
}
if (process.argv[1]?.endsWith('try-city.mjs')) {
  const [days = 40, land = 0, law, soul, ...more] = process.argv.slice(2);
  for (const [n, { name }] of city.LANDS.entries()) {
    if (+land && +land !== n + 1) continue;
    const { trips, first, hungry, people, crafts, wishes, full } = play(n, +days, law, soul === 'none' ? null : soul, more.includes('stays'), more.includes('wishes') && ((c, hour) => { if (![36, 48].includes((hour + 1) / 24) || !council.councilOf(c)) return; c = structuredClone(c); council.councilOf(c).pick = null; console.log(`${name}, from day ${(hour + 1) / 24 + 1}: ${Object.entries(council.WANTED).map(([id, w]) => `${id} ${w.can?.(c) ?? true ? wish(c, id, law) ?? 'never' : 'not offered'}`).join(', ')}`); }), more.includes('own'));
    console.log(`${name}: ${Object.entries(first).map(([what, day]) => `${what} on day ${day}`).join(', ')}. ${people} people, ${crafts} crafts, ${wishes} wishes, ${trips} trips. Hours without food: ${hungry}. Store full, in percent of the time: ${JSON.stringify(full)}`);
  }
}
