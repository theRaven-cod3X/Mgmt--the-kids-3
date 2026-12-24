import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { officeView, officeCounts, reserveCoverage, endorsementCount } from '../public/office-view.js';

test('the adult desk only loads the panels appropriate to the current role', () => {
  for (const [title, summary, spending, directory, contracts] of [
    ['Member', false, false, false, false], ['Viewer', true, false, false, true],
    ['Funder', false, true, false, false], ['Owner', true, true, true, true],
  ]) {
    assert.deepEqual(officeView(title.toLowerCase()), { title, summary, spending, directory, contracts });
  }
  for (const role of [undefined, 'unknown', 'Owner', 'operator', 'toString', '__proto__', ['owner']]) {
    assert.equal(officeView(role), null);
  }
});

test('the two-count display distinguishes a hidden group from zero and rejects a different payload', () => {
  assert.deepEqual(officeCounts({ games: 12964, members: null }), { games: '12,964', members: 'Small group' });
  assert.deepEqual(officeCounts({ games: 0, members: 0 }), { games: '0', members: '0' });
  assert.deepEqual(officeCounts({ games: 31, members: 12 }), { games: '31', members: '12' });
  for (const data of [{}, { games: 4 }, { games: 0, members: 5, extra: [] }, { games: -1, members: null },
    { games: '1', members: 0 }, { games: 0, members: -1 }, { games: 9.5, members: 3 },
    { games: 12, members: Number.MAX_SAFE_INTEGER + 1 }, { games: 0, members: 'private' }]) {
    assert.throws(() => officeCounts(data), /Could not confirm/);
  }
});

test('reserve coverage distinguishes a partial year, an empty reserve and an unknown estimate', () => {
  const sample = { reserve:'100000000000', yearlyNeed:'150000000000', runwayYears:0 };
  assert.equal(reserveCoverage(sample), 'Less than one year');
  assert.equal(reserveCoverage({ ...sample, reserve:'0' }), 'Reserve empty');
  assert.equal(reserveCoverage({ ...sample, runwayYears:null }), 'Unknown');
  assert.equal(reserveCoverage({ ...sample, reserve:null }), 'Unknown');
  assert.equal(reserveCoverage({ ...sample, yearlyNeed:null }), 'Unknown');
  assert.equal(reserveCoverage({ ...sample, yearlyNeed:'0', runwayYears:null }), 'No annual pay due at the current rate');
  assert.equal(reserveCoverage({ ...sample, reserve:'150000000000', runwayYears:1 }), '1 full year');
  assert.equal(reserveCoverage({ ...sample, reserve:'410000000000', runwayYears:2 }), '2 full years');
});

test('missing endorsements stay distinct from a measured zero', () => {
  for (const [endorsements, endorsementsNeeded, text] of [
    [null,null,'Unknown'], [0,10,'0 / 10'], [0,0,'0 / 0'], [null,10,'— / 10'], [4,null,'4 / —'], [12,10,'12 / 10'],
  ]) assert.equal(endorsementCount({ endorsements, endorsementsNeeded }), text);
});

test('a reported world is painted in the colours the gallery paints it', () => {
  const read = (/** @type {string} */ file) => readFileSync(new URL('../public/' + file, import.meta.url), 'utf8');
  const shades = (/** @type {string} */ text, /** @type {RegExp} */ where) => text.match(where)?.[1].replace(/\s/g, '');
  const app = read('app.js'), office = read('office.js');
  assert.ok(shades(app, /const WIN = \[([^\]]+)\]/));
  assert.equal(shades(office, /won: \[([^\]]+)\]/), shades(app, /const WIN = \[([^\]]+)\]/));
  assert.equal(shades(office, /lost: \[([^\]]+)\]/), shades(app, /const LOSE = \[([^\]]+)\]/));
});
