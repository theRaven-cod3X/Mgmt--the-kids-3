// Starts the game, and gives it what a canvas does not have: Keplr, a voice for screen readers, and the way to the page version.
// The keys stay in Keplr. dukat-wallet writes every transaction (docs/WORLD-DOORS.md).
import { account, ask, sign } from '/sign.js';

const $ = (id) => document.getElementById(id);
const why = (e) => (/reject|denied/i.test(e?.message) ? 'You said no in Keplr. Nothing was sent.' : e?.message || String(e) || 'Something went wrong.');
let me = null;
// Pip's tasks and the deer with golden antlers come from two more files of dukat-wallet. An older one has none, and the game goes on without.
const day = await import('./day.js').then((d) => d.follow(ask), () => null);
// The names and stories of the big world, as on the page version.
const dress = await import('/names.js').then((n) => n.dress, () => null);

/** Tells the day what happened, and puts what it says about it into the answer. A fault there never stops a trip. */
function follow(path, got) {
  if (dress && path.startsWith('realm?')) Object.assign(got, dress(got));
  if (!day) return got;
  try {
    if (path.startsWith('realm?')) Object.assign(got, { glad: day.look(got, new URLSearchParams(path.slice(6)).get('address') || ''), hind: day.today().hind });
    if (path === 'realm/begin') day.begin(got);
    if (path === 'realm/do') Object.assign(got, day.step(got));
  } catch (e) { console.warn('The day is not kept: ' + why(e)); }
  return got;
}

// Godot calls these. An answer goes to "done" as one JSON text.
window.doors = {
  calm: () => matchMedia('(prefers-reduced-motion: reduce)').matches,
  say: (words) => { $('words').textContent = words; },
  rooms: (planet) => { location.href = '/realm.html' + (planet ? '#planet=' + planet : ''); },
  harbour: (planet) => { location.href = '/sail.html#to=' + planet; },
  sound: (on) => { try { localStorage.setItem('dukat-sound', on ? 'on' : 'off'); } catch { /* this browser keeps nothing */ } },
  silent: () => { try { return localStorage.getItem('dukat-sound') === 'off'; } catch { return false; } },
  sky: () => { location.href = '/sky.html'; },
  today: () => JSON.stringify(day ? day.today() : {}),
  planet: () => Number(new URLSearchParams(location.hash.slice(1)).get('planet')) || 0,
  // A page that loads again, or that somebody keeps, shows the same planet.
  visit: (planet) => { history.replaceState(null, '', planet ? '#planet=' + planet : location.pathname); },
  // Godot's own requests take several frames each, and a trip asks seven times a second.
  async ask(path, body, done) {
    try {
      const got = await ask(path, body ? JSON.parse(body) : undefined);
      done(JSON.stringify(follow(path, got)));
    } catch (e) { done(JSON.stringify({ error: why(e) })); }
  },
  async join(done) {
    try {
      me = await account();
      done(JSON.stringify(me ? { address: me.address, name: me.name, chainId: me.chainId } : { none: true }));
    } catch (e) { done(JSON.stringify({ error: why(e) })); }
  },
  async sign(intent, done, sent) {
    try {
      const { result, fee } = await sign(me, JSON.parse(intent), () => sent());
      done(JSON.stringify({ result, fee }));
    } catch (e) { done(JSON.stringify({ error: why(e), other: e?.name === 'OtherAccount' })); }
  },
};
// Somebody typed or opened another planet's address. visit() above does not come here.
addEventListener('hashchange', () => location.reload());
// Another account in Keplr is another player.
addEventListener('keplr_keystorechange', () => location.reload());

const stop = (words) => { $('news').textContent = words; $('part').hidden = true; };
const missing = Engine.getMissingFeatures({ threads: false });
if (missing.length) stop('This browser cannot show it: ' + missing.join(', ') + '. The page version works without that.');
else {
  try {
    await new Engine(JSON.parse($('config').textContent)).startGame({
      onProgress: (now, all) => { if (all > 0) { $('part').max = all; $('part').value = now; } },
    });
    $('loading').hidden = true;
  } catch (e) { stop('It did not start: ' + why(e)); }
}
