// The Journey of Life (bazi.html): Pip's questions, a symbolic birth chart, and a roadmap beside the application's own.
// Only a device that flies as a grown-up is asked for a birth date, and only after a tap; everybody else, and whoever
// prefers it, picks an animal by hand. What is typed lives in this page's memory and is gone when it closes, unless a
// grown-up locks it with a password of their own (bazi-keep.js, passport-store.js). Nothing on this page is sent.
import { APP_CHART, APP_MILESTONE, appChart, appRoadmap } from './bazi-app.js';
import { COLOUR, ELEMENT_NAME, animalFor, elementWheel, picture, pillarCard, pillarWords, plain } from './bazi-art.js';
import { BADGES } from './bazi-badges.js';
import { birthChart, compareConventions, daYun, details, mayAskBirth, pillarsOf, traditionalDirection } from './bazi-chart.js';
import { allTowns, findTowns, plainName } from './bazi-find.js';
import { SHORTEST, MOST_WORDS, newJourney, safeJourney, seal, unseal } from './bazi-keep.js';
import { PLACES } from './bazi-places.js';
import { poster } from './bazi-poster.js';
import { FOCUSES, REFLECTIONS, dayPeriods, decadePeriods, horizonEnd, missionGame, monthPeriods, sharedMission, yearPeriods } from './bazi-roadmap.js';
import { BRANCHES, ELEMENTS, branchOf, controls, generates, stemOf, yearPillar } from './bazi-signs.js';
import { TERMS, YEAR_DAYS, equationOfTime, solarMonth, sunLongitude, termStart } from './bazi-sun.js';
import { zoneOffset } from './bazi-time.js';
import { GAME_PICTURES, marsPage } from './navigation.js';
import { isYoung } from './passport-core.js';
import { keepJourney, keptAge, keptJourney, keptPassport } from './passport-store.js';
import { make as build } from './tour-kit.js';
import { ELEMENT_ART, zodiacWheel } from './zodiac-wheel.js';

/** @typedef {import('./bazi-roadmap.js').RoadmapPeriod} RoadmapPeriod */
/** @typedef {import('./bazi-signs.js').Element} Element */
/** @typedef {import('./bazi-keep.js').Journey} Journey */
const root = /** @type {HTMLElement} */ (document.getElementById('bazi'));
const now = Date.now(), HOUR = 3_600_000, DAY = 24 * HOUR;
const grown = mayAskBirth(keptAge()), young = isYoung(keptAge());

/** @type {Journey} */
let journey = newJourney();
/** @type {import('./bazi-chart.js').BirthChart | null} */
let chart = null;
/** The password of a kept journey, in memory only, so that a new note can be locked again. */
let password = '';

// ---------- small tools ----------
/** @template {keyof HTMLElementTagNameMap} K @param {K} tag @param {string} [cls] @param {string} [text] */
const make = (tag, cls = '', text = '') => /** @type {HTMLElementTagNameMap[K]} */ (build(tag, cls, text));
/** @param {string} text @param {() => void} act @param {string} [cls] */
function press(text, act, cls = '') {
  const one = make('button', cls, text);
  one.addEventListener('click', act);
  return one;
}
const HELLO = 'Every journey begins somewhere';
let moved = false;
/** One screen replaces the last, and the heading takes the focus. @param {string} title @param {(Node | string)[]} parts */
function show(title, ...parts) {
  const heading = make('h2', '', title);
  heading.tabIndex = -1;
  root.replaceChildren(heading, ...parts.map((part) => typeof part === 'string' ? make('p', '', part) : part));
  // The first screen stands under the page's title and picture; the next ones have the window to themselves.
  document.body.classList.toggle('bz-on', title !== HELLO);
  if (moved) { heading.focus({ preventScroll: true }); root.scrollIntoView({ block: 'start', behavior: 'instant' }); }
  moved = true;
}
const row = (/** @type {Node[]} */ ...parts) => { const one = make('div', 'bz-row'); one.append(...parts); return one; };
const child = !grown && keptAge() !== 'teens';
/** The small picture of a game, as in the menu. @param {string} name */
function gameArt(name) {
  const art = make('span');
  art.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true"><g fill="none" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${GAME_PICTURES[name]}</g></svg>`;
  return art;
}
/** Pages of the passport's own home are beside this one; the others stay on malign.io. @param {string} way */
const address = (way) => /^(?:https:|(?:passport|music|heroes)\.)/.test(way) ? way : marsPage(way);
/** The way to a real game for two elements that meet, or for one alone. @param {Element} own @param {Element} app @returns {HTMLElement[]} */
function gameWay(own, app) {
  const game = missionGame(own, app, child);
  if (!game) return [];
  const way = make('a', 'bz-game');
  way.href = address(game.way);
  way.append(gameArt(game.picture), make('span', '', game.name));
  return [way];
}
/** @param {readonly string[]} items */
const list = (items) => { const one = make('ul'); one.append(...items.map((item) => make('li', '', item))); return one; };
/** A line of words with a fact in it: a date, a number, a sign. @param {string} words @param {string} fact */
function fact(words, fact) { const one = make('p'); one.append(make('span', '', words), ' ', plain('b', fact)); return one; }
/** @param {string} title @param {Node[]} inside */
function more(title, ...inside) { const one = make('details', 'bz-how'); one.append(make('summary', '', title), ...inside); return one; }

// English dates follow the reader's own kind of English.
const lang = () => { const page = document.documentElement.lang || 'en'; return page === 'en' && navigator.language.startsWith('en') ? navigator.language : page; };
const date = (/** @type {number | string} */ at, /** @type {Intl.DateTimeFormatOptions} */ how = { dateStyle: 'long' }) => new Intl.DateTimeFormat(lang(), how).format(new Date(at));
/** A calendar day, whatever the reader's time zone. @param {number | string} at */
const day = (at) => date(at, { dateStyle: 'long', timeZone: 'UTC' });
const today = () => { const d = new Date(now); return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())).toISOString().slice(0, 10); };

/** @param {string} words @param {[string, string][]} options value and words @param {string} value @param {boolean} [same] words that are not translated */
function choice(words, options, value, same = false) {
  const label = make('label', 'bz-field'), select = make('select');
  for (const [key, text] of options) { const one = make('option', '', text); one.value = key; if (same && key) one.translate = false; select.append(one); }
  select.value = value;
  label.append(make('span', '', words), select);
  return { label, select };
}
/** @param {string} words @param {string} type @param {Partial<HTMLInputElement>} [set] @param {string} [hint] */
function field(words, type, set = {}, hint = '') {
  const label = make('label', 'bz-field'), input = make('input');
  Object.assign(input, { type, autocomplete: 'off', ...set });
  label.append(make('span', '', words), input);
  if (hint) label.append(make('small', '', hint));
  return { label, input };
}
/** Where a mistake is said. */
function saying() { const one = make('p', 'said'); one.setAttribute('role', 'alert'); return one; }

// ---------- what the player's roadmap is read with ----------
/** The ten-year cycle at a moment, when the player chose one direction. @param {number} at */
function decadeAt(at) {
  if (!chart || (journey.direction !== 'forward' && journey.direction !== 'reverse')) return undefined;
  return daYun(chart, journey.direction, 12).find((one) => one.start <= at && at < one.end)?.pillar;
}
/** @param {number} [at] @returns {import('./bazi-roadmap.js').Reader} */
const reader = (at = now) => ({ ...(chart ? { chart } : {}), ...(journey.animal === null ? {} : { animal: journey.animal }), ...(journey.focus ? { focus: journey.focus } : {}), ...(decadeAt(at) ? { decade: decadeAt(at) } : {}) });
const convention = () => ({ yearBoundary: journey.yearBoundary, timeBasis: journey.timeBasis, dayBoundary: journey.dayBoundary });
function calculate() { chart = journey.birth && grown ? birthChart(journey.birth, convention()) : null; }

// ---------- Pip's questions ----------
const STEPS = 4;
/** @param {number} step */
function steps(step) {
  const line = make('ol', 'pp-steps');
  line.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < STEPS; i++) line.append(make('li', i <= step ? 'done' : ''));
  return line;
}

function hello() {
  journey = newJourney();
  chart = null;
  const kept = keptJourney();
  show(HELLO,
    grown ? 'Would you like to discover your symbolic birth chart and create your own roadmap?' : 'Would you like to pick an animal of the old calendar and see its roadmap?',
    make('p', 'note', 'This is an old story about time, for play. It does not know the future and it decides nothing. You do.'),
    ...(grown && kept ? [press('Open my kept journey', openKept, 'go')] : []),
    ...(grown ? [press('Discover my birth chart', askDate, kept ? '' : 'go')] : []),
    press('Pick an animal', askAnimal, grown ? '' : 'go'),
    press('Only show Pip’s roadmap', () => { chart = null; hub('app'); }, 'plain'),
    ...(grown || young ? [] : [make('p', 'bz-soft', 'A birth chart needs a birth date, so Pip asks only grown-ups. Open a grown-up’s passport first.')]));
}

/** @type {Partial<import('./bazi-chart.js').BirthInput>} */
let asked = {};
function askDate() {
  const said = saying(), { label, input } = field('Date of birth', 'date', { min: '1900-01-01', max: today(), value: asked.date || '' }, 'In the calendar we use every day.');
  show('When were you born?', steps(0), 'I use it to find your four pillars, here on your device.', label, said,
    row(press('Back', hello), press('Next', () => {
      if (!input.value || input.value < input.min || input.value > input.max) { said.textContent = 'Please choose a real day from 1900 until today.'; input.focus(); return; }
      const [year, rest] = [Number(input.value.slice(0, 4)), input.value.slice(5)], age = Number(today().slice(0, 4)) - year - (rest > today().slice(5) ? 1 : 0);
      // A grown-up's device, but not a grown-up's birthday: no chart is made and the date is dropped.
      if (age < 18) { asked = {}; input.value = ''; show('That birthday is not a grown-up’s', 'Birth charts here are for people of 18 and over. Pick an animal together instead. The date is already forgotten.', press('Pick an animal', askAnimal, 'go'), press('Back', askDate, 'plain')); return; }
      asked.date = input.value;
      askTime();
    }, 'go')));
}

function askTime() {
  const said = saying(), group = make('fieldset'), { label, input } = field('Local time of birth', 'time', { value: asked.localTime || '' }, 'As the clock on the wall showed it.');
  /** @type {'' | import('./bazi-chart.js').BirthInput['timeAccuracy']} */
  let how = asked.timeAccuracy || '';
  for (const [key, words] of /** @type {const} */ ([['exact', 'I know the time'], ['approximate', 'I know it roughly, within an hour'], ['unknown', 'I don’t know it']])) {
    const one = make('label'), radio = make('input');
    Object.assign(radio, { type: 'radio', name: 'accuracy', value: key, checked: how === key });
    radio.addEventListener('change', () => { how = key; label.hidden = key === 'unknown'; });
    one.append(radio, make('span', '', words));
    group.append(one);
  }
  group.setAttribute('aria-label', 'Do you know your time of birth?');
  label.hidden = !how || how === 'unknown';
  show('Do you know your time of birth?', steps(1), 'Without a time there is no hour pillar. I never make one up.', group, label, said,
    row(press('Back', askDate), press('Next', () => {
      if (!how) { said.textContent = 'Please choose one of the three.'; return; }
      if (how !== 'unknown' && !input.value) { said.textContent = 'Please write the time.'; input.focus(); return; }
      asked.timeAccuracy = how;
      if (how === 'unknown') delete asked.localTime; else asked.localTime = input.value;
      askPlace();
    }, 'go')));
}

/** A country in the reader's own language. @param {string} code */
function countryName(code) { try { return new Intl.DisplayNames([lang()], { type: 'region' }).of(code) || code; } catch { return code; } }
/** The town as it stands in the field, while this page is open. */
let townTyped = '';
function askPlace() {
  const said = saying(), found = make('ul', 'bz-towns'), none = make('p', 'bz-soft');
  const { label: near, input: town } = field('The town where you were born', 'search', { value: townTyped, spellcheck: false, maxLength: 60 }, 'Type the first letters. The list is searched on your device, and your town is never sent.');
  const { label, select } = choice('The nearest city on this list', [['', '…'], .../** @type {[string, string][]} */ (PLACES.map((one) => [one.zone, `${one.city} (${one.zone.split('/')[0]})`]))], asked.timezone || '', true);
  const { label: far, input } = field('Longitude, if you know a better one', 'number', { step: '0.01', min: '-180', max: '180', value: asked.longitude === undefined ? '' : String(asked.longitude) }, 'Degrees east of Greenwich. West is a minus number.');
  const byHand = more('My town is not on the list', label, far), source = plain('p', 'GeoNames · CC BY 4.0', 'bz-soft bz-source');
  none.setAttribute('role', 'status');
  // Only Next takes the answer over, the town's name together with its clock and longitude.
  let picked = townTyped;
  byHand.open = Boolean(asked.timezone && !townTyped);
  select.addEventListener('change', () => { const place = PLACES.find((one) => one.zone === select.value); input.value = place ? String(place.longitude) : ''; town.value = picked = ''; found.replaceChildren(); });
  /** @type {import('./bazi-find.js').Entry[] | null} */
  let towns = null;
  function look() {
    const list = towns ? findTowns(towns, town.value) : [];
    none.textContent = towns && !list.length && plainName(town.value).length > 1 ? 'No town here begins like that. Try another spelling, or choose the nearest city below.' : '';
    found.replaceChildren(...list.map((one) => {
      const item = make('li'), button = press('', () => {
        select.value = one.zone;
        input.value = String(one.longitude);
        town.value = picked = one.name;
        said.textContent = '';
        for (const other of found.querySelectorAll('button')) other.setAttribute('aria-pressed', String(other === button));
      });
      button.setAttribute('aria-pressed', 'false');
      button.append(plain('b', one.also ? `${one.also} · ${one.name}` : one.name), plain('small', [one.state, countryName(one.country), one.zone.slice(one.zone.lastIndexOf('/') + 1).replaceAll('_', ' ')].filter(Boolean).join(' · ')));
      item.append(button);
      return item;
    }));
  }
  // Another word in the field: the place picked before no longer counts.
  town.addEventListener('input', () => { picked = ''; select.value = ''; input.value = ''; look(); });
  allTowns().then((all) => { towns = all; if (!picked) look(); }, () => { near.hidden = source.hidden = true; byHand.open = true; none.textContent = 'The list of towns could not be loaded. Choose the nearest city below.'; });
  show('Where were you born?', steps(2), 'The city gives the clock of that time, summer time included, and how far the Sun was from it.', near, found, none, byHand, said,
    row(press('Back', askTime), press('Next', () => {
      if (!select.value) { said.textContent = town.value.trim() && !near.hidden ? 'Please tap your town in the list, or skip this.' : 'Please choose a city, or skip this.'; (near.hidden ? select : town).focus(); return; }
      const longitude = input.value === '' ? undefined : Number(input.value);
      if (longitude !== undefined && !(Math.abs(longitude) <= 180)) { said.textContent = 'A longitude is a number from -180 to 180.'; byHand.open = true; input.focus(); return; }
      asked.timezone = select.value;
      townTyped = picked;
      if (longitude === undefined) delete asked.longitude; else asked.longitude = longitude;
      askWishes();
    }, 'go')),
    press('I would rather not say', () => { townTyped = ''; delete asked.timezone; delete asked.longitude; askWishes(); }, 'plain'), source);
}

/** The wishes of a journey: what to look at, how far, and the conventions. The same form serves the questions and the settings.
 * @returns {{ parts: HTMLElement[], take: () => string | null }} take: reads the form into the journey, or says what is wrong */
function wishes() {
  const own = typeof journey.horizon === 'string';
  const focus = choice('What would you like to look at first?', [['', 'Nothing special'], .../** @type {[string, string][]} */ (Object.entries(FOCUSES).map(([key, [words]]) => [key, words]))], journey.focus || '');
  const horizon = choice('How far should the roadmap go?', [['1', 'One year'], ['3', 'Three years'], ['12', 'Twelve years'], ['60', 'Sixty years'], ['own', 'Until a day I choose']], own ? 'own' : String(journey.horizon));
  const until = field('The last day of the roadmap', 'date', { min: today(), max: `${new Date(now).getUTCFullYear() + 60}-12-31`, value: own ? String(journey.horizon) : APP_MILESTONE });
  until.label.hidden = !own;
  horizon.select.addEventListener('change', () => { until.label.hidden = horizon.select.value !== 'own'; });
  const look = choice('Which animals should I show?', [['chinese', 'Chinese'], ['vietnamese', 'Vietnamese, with a cat and a buffalo'], ['signs', 'No animals, only the signs']], journey.look);
  /** @type {HTMLElement[]} */
  const parts = [focus.label, horizon.label, until.label, look.label];
  /** @type {(() => void)[]} */
  const takes = [];
  if (journey.birth || asked.date) {
    const cycle = choice('Ten-year cycles', [['none', 'Leave them out'], ['forward', 'Forward'], ['reverse', 'In reverse'], ['both', 'Show both'], ['male', 'By the old rule, for a man'], ['female', 'By the old rule, for a woman']], journey.direction);
    const basis = choice('Which time counts?', [['mean-solar', 'The Sun’s time, evened out'], ['true-solar', 'A sundial’s time'], ['civil', 'The clock on the wall']], journey.timeBasis);
    const turn = choice('When does a day begin?', [['midnight', 'At midnight'], ['zi-hour', 'At 23:00, with the hour of the Rat']], journey.dayBoundary);
    const year = choice('When does a year begin?', [['li-chun', 'At Li Chun, early in February'], ['lunar-new-year', 'At the Lunar New Year']], journey.yearBoundary);
    const inside = more('Choices about the calculation', make('p', 'bz-soft', 'Schools differ. If you are not sure, leave these as they are.'), cycle.label, basis.label, turn.label, year.label);
    parts.push(inside);
    takes.push(() => {
      journey.timeBasis = /** @type {Journey['timeBasis']} */ (basis.select.value);
      journey.dayBoundary = /** @type {Journey['dayBoundary']} */ (turn.select.value);
      journey.yearBoundary = /** @type {Journey['yearBoundary']} */ (year.select.value);
      calculate();
      const wanted = cycle.select.value;
      // The old rule turns the answer into a direction here, and the answer itself is dropped.
      if (chart && (wanted === 'male' || wanted === 'female')) { journey.direction = traditionalDirection(yearPillar(solarMonth(chart.instant).year), wanted); cycle.select.value = journey.direction; }
      else journey.direction = /** @type {Journey['direction']} */ (wanted);
    });
  }
  return { parts, take() {
    if (horizon.select.value === 'own' && !(until.input.value > today())) return 'Please choose a day after today.';
    journey.focus = /** @type {Journey['focus']} */ (focus.select.value || null);
    journey.horizon = horizon.select.value === 'own' ? until.input.value : /** @type {1 | 3 | 12 | 60} */ (Number(horizon.select.value));
    journey.look = /** @type {Journey['look']} */ (look.select.value);
    takes.forEach((take) => take());
    return null;
  } };
}

function askWishes() {
  const said = saying(), form = wishes();
  show('How shall I draw your roadmap?', steps(3), 'Everything here can be changed later.', ...form.parts, said,
    row(press('Back', askPlace), press('Show me', () => {
      journey.birth = /** @type {import('./bazi-chart.js').BirthInput} */ ({ ...asked });
      const wrong = form.take();
      if (wrong) { said.textContent = wrong; return; }
      reveal();
    }, 'go')));
}

function askAnimal() {
  const grid = make('ul', 'pp-album');
  BRANCHES.forEach(({ index, animal }) => {
    const one = make('li', 'got'), [icon, name] = animalFor(index, animal, journey.look), button = press('', () => { journey.animal = index; journey.birth = null; asked = {}; chart = null; hub('years'); });
    button.append(picture(icon), make('span', '', name));
    one.append(button);
    grid.append(one);
  });
  grid.classList.add('bz-pick');
  show('Pick an animal', 'Any one you like. It does not have to be the animal of your birth year.', grid, press('Back', hello, 'plain'));
}

// ---------- the three reveals ----------
function reveal() {
  if (!chart) return;
  const { year } = chart, branch = branchOf(year.branch).index, wheel = zodiacWheel(), under = make('div');
  under.setAttribute('aria-live', 'polite');
  show('Your year', wheel.el, under);
  void wheel.stop(branch, year.element).then(() => {
    if (!under.isConnected || !chart) return;
    const said = make('p');
    said.append(...(journey.look === 'signs' ? [] : [picture(animalFor(branch, year.animal, journey.look)[0]), ' ']), pillarWords(year, journey.look));
    under.append(said, press('See my four pillars', () => hub('chart'), 'go'));
  });
}

// ---------- the screens ----------
/** @typedef {'chart' | 'elements' | 'years' | 'months' | 'decades' | 'sixty' | 'app' | 'two' | 'badges' | 'journal' | 'settings'} Screen */
/** @type {Record<Screen, [string, () => (Node | string)[]]>} */
const SCREENS = {
  chart: ['Four pillars', chartScreen], elements: ['Five elements', elementScreen], years: ['Years', yearScreen], months: ['Months', monthScreen], decades: ['Ten years', decadeScreen],
  sixty: ['Sixty years', sixtyScreen], app: ['Pip’s roadmap', appScreen], two: ['You and Pip', twoScreen], badges: ['Badges', badgeScreen], journal: ['Journal', journalScreen], settings: ['Settings', settingScreen],
};
/** @returns {Screen[]} */
function open() {
  const mine = chart !== null || journey.animal !== null;
  return /** @type {Screen[]} */ (Object.keys(SCREENS)).filter((one) => one === 'chart' || one === 'decades' ? chart !== null : one === 'journal' ? mine && grown : one === 'settings' || one === 'two' ? mine : true);
}
/** Eleven screens are too many names for a phone, so they stand in four groups. @type {readonly [string, readonly Screen[]][]} */
const GROUPS = [['Signs', ['chart', 'elements']], ['Time', ['years', 'months', 'decades', 'sixty']], ['Pip', ['app', 'two']], ['Mine', ['badges', 'journal', 'settings']]];
/** The screen each group was left on. @type {Record<string, Screen>} */
const left = {};
/** @param {Screen} screen */
function hub(screen) {
  const groups = make('nav', 'bz-groups'), tabs = make('nav', 'bz-tabs'), pager = make('nav', 'bz-pager'), can = open(), at = can.indexOf(screen);
  groups.setAttribute('aria-label', 'Parts of the journey');
  tabs.setAttribute('aria-label', 'Screens of this part');
  pager.setAttribute('aria-label', 'The screen before and the next one');
  for (const [name, all] of GROUPS) {
    const inside = all.filter((one) => can.includes(one)), here = inside.includes(screen);
    if (!inside.length) continue;
    const group = press(name, () => hub(inside.includes(left[name]) ? left[name] : inside[0]));
    groups.append(group);
    if (!here) continue;
    left[name] = screen;
    group.setAttribute('aria-current', 'true');
    for (const one of inside) {
      const tab = press(SCREENS[one][0], () => hub(one));
      if (one === screen) tab.setAttribute('aria-current', 'page');
      tabs.append(tab);
    }
  }
  if (at > 0) pager.append(press(SCREENS[can[at - 1]][0], () => hub(can[at - 1]), 'bz-before'));
  if (at < can.length - 1) pager.append(press(SCREENS[can[at + 1]][0], () => hub(can[at + 1]), 'bz-next'));
  const [title, parts] = SCREENS[screen], again = screen === 'settings' || !can.includes('settings');
  show(title, ...parts(), ...(again ? [press('Start again', () => { asked = {}; townTyped = ''; password = ''; hello(); }, 'plain')] : []), pager);
  root.prepend(groups, tabs);
  root.scrollIntoView({ block: 'start', behavior: 'instant' });
}

/** @type {Record<import('./bazi-chart.js').Uncertainty, string>} */
const NOTES = {
  'time-unknown': 'The time is not known, so there is no hour pillar.', 'time-approximate': 'The time is rough, so I looked an hour to each side.',
  'no-timezone': 'Without a place I cannot know the exact moment. I looked a day around it.', 'no-longitude': 'Without a longitude I used the clock on the wall.',
  'clock-repeated': 'The clocks were put back that night and this time came twice. I used the first.', 'clock-skipped': 'The clocks jumped over this time that night. I used what they showed next.',
  'near-solar-term': 'A new solar month began within five minutes of this time.', 'old-timezone': 'Before 1970 the history of some clocks is not complete. The hour may be off.',
  'year-may-differ': 'The year pillar could be another one.', 'month-may-differ': 'The month pillar could be another one.', 'day-may-differ': 'The day pillar could be another one.', 'hour-may-differ': 'The hour pillar could be another one.',
};
const PILLAR = { year: 'Year', month: 'Month', day: 'Day', hour: 'Hour' };
const BASIS = { civil: 'The clock on the wall', 'mean-solar': 'The Sun’s time, evened out', 'true-solar': 'A sundial’s time' };
/** @param {import('./bazi-chart.js').Pillars} one */
const signs = (one) => /** @type {const} */ (['year', 'month', 'day', 'hour']).flatMap((name) => { const pillar = one[name]; return pillar ? [pillar.stem + pillar.branch] : []; }).join(' ');
const clockText = (/** @type {number} */ ms) => new Date(ms).toISOString().slice(0, 16).replace('T', ' ');

/** The four cards. @param {import('./bazi-chart.js').BirthChart} one */
function pillars(one) {
  const box = make('ul', 'bz-pillars');
  for (const { name, pillar, god, hidden } of details(one).pillars) {
    const under = make('span', 'bz-hidden');
    if (god) under.append(plain('span', `${god.char} ${god.pinyin}`), make('span', '', god.meaning)); else under.append(make('span', '', 'The Day Master'));
    under.append(plain('span', hidden.map(({ stem }) => stem.char).join(' ')));
    box.append(pillarCard(PILLAR[name], pillar, journey.look, [under]));
  }
  return box;
}
const LINK = { 'six-harmony': 'Harmony of two', clash: 'Opposite signs', 'three-harmony': 'Harmony of three', 'half-harmony': 'Half a harmony of three', 'stem-harmony': 'Harmony of the stems' };
/** @param {import('./bazi-chart.js').BirthChart} one */
function linkList(one) {
  const { links } = details(one), box = make('ul'), names = /** @type {const} */ (['Year', 'Month', 'Day', 'Hour']);
  for (const link of links) {
    const item = make('li');
    item.append(make('span', '', LINK[link.kind]), ': ');
    link.at.forEach((at, i) => { if (i) item.append(' + '); item.append(make('span', '', names[at])); });
    box.append(item);
  }
  return links.length ? [make('h3', '', 'How the pillars meet'), box, make('p', 'bz-soft', 'Opposite signs are a theme about adapting, not bad news.')] : [];
}

/** How every number was found, step by step, in the order it was worked out. @param {import('./bazi-chart.js').BirthChart} one @param {import('./bazi-chart.js').BirthInput} birth */
function explain(one, birth) {
  const { instant, convention: used } = one, zone = birth.timezone, solar = solarMonth(instant), parts = [];
  if (birth.localTime) parts.push(fact('The clock on the wall:', `${birth.date} ${birth.localTime}`));
  else parts.push(make('p', '', 'Without a time I counted from midday.'));
  if (zone) { const minutes = zoneOffset(zone, instant) / 60_000; parts.push(fact('That clock was ahead of Universal Time by, in hours:', String(Math.round(minutes / 60 * 100) / 100))); }
  parts.push(fact('The moment in Universal Time:', clockText(instant)));
  if (used.timeBasis !== 'civil' && birth.longitude !== undefined) {
    parts.push(fact('The longitude moves the Sun’s time by, in minutes:', (birth.longitude * 4).toFixed(0)));
    const sundial = used.timeBasis === 'true-solar' ? equationOfTime(instant) : 0;
    if (sundial) parts.push(fact('The sundial adds, in minutes:', sundial.toFixed(1)));
    parts.push(fact('The time I used for the day and the hour:', clockText(instant + (birth.longitude * 4 + sundial) * 60_000)));
  }
  parts.push(fact('The Sun stood at, in degrees:', sunLongitude(instant).toFixed(2)), fact('That is in the solar month that begins with:', TERMS[solar.month * 2]), fact('It began on, in Universal Time:', clockText(termStart(solar.year, solar.month * 2))));
  parts.push(make('p', 'bz-soft', 'The month’s stem follows from the year, and the hour’s stem from the day. The days run through the cycle of sixty without a break.'));
  parts.push(fact('Version of the calculation:', used.version));
  return more('How did Pip work this out?', ...parts);
}

function chartScreen() {
  if (!chart || !journey.birth) return [];
  const others = compareConventions(journey.birth, convention()), notes = chart.uncertainty.filter((one) => one in NOTES), agree = make('ul');
  for (const { pillars: found, conventions } of others) {
    const item = make('li'), ways = [...new Set(conventions.map((one) => one.timeBasis))];
    item.append(plain('b', signs(found)), ' ');
    ways.forEach((way, i) => { if (i) item.append(' · '); item.append(make('span', '', BASIS[way])); });
    const turns = new Set(conventions.map((one) => one.dayBoundary)), years = new Set(conventions.map((one) => one.yearBoundary));
    if (turns.size === 1 && turns.has('zi-hour')) item.append(' · ', make('span', '', 'The day begins at 23:00'));
    if (years.size === 1 && years.has('lunar-new-year')) item.append(' · ', make('span', '', 'The year begins at the Lunar New Year'));
    agree.append(item);
  }
  const alternatives = make('ul');
  alternatives.append(...chart.alternatives.map((one) => { const item = make('li'); item.append(plain('b', signs(one))); return item; }));
  return [pillars(chart), make('p', '', 'The upper sign of your day is the Day Master. The roadmap is told from its side.'),
    ...(notes.length ? [make('h3', '', 'What I am not sure about'), list(notes.map((one) => NOTES[one]))] : []),
    ...(chart.alternatives.length ? [make('p', '', 'It could also be:'), alternatives] : []),
    ...linkList(chart),
    ...(others.length > 1 ? [make('h3', '', 'Other ways of counting'), make('p', '', 'Schools count time differently. This is what each way gives:'), agree] : [make('p', '', 'Every way of counting time that I know gives these same pillars.')]),
    ...askAi(chart), explain(chart, journey.birth)];
}

/** An AI may say more, on the grown-ups' own site, after they agreed there (owner, 1 January 2027). The pillars travel
 * behind the #, which no server receives; never the date, the time or the place. A new tab: this journey is not kept.
 * @param {NonNullable<typeof chart>} found */
function askAi(found) {
  const way = /** @type {HTMLAnchorElement} */ (make('a', 'bz-go', 'Ask AI about your chart'));
  way.href = `https://gameoflife.digital/ask-chart.html#chart=${pillarsOf(found).map((one) => one.index).join('-')}`;
  way.target = '_blank';
  way.rel = 'noopener noreferrer';
  return [way, make('p', 'bz-soft', 'It opens a page for grown-ups on gameoflife.digital. Nothing goes to an AI before you agree there.')];
}

function elementScreen() {
  const facts = chart && details(chart), bars = make('ul', 'bz-bars');
  for (const element of ELEMENTS) {
    const item = make('li'), name = make('b');
    item.style.setProperty('--bz', COLOUR[element]);
    name.append(picture(ELEMENT_ART[element]), ' ', make('span', 'pp-element', ELEMENT_NAME[element]));
    if (facts) {
      const bar = picture('', 'bz-bar'), small = make('small');
      bar.style.setProperty('--long', `${facts.strength[element]}%`);
      small.append(make('span', '', 'Strength'), ' ', plain('span', `${facts.strength[element]}%`), ' · ', make('span', '', 'Signs you can see'), ' ', plain('span', String(facts.count[element])));
      item.append(name, small, bar);
    } else {
      const words = make('span');
      words.append(make('span', '', 'feeds'), ' ', make('span', 'pp-element', ELEMENT_NAME[generates(element)]), ' · ', make('span', '', 'holds'), ' ', make('span', 'pp-element', ELEMENT_NAME[controls(element)]));
      item.append(name, words);
    }
    bars.append(item);
  }
  return [elementWheel(facts ? facts.strength : null), 'The solid arrows feed: wood, fire, earth, metal, water. The dashed ones hold. No element is better than another.', bars,
    ...(facts ? [make('p', 'bz-soft', 'The number of signs is not the strength. Strength also counts the hidden stems and the season of birth, by weights that Pip chose. Other schools weigh differently.')] : [])];
}

/** What a period says. @param {RoadmapPeriod} one @param {(Node | string)[]} [extra] */
function period(one, extra = []) {
  const box = make('details', 'bz-period'), head = make('summary'), inside = make('div'), branch = branchOf(one.pillar.branch).index, title = make('b'), themes = make('p');
  const dated = one.granularity === 'day', start = Date.parse(one.start), end = Date.parse(one.end);
  box.style.setProperty('--bz', COLOUR[one.pillar.element]);
  const here = dated || (start <= now && now < end);
  box.classList.toggle('now', here);
  if (one.granularity === 'year') title.append(plain('span', one.id.slice(5)), ' ');
  title.append(plain('span', one.pillar.stem + one.pillar.branch), ' ', pillarWords(one.pillar, journey.look));
  const when = make('small');
  when.append(plain('span', dated ? day(one.start) : `${date(start, { dateStyle: 'medium' })} – ${date(end, { dateStyle: 'medium' })}`), ...(here ? [' ', make('span', 'bz-now', 'now')] : []));
  head.append(picture(journey.look === 'signs' ? ELEMENT_ART[one.pillar.element] : animalFor(branch, one.pillar.animal, journey.look)[0], 'bz-animal'), title, when);
  one.themes.forEach((theme, i) => { if (i) themes.append(' · '); themes.append(make('b', '', theme)); });
  inside.append(themes, make('h3', '', 'What it invites'), list(one.opportunities), ...(one.challenges.length ? [make('h3', '', 'Something to practise'), list(one.challenges)] : []), make('h3', '', 'If you like, try'), list(one.suggestedActivities), ...gameWay(one.pillar.element, one.pillar.element), ...extra);
  box.append(head, inside);
  return box;
}

const ends = () => horizonEnd(now, journey.horizon);
function yearScreen() {
  // Each year is read with the ten-year cycle of its own time.
  const all = yearPeriods(now, ends()), first = all.slice(0, 13);
  const boxes = first.map((one) => { const at = Date.parse(one.start) + DAY; return period(yearPeriods(at, at + DAY, reader(at))[0]); });
  boxes[0].open = true;
  return ['Each year begins at Li Chun, when the Sun reaches the same place in early February. These are ideas for play. Take what you like.', ...boxes,
    ...(all.length > first.length ? [make('p', '', 'The years after these are in the calendar of sixty years.'), press('Sixty years', () => hub('sixty'))] : []), press('Print my roadmap', () => printScreen())];
}

/** The sheet to print. It gets the years and what they are about, never the birth or an animal picked by hand. @param {boolean} [signs] */
function printScreen(signs = false) {
  const own = chart ? stemOf(chart.dayMaster).element : null;
  const years = yearPeriods(now, ends()).slice(0, 12).map(({ id, start, pillar }) => {
    const at = Date.parse(start) + DAY, themes = chart ? yearPeriods(at, at + DAY, { chart })[0].themes.slice(0, 2) : yearPeriods(at, at + DAY)[0].themes;
    return { year: id.slice(5), pillar, themes, game: (own && missionGame(own, pillar.element, child)) || missionGame(pillar.element, pillar.element, child) };
  });
  const label = make('label', 'bz-check'), box = make('input'), place = make('div'), draw = () => place.replaceChildren(poster(years, { signs: box.checked, look: journey.look }, gameArt));
  Object.assign(box, { type: 'checkbox', checked: signs });
  box.addEventListener('change', draw);
  label.append(box, make('span', '', 'Show the sign of each year'));
  draw();
  show('Print my roadmap', 'One sheet to hang up, with room for your notes. Your birth date is not on it.', label, row(press('Back', () => hub('years')), press('Print', () => print(), 'go')), place);
}

function monthScreen() {
  const months = monthPeriods(now, now + YEAR_DAYS * DAY, reader()), [first, ...rest] = months.map((one) => { const ask = make('p', 'note', REFLECTIONS[one.pillar.element]); return period(one, [ask]); });
  first.open = true;
  const [this_] = dayPeriods(today(), 1, reader());
  return ['Solar months follow the Sun, so they begin around the 4th to the 9th of our months.', make('h3', '', 'Today'), period(this_), make('h3', '', 'The next twelve months'), first, ...rest];
}

function decadeScreen() {
  if (!chart) return [];
  const one = chart, ways = journey.direction === 'both' || journey.direction === 'none' ? /** @type {const} */ (['forward', 'reverse']) : [journey.direction];
  /** @type {(Node | string)[]} */
  const parts = ['Tradition also tells life in cycles of ten years. Their start is counted from your birth to the nearest solar month, three days for a year.'];
  if (journey.direction === 'none') return [...parts, 'You left them out. Shall I show them?', press('Show both directions', () => { journey.direction = 'both'; void keepAgain(); hub('decades'); }, 'go')];
  for (const way of ways) {
    const boxes = decadePeriods(one, way, 8).map((each) => period(each));
    parts.push(make('h3', '', way === 'forward' ? 'Forward' : 'In reverse'), ...boxes);
  }
  if (one.uncertainty.some((note) => note === 'time-unknown' || note === 'no-timezone')) parts.push(make('p', 'bz-soft', 'Without an exact time and place the start can be off by some months.'));
  return parts;
}

function sixtyScreen() {
  const first = 1984 + 60 * Math.floor((solarMonth(now).year - 1984) / 60), grid = make('ol', 'bz-sixty'), under = make('li', 'bz-told'), own = chart ? chart.year.index : null;
  under.setAttribute('aria-live', 'polite');
  const pick = (/** @type {number} */ year, /** @type {HTMLElement} */ button) => {
    for (const other of grid.querySelectorAll('button')) other.setAttribute('aria-pressed', String(other === button));
    const at = termStart(year, 0) + DAY, box = period(yearPeriods(at, at + DAY, reader(at))[0]);
    box.open = true;
    under.replaceChildren(box);
    // It opens right under the row that was tapped, so nobody has to look for it.
    under.remove();
    const spot = /** @type {HTMLElement} */ (button.parentElement), inRow = [...grid.children].filter((one) => /** @type {HTMLElement} */ (one).offsetTop === spot.offsetTop);
    inRow[inRow.length - 1].after(under);
  };
  for (let i = 0; i < 60; i++) {
    const year = first + i, pillar = yearPillar(year), branch = branchOf(pillar.branch).index, item = make('li'), button = press('', () => pick(year, button));
    button.style.setProperty('--bz', COLOUR[pillar.element]);
    button.className = [pillar.index === own ? 'own' : '', year === solarMonth(now).year ? 'now' : ''].join(' ').trim();
    button.setAttribute('aria-pressed', 'false');
    if (journey.look !== 'signs') button.append(picture(animalFor(branch, pillar.animal, journey.look)[0], 'bz-animal'));
    button.append(plain('span', String(year)), plain('span', pillar.stem + pillar.branch));
    item.append(button);
    grid.append(item);
  }
  return ['Ten stems and twelve branches meet again after sixty years. Tap a year.', ...(chart ? ['The purple one has the same sign as your birth year.'] : []), grid];
}

function appScreen() {
  const born = appChart(), boxes = appRoadmap(Date.UTC(2039, 0, 1)).map((one) => period(one, [make('h3', '', 'What Pip’s makers think about'), make('p', '', one.product.theme), ...(young || !one.product.work.length ? [] : [list(one.product.work)])]));
  return [fact('Pip’s application has a birthday too:', day(born.instant)), pillars(born),
    ...(APP_CHART.provisional ? [make('p', 'bz-soft', 'An application is born nowhere, so we agreed on midnight in Universal Time. That is a choice, not a fact.')] : []),
    make('p', '', 'The signs give each year a colour. Safety, privacy and what players need always come first.'), fact('The first milestone on the way:', day(APP_MILESTONE)), ...boxes];
}

function twoScreen() {
  const box = make('ol', 'bz-two');
  for (const one of appRoadmap(Math.max(ends(), termStart(solarMonth(now).year + 2, 0))).filter((each) => Date.parse(each.end) > now).slice(0, 13)) {
    const at = Math.max(now, Date.parse(one.start) + DAY), decade = decadeAt(at), item = make('li'), mine = make('div', 'bz-side'), pips = make('div', 'bz-side');
    // The player's own clock: the ten-year cycle where one is chosen, else the Day Master, else the animal picked by hand.
    const element = decade ? decade.element : chart ? stemOf(chart.dayMaster).element : BRANCHES[journey.animal ?? 0].element, mission = sharedMission(element, one.pillar.element);
    mine.style.setProperty('--bz', COLOUR[element]);
    pips.style.setProperty('--bz', COLOUR[one.pillar.element]);
    mine.append(make('small', '', 'You'), picture(ELEMENT_ART[element]), ' ', make('span', 'pp-element', ELEMENT_NAME[element]), make('br'), make('span', '', yearPeriods(at, at + 1, reader(at))[0].themes[1] || 'A year for play'));
    pips.append(make('small', '', 'Pip’s application'), picture(ELEMENT_ART[one.pillar.element]), ' ', make('span', 'pp-element', ELEMENT_NAME[one.pillar.element]), make('br'), make('span', '', one.product.theme));
    item.append(plain('p', one.id.slice(5), 'bz-year'), mine, pips);
    if (mission) { const both = make('p', 'bz-mission'); both.append(make('span', '', 'A mission for both, if you like:'), ' ', make('span', '', mission), ...gameWay(element, one.pillar.element)); item.append(both); }
    box.append(item);
  }
  return ['Two clocks, each with its own way. Where their elements meet, there is something to do together.', box];
}

function badgeScreen() {
  const passport = keptPassport()?.passport || null;
  /** @type {(Node | string)[]} */
  const parts = [passport ? 'You earn these by playing, never by your birth chart. Everybody can earn all twenty.' : 'You earn these by playing with a passport. Everybody can earn all twenty.'];
  if (!passport) { const way = make('a', '', 'Make my passport'); way.href = 'passport.html'; parts.push(way); }
  for (const element of ELEMENTS) {
    const title = make('h3'), box = make('ul', 'bz-badges');
    title.append(picture(ELEMENT_ART[element]), ' ', make('span', 'pp-element', ELEMENT_NAME[element]));
    for (const badge of BADGES[element]) {
      const got = passport !== null && badge.got(passport), item = make('li', got ? 'got' : ''), name = make('b');
      item.style.setProperty('--bz', COLOUR[element]);
      name.append(...(got ? [picture('★ ')] : []), make('span', '', badge.name));
      item.append(name);
      if (got) item.append(make('small', '', 'Earned'));
      else { const way = make('a', '', badge.how); way.href = address(badge.way); item.append(way); }
      box.append(item);
    }
    parts.push(title, box);
  }
  return parts;
}

// ---------- the journal, and keeping ----------
/** Lock the journey again after a change, if it is kept. @returns {Promise<boolean>} */
async function keepAgain() { return password && keptJourney() ? keepJourney(await seal(journey, password)) : false; }

function journalScreen() {
  const [month] = monthPeriods(now, now + 1, reader()), label = make('label', 'bz-field'), area = make('textarea'), said = make('p', 'bz-soft'), older = Object.entries(journey.notes).filter(([id]) => id !== month.id).sort().reverse();
  said.setAttribute('role', 'status');
  area.maxLength = MOST_WORDS;
  area.value = journey.notes[month.id] || '';
  label.append(make('span', '', REFLECTIONS[month.pillar.element]), area);
  const note = () => { if (area.value.trim()) journey.notes[month.id] = area.value; else delete journey.notes[month.id]; };
  area.addEventListener('input', note);
  return ['One question for each solar month. Write as much or as little as you like. Pip does not read it.', label,
    ...(password && keptJourney() ? [press('Keep this note', async () => { note(); said.textContent = await keepAgain() ? 'Kept, and locked with your password.' : 'This browser would not keep it.'; }, 'go')] : [make('p', 'bz-soft', 'Your note stays until you close this page. To keep it, lock your journey in the settings.')]), said,
    ...older.flatMap(([id, text]) => [plain('h3', date(Date.parse(id.slice(6, 10) + '-01-15') + (Number(id.slice(11)) - 1) * 30.4 * DAY + 35 * DAY, { month: 'long', year: 'numeric' })), plain('p', text)])];
}

/** A file on the player's own device: nothing is uploaded. */
function exportJourney() {
  const link = make('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(journey, null, 2)], { type: 'application/json' }));
  link.download = 'journey-of-life.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

function settingScreen() {
  const said = saying(), form = wishes(), kept = Boolean(keptJourney()) && password !== '';
  /** @type {(Node | string)[]} */
  const parts = [...form.parts, said, press('Use these', () => { const wrong = form.take(); if (wrong) { said.textContent = wrong; return; } void keepAgain(); hub(chart ? 'chart' : 'years'); }, 'go')];
  if (journey.birth) parts.push(press('Correct my birth details', () => { asked = { .../** @type {import('./bazi-chart.js').BirthInput} */ (journey.birth) }; askDate(); }));
  if (grown) {
    parts.push(make('h3', '', 'Your data'), make('p', '', kept ? 'Your journey is kept on this device, locked with your password.' : 'Nothing is kept now. When you close this page, everything you wrote here is gone.'),
      make('p', 'bz-soft', 'Your birth date, time and place are never sent, never shown to others and never given to an AI. Your four pillars go to one only if you ask for it and agree.'));
    if (!kept) parts.push(press(keptJourney() ? 'Keep this one instead of the old one' : 'Keep my journey on this device', askPassword));
    parts.push(press('Save a copy as a file', () => { exportJourney(); }), make('p', 'bz-soft', 'The file is not locked. It holds your birth details and your journal, so keep it somewhere safe.'));
    if (keptJourney()) parts.push(press('Delete my kept journey', sureDelete, 'leave'));
  }
  return parts;
}

function askPassword() {
  const said = saying(), one = field('A password of your own', 'password', { autocomplete: 'new-password', minLength: SHORTEST }, 'At least 8 characters.'), two = field('The same again', 'password', { autocomplete: 'new-password' });
  const keep = press('Lock and keep it', async () => {
    if (one.input.value.length < SHORTEST) { said.textContent = 'Please use at least 8 characters.'; one.input.focus(); return; }
    if (one.input.value !== two.input.value) { said.textContent = 'The two are not the same.'; two.input.focus(); return; }
    keep.disabled = true;
    const secret = one.input.value, done = keepJourney(await seal(journey, secret));
    keep.disabled = false;
    if (!done) { said.textContent = 'This browser would not keep it.'; return; }
    password = secret;
    hub('settings');
  }, 'go');
  show('Keep my journey', 'It is kept in this browser only: your birth details, your choices and your journal, locked with your password. You can delete it at any time.',
    make('p', 'note', 'Nobody can reset this password, Pip neither. If you forget it, the kept journey cannot be opened.'), one.label, two.label, said, keep, press('Back', () => hub('settings'), 'plain'));
}

function openKept() {
  const said = saying(), { label, input } = field('Your password', 'password', { autocomplete: 'current-password' });
  const open = press('Open', async () => {
    open.disabled = true;
    const found = await unseal(keptJourney() || '', input.value);
    open.disabled = false;
    if (!found) { said.textContent = 'That password does not open this journey.'; input.value = ''; input.focus(); return; }
    password = input.value;
    journey = safeJourney(found) || newJourney();
    try { calculate(); } catch { journey.birth = null; chart = null; }
    hub(chart ? 'chart' : 'years');
  }, 'go');
  show('Your kept journey', label, said, open, press('Delete my kept journey', sureDelete, 'leave'), press('Back', hello, 'plain'));
}

function sureDelete() {
  show('Delete your kept journey?', 'Your birth details, your choices and your journal are removed from this device. This cannot be undone.',
    press('Keep my journey', () => password ? hub('settings') : hello(), 'go'), press('Yes, delete it', () => { keepJourney(null); password = ''; asked = {}; hello(); }, 'leave'));
}

hello();
