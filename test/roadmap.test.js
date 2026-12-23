// Pip's journey, the roadmap: twelve stages that keep their IDs whatever animal they show, every claim backed by a
// file in the repository, and the documents on GitHub always the same as the roadmap in the code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  STAGES, stagesOn, STATUS_MEANS, VERSIONS, NOW, nowOn, NEXT_ACTIONS, PIP_BORN, BLOCKERS, DECISIONS, NO_DECISIONS, CALENDAR, LABELS, PRESETS,
  FOUNDING_TERM, WIKI, TRADITION_WIKI, labelsFor, labelled, versionName, changedLabels, closesCycle, progress, dateWords, daysBetween,
} from '../crossroads/roadmap.js';
import { renderRoadmap, renderPresets } from '../scripts/roadmap.mjs';
import { handoverAt, electionCalendar } from '../public/governance.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const ISO = /^\d{4}-\d{2}-\d{2}$/;

test('twelve stages, 01 to 12, each with a goal, a deliverable, an owner, a window and a test for done', () => {
  assert.deepEqual(STAGES.map((s) => s.id), ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12']);
  for (const s of STAGES) {
    for (const field of ['role', 'goal', 'deliverable', 'owner', 'doneWhen']) assert.ok(s[field].length > 10, `${s.id} ${field}`);
    assert.ok(s.window.text, s.id);
    assert.match(s.window.from, ISO, s.id);
    assert.match(s.window.to, ISO, s.id);
    assert.ok(s.window.from <= s.window.to, `${s.id} starts before it ends`);
    assert.ok(s.myth.name && s.myth.line, `${s.id} has its Greek story`);
    assert.ok(s.symbol.length > 40 && s.symbol.endsWith('.'), `${s.id} says why its animal and story fit`);
    assert.ok(Object.hasOwn(STATUS_MEANS, s.status), `${s.id}: ${s.status}`);
    // a stage depends only on stages before it, so the journey has no loop
    for (const d of s.dependsOn) assert.ok(d < s.id, `${s.id} depends on ${d}`);
    if (s.id !== '01') assert.ok(s.dependsOn.length, `${s.id} says what it waits for`);
  }
  // the roles the roadmap's brief gave each stage, in order
  assert.match(STAGES[0].role, /opportunity/i);
  assert.match(STAGES[2].role, /riskiest assumption/i);
  assert.match(STAGES[10].role, /trust, safety/i);
  assert.match(STAGES[11].role, /close the cycle/i);
});

test('every claim names its evidence, and every file named is in the repository', () => {
  for (const s of STAGES) {
    assert.ok(s.evidence.length, `${s.id} names its evidence`);
    for (const file of s.evidence) assert.ok(existsSync(path.join(ROOT, file)), `${s.id}: ${file} exists`);
  }
});

test('progress is honest: verified stages come first, one stage is in progress, nothing after it is done', () => {
  const at = STAGES.findIndex((s) => s.id === NOW.stage);
  assert.equal(STAGES[at].status, 'in progress');
  assert.ok(STAGES.slice(0, at).every((s) => s.status === 'verified'), 'everything before the current stage is verified');
  assert.ok(STAGES.slice(at + 1).every((s) => s.status === 'blocked' || s.status === 'proposed'), 'nothing after it is marked done');
  assert.deepEqual(progress(), { done: at, total: 12, at: at + 1, landed: false });
  // open work is carried forward, to a later stage and with an owner, never marked done
  for (const s of STAGES) for (const c of s.carried) {
    assert.ok(c.to > s.id || (closesCycle(s) && c.to === '01'), `${s.id} carries “${c.what}” forward`);
    assert.ok(c.owner, `${s.id}: the carried item has an owner`);
  }
  // a stage that is blocked says what blocks it
  for (const s of STAGES.filter((x) => x.status === 'blocked')) {
    assert.ok(s.needs.length, `${s.id} says what it waits for`);
    assert.ok(BLOCKERS.some((b) => b.blocks === s.id), `${s.id} is listed among the blockers`);
  }
});

test('Christmas Day closes stage 06 and begins stage 07, and changes nothing else', () => {
  assert.deepEqual([stagesOn(), stagesOn('2026-12-24'), nowOn('2026-12-24')], [STAGES, STAGES, NOW]);
  const after = stagesOn('2026-12-25');
  assert.deepEqual(after.map((s) => s.status), [...Array(6).fill('verified'), 'in progress', ...Array(5).fill('proposed')]);
  assert.deepEqual(after.map((s, i) => ({ ...s, status: STAGES[i].status })), STAGES.map((s) => ({ ...s })));
  assert.equal(nowOn('2026-12-25').stage, '07');
  assert.deepEqual(progress('2026-12-25'), { done: 6, total: 12, at: 7, landed: false });
  assert.deepEqual(labelled({}, '2026-12-25').map((x) => x.stage), after);
});

test('where we are: three next actions with an owner and a date, the blockers with owners, the open decisions', () => {
  assert.equal(NEXT_ACTIONS.length, 3);
  for (const a of NEXT_ACTIONS) { assert.match(a.by, ISO); assert.ok(a.who && a.what.length > 20); }
  for (const b of BLOCKERS) assert.ok(b.owner && STAGES.some((s) => s.id === b.blocks));
  // only open decisions are listed; when none is open, the documents and the page say so
  assert.ok(Array.isArray(DECISIONS) && DECISIONS.every((d) => typeof d === 'string' && d.length > 20));
  if (!DECISIONS.length) {
    assert.match(NO_DECISIONS, /^No open decisions\./);
    assert.ok(renderRoadmap().includes(NO_DECISIONS));
    assert.match(readFileSync(path.join(ROOT, 'crossroads/journey.js'), 'utf8'), /NO_DECISIONS/);
  }
  // the four questions the Founder answered on 15 December 2026 are no longer open
  for (const d of DECISIONS) assert.doesNotMatch(d, /founding term|official Alpha includes|owns stages|Lunar New Year/i);
  // the next actions come before Christmas, so the launch can happen
  for (const a of NEXT_ACTIONS) assert.ok(a.by < '2026-12-25', a.what);
});

test('the versions: A0, Alpha 0.1 to 0.3, Beta 0.4 to 0.6, Gamma 0.7 to 0.9, Omega 1.0, each made in its stage', () => {
  assert.deepEqual(VERSIONS.map((v) => v.version), ['A0', '0.1', '0.2', '0.3', '0.4', '0.5', '0.6', '0.7', '0.8', '0.9', '1.0']);
  assert.deepEqual(VERSIONS.map((v) => v.phase), ['A0', 'Alpha', 'Alpha', 'Alpha', 'Beta', 'Beta', 'Beta', 'Gamma', 'Gamma', 'Gamma', 'Omega']);
  for (const v of VERSIONS) for (const id of v.stages) {
    const stage = STAGES.find((s) => s.id === id);
    assert.ok(stage, `${v.version} is made in stage ${id}`);
    assert.equal(stage.phase, v.phase, `${v.version} and stage ${id} are in the same phase`);
    assert.ok(stage.versions.includes(v.version), `stage ${id} lists ${v.version}`);
  }
  // the two dates the Founder set: Christmas for Alpha 0.1, the Lunar New Year for the official Alpha
  assert.equal(VERSIONS[1].when, '25 December 2026');
  assert.equal(STAGES.find((s) => s.versions.includes('0.1'))?.window.from, '2026-12-25');
  assert.equal(STAGES.find((s) => s.versions.includes('0.3'))?.window.from, CALENDAR.find((c) => c.sign === 'Fire Goat')?.from);
});

test('the calendar: Alpha 0.1 falls in the Year of the Fire Horse, the official Alpha starts with the Fire Goat', () => {
  const year = (/** @type {string} */ sign) => /** @type {(typeof CALENDAR)[number]} */ (CALENDAR.find((c) => c.sign === sign));
  const within = (/** @type {string} */ day, /** @type {string} */ sign) => day >= year(sign).from && (!year(sign).to || day <= /** @type {string} */ (year(sign).to));
  assert.ok(within('2026-12-25', 'Fire Horse'));
  assert.equal(year('Fire Goat').from, '2027-02-06');
  assert.equal(daysBetween(/** @type {string} */ (year('Fire Horse').to), year('Fire Goat').from), 1, 'one year ends the day before the next begins');
  assert.equal(daysBetween(/** @type {string} */ (year('Metal Dog').to), year('Metal Pig').from), 1);
  // the founding term begins in the Year of the Fire Goat and hands over, three years later, in the Year of the Metal Dog
  assert.deepEqual(FOUNDING_TERM, { from: '2027-04-25', to: '2030-04-25' });
  assert.ok(within(FOUNDING_TERM.from, 'Fire Goat'));
  assert.ok(within(FOUNDING_TERM.to, 'Metal Dog'));
  assert.match(year('Metal Dog').note, /handover is planned in this year, on 25 April 2030/);
  // the Charter's three years, counted by the DAO's own rules
  const ms = (/** @type {string} */ d) => Date.parse(`${d}T00:00:00Z`);
  assert.equal(handoverAt(ms(FOUNDING_TERM.from)), ms(FOUNDING_TERM.to));
  assert.equal(dateWords('2026-12-25'), '25 December 2026');
  assert.equal(dateWords('2066'), '2066');
});

test('the Chinese labels are the default, in the zodiac’s order', () => {
  const zh = labelsFor();
  assert.deepEqual(STAGES.map((s) => zh[s.id].name), ['Rat', 'Ox', 'Tiger', 'Rabbit', 'Dragon', 'Snake', 'Horse', 'Goat', 'Monkey', 'Rooster', 'Dog', 'Pig']);
  assert.equal(versionName(), 'Chinese');
  assert.deepEqual(changedLabels(), []);
});

test('the Vietnamese and Japanese presets change only the documented animals', () => {
  const vi = labelsFor({ preset: 'vietnamese' }), ja = labelsFor({ preset: 'japanese' }), zh = labelsFor();
  const ids = STAGES.map((s) => s.id);
  assert.deepEqual(ids.filter((id) => vi[id].key !== zh[id].key).map((id) => `${id} ${vi[id].name}`), ['02 Water Buffalo', '04 Cat']);
  assert.deepEqual(ids.filter((id) => ja[id].key !== zh[id].key).map((id) => `${id} ${ja[id].name}`), ['12 Wild Boar']);
  assert.equal(versionName({ preset: 'vietnamese' }), 'Vietnamese');
  assert.equal(versionName({ preset: 'japanese' }), 'Japanese');
  // the same labels reached by overrides are still the preset, not Custom
  assert.equal(versionName({ overrides: { '12': 'wild-boar' } }), 'Japanese');
  // a mix is Custom, and says where each changed label comes from
  assert.equal(versionName({ overrides: { '04': 'cat' } }), 'Custom');
  assert.deepEqual(changedLabels({ preset: 'vietnamese', overrides: { '12': 'wild-boar' } }), [
    { id: '02', label: 'Water Buffalo', tradition: 'Vietnamese' }, { id: '04', label: 'Cat', tradition: 'Vietnamese' }, { id: '12', label: 'Wild Boar', tradition: 'Japanese' }]);
  // every preset names only labels that exist
  for (const [name, preset] of Object.entries(PRESETS)) for (const [id, key] of Object.entries(preset)) assert.ok(LABELS[id].some((l) => l.key === key), `${name} ${id} ${key}`);
});

test('only documented labels can be chosen; anything else is refused with a reason', () => {
  assert.throws(() => labelsFor({ overrides: { '04': 'hare' } }), /Stage 04 can show Rabbit or Cat/);
  assert.throws(() => labelsFor({ overrides: { '13': 'cat' } }), /no stage 13/);
  // @ts-expect-error: not a preset
  assert.throws(() => labelsFor({ preset: 'korean' }), /no preset called/);
  assert.throws(() => labelsFor({ overrides: { '07': 'cat' } }), /Stage 07 can show Horse/);
});

test('switching labels never reorders stages, moves dates, changes owners or resets progress', () => {
  const choices = [{}, { preset: 'vietnamese' }, { preset: 'japanese' }, { overrides: { '04': 'cat' } }, { preset: 'vietnamese', overrides: { '08': 'ram', '12': 'wild-boar' } }];
  const before = JSON.stringify(STAGES), progressBefore = progress();
  for (const choice of choices) {
    const list = labelled(/** @type {any} */ (choice));
    assert.deepEqual(list.map((x) => x.stage.id), STAGES.map((s) => s.id), 'the same order');
    list.forEach((x, i) => assert.equal(x.stage, STAGES[i], 'the very same stage: window, owner, dependencies and status untouched'));
  }
  assert.equal(JSON.stringify(STAGES), before);
  assert.deepEqual(progress(), progressBefore);
  // the worked example of the brief: 04 Rabbit becomes Cat and keeps its ID, window, dependencies and progress
  const cat = labelled({ overrides: { '04': 'cat' } })[3];
  assert.deepEqual([cat.stage.id, cat.label.name, cat.stage.window.text, cat.stage.dependsOn, cat.stage.status], ['04', 'Cat', STAGES[3].window.text, ['03'], STAGES[3].status]);
  // and the stages cannot be changed by accident
  assert.throws(() => { /** @type {any} */ (STAGES[3]).status = 'proposed'; }, TypeError);
});

test('stage 12 closes the cycle under either label, the Pig or the Wild Boar', () => {
  for (const preset of /** @type {const} */ (['chinese', 'japanese'])) {
    const last = labelled({ preset })[11];
    assert.ok(closesCycle(last.stage), preset);
    assert.equal(last.label.name, preset === 'chinese' ? 'Pig' : 'Wild Boar');
  }
  assert.equal(STAGES.filter(closesCycle).length, 1);
  assert.match(STAGES[11].doneWhen, /carried into the next cycle with an owner and a next step/);
});

test('the whole journey ends by the handover on 25 April 2030, inside the Year of the Metal Dog', () => {
  const byId = (/** @type {string} */ id) => /** @type {(typeof STAGES)[number]} */ (STAGES.find((s) => s.id === id));
  const ms = (/** @type {string} */ d) => Date.parse(`${d}T00:00:00Z`);
  for (const s of STAGES) assert.ok(s.window.to <= FOUNDING_TERM.to, `${s.id} ends by the handover`);
  // from the pilot on, each stage starts after the one before it has ended
  for (let i = 7; i < STAGES.length; i++) assert.ok(STAGES[i].window.from > STAGES[i - 1].window.to, `${STAGES[i].id} follows ${STAGES[i - 1].id}`);
  // the founding term begins with the Beta, which lasts at least three months
  assert.equal(byId('09').window.from, FOUNDING_TERM.from);
  assert.ok(daysBetween(byId('09').window.from, byId('09').window.to) >= 90);
  // stage 11 is the founding term's last 120 days: the first Senate election, as Part VI of the Charter times it
  const election = electionCalendar(ms(FOUNDING_TERM.to));
  assert.equal(ms(byId('11').window.from), election.nominationsOpen);
  assert.equal(daysBetween(byId('11').window.from, FOUNDING_TERM.to), 120);
  assert.equal(daysBetween(byId('11').window.to, FOUNDING_TERM.to), 1);
  // stage 12 is the handover, on the day the Founder set: not provisional
  assert.deepEqual([byId('12').window.from, byId('12').window.to, byId('12').window.provisional], [FOUNDING_TERM.to, FOUNDING_TERM.to, false]);
  const omega = /** @type {(typeof VERSIONS)[number]} */ (VERSIONS.find((v) => v.version === '1.0'));
  assert.equal(omega.provisional, false);
  assert.match(omega.when, /^25 April 2030/);
  // the Charter says the same, and the new epoch does not restart the clock
  const charter = readFileSync(path.join(ROOT, 'docs/CHARTER.md'), 'utf8');
  const road = charter.slice(charter.indexOf('## Part XIV.'), charter.indexOf('## Where these ideas come from'));
  assert.match(road, /begins on \*\*25 April 2027\*\*/);
  assert.match(road, /end on \*\*25 April 2030\*\*/);
  assert.match(road, /not restarted at the new epoch/);
});

test('the Founder’s answers: the official Alpha writes the day fingerprints only, and the stages have their owners', () => {
  const byId = (/** @type {string} */ id) => /** @type {(typeof STAGES)[number]} */ (STAGES.find((s) => s.id === id));
  assert.match(byId('08').deliverable, /day fingerprints only/);
  for (const id of ['08', '09', '10', '11']) {
    assert.equal(byId(id).owner, 'The Founder and the coding agents', id);
    assert.equal(byId(id).ownerProvisional, false, id);
  }
  assert.match(byId('07').owner, /the coding agents/);
  assert.equal(byId('12').owner, 'The Founder, then the Senate');
  assert.ok(STAGES.every((s) => !s.ownerProvisional), 'no owner is provisional any more');
});

// The only pages the symbols link to: English Wikipedia, nothing else.
const WIKI_PAGES = ['Rat_(zodiac)', 'Ox_(zodiac)', 'Tiger_(zodiac)', 'Rabbit_(zodiac)', 'Dragon_(zodiac)', 'Snake_(zodiac)', 'Horse_(zodiac)', 'Goat_(zodiac)',
  'Monkey_(zodiac)', 'Rooster_(zodiac)', 'Dog_(zodiac)', 'Pig_(zodiac)', 'Water_buffalo', 'Cat', 'Sheep', 'Wild_boar', 'Chinese_zodiac', 'Vietnamese_zodiac',
  'Lunar_New_Year', 'Sexagenary_cycle', 'Greek_alphabet', 'Conway%27s_Game_of_Life', 'Sphinx', 'Jason', 'Nemean_lion', 'Ariadne', 'Cadmus', 'Rod_of_Asclepius',
  'Pegasus', 'Amalthea', 'Daedalus', 'Eos', 'Argos_(dog)', 'Calydonian_boar'].map((p) => `https://en.wikipedia.org/wiki/${p}`);

test('every animal and every Greek story links to Wikipedia, and to nothing else', () => {
  assert.equal(WIKI.base, 'https://en.wikipedia.org/wiki/');
  for (const [id, list] of Object.entries(LABELS)) for (const l of list) assert.ok(WIKI_PAGES.includes(l.wiki), `${id} ${l.name}: ${l.wiki}`);
  for (const s of STAGES) assert.ok(WIKI_PAGES.includes(s.myth.wiki), `${s.id} ${s.myth.name}: ${s.myth.wiki}`);
  for (const url of [...Object.values(WIKI).filter((u) => u !== WIKI.base), ...Object.values(TRADITION_WIKI)]) assert.ok(WIKI_PAGES.includes(url), url);
  // the roadmap's code links nowhere but Wikipedia, with no tracking: no query, no fragment
  const code = readFileSync(path.join(ROOT, 'crossroads/roadmap.js'), 'utf8');
  for (const [url] of code.matchAll(/https?:\/\/[^\s'"`)]+/g)) assert.ok(url.startsWith(WIKI.base), url);
  for (const url of [...WIKI_PAGES]) assert.doesNotMatch(url, /[?#]/);
  // every Wikipedia link in the documents is one of the pages above
  for (const doc of [renderRoadmap(), renderPresets()]) {
    for (const [, url] of doc.matchAll(/\]\((https:\/\/en\.wikipedia\.org\/wiki\/[^\s]+?)\)(?=[\s|.,;:]|$)/gm)) assert.ok(WIKI_PAGES.includes(url), url);
    for (const s of STAGES) assert.ok(doc.includes(labelsFor()[s.id].wiki), `${s.id}'s animal is linked`);
  }
  for (const s of STAGES) { assert.ok(renderRoadmap().includes(`](${s.myth.wiki})`), `${s.id}'s story is linked`); assert.ok(renderRoadmap().includes(s.symbol), `${s.id}'s symbol is explained`); }
  assert.match(renderRoadmap(), /## Why these animals and myths/);
  // on the page, the links are built in the script, open in the same tab and send no referrer
  const page = readFileSync(path.join(ROOT, 'crossroads/journey.js'), 'utf8');
  assert.match(page, /wikiLink\(stage\.myth\.wiki/);
  assert.match(page, /wikiLink\(label\.wiki/);
  assert.match(page, /rel: 'noreferrer'/);
  assert.doesNotMatch(page, /target: |_blank|utm_/);
});

test('docs/roadmap is the roadmap in the code (run: node scripts/roadmap.mjs)', () => {
  assert.equal(readFileSync(path.join(ROOT, 'docs/roadmap/ROADMAP.md'), 'utf8'), renderRoadmap());
  assert.equal(readFileSync(path.join(ROOT, 'docs/roadmap/ZODIAC_PRESETS.md'), 'utf8'), renderPresets());
});

test('Pip asks for help the same way on every site: one widget, copied as it is', async () => {
  const { AUDIENCES, GAMES, choicesFor } = await import('../crossroads/pip-help.js');
  for (const file of ['pip-help.js', 'pip-help.css']) {
    const original = readFileSync(path.join(ROOT, 'crossroads', file), 'utf8');
    for (const site of ['playground', 'public']) assert.equal(readFileSync(path.join(ROOT, site, file), 'utf8'), original, `${site}/${file} is the same as crossroads/${file}`);
  }
  const styles = readFileSync(path.join(ROOT, 'crossroads', 'pip-help.css'), 'utf8');
  assert.match(styles, /:is\(html\.calm, body\.vn-larger\) :is\(\.pip-help-bubble, \.pip-help-pip, \.pip-help-trail\) \{ animation: none;/);
  assert.doesNotMatch(styles, /#community/, 'the desk layout belongs to the adult page');
  // a kids' page lists only Pip's own places: never the adults' game, never the roadmap
  for (const key of AUDIENCES.kids) assert.ok(!['life', 'journey'].includes(key), key);
  assert.ok(AUDIENCES.adults.includes('life') && !AUDIENCES.everyone.includes('life'));
  assert.match(GAMES.life.who, /18/);
  // the page a visitor is on is marked, and a link can be pointed at this site instead
  assert.equal(choicesFor('kids', { here: 'garden' }).find((g) => g.key === 'garden')?.here, true);
  assert.equal(choicesFor('adults', { links: { life: './' } })[0].href, './');
  assert.throws(() => choicesFor(/** @type {any} */ ('pirates')), /No audience/);
  // every page that asks for help says so in its own script, for the right audience
  const mounts = { 'playground/kids.js': 'kids', 'playground/teens.js': 'teens', 'playground/shop.js': 'kids', 'public/books.js': 'adults', 'public/codes.js': 'adults', 'crossroads/journey.js': 'everyone' };
  for (const [file, audience] of Object.entries(mounts)) assert.match(readFileSync(path.join(ROOT, file), 'utf8'), new RegExp(`mountHelp\\(\\{ audience: '${audience}'`), file);
  for (const page of ['playground/kids.html', 'playground/teens.html', 'playground/shop.html', 'public/books.html', 'public/codes.html', 'crossroads/roadmap.html']) {
    assert.match(readFileSync(path.join(ROOT, page), 'utf8'), /<link rel="stylesheet" href="pip-help\.css">/, page);
  }
});

test('Pip has landed: every page that tells his story says so, as the opening shows it', () => {
  const said = ['crossroads/roadmap.html', 'crossroads/pip-help.js', 'server/pip-persona.js', 'public/pip-chat.js', 'public/forum.html', 'scripts/pip-kids.json', 'docs/roadmap/ROADMAP.md', 'crossroads/journey.js', 'crossroads/shell.js', 'crossroads/muses.js', 'playground/index.html', 'playground/kids.html', 'playground/teens.html', 'playground/kids-talk.html', 'playground/teens-talk.html'].map((f) => readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  assert.match(said, /has landed on Earth/);
  assert.doesNotMatch(said, /on (my|his) way to Earth|nearly on Earth|(can’t|cannot) land|helps? (him|Pip) land|coming to Earth|is flying (his|from Mars)|not there yet/i);
  // His birthday is one date, and he can’t chat with children yet.
  assert.match(said, /My birthday is 1 January 2027/);
  assert.doesNotMatch(said, /don’t have birthdays/);
  assert.match(readFileSync(path.join(ROOT, 'crossroads/roadmap.html'), 'utf8'), /Pip can’t chat with children yet/);
  assert.match(readFileSync(path.join(ROOT, 'crossroads/arcade.js'), 'utf8'), /homecoming\(\{/, 'every flight ends in the landing');
  assert.match(readFileSync(path.join(ROOT, 'crossroads/index.html'), 'utf8'), /href="roadmap\.html"/);
});

test('the wolf: one drawing in square cells, the same file on every site, and a mirror image of itself', async () => {
  const { WOLF, wolfSvg, COPIES } = await import('../scripts/wolf.mjs');
  for (const file of COPIES) assert.equal(readFileSync(path.join(ROOT, file), 'utf8'), wolfSvg(), `${file} (run: node scripts/wolf.mjs)`);
  for (const row of WOLF) assert.equal(row, [...row].reverse().join(''), 'left and right are the same');
  assert.ok(WOLF.join('').includes('A'), 'amber eyes');
  assert.doesNotMatch(wolfSvg(), /<script|href=|url\(/, 'a plain picture: no script, nothing loaded from anywhere');
  for (const page of ['crossroads/index.html', 'crossroads/roadmap.html', 'playground/kids.html', 'playground/teens.html', 'playground/shop.html', 'public/books.html', 'public/codes.html']) {
    assert.match(readFileSync(path.join(ROOT, page), 'utf8'), /<img class="wolf" src="wolf\.svg"[^>]* alt="[^"]+"/, page);
  }
});

test('Pip’s birthday stands in the kids’ part of the page and in the document', () => {
  const page = readFileSync(path.join(ROOT, 'crossroads/roadmap.html'), 'utf8'), said = `Pip’s birthday is ${dateWords(PIP_BORN)}.`;
  assert.equal(PIP_BORN, '2027-01-01');
  assert.ok(page.slice(page.indexOf('class="j-kids"'), page.indexOf('class="j-grown"')).includes(said));
  assert.ok(renderRoadmap().includes(said));
});

test('kids and teenagers don’t see what the shared pages say about the DAO, NFTs or the dukát', () => {
  const read = (/** @type {string} */ name) => readFileSync(path.join(ROOT, 'crossroads', name), 'utf8');
  assert.match(read('shell.css'), /body\.vn-no-grown \[data-grown\] \{ display: none !important; \}/);
  assert.match(read('roadmap.html'), /<section class="j-grown"[^>]* data-grown>/);
  assert.match(read('artists.html'), /<section class="a-shelves" id="shelves"[^>]* data-grown>/, 'the shelves are for grown-ups');
  for (const name of ['muse-gaia.html', 'muse-slovacko.html', 'music.html', 'community.html']) {
    // each marked element here holds no element of its own kind, so it ends at its own closing tag
    const page = read(name), open = page.slice(page.indexOf('<body')).replace(/<(p|a)\b[^>]*\sdata-grown[^>]*>.*?<\/\1>/g, '');
    assert.doesNotMatch(open, /\bDAO\b|\bNFTs?\b|duk[aá]t|\bcoins?\b/i, name);
  }
});
