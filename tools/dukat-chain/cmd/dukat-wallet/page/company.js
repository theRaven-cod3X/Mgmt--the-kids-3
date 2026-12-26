// Who comes along and what happens in the towns of the wide world: the player's figure and dog, the strays, the roles, and
// Pip as the Dog and the Cat. realm.js asks it what to draw, and tells it about every step.
import { $, el } from './keplr.js';
import { figure, person } from './city-draw.js';
import { faceOf, mayor } from './mayor.js';
import { askSoul, disguise, soul } from './soul.js';
import { dog as coat, look, wardrobe } from './looks.js';
import { ROLES } from './roles.js';
import { CAT, DOG } from './lines.js';
import { said, speaker, story } from './speaker.js';
import { luck } from './blocks.js';
import { TASKS, decide, gotFish, quarrelIn, readLife, steals, titled, visited } from './outside.js';
import { houseAt, pets, townAt } from './towns.js';
import { dayNumber } from './today.js';

const LIFE = 'dukat-world-life', STORY = 'dukat-world-story', VOICES = 'dukat-world-voices';
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } }, write = (k, v) => { try { localStorage.setItem(k, v); } catch { /* then until the page is closed */ } };
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** `world` has { seen(), trip(), planet(), towns(), facts(), say(words), leave(), changed(), focus() }. */
export function company(world) {
  let life = readLife(read(LIFE)), silent = read(VOICES) === 'off';
  const keep = () => write(LIFE, JSON.stringify(life));
  const { speak, hush } = speaker(() => silent, world.focus);
  addEventListener('storage', (e) => { if (e.key === LIFE) { life = readLife(e.newValue); roles(); world.changed(); } });

  // ---------- the figure and the dog ----------
  const me = { way: [0, 1], x: 0, y: 0 }, follower = () => ({ x: null, y: null, way: [0, 1], trail: [], idle: 0 }), dog = follower(), soulmate = follower();
  /** Lets the dog follow for a moment, and the spirit animal behind the dog. Each goes where the one before went, one and a half squares behind. */
  function heel(dog, me, seconds, moves) {
    const last = dog.trail.at(-1);
    if (dog.x === null || far(dog, me) > 9) { Object.assign(dog, { x: me.x - me.way[0], y: me.y - me.way[1] + (me.way[0] || me.way[1] ? 0 : 1), trail: [[me.x, me.y]], idle: 0 }); return; }
    if (!last || Math.hypot(me.x - last[0], me.y - last[1]) > 0.3) dog.trail.push([me.x, me.y]);
    let left = moves ? seconds * (far(dog, me) > 2.6 ? 11 : 7) : 99, went = false;
    while (left > 0 && dog.trail.length && far(dog, me) > 1.3) {
      const [x, y] = dog.trail[0], a = x - dog.x, b = y - dog.y, way = Math.hypot(a, b); if (way > 0.01) dog.way = [a / way, b / way];
      if (way <= left) { dog.x = x; dog.y = y; left -= way; if (dog.trail.length > 1) dog.trail.shift(); else break; } else { dog.x += a / way * left; dog.y += b / way * left; left = 0; }
      went = true;
    }
    dog.idle = went ? 0 : dog.idle + seconds;
  }
  // ---------- the cat with the fish ----------
  let cat = null; // { t, x, y, way, path, dodged }
  const street = (t, n) => { const arm = t.arms[Math.floor(luck(n, t.n, 81) * t.arms.length)], k = 2 + Math.floor(luck(t.n, n, 82) * Math.max(1, arm.long - 2)); return [t.x + arm.a * Math.min(k, arm.long), t.y + arm.b * Math.min(k, arm.long)]; };
  function thief(t, seconds, moves) {
    if (!t?.arms.length || !steals(life, world.planet(), t, dayNumber())) { cat = null; return; }
    if (cat?.t !== t) { const [x, y] = street(t, dayNumber()); cat = { t, x: x + 0.5, y: y + 0.5, way: [0, 1], path: [], dodged: 0 }; }
    let left = seconds * 6.4;
    while (cat.path.length && left > 0) {
      const [x, y] = cat.path[0], a = x + 0.5 - cat.x, b = y + 0.5 - cat.y, way = Math.hypot(a, b);
      if (way > 0.01) cat.way = [a / way, b / way];
      if (!moves || way <= left) { cat.x = x + 0.5; cat.y = y + 0.5; cat.path.shift(); left -= way; } else { cat.x += a / way * left; cat.y += b / way * left; left = 0; }
    }
    if (cat.path.length || far(cat, me) > 2.3 || !world.trip()) return;
    if (cat.dodged < 2) { // twice she is quicker
      let to = null; for (let n = 1; n < 9 && (!to || Math.hypot(to[0] - me.x, to[1] - me.y) < 5); n++) to = street(t, dayNumber() * 9 + cat.dodged * 31 + n);
      const [x, y] = [Math.floor(cat.x), Math.floor(cat.y)]; cat.dodged++;
      cat.path = (x === to[0] && x === t.x) || (y === to[1] && y === t.y) ? [to] : [[t.x, t.y], to];
      world.say(cat.dodged === 1 ? 'A cat runs off with a fish that is not hers. Walk after her.' : 'She is quicker once more. Now she gets tired.');
      return;
    }
    gotFish(life, world.planet(), t, dayNumber()); keep(); cat = null; world.say('You have the fish back, and the cat has all her whiskers.'); speak(CAT, 'fish', 'The fish is back at the market.'); roles();
  }
  // ---------- what can be done here ----------
  /** What stands near the player and wants to be pressed: { words, does }, or null. */
  function near() {
    const trip = world.trip(); if (!trip || trip.over) return null;
    const other = world.near?.(); if (other) return other;
    const at = { x: trip.x + 0.5, y: trip.y + 0.5 }, t = townAt(world.towns(), trip.x, trip.y); if (!t) return null;
    const gate = t.items.find((i) => i.kind === 'gate');
    if (gate && far(at, { x: gate.x + 1.5, y: gate.y + 1.5 }) < 4.2) return { words: 'Enter Kocúrkovo', does: world.leave };
    if (court(t) && far(at, { x: t.x + 0.5, y: t.y - 1.5 }) < 3.2) return { words: 'Hear the quarrel', does: () => hear(t) };
    const a = pets(t, now).find((p) => far(p, at) < 1.9);
    if (a) return { words: a.kind === 'dog' ? 'Greet the dog' : 'Greet the cat', does: () => { speak(a.kind === 'dog' ? DOG : CAT, 'press', a.kind === 'dog' ? 'A stray dog. It belongs to nobody.' : 'A stray cat. She belongs to nobody.'); } };
    return null;
  }
  const court = (t) => quarrelIn(life, world.planet(), t, dayNumber());
  let hears = null; // the town whose quarrel is on the table
  function hear(t) {
    const q = court(t); if (!q) return;
    hears = t; $('case-end').textContent = ''; $('case').hidden = false; $('case-word').textContent = q.about;
    for (const [i, id] of ['case-a', 'case-b'].entries()) $(id).replaceChildren(el('b', { textContent: `${[q.a, q.b][i].name}: ` }), `“${q.says[i]}”`);
    $('case-say').replaceChildren(...q.say.map((s) => el('button', { type: 'button', textContent: s.text, onclick: () => {
      const end = decide(life, world.planet(), hears, dayNumber(), s.at); if (!end) return;
      keep(); $('case').hidden = true; $('case-end').textContent = end; roles(); world.changed(); $('case-title').focus({ preventScroll: true });
    } })));
    $('case-box').showModal();
  }
  // ---------- roles, looks and the story ----------
  function roles() {
    const facts = { life, ...world.facts() }, now = life.role;
    $('role-word').textContent = now ? `You are the ${(titled(now, facts) || ROLES[now].name).replace(/^./, (c) => c.toLowerCase())}, and you carry ${ROLES[now].holds}.` : 'You have not chosen a role yet.';
    const key = JSON.stringify([facts, look]), at = document.activeElement?.dataset?.role; if ($('roles').dataset.key === key) return;
    $('roles').dataset.key = key;
    $('roles').replaceChildren(...Object.entries(ROLES).map(([k, r]) => {
      const c = el('canvas', { width: 160, height: 200 }), title = titled(k, facts), b = el('button', { type: 'button', className: k === now ? 'go' : '', textContent: k === now ? 'This is you' : `Become ${r.name.toLowerCase()}`, onclick: () => { life.role = k; keep(); roles(); world.changed(); } });
      b.dataset.role = k; b.setAttribute('aria-pressed', String(k === now)); c.setAttribute('aria-hidden', 'true'); figure(c, mayor(look, k), 1);
      return el('li', { className: 'block' }, c, el('div', {}, el('h3', { textContent: r.name }), el('p', { textContent: k === 'judge' ? 'You hear both sides. In every town there are often three.' : r.about }), title ? el('p', { className: 'said', textContent: `Title: ${title}` }) : null,
        el('ul', {}, ...TASKS[k].map(([text, need, done]) => { const n = Math.min(need, done(facts)); return el('li', { className: n >= need ? 'won' : '' }, el('span', { textContent: text }), el('b', { textContent: `${n}/${need}` })); })), b));
    }));
    if (at) $('roles').querySelector(`[data-role="${at}"]`)?.focus({ preventScroll: true });
  }
  const dress = () => { person($('own-face'), faceOf(look)); $('roles').dataset.key = ''; roles(); world.changed(); };
  wardrobe(dress); person($('own-face'), faceOf(look));
  $('story').replaceChildren(...story());
  for (const b of document.querySelectorAll('[data-open]')) b.addEventListener('click', () => { b.closest('dialog')?.close(); roles(); const box = $(b.dataset.open); box.showModal(); box.scrollTop = 0; if (box.firstElementChild) box.firstElementChild.scrollTop = 0; });
  $('set-voices').checked = !silent; $('set-voices').onchange = () => { silent = !$('set-voices').checked; write(VOICES, silent ? 'off' : 'on'); if (silent) hush(); };
  $('town-act').onclick = () => near()?.does();

  let gone = 0;
  /** A greeting in a town goes away by itself. */
  const greets = (voice, does) => { speak(voice, 'temple', does); clearTimeout(gone); gone = setTimeout(() => { if (does === $('talk-does').textContent && !$('talk').contains(document.activeElement)) hush(); }, 9000); };
  let now = 0, here = null, shown = false; // the time, the town the player is in, and whether Pip has greeted in it
  return {
    hush, dress, roles, near,
    /** Everything of this file that belongs into the picture. */
    draw(at, way, seconds, time, moves, walks) {
      now = time; if (at) { me.x = at.x + 0.5; me.y = at.y + 0.5; if (way) me.way = way; me.walks = walks; me.high = 0; heel(dog, me, seconds, moves); heel(soulmate, dog, seconds, moves); } else dog.x = soulmate.x = null;
      const afloat = at && world.trip()?.afloat, on = (a, dx, dy) => (afloat ? { x: me.x + dx, y: me.y + dy, high: 4, way: me.way } : { x: a.x, y: a.y, way: a.way }); if (afloat) me.high = 4; // on the raft nobody runs about
      const towns = world.towns(), t = at && townAt(towns, at.x, at.y); thief(t || null, seconds, moves);
      const strays = towns.flatMap((one) => pets(one, time)), marks = [];
      if (cat) { strays.push({ kind: 'cat', coat: 0, ...cat, fish: true, moves: cat.path.length > 0, runs: true, doing: 'sit' }); marks.push({ x: cat.x, y: cat.y, text: '!', high: 17 }); }
      for (const one of towns) { const gate = one.items.find((i) => i.kind === 'gate'); if (gate) marks.push({ x: gate.x + 1.5, y: gate.y + 1.5, text: 'K', high: 74, back: '#C8352F', ink: '#FFFFFF' }); if (court(one)) marks.push({ x: one.x + 0.5, y: one.y - 1.5, text: '?', high: 24 }); }
      const both = towns.flatMap((one) => { const q = court(one); return q ? [[-0.6, q.a], [1.6, q.b]].map(([dx, f], i) => ({ x: one.x + dx, y: one.y - 1.5, way: [i ? -1 : 1, 0], n: i, coat: f.look[1] })) : []; });
      if (at) strays.push({ kind: 'dog', own: true, coat, ...on(dog, -0.8, 0.8), moves: !afloat && dog.idle < 0.12 && moves, runs: true, doing: dog.idle > 14 ? 'sleep' : 'sit' });
      const animal = at && disguise(), souls = animal ? [{ animal, ...on(soulmate, -0.8, -0.8), moves: !afloat && soulmate.idle < 0.12 && moves }] : [];
      return { souls, rafts: afloat ? [{ x: me.x, y: me.y }] : [], me: at && { ...me, look, role: life.role }, strays, marks, folk: both };
    },
    /** After each step: a new town is greeted, and the button for what is near appears. */
    step() {
      const trip = world.trip(), t = trip && !trip.over ? townAt(world.towns(), trip.x, trip.y) : null;
      if (t && t !== here && !houseAt(world.towns(), trip.x, trip.y)) {
        const again = here && here.x === t.x && here.y === t.y; here = t;
        if (visited(life, world.planet(), t)) { keep(); roles(); }
        if (!again) { shown = !shown; greets(shown ? DOG : CAT, `You are in the town of ${world.seen().temples[t.n]}.`); }
      } else if (!t && here) { here = null; hush(); }
      const n = near(), b = $('town-act'); b.hidden = !n; if (n && b.firstChild.textContent !== n.words) b.firstChild.textContent = n.words;
    },
    /** What the two say when a trip is over. */
    home: (fell) => { here = null; hush(); $('end-pip').hidden = silent || fell; $('end-pip').replaceChildren(...said(luck(dayNumber(), life.towns.length, 5) < 0.5 ? DOG : CAT, 'home')); },
    /** The story is told once. */
    begins() { if (read(STORY)) { if (!soul) askSoul(); return; } if (!soul) $('story-box').addEventListener('close', () => askSoul(), { once: true }); write(STORY, 'told'); $('story-box').showModal(); for (const e of [$('story-box'), ...$('story-box').querySelectorAll('*')]) e.scrollTop = 0; }, // from the beginning, although the button below has the focus
    reset() { dog.x = soulmate.x = null; dog.trail = []; soulmate.trail = []; here = null; cat = null; },
  };
}

