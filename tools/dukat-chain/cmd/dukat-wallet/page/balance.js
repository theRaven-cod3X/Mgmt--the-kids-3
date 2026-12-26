// The pace of a city, in one place: how fast people come, what works give, what a city uses up, and how much a trouble
// weighs. Costs of buildings are in KINDS (city-rules.js), of crafts in STEPS (craft.js), of expeditions in UNITS and PLACES
// (journey.js). A calm city needs about an hour of play until its great temple. Try a change with scripts/try-city.mjs.

/** What each size asks for: people, and crafts that the academy has learned. A size that was reached stays. */
export const STAGES = [
  { name: 'Camp', from: 0, crafts: 0, builders: 2 }, { name: 'Village', from: 30, crafts: 0, builders: 3 },
  { name: 'Town', from: 90, crafts: 2, builders: 4 }, { name: 'Stronghold', from: 180, crafts: 4, builders: 5 },
];
/** What a work wins in an hour with all its people. */
export const GIVES = { orchard: 0.3, farm: 4.5, flax: 0.8, camp: 2, quarry: 1, fishery: 1.6, lodge: 1, bloomery: 0.8, amber: 0.3 };
/** What a maker makes in an hour with all its people, and from what. */
export const MAKES = {
  brewery: [{ grain: 3 }, { beer: 2 }], mill: [{ grain: 4 }, { flour: 3 }], bakehouse: [{ flour: 3, timber: 0.5 }, { bread: 3 }], smokehouse: [{ meat: 1, timber: 0.25 }, { 'smoked food': 1 }],
  sawmill: [{ timber: 1.5 }, { boards: 2 }], smithy: [{ iron: 0.5, boards: 1 }, { tools: 0.5 }], armoury: [{ iron: 0.5, boards: 1 }, { arms: 0.5 }], provisions: [{ bread: 1, 'smoked food': 1 }, { 'travel food': 2 }],
};
/** What the four lands make of that, by their names. A good that is not named comes as everywhere. */
export const LANDS = {
  Jantarina: { amber: 2, fish: 1.5, grain: 0.9, iron: 0.6 },
  Medvedia: { iron: 1.6, timber: 1.4, grain: 0.75, amber: 0.5 },
  Sokolina: { grain: 1.4, fish: 1.3, timber: 0.6, stone: 0.7 },
};
/** With so much in store a maker stops until it is needed again, so that boards and grain are not used up for nothing. */
export const ENOUGH = { flour: 200, 'smoked food': 300, tools: 80, arms: 40, 'travel food': 300 };
/** Newcomers. `every` is in minutes, and `soon` counts instead while a camp has fewer than `first` people, `larder` is how many hours of food for all they want to see, `hungry` is how many are
 * too few, and people leave homes with less mood than `leave`. The last `stay` people never leave, or come without looking at the store, so that every city can begin again. */
export const FOLK = { every: 180, soon: 60, first: 24, larder: 12, hungry: 2, leave: 25, stay: 10 };
/** Repairs of a day, once a camp has become a village. The last `spare` timber and stone stay with the builders. Without repairs everything looks worn, and works do `worn` less. */
export const REPAIRS = { home: { timber: 0.6, stone: 0.25 }, work: { timber: 1.5, stone: 0.75 }, spare: 20, worn: 0.1 };
/** Idle hands. With more people than `from` and a larger share of them idle than `free`, each further hundredth weighs `each`, and all together `most` at most. */
export const IDLE = { from: 30, free: 0.25, each: 0.8, most: 24 };
/** How much a trouble weighs on a home if nobody prepared for it, and what raiders take of three goods. A third of it is felt `atOnce`, the rest within hours. */
export const WEIGHS = { water: 35, wolves: 30, quarrel: 30, raiders: 18, atOnce: 1 / 3, drought: 5, gate: 8, part: 0.25, most: 200 };
/** What a feast costs for each `people`, and what a great one adds. */
export const FEAST = { people: 90, beer: 40, cakes: 60, 'smoked food': 30 };
/** The great temple is built in three parts. Each is paid when it begins. */
export const TEMPLE = [
  { name: 'The stone foot', cost: { stone: 250, boards: 60 } },
  { name: 'Posts and walls', cost: { boards: 160, stone: 150, tools: 20 } },
  { name: 'The high roof', cost: { boards: 80, tools: 30, amber: 60 } },
];
/** What the city store takes from a finished trip in the world: so much of a good for each piece, up to a limit, once a day. */
export const HAUL = { each: 10, most: 60 };
/** Grain that a city doesn't need goes along on a trip: what lies above this part of the store counts as spare, `each` pieces
 * make up for one travel food, and from `full` on Pip says so. */
export const SPARE_GRAIN = { above: 0.5, each: 3, full: 0.9 };
/** Tools that a field, a yard, a quarry or iron works use up in an hour. Two smithies are enough for a city of 300. */
export const WEAR = 0.025;
/** With food for so many hours in store nobody needs another field. */
export const PLENTY = 60;
/** Minutes between two small things that Pip proposes while a young city waits. At the calm pace this is 22 seconds. */
export const BREATH = 330;
/** The weekly market: the day of the week, how long it lasts, the share of the store that stays, and how much a city has to
 * spare. It comes on a second day, `again`, while more than the share `full` of the store is taken. */
export const FAIR = { day: 2, again: 5, full: 0.9, lasts: 1440, keep: 0.4, least: 60 };
/** Loads that a wish for goods takes, and minutes until the cart is back for the next one. */
export const LOADS = { of: 4, every: 1440 };
/** How much more content every home is when the player's spirit animal is the one of the own birth year. The same for all twelve. */
export const OWN = 3;
/** Days between two wishes of the council. */
export const WISHES = 7;
/** Days between two deeds of a law (page/deeds.js), and the grain that a neighbour in need gets. */
export const DEED = 7, BREAD = 40;
