// The stamps of Pip's passport, earned while visiting malign.io: landing on Earth, playing a small game, opening the
// books, doing something together, making music. A stamp is earned once and never lost; staying away costs nothing.
// Everything stays in the passport on this device (passport-store.js): nothing here is sent, counted or timed.
// A visitor without a passport earns nothing and is told nothing.
import { STAMPS, nameWords } from './passport-core.js';
import { keptPassport, stampKept } from './passport-store.js';
import { make } from './tour-kit.js';

/** The picture and the name of each stamp, in the passport's order. */
export const STAMP_ART = Object.freeze({ builder: ['🚀', 'Builder'], animal: ['✨', 'My animal'], pilot: ['🪪', 'Pilot'], landed: ['🌍', 'Landed'], player: ['🎮', 'Player'], reader: ['📚', 'Reader'], together: ['💛', 'Together'], music: ['🎵', 'Music'] });
/** Which stamp a screen of the landing tour gives when it has been played with. */
export const TOUR_STAMP = Object.freeze(/** @type {Record<string, import('./passport-core.js').Stamp>} */ ({ life: 'player', games: 'player', quiz: 'player', books: 'reader', family: 'together', shop: 'together', heroes: 'together', journey: 'together', beat: 'music', music: 'music' }));

/** The row of stamps, the earned ones in colour. @param {readonly string[]} got */
export function stampRow(got) {
  const row = make('ul', 'pass-stamps');
  for (const stamp of STAMPS) {
    const [icon, word] = STAMP_ART[stamp], one = make('li', got.includes(stamp) ? 'got' : ''), mark = make('span', '', icon);
    mark.setAttribute('aria-hidden', 'true');
    one.append(mark, make('span', '', word));
    row.append(one);
  }
  return row;
}

/** The passport as a small card: the made-up name and the stamps. Nothing when this device has no passport. */
export function passportCard() {
  const kept = keptPassport();
  if (!kept) return null;
  const book = make('div', 'pass-book'), who = make('p', 'pass-who'), called = make('b', '', nameWords(kept.passport.name));
  called.translate = false;
  who.append(make('span', '', 'Your passport'), called);
  book.append(who, stampRow(kept.passport.stamps));
  return book;
}

/** Earn a stamp. Says so once, in a small note that leaves by itself, inside the open dialog if there is one.
 * @param {import('./passport-core.js').Stamp} stamp @returns {boolean} whether it is new */
export function earn(stamp) {
  if (!stampKept(stamp)) return false;
  const note = make('p', 'pass-earned'), [icon, word] = STAMP_ART[stamp], mark = make('span', '', icon);
  note.setAttribute('role', 'status');
  mark.setAttribute('aria-hidden', 'true');
  note.append(mark, make('span', '', 'New stamp in your passport:'), ' ', make('b', '', word));
  (document.querySelector('dialog[open]:last-of-type') || document.body).append(note);
  setTimeout(() => note.remove(), 4200);
  return true;
}
