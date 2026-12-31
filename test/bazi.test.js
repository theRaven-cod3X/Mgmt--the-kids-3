// The BaZi engine: the Sun, the clock, the pillars, the ten-year cycles and the roadmap's words. The expected values come
// from outside this project, so the engine is not checked against itself:
// TERMS_DE421: Skyfield with the Jet Propulsion Laboratory's DE421. CHARTS: lunar-javascript 1.8.3, Chinese clock time, all
// for made-up births. On 30 Dec 2026 the engine was also compared once with that library on 20,000 random moments between 1901 and 2099,
// in both ways of counting the day, with hidden stems, Ten Gods and ten-year cycles, and no difference was found.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { equationOfTime, solarMonth, termStart } from '../crossroads/bazi-sun.js';
import { knownZone, moments, wallTime, zoneOffset } from '../crossroads/bazi-time.js';
import { BRANCHES, ELEMENTS, STEMS, clash, controls, generates, harmonise, links, pillarAt, pillarOf, seasonOf, strength, tenGod, visibleCount, yearPillar } from '../crossroads/bazi-signs.js';
import { CONVENTION, ENGINE_VERSION, birthChart, compareConventions, daYun, details, mayAskBirth, pillarsOf, traditionalDirection } from '../crossroads/bazi-chart.js';
import { ELEMENT_THEMES, FOCUSES, REFLECTIONS, dayPeriods, decadePeriods, horizonEnd, missionGame, monthPeriods, sharedMission, yearPeriods } from '../crossroads/bazi-roadmap.js';
import { BADGES } from '../crossroads/bazi-badges.js';
import { GAME_PICTURES } from '../crossroads/navigation.js';
import { newJourney, safeJourney, seal, unseal } from '../crossroads/bazi-keep.js';
import { PLACES } from '../crossroads/bazi-places.js';
import { findTowns, plainName, readTowns } from '../crossroads/bazi-find.js';
import TOWNS from '../crossroads/bazi-towns.js';
import { YEARS } from '../crossroads/season.js';
import { INTRO_STAMPS, STAMPS, newPassport } from '../crossroads/passport-core.js';
import { forget, keepAge, keepJourney, keptJourney } from '../crossroads/passport-store.js';
import { APP_BIRTH, APP_CHART, APP_MILESTONE, appChart, appRoadmap } from '../crossroads/bazi-app.js';

// The scene's little tunes ask the browser once whether to keep still.
Object.assign(globalThis, { matchMedia: () => ({ matches: false }) });
const { FROM, UNTIL, isGoatTime } = await import('../crossroads/goat-year.js');

const FILES = ['bazi-badges.js', 'bazi-places.js', 'bazi-sun.js', 'bazi-time.js', 'bazi-signs.js', 'bazi-chart.js', 'bazi-roadmap.js', 'bazi-app.js'];
const MINUTE = 60_000, DAY = 86_400_000;
const said = (chart) => pillarsOf(chart).map((one) => one.stem + one.branch).join(' ');
const born = (date, localTime, more = {}) => ({ date, localTime, timeAccuracy: 'exact', timezone: 'Etc/GMT-8', ...more });

// [year of Li Chun, term, moment]
const TERMS_DE421 = [
  [1900, 22, '1901-01-05T23:53:22Z'], [1901, 0, '1901-02-04T11:39:50Z'], [1901, 3, '1901-03-21T07:23:34Z'], [1901, 9, '1901-06-22T03:27:46Z'], [1901, 20, '1901-12-07T18:52:38Z'],
  [1923, 22, '1924-01-06T14:05:33Z'], [1924, 0, '1924-02-05T01:49:33Z'], [1924, 3, '1924-03-20T21:20:04Z'], [1924, 9, '1924-06-21T16:59:19Z'], [1924, 20, '1924-12-07T08:53:00Z'],
  [1948, 22, '1949-01-05T15:41:09Z'], [1949, 0, '1949-02-04T03:22:50Z'], [1949, 3, '1949-03-20T22:47:59Z'], [1949, 9, '1949-06-21T18:02:43Z'], [1949, 20, '1949-12-07T10:33:24Z'],
  [1965, 22, '1966-01-05T18:54:22Z'], [1966, 0, '1966-02-04T06:37:50Z'], [1966, 3, '1966-03-21T01:52:54Z'], [1966, 9, '1966-06-21T20:33:21Z'], [1966, 20, '1966-12-07T13:37:46Z'],
  [1983, 22, '1984-01-06T03:40:51Z'], [1984, 0, '1984-02-04T15:18:45Z'], [1984, 3, '1984-03-20T10:24:19Z'], [1984, 9, '1984-06-21T05:02:14Z'], [1984, 20, '1984-12-06T22:28:03Z'],
  [1998, 22, '1999-01-05T19:17:09Z'], [1999, 0, '1999-02-04T06:57:03Z'], [1999, 3, '1999-03-21T01:45:49Z'], [1999, 9, '1999-06-21T19:49:07Z'], [1999, 20, '1999-12-07T13:47:28Z'],
  [1999, 22, '2000-01-06T01:00:41Z'], [2000, 0, '2000-02-04T12:40:23Z'], [2000, 3, '2000-03-20T07:35:15Z'], [2000, 9, '2000-06-21T01:47:42Z'], [2000, 20, '2000-12-06T19:37:02Z'],
  [2016, 22, '2017-01-05T03:55:45Z'], [2017, 0, '2017-02-03T15:34:04Z'], [2017, 3, '2017-03-20T10:28:38Z'], [2017, 9, '2017-06-21T04:24:09Z'], [2017, 20, '2017-12-06T22:32:39Z'],
  [2023, 22, '2024-01-05T20:49:23Z'], [2024, 0, '2024-02-04T08:27:08Z'], [2024, 3, '2024-03-20T03:06:24Z'], [2024, 9, '2024-06-20T20:51:00Z'], [2024, 20, '2024-12-06T15:17:03Z'],
  [2026, 22, '2027-01-05T14:09:58Z'], [2027, 0, '2027-02-04T01:46:18Z'], [2027, 3, '2027-03-20T20:24:41Z'], [2027, 9, '2027-06-21T14:10:50Z'], [2027, 20, '2027-12-07T08:37:41Z'],
  [2029, 22, '2030-01-05T07:30:34Z'], [2030, 0, '2030-02-03T19:08:28Z'], [2030, 3, '2030-03-20T13:52:06Z'], [2030, 9, '2030-06-21T07:31:19Z'], [2030, 20, '2030-12-07T02:07:37Z'],
  [2043, 22, '2044-01-05T17:12:34Z'], [2044, 0, '2044-02-04T04:44:21Z'], [2044, 3, '2044-03-19T23:20:36Z'], [2044, 9, '2044-06-20T16:51:11Z'], [2044, 20, '2044-12-06T11:45:15Z'],
];
// date, time, pillars with the day turning at midnight, and at 23:00 where that differs
const CHARTS = [
  ['1900-03-01', '12:00', '庚子 戊寅 癸酉 戊午'],
  ['1912-02-05', '06:30', '辛亥 辛丑 辛亥 辛卯'],
  ['1928-02-29', '00:10', '戊辰 甲寅 己亥 甲子'],
  ['1936-08-08', '09:00', '丙子 丙申 壬戌 乙巳'],
  ['1949-10-01', '15:00', '己丑 癸酉 甲子 壬申'],
  ['1960-02-29', '23:30', '庚子 戊寅 丁亥 壬子', '庚子 戊寅 戊子 壬子'],
  ['1972-12-31', '23:59', '壬子 壬子 丙申 庚子', '壬子 壬子 丁酉 庚子'],
  ['1984-02-04', '23:00', '癸亥 乙丑 戊辰 甲子', '癸亥 乙丑 己巳 甲子'],
  ['1984-02-05', '00:30', '甲子 丙寅 己巳 甲子'],
  ['1988-02-04', '12:00', '丁卯 癸丑 己丑 庚午'],
  ['1996-02-29', '04:45', '丙子 庚寅 丙申 庚寅'],
  ['2000-01-01', '12:00', '己卯 丙子 戊午 戊午'],
  ['2000-02-29', '18:20', '庚辰 戊寅 丁巳 己酉'],
  ['2008-08-08', '20:08', '戊子 庚申 庚辰 丙戌'],
  ['2012-12-21', '19:00', '壬辰 壬子 丙辰 戊戌'],
  ['2024-02-04', '16:20', '癸卯 乙丑 戊戌 庚申'],
  ['2024-02-04', '16:35', '甲辰 丙寅 戊戌 庚申'],
  ['2027-01-01', '08:00', '丙午 庚子 庚辰 庚辰'],
  ['2030-03-03', '12:00', '庚戌 戊寅 丁酉 丙午'],
  ['2044-01-30', '01:01', '癸亥 乙丑 戊寅 癸丑'],
  ['2099-12-31', '22:15', '己未 丙子 壬寅 辛亥'],
];

test('the solar terms fall within half a minute of an independent ephemeris', () => {
  for (const [year, term, at] of TERMS_DE421) assert.ok(Math.abs(termStart(year, term) - Date.parse(at)) < 30_000, `${year} term ${term}`);
  for (let year = 1899; year <= 2101; year += 7) for (let term = 0; term < 24; term++) assert.ok(termStart(year, term + 1) - termStart(year, term) > 14 * DAY, `${year} ${term}: the terms follow each other`);
  assert.equal(termStart(2026, 24), termStart(2027, 0));
  // A boundary belongs to the month it begins, so a roadmap can go on from where another ended.
  for (let year = 1900; year <= 2100; year += 4) for (let month = 0; month < 12; month++) {
    const at = termStart(year, month * 2);
    assert.deepEqual(solarMonth(at), { year, month }, `${year} month ${month}`);
    assert.notDeepEqual(solarMonth(at - 1), { year, month });
  }
  assert.equal(yearPeriods(termStart(2029, 0), termStart(2029, 0) + DAY).length, 1);
});

test('the BaZi year turns at Li Chun: neither on 1 January nor at the Lunar New Year', () => {
  const turn = termStart(2027, 0);
  assert.deepEqual(solarMonth(Date.UTC(2027, 0, 1)), { year: 2026, month: 10 });
  assert.deepEqual(solarMonth(turn - MINUTE), { year: 2026, month: 11 });
  assert.deepEqual(solarMonth(turn + MINUTE), { year: 2027, month: 0 });
  // Between Li Chun (4 February) and the Lunar New Year (10 February) of 2024 the two boundaries disagree.
  const birth = born('2024-02-07', '12:00');
  assert.equal(birthChart(birth, { yearBoundary: 'li-chun' }).year.animal, 'Dragon');
  const lunar = birthChart(birth, { yearBoundary: 'lunar-new-year' });
  assert.equal(lunar.year.animal, 'Rabbit');
  assert.equal(lunar.month.stem + lunar.month.branch, '丙寅', 'the months follow the Sun either way');
});

test('the pillars agree with an independent calendar library, on leap days and either side of Li Chun', () => {
  for (const [date, time, midnight, zi = midnight] of CHARTS) {
    assert.equal(said(birthChart(born(date, time), { timeBasis: 'civil', dayBoundary: 'midnight' })), midnight, `${date} ${time}`);
    assert.equal(said(birthChart(born(date, time), { timeBasis: 'civil', dayBoundary: 'zi-hour' })), zi, `${date} ${time}, the day turning at 23:00`);
  }
});

test('historical zones and daylight saving: repeated, skipped and half-hour clocks', () => {
  assert.equal(zoneOffset('America/New_York', Date.UTC(1987, 6, 1)), -4 * 60 * MINUTE);
  assert.equal(zoneOffset('Asia/Shanghai', Date.UTC(1988, 6, 1)), 9 * 60 * MINUTE, 'China had daylight saving in 1988');
  assert.equal(zoneOffset('Asia/Kolkata', Date.UTC(2001, 6, 1)), 5.5 * 60 * MINUTE);
  assert.deepEqual(moments(wallTime('1987-10-25', '01:30'), 'America/New_York').length, 2);
  const zone = { timezone: 'America/New_York' };
  assert.ok(birthChart(born('1987-10-25', '01:30', zone)).uncertainty.includes('clock-repeated'));
  const skipped = birthChart(born('1987-04-05', '02:30', zone), { timeBasis: 'civil' });
  assert.ok(skipped.uncertainty.includes('clock-skipped'));
  assert.equal(new Date(skipped.instant).toISOString(), '1987-04-05T07:30:00.000Z');
  assert.equal(skipped.hour.branch, '寅', 'the clock really showed 03:30');
  const around = birthChart(born('1987-04-05', '02:30', { ...zone, timeAccuracy: 'approximate' }), { timeBasis: 'civil' });
  assert.ok(around.uncertainty.includes('hour-may-differ'));
  assert.deepEqual(around.alternatives.map((one) => one.hour?.branch), ['丑'], 'an hour earlier the clock showed 01:30');
  assert.ok(birthChart(born('1950-05-05', '12:00', { timezone: 'Europe/Prague' })).uncertainty.includes('old-timezone'));
  assert.equal(knownZone('Mars/Pip'), false);
});

test('solar time follows the longitude and the equation of time', () => {
  // The extremes of the equation of time: about -14.2 minutes in mid February and +16.4 in early November.
  assert.ok(Math.abs(equationOfTime(Date.UTC(2000, 1, 11, 12)) + 14.2) < 0.1);
  assert.ok(Math.abs(equationOfTime(Date.UTC(2000, 10, 3, 12)) - 16.4) < 0.1);
  // 87.6 east on Beijing's clock: the Sun is more than two hours behind.
  const birth = born('2003-06-10', '12:00', { longitude: 87.6 });
  assert.equal(birthChart(birth, { timeBasis: 'civil' }).hour.branch, '午');
  assert.equal(birthChart(birth, { timeBasis: 'mean-solar' }).hour.branch, '巳');
  const groups = compareConventions(birth);
  assert.equal(groups.length, 2);
  assert.equal(groups.flatMap((one) => one.conventions).length, 12, 'every convention is in one group');
  // 100 minutes behind by longitude and 14 more by the sundial: the two solar times disagree about the hour.
  const early = born('2003-02-11', '12:50', { longitude: 95 });
  assert.notEqual(birthChart(early, { timeBasis: 'mean-solar' }).hour.branch, birthChart(early, { timeBasis: 'true-solar' }).hour.branch);
});

test('what is not known is said, and never made up', () => {
  const unknown = birthChart({ date: '1990-06-15', timeAccuracy: 'unknown', timezone: 'Asia/Shanghai' });
  assert.equal(unknown.hour, undefined);
  assert.deepEqual(unknown.uncertainty, ['no-longitude', 'time-unknown']);
  assert.equal(unknown.convention.timeBasis, 'civil', 'the chart names the convention that was really used');
  const turning = birthChart({ date: '2024-02-04', timeAccuracy: 'unknown', timezone: 'Asia/Shanghai' });
  assert.ok(turning.uncertainty.includes('year-may-differ') && turning.uncertainty.includes('month-may-differ'));
  assert.deepEqual(new Set([turning, ...turning.alternatives].map((one) => one.year.animal)), new Set(['Rabbit', 'Dragon']));
  assert.ok(turning.alternatives.every((one) => !one.hour));
  const about = birthChart(born('1990-06-15', '12:30', { timeAccuracy: 'approximate' }));
  assert.ok(about.uncertainty.includes('hour-may-differ') && about.alternatives.length === 1);
  const close = birthChart(born('2024-02-04', '16:25'));
  assert.ok(close.uncertainty.includes('near-solar-term') && close.uncertainty.includes('year-may-differ'));
  assert.ok(birthChart({ date: '1990-06-15', localTime: '12:00', timeAccuracy: 'exact' }).uncertainty.includes('no-timezone'));
  for (const wrong of [born('1990-02-30', '12:00'), born('1990-02-20', '25:00'), born('1899-12-31', '12:00'), born('0001-06-15', '12:00'), born('0094-06-15', '12:00'), born('1990-02-20', '12:00', { timezone: 'Mars/Pip' }), born('1990-02-20', '12:00', { longitude: 200 }), born('1990-02-20', '12:00', { longitude: NaN })])
    assert.throws(() => birthChart(/** @type {any} */ (wrong)), RangeError);
});

test('the same birth always gives the same chart, with its convention and version', () => {
  const birth = born('1977-07-07', '07:07', { longitude: 116.4 });
  assert.deepEqual(birthChart(birth), birthChart({ ...birth }));
  assert.deepEqual(birthChart(birth).convention, { ...CONVENTION, version: ENGINE_VERSION });
  assert.equal(birthChart(birth, /** @type {any} */ ({ version: '99' })).convention.version, ENGINE_VERSION);
});

test('sixty pillars, two cycles of the elements, and the relations of the signs', () => {
  assert.equal(new Set(Array.from({ length: 60 }, (_, i) => pillarAt(i).stem + pillarAt(i).branch)).size, 60);
  for (let i = 0; i < 60; i++) assert.equal(pillarOf(i % 10, i % 12).index, i);
  assert.throws(() => pillarOf(0, 1), RangeError);
  assert.deepEqual(ELEMENTS.map(generates), ['fire', 'earth', 'metal', 'water', 'wood']);
  assert.deepEqual(ELEMENTS.map(controls), ['earth', 'metal', 'water', 'wood', 'fire']);
  assert.equal(BRANCHES.map((one) => one.animal).join(' '), 'Rat Ox Tiger Rabbit Dragon Snake Horse Goat Monkey Rooster Dog Pig');
  const pairs = (rule) => BRANCHES.flatMap((a) => BRANCHES.filter((b) => a.index < b.index && rule(a.index, b.index)).map((b) => a.char + b.char)).join(' ');
  assert.equal(pairs(harmonise), '子丑 寅亥 卯戌 辰酉 巳申 午未');
  assert.equal(pairs(clash), '子午 丑未 寅申 卯酉 辰戌 巳亥');
  // The ten gods of a 甲 day, in the order of the stems.
  assert.equal(STEMS.map((one) => tenGod(STEMS[0], one).char).join(' '), '比肩 劫财 食神 伤官 偏财 正财 七杀 正官 偏印 正印');
  const trio = links([pillarAt(0), pillarAt(4), pillarAt(8)]); // Rat, Dragon, Monkey
  assert.deepEqual(trio.filter((one) => one.kind === 'three-harmony'), [{ kind: 'three-harmony', at: [0, 1, 2], element: 'water' }]);
});

test('a count of the elements is not their strength', () => {
  const { count, strength: weighed, pillars, dayMaster } = details(birthChart(born('2000-01-01', '12:00')));
  assert.equal(ELEMENTS.reduce((sum, one) => sum + count[one], 0), 8);
  assert.equal(ELEMENTS.reduce((sum, one) => sum + weighed[one], 0), 100);
  assert.equal(count.earth > count.water, true);
  assert.equal(weighed.water / count.water > weighed.earth / count.earth, true, 'water leads in a winter month');
  assert.equal(dayMaster.char, '戊');
  assert.equal(pillars[2].god, null, 'the Day Master is not one of its own Ten Gods');
  assert.deepEqual(ELEMENTS.map((one) => seasonOf(one, 2).season), ['leading', 'supported', 'quiet', 'held', 'resting'], 'in spring');
  const some = [pillarAt(3), pillarAt(20)];
  assert.equal(ELEMENTS.reduce((sum, one) => sum + visibleCount(some)[one], 0), 4);
  assert.equal(ELEMENTS.reduce((sum, one) => sum + strength(some, 5)[one], 0), 100);
});

test('the ten-year cycles run from the nearest solar month, three days for a year, in the chosen direction', () => {
  const chart = birthChart(born('2000-01-01', '12:00')), forward = daYun(chart, 'forward', 3), reverse = daYun(chart, 'reverse', 3);
  assert.deepEqual(forward.map((one) => one.pillar.stem + one.pillar.branch), ['丁丑', '戊寅', '己卯']);
  assert.deepEqual(reverse.map((one) => one.pillar.stem + one.pillar.branch), ['乙亥', '甲戌', '癸酉']);
  assert.ok(Math.abs(forward[0].age - (termStart(1999, 22) - chart.instant) / DAY / 3) < 1e-9);
  assert.ok(Math.abs(reverse[0].age - (chart.instant - termStart(1999, 20)) / DAY / 3) < 1e-9);
  assert.equal(forward[0].end, forward[1].start);
  assert.deepEqual(['male', 'female'].map((sex) => traditionalDirection(yearPillar(1984), /** @type {any} */ (sex))), ['forward', 'reverse']);
  assert.deepEqual(['male', 'female'].map((sex) => traditionalDirection(yearPillar(1985), /** @type {any} */ (sex))), ['reverse', 'forward']);
  assert.equal(decadePeriods(chart, 'forward', 2)[1].start, new Date(forward[1].start).toISOString());
});

test('roadmaps join up without gaps, and the words never change a date or a pillar', () => {
  const from = Date.UTC(2027, 0, 1), chart = birthChart(born('2000-01-01', '12:00'));
  for (const make of [yearPeriods, monthPeriods]) {
    const plain = make(from, horizonEnd(from, 3)), own = make(from, horizonEnd(from, 3), { chart, focus: 'learning', decade: daYun(chart, 'forward')[2].pillar });
    plain.slice(1).forEach((one, i) => assert.equal(one.start, plain[i].end));
    assert.ok(Date.parse(plain[0].start) <= from && Date.parse(plain[plain.length - 1].end) >= horizonEnd(from, 3));
    assert.deepEqual(own.map(({ id, start, end, pillar }) => ({ id, start, end, pillar })), plain.map(({ id, start, end, pillar }) => ({ id, start, end, pillar })));
    assert.notDeepEqual(own.map((one) => one.themes), plain.map((one) => one.themes));
  }
  assert.equal(yearPeriods(from, horizonEnd(from, 60)).length, 61);
  assert.equal(monthPeriods(Date.UTC(2027, 1, 10), Date.UTC(2028, 1, 1)).length, 12);
  assert.equal(new Date(horizonEnd(from, '2030-03-03')).toISOString(), '2030-03-04T00:00:00.000Z');
  assert.throws(() => horizonEnd(from, '2020-01-01'), RangeError);
  assert.deepEqual(dayPeriods('2000-02-29', 2).map(({ start, end, pillar }) => [start, end, pillar.stem + pillar.branch]), [['2000-02-29', '2000-03-01', '丁巳'], ['2000-03-01', '2000-03-02', '戊午']]);
  // A sign picked by hand is enough, with no birth date at all.
  const [goat] = yearPeriods(Date.UTC(2027, 5, 1), Date.UTC(2027, 5, 2), { animal: 6 });
  assert.ok(goat.themes.includes('Harmony'));
  assert.ok(yearPeriods(Date.UTC(2027, 5, 1), Date.UTC(2027, 5, 2), { animal: 1 })[0].themes.includes('Adapting'));
});

test('the application is born in the Fire Horse year and its years follow the owner’s table', () => {
  assert.deepEqual({ ...APP_BIRTH }, { date: '2027-01-01', localTime: '00:00', timeAccuracy: 'exact', timezone: 'UTC' }, 'the birthday never changes');
  assert.ok(Object.isFrozen(APP_BIRTH) && APP_CHART.provisional);
  const chart = appChart();
  assert.equal(said(chart), '丙午 庚子 庚辰 丙子');
  assert.deepEqual([chart.year.element, chart.year.polarity, chart.year.animal], ['fire', 'yang', 'Horse']);
  const years = appRoadmap(Date.UTC(2041, 5, 1));
  assert.equal(years.map(({ id, pillar }) => `${id.slice(5)} ${pillar.element} ${pillar.animal}`).join(', '), '2026 fire Horse, 2027 fire Goat, 2028 earth Monkey, 2029 earth Rooster, 2030 metal Dog, 2031 metal Pig, 2032 water Rat, 2033 water Ox, 2034 wood Tiger, 2035 wood Rabbit, 2036 fire Dragon, 2037 fire Snake, 2038 earth Horse, 2039 earth Goat, 2040 metal Monkey, 2041 metal Rooster');
  assert.equal(years[1].product.theme, 'Establish and nurture');
  assert.equal(years[14].product.theme, 'Refinement', 'later years are worked out, not written down');
  assert.equal(years.find((one) => one.start <= APP_MILESTONE && APP_MILESTONE < one.end)?.id, 'year-2030');
});

test('two timelines share a mission in either order, or none', () => {
  assert.equal(sharedMission('wood', 'wood'), 'Creative building mission');
  assert.equal(sharedMission('water', 'metal'), 'Logic and strategy puzzle');
  assert.equal(sharedMission('metal', 'water'), 'Logic and strategy puzzle');
  assert.equal(sharedMission('wood', 'metal'), null);
});

test('every mission opens a game that is there, and a child’s stays on the sites for children', () => {
  const pages = (/** @type {string} */ name) => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
  const arcade = pages('playground/youth-arcade.js');
  for (const own of ELEMENTS) for (const app of ELEMENTS) for (const child of [true, false]) {
    const game = missionGame(own, app, child), pair = `${own} ${app}`;
    assert.equal(Boolean(game), Boolean(sharedMission(own, app)), pair);
    assert.deepEqual(game, missionGame(app, own, child), pair);
    if (!game) continue;
    assert.ok(GAME_PICTURES[game.picture], pair);
    assert.doesNotMatch(game.way, /gameoflife/, pair);
    const inArcade = /^https:\/\/malign\.tech\/(garden\/)?#game-(\w+)$/.exec(game.way);
    if (inArcade) { assert.equal(Boolean(inArcade[1]), child, pair); assert.ok(arcade.includes(`id: '${inArcade[2]}'`), pair); continue; }
    if (game.way.startsWith('https:')) { assert.equal(game.way, 'https://malign.tech/#stations-title'); assert.equal(child, false, pair); assert.ok(pages('playground/teens.html').includes('id="stations-title"')); continue; }
    const [page, part] = game.way.split('#');
    assert.ok(pages('crossroads/' + page).length && (!part || part === 'build' || pages('crossroads/' + page).includes(`id="${part}"`)), game.way);
  }
});

test('a town is found on the device by its own name or another one, with the right clock', () => {
  const towns = readTowns(TOWNS), first = (/** @type {string} */ typed) => { const [one] = findTowns(towns, typed); return one && [one.name, one.country, one.zone, Math.round(one.longitude)]; };
  assert.ok(towns.length > 30_000);
  for (const { zone, longitude, names, keys } of towns) {
    assert.ok(PLACES.some((place) => place.zone === zone), zone);
    assert.ok(Math.abs(longitude) <= 180 && names.every(Boolean) && keys.every(Boolean), names[0]);
  }
  assert.deepEqual(first('lisboa'), ['Lisbon', 'PT', 'Europe/Lisbon', -9]);
  for (const typed of ['München', 'munchen', 'Munich', 'Мюнхен', 'ミュンヘン']) assert.deepEqual(first(typed), ['Munich', 'DE', 'Europe/Berlin', 12], typed);
  assert.equal(findTowns(towns, 'springfield').length > 3, true);
  assert.deepEqual([findTowns(towns, 'x'), findTowns(towns, ''), findTowns(towns, 'zzqx')], [[], [], []]);
  assert.equal(plainName(' Łódź-Ø '), 'lodzo');
  const find = readFileSync(new URL('../crossroads/bazi-find.js', import.meta.url), 'utf8');
  assert.doesNotMatch(find, /fetch\(|XMLHttp|sendBeacon|localStorage|sessionStorage/);
  assert.doesNotMatch(readFileSync(new URL('../crossroads/sw.js', import.meta.url), 'utf8'), /bazi-towns/, 'the big list is not part of the offline copy');
});

test('the goat arrives with the Lunar New Year and stays until the Lantern Festival', () => {
  assert.equal(FROM, YEARS.find(({ animal }) => animal === 'Goat')?.from);
  assert.deepEqual(['2027-02-05', FROM, UNTIL, '2027-02-21'].map(isGoatTime), [false, true, true, false]);
  assert.ok(readFileSync(new URL('../playground/kids.js', import.meta.url), 'utf8').includes(`today() >= '${FROM}' && today() <= '${UNTIL}'`), 'the garden keeps the same days');
  assert.doesNotMatch(readFileSync(new URL('../crossroads/goat-year.js', import.meta.url), 'utf8'), /localStorage|sessionStorage|fetch\(|XMLHttp/);
});

test('no sentence of the roadmap predicts, frightens, commands or judges', () => {
  const chart = birthChart(born('2000-01-01', '12:00')), from = Date.UTC(2027, 0, 1), words = new Set([...Object.values(REFLECTIONS), ...Object.values(FOCUSES).flat(), ...Object.values(ELEMENT_THEMES).flatMap((one) => [one.domain, one.focus])]);
  const readers = [...Array(12).keys()].map((animal) => ({ animal })).concat(/** @type {any} */ (Object.keys(FOCUSES).map((focus) => ({ chart, focus, decade: chart.month }))));
  for (const reader of readers) for (const one of yearPeriods(from, horizonEnd(from, 12), reader)) for (const text of [...one.themes, ...one.opportunities, ...one.challenges, ...one.suggestedActivities]) words.add(text);
  for (const one of appRoadmap(Date.UTC(2045, 0, 1))) [one.product.theme, ...one.product.work].forEach((text) => words.add(text));
  assert.ok(words.size > 60);
  for (const text of words) assert.doesNotMatch(text, /\b(will|must|never|death|die|ill|illness|sick|disease|danger|beware|warning|unlucky|lucky|luck|fate|destin\w*|doom|curse\w*|profit|rich|wealth|invest\w*|marry|divorce|buy|pay|lead others|superior|inferior|you are|you have to)\b/i, text);
});

test('a birth date is asked of grown-ups alone, and the engine keeps and sends nothing', () => {
  assert.deepEqual(['kids', 'teens', null, undefined, 'none', 'youngadults', 'adults'].map(mayAskBirth), [false, false, false, false, false, true, true]);
  for (const file of FILES) {
    const code = readFileSync(new URL('../crossroads/' + file, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(code, /fetch\(|XMLHttpRequest|WebSocket|sendBeacon|Storage|indexedDB|document|console|location|cookie|Math\.random|Date\.now|new Date\(\)/, file);
    assert.doesNotMatch(code, /from '(?!\.\/)/, `${file}: no package`);
  }
});

const box = () => { const kept = new Map(); return { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => void kept.set(key, String(value)), removeItem: (key) => void kept.delete(key) }; };

test('a kept journey is sealed: nothing of it can be read without the password', async () => {
  const journey = { ...newJourney(), birth: { date: '1977-07-07', localTime: '07:07', timeAccuracy: /** @type {const} */ ('exact'), timezone: 'Asia/Tokyo', longitude: 139.7 }, notes: { 'month-2027-01': 'A quiet note' } };
  const sealed = await seal(journey, 'a long password');
  assert.doesNotMatch(sealed, /1977|Tokyo|139|quiet|password/);
  assert.deepEqual(await unseal(sealed, 'a long password'), journey);
  assert.equal(await unseal(sealed, 'another password'), null);
  assert.equal(await unseal('not a box', 'a long password'), null);
  assert.notEqual(await seal(journey, 'a long password'), sealed, 'a new salt each time');
  await assert.rejects(seal(journey, 'short'), RangeError);
});

test('a journey is kept for grown-ups only, and goes with its button or the last passport', () => {
  for (const age of [null, 'kids', 'teens']) {
    const store = box();
    if (age) keepAge(age, { box: store });
    assert.equal(keepJourney('sealed', store), false, String(age));
    assert.equal(keptJourney(store), null);
  }
  const store = box();
  keepAge('adults', { box: store });
  assert.equal(keepJourney('sealed', store), true);
  assert.equal(keptJourney(store), 'sealed');
  assert.equal(keepJourney(null, store), true);
  assert.equal(keptJourney(store), null);
  keepJourney('sealed', store);
  forget(store);
  assert.equal(store.getItem('pip.journey'), null);
  // A child takes the device: what is kept is not shown.
  const family = box();
  keepAge('adults', { box: family }); keepJourney('sealed', family); keepAge('kids', { box: family });
  assert.equal(keptJourney(family), null);
});

test('a kept journey is read with care: what does not belong is dropped', () => {
  assert.equal(safeJourney(null), null);
  assert.equal(safeJourney({ v: 2 }), null);
  const read = safeJourney({ v: 1, name: 'x', birth: { date: '1977-07-07', sex: 'x', longitude: 999 }, animal: 12, focus: 'toString', horizon: 5, look: 'x', direction: 'male', notes: { 'month-2027-01': 'yes', other: 'no', 'month-2027-02': 3 } });
  assert.deepEqual(read, { ...newJourney(), birth: { date: '1977-07-07', timeAccuracy: 'unknown' }, notes: { 'month-2027-01': 'yes' } });
});

test('twenty badges, four for each element, all earned by playing and none by a birth chart', () => {
  const fresh = newPassport({ lang: 'en', age: 'adults', name: [0, 0] }), all = { ...fresh, stamps: STAMPS.filter((one) => one !== 'dao'), found: ['map'], met: [0, 1, 2, 3, 4, 5], mark: 'ffffffffffffffff' };
  assert.deepEqual(Object.keys(BADGES), [...ELEMENTS]);
  const badges = Object.values(BADGES).flat();
  assert.equal(new Set(badges.map((one) => one.name)).size, 20);
  for (const badge of badges) { assert.equal(badge.got(/** @type {any} */ (fresh)), false, badge.name); assert.equal(badge.got(/** @type {any} */ (all)), true, badge.name); }
  // The animal and the element of a passport change nothing.
  for (const badge of badges) assert.equal(badge.got(/** @type {any} */ ({ ...fresh, animal: 4, element: 'wood' })), false);
  assert.ok(INTRO_STAMPS.length === 6);
});

test('every city has a time zone this device knows and a longitude near its clock', () => {
  assert.ok(PLACES.length > 380);
  for (const { zone, city, longitude } of PLACES) {
    assert.ok(knownZone(zone) && city && Math.abs(longitude) <= 180, zone);
    const far = Math.abs(zoneOffset(zone, Date.UTC(2020, 0, 15)) / 3_600_000 - longitude / 15) % 24;
    assert.ok(Math.min(far, 24 - far) < 4, `${zone}: ${far} hours`);
  }
});

test('the page asks for a birth date behind the age check, and nowhere stores or sends by itself', () => {
  const page = readFileSync(new URL('../crossroads/bazi.js', import.meta.url), 'utf8');
  assert.match(page, /const grown = mayAskBirth\(keptAge\(\)\)/);
  assert.match(page, /\.\.\.\(grown \? \[press\('Discover my birth chart', askDate/);
  assert.match(page, /if \(age < 18\) \{ asked = \{\}; input\.value = '';/);
  assert.doesNotMatch(page, /localStorage|fetch\(|console/);
});
