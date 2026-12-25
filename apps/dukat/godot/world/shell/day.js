// Pip's tasks, the deer with golden antlers, Svetovit's riddles, the stars, the story and the painted eggs, for the game drawn with Godot.
// The rules are in /today.js, and /sky-book.js remembers, as for the page version. So both show the same day, and a
// player can change from one to the other during a trip. Nothing here is sent, and nothing is on the chain.
import { BEASTS } from '/art.js';
import { dayNumber, hindAt, hourNumber, isDone, nothingYet, openTasks, riddleOf, VERSES } from '/today.js';
import { deeds, finish, keepDeeds, keepVase, light, remember, riddles, solve, tasksDone } from '/sky-book.js';

const LAND = 256, LANDS = 64;
const KIN = ['satyr', 'centaur', 'minotaur', 'cyclops'];
const foe = (e) => (e.kind === 1 ? KIN[e.level] : e.kind === 3 ? 'hoplite' : e.kind === 4 ? BEASTS[e.beast] : 'harpy');
const far = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const small = (words) => words[0].toLowerCase() + words.slice(1);

/** Follows the answers of dukat-wallet. "ask" asks it for a land. */
export function follow(ask) {
  let seen = null, trip = null, player = '', did = nothingYet();
  let hind = null, riddle = null, asked = '', hour = 0, lands = new Map();

  const mine = () => [seen.chainId, seen.planet, player].join();
  const key = () => [mine(), trip.number].join();
  const walking = () => Boolean(trip && !trip.over);
  const keep = () => keepDeeds(key(), did);
  /** Who lives on a land. Asked for once, and again after a failure. */
  function home(n) {
    const name = [seen.planet, seen.tide, n].join();
    if (!lands.has(name)) {
      if (lands.size > 200) lands = new Map();
      const kept = lands, answer = ask('realm/land?planet=' + seen.planet + '&number=' + n + '&tide=' + seen.tide);
      kept.set(name, answer);
      answer.then((l) => { answer.now = l; }, () => kept.delete(name));
    }
    return lands.get(name);
  }

  /** The hind and the riddle, when the hour, the planet or the player has changed. A trip keeps the hour in which it began. */
  async function search() {
    if (!walking() || !hour) hour = hourNumber();
    const now = [hour, seen.planet, seen.tide, player, player && riddles(mine())].join();
    if (asked === now) return;
    asked = now;
    hind = riddle = null;
    const world = seen, who = player, solved = player ? riddles(mine()) : 0;
    try {
      const h = await hindAt(world, home, hour);
      if (asked === now) hind = h;
      const r = who && await riddleOf(world, who, solved, home);
      if (asked === now) riddle = r || null;
    } catch { if (asked === now) asked = ''; } // the next look at the chain tries again
  }

  /** What was close to the player after a step. Gives the lines to tell. */
  function glance() {
    const news = [], at = { x: trip.x, y: trip.y }, land = trip.land;
    if (hind && !did.hind && far(hind, at) <= 3) {
      did.hind = true;
      remember('hind,' + dayNumber() + ',' + seen.planet, seen.name, 'You stood beside the deer with golden antlers near the temple of ' + seen.temples[hind.gate] + '. He looked at you and did not run.');
      news.push('The deer with golden antlers looks at you and does not run. This is a line in your story now.');
    }
    const here = home(land).now; // a step does not wait for it
    for (const h of here?.habitats || []) {
      if (far({ x: land % LANDS * LAND + h.x, y: Math.floor(land / LANDS) * LAND + h.y }, at) > 6) continue;
      if (riddle && land === riddle.land && h.kind === 0 && h.species === riddle.species) news.push(solved());
      const star = light(h.cells, seen.name);
      if (!star) continue;
      did.stars++;
      news.push(star.name ? 'A new star in your sky: ' + star.name + '.' : 'A shape without a name. A new star joins the river of milk in your sky.');
    }
    return news;
  }
  function solved() {
    const n = riddle.number, verse = VERSES[n - 1];
    riddle = null;
    did.riddle = true;
    solve(mine());
    remember('riddle,' + seen.chainId + ',' + seen.planet + ',' + n, seen.name, 'You solved riddle ' + n + ' of Svetovit.' + (verse ? ' “' + verse + '”' : ''));
    return verse ? 'You found it. Svetovit tells verse ' + n + ' of the old story: “' + verse + '”' : 'You found it. The old story is told, and Svetovit smiles. There is always another riddle.';
  }

  function count(was, now) {
    const words = now.said || [];
    for (const k of ['wood', 'stone', 'hurt']) did[k] += words.filter((s) => s === k).length;
    Object.assign(did, { beaten: now.beaten, animals: (now.finds || []).length, camps: (now.camps || []).length });
    did.from ??= was.land;
    did.far = Math.max(did.far, far({ x: now.land % LANDS, y: Math.floor(now.land / LANDS) }, { x: did.from % LANDS, y: Math.floor(did.from / LANDS) }));
    const temple = seen.gates.some((g) => Math.floor(g.y / LAND) * LANDS + Math.floor(g.x / LAND) === now.land);
    if (temple && now.land !== did.from && !did.temples.includes(now.land)) did.temples.push(now.land);
    if (words.includes('beaten')) { // whoever stood near and is gone
      const gone = (was.enemies || []).find((e) => far(e, now) <= 3 && !(now.enemies || []).some((n) => n.kind === e.kind && far(n, e) <= 1));
      if (gone) did.foes.push(foe(gone));
    }
  }

  /** The end of a trip: the tasks that it did, in words, and its painted egg. A second time changes nothing. */
  function end() {
    const t = trip, finds = t.finds || [], camps = t.camps || [];
    const done = t.fell ? [] : openTasks().filter((one) => !tasksDone().includes(one.day) && isDone(one, did));
    for (const one of done) { finish(one.day); remember('task,' + one.day, seen.name, 'You did a task for Pip: ' + small(one.words) + '.'); }
    did.foes.sort((a, b) => BEASTS.includes(b) - BEASTS.includes(a)); // the monster comes first on the egg
    if (t.beaten || finds.length || camps.length || did.hind) keepVase(key(), { planet: seen.name, home: !t.fell, beaten: t.beaten, hind: did.hind, foes: did.foes.slice(0, 2), animals: finds.map((f) => seen.species[f.species].art || seen.species[f.species].name), camps: camps.length, won: Boolean(t.conquered) });
    return done.length ? 'Pip is glad. Done: ' + new Intl.ListFormat('en-GB').format(done.map((one) => small(one.words))) + '.' : '';
  }

  return {
    /** Another player, or another look at the world. */
    look(got, who) {
      seen = got;
      player = who;
      const first = got.trip && !(trip && trip.number === got.trip.number);
      if (!got.trip) trip = null;
      else if (first) { trip = got.trip; did = deeds(key()) || nothingYet(); }
      search();
      return first && trip.over ? end() : '';
    },
    begin(got) { trip = got; did = nothingYet(); keep(); },
    /** Gives the lines to tell, and what Pip says when the trip is over. */
    step(now) {
      if (!seen || !trip) return { news: [], glad: '' };
      count(trip, now);
      trip = now;
      const news = glance();
      keep();
      return { news, glad: now.over ? end() : '' };
    },
    /** What the sheet "Today" shows. */
    today() {
      const done = tasksDone();
      return {
        tasks: openTasks().map((t) => ({ words: t.words, done: done.includes(t.day), left: t.left })),
        hind: hind && { x: hind.x, y: hind.y, land: hind.land, temple: seen.temples[hind.gate] },
        riddle: riddle?.words || '',
      };
    },
  };
}
