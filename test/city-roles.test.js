import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const page = '../tools/dukat-chain/cmd/dukat-wallet/page/';
const { pass, read, restore } = await import(page + 'city-rules.js');
const { caught } = await import(page + 'mischief.js');
const { mayor, plain } = await import(page + 'mayor.js');
const { roam, strays, thief } = await import(page + 'strays.js');
const { here, nameOf } = await import(page + 'folk.js');
const { CASES, ROLES, become, decide, deed, quarrel, roleOf, titleOf } = await import(page + 'roles.js');
const { saves } = await createRequire(import.meta.url)('../scripts/check-city.cjs').examples();
const none = { solved: 0, mine: 0 };

/** A town in which at least two people have a name. */
const town = () => { const city = restore(saves.town); for (let h = 0; h < 72 && here(city).length < 3; h++) pass(city, 60); return city; };

test('five roles, chosen and changed freely, each with its own figure, and nothing that reads like money', () => {
  const city = restore(saves.town), rules = JSON.stringify({ ...city, polis: null }), figures = new Set([mayor(plain()).cubes.join('')]);
  assert.deepEqual(Object.keys(ROLES), ['mayor', 'ferryman', 'puzzler', 'catcher', 'judge']); assert.equal(roleOf(city), null);
  for (const k of Object.keys(ROLES)) { become(city, k); assert.equal(roleOf(city), k); assert.ok(read(JSON.stringify(city))); figures.add(mayor(plain(), k).cubes.join('')); assert.equal(titleOf(city, k, none), null); }
  become(city, 'toString'); assert.equal(roleOf(city), 'judge'); assert.equal(figures.size, 6); assert.equal(JSON.stringify({ ...city, polis: null }), rules);
  assert.doesNotMatch(JSON.stringify(ROLES) + JSON.stringify(CASES), /DUKT|ducat|dukát|win |price|undefined/i);
});

test('a title comes when all tasks are done, and what was done counts in every role', () => {
  const city = restore(saves.town);
  for (let k = 0; k < 5; k++) deed(city, 'swap'); for (let k = 0; k < 3; k++) deed(city, 'boat'); assert.equal(titleOf(city, 'ferryman', none), null);
  deed(city, 'found'); assert.equal(titleOf(city, 'ferryman', none), ROLES.ferryman.title); become(city, 'judge'); assert.equal(titleOf(city, 'ferryman', none), ROLES.ferryman.title);
  assert.equal(titleOf(city, 'puzzler', { solved: 3, mine: 1 }), ROLES.puzzler.title); assert.ok(read(JSON.stringify(city)));
});

test('the judge hears one quarrel a day at most, it waits, and two may shake hands', () => {
  const quiet = town(); for (let h = 0; h < 72; h++) pass(quiet, 60); assert.ok(!quiet.polis.case, 'only a judge is asked');
  const city = town(); become(city, 'judge'); const heard = new Set(); let hands = 0;
  for (let d = 0; d < 24; d++) {
    for (let h = 0; h < 24; h++) pass(city, 60);
    const q = quarrel(city); assert.ok(q, `day ${d}`); assert.notEqual(q.a.name, q.b.name); assert.equal(q.say.length, 3); assert.doesNotMatch(JSON.stringify(q), /\{a\}|\{b\}|undefined/);
    assert.ok(read(JSON.stringify(city))); heard.add(q.about.replace(q.a.name, '').replace(q.b.name, ''));
    const end = decide(city, q.say[d % 3].at); assert.doesNotMatch(end, /\{|undefined/); hands += end.endsWith('They shook hands.'); assert.equal(decide(city, 0), null, 'a second press does nothing'); assert.equal(quarrel(city), null);
  }
  assert.ok(heard.size > 5); assert.equal(city.polis.deeds.judged, 24); assert.equal(city.polis.deeds.hands || 0, hands);
  for (const c of CASES) assert.equal(c.say.filter(([, , h]) => h).length, 1); assert.ok(nameOf(here(city)[0]));
});

test('the cat with the fish runs away twice, then she lets go, and nobody is hurt', () => {
  const city = restore(saves.town), pets = strays(city), me = { x: 0, y: 0 }; let q = 1; const random = () => { q = Math.imul(q, 48271) >>> 0 || 1; return q % 2147483647 / 2147483647; };
  city.polis.mess = { kind: 'fish', until: city.minutes + 180, fish: 3, seen: false }; const was = city.goods.fish; let tries = 0, got = false;
  for (let t = 0; t < 12000 && !got; t++) { got = thief(pets, true, me, true); roam(city, pets, 0.05, { me }, random); assert.ok(got || pets[1].fish); if (!pets[1].path.length && t > 40 && !got) { me.x = pets[1].x + 1; me.y = pets[1].y; tries = Math.max(tries, pets[1].dodged); } }
  assert.ok(got); assert.equal(tries, 2); assert.match(caught(city), /lets go/); assert.equal(caught(city), null); assert.equal(city.goods.fish, was + 3); assert.equal(city.polis.deeds.caught, 1);
  thief(pets, false, me, true); assert.equal(pets[1].fish, false); assert.ok(thief(strays(city), true, { x: pets[1].x, y: pets[1].y }, false) !== undefined);
});

test('a strange save about roles is refused', () => {
  const city = town(); city.polis.role = 'judge'; const text = (more) => JSON.stringify({ ...city, polis: { ...city.polis, ...more } }), k = { n: 0, a: here(city)[0].id, b: here(city)[1].id };
  assert.ok(read(text({ case: k }))); assert.ok(read(text({ role: undefined })));
  for (const bad of [{ role: 'constructor' }, { deeds: { swap: -1 } }, { deeds: { more: 1 } }, { deeds: 5 }, { case: { ...k, n: 99 } }, { case: { ...k, a: 'nobody' } }, { case: { ...k, b: k.a } }, { case: 3 }, { court: '1' }]) assert.equal(read(text(bad)), null, JSON.stringify(bad));
});
