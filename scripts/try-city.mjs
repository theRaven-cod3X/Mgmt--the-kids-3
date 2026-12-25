// Optional local check of the balance: a player who does nothing but what Pip says, once an hour, in the practice city.
// node scripts/try-city.mjs [days] [land 1-4] [law: stoic, cynic or mixed] prints on which day each step is reached. At the
// calm pace a day is 96 seconds. The numbers behind it are named at the top of page/balance.js.
const page = new URL('../tools/dukat-chain/cmd/dukat-wallet/page/', import.meta.url).href;
const [city, craft, view, polis, folk, journey, council] = await Promise.all(['city-rules', 'craft', 'city-view', 'polis', 'folk', 'journey', 'council'].map((n) => import(`${page}${n}.js`)));

function atTheHall(c, law) {
  if (c.polis.trouble) polis.letCome(c, true);
  if (c.polis.asks.length && polis.answer(c, 0, true)) polis.answer(c, 0, false);
  if (c.best && !c.polis.law) polis.decree(c, law);
  const wishes = council.councilOf(c);
  if (wishes?.offer.length && !wishes.pick) council.pickWish(c, wishes.offer[0]);
  if (council.progress(c)?.ready) council.give(c);
}
function follow(c, step, law) {
  if (step.path) { for (const [x, y] of step.path) city.build(c, 'road', x, y); return; }
  if (step.kind) { const at = view.suggestion(c, step.kind); if (at) city.build(c, step.kind, ...city.fit(c, step.kind, at.x, at.y)); return; }
  if (step.item?.kind === 'temple') city.goOn(c, step.item);
  if (step.dialog === 'hall-box') atTheHall(c, law);
  if (step.dialog === 'study-box') { const next = Object.keys(craft.STEPS).find((id) => !craft.hindered(c, id)); if (next) craft.learn(c, next); }
  if (step.dialog === 'trip-box') { if (journey.ready(c).length) journey.depart(c, { goal: 'forest', units: { scouts: 1 }, spare: 2, order: 'safe' }); else journey.train(c, 'scouts'); }
  if (/Tap the bakehouse/.test(step.text)) craft.bake(c, c.items.find((i) => i.kind === 'bakehouse'), !/bread again/.test(step.text));
}
export function play(land, days, law = 'mixed') {
  const c = city.tread(city.fresh(land)), first = {}, full = {}; let hungry = 0;
  folk.folkOf(c, 137); polis.polisOf(c);
  const note = (what, is) => { if (is && !(what in first)) first[what] = +(c.minutes / 1440 + 1).toFixed(1); };
  for (let hour = 0; hour < days * 24; hour++) {
    follow(c, view.nextStep(c), law); follow(c, view.nextStep(c), law);
    city.pass(c, 60);
    if (city.larder(c) <= 0) hungry++;
    for (const g of city.GOODS) if (c.goods[g] >= city.room(c) * 0.98) full[g] = (full[g] || 0) + 1;
    note('village', c.best >= 1); note('town', c.best >= 2); note('stronghold', c.best >= 3); note('temple', city.stands(c, 'temple'));
  }
  return { first, hungry, people: city.people(c), crafts: c.known?.length || 0, wishes: council.councilOf(c)?.won.length || 0, full: Object.fromEntries(Object.entries(full).map(([g, n]) => [g, Math.round(n / days / 24 * 100)]).filter(([, n]) => n)) };
}
if (process.argv[1]?.endsWith('try-city.mjs')) {
  const [days = 40, land = 0, law] = process.argv.slice(2);
  for (const [n, { name }] of city.LANDS.entries()) {
    if (+land && +land !== n + 1) continue;
    const { first, hungry, people, crafts, wishes, full } = play(n, +days, law);
    console.log(`${name}: ${Object.entries(first).map(([what, day]) => `${what} on day ${day}`).join(', ')}. ${people} people, ${crafts} crafts, ${wishes} wishes. Hours without food: ${hungry}. Store full, in percent of the time: ${JSON.stringify(full)}`);
  }
}
