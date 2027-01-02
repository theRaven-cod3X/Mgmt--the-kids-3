// The pilots on malign.me's front page (people.html): Pip's passport beside the profile of whoever flies on this device. It
// shows what the bar of Pip's sites shows too, the animal and the made-up name, and only reads them: nothing is kept or sent.
// Profiles of other people are never here. A grown-up's card belongs on the visitors' board (BOARD_OPEN, passport-core.js).
import { BOARD_OPEN, isYoung } from './passport-core.js';
import { keptAge, keptPassport } from './passport-store.js';
import { pilotPassport, pipPassport } from './passport-desk.js';
import { make } from './tour-kit.js';

const pair = /** @type {HTMLElement} */ (document.getElementById('profiles')), note = /** @type {HTMLElement} */ (document.getElementById('profile-note')), board = /** @type {HTMLElement} */ (document.querySelector('.h-board'));
function show() {
  const kept = keptPassport(), empty = make('div', 'pass-booklet h-empty'), face = make('span', 'pass-face', '🛸');
  face.setAttribute('aria-hidden', 'true');
  empty.append(face, make('b', '', 'Your profile could be here.'));
  pair.replaceChildren(pipPassport(), kept ? pilotPassport(kept.passport) : empty);
  pair.hidden = false;
  note.hidden = !kept;
  // Parts for grown-ups stay hidden until somebody says an age (shell.js). A grown-up's passport has said it.
  const age = keptAge();
  board.toggleAttribute('data-grown', !(kept && age && !isYoung(age) && !isYoung(kept.passport.age)));
  /** @type {HTMLElement} */ (document.getElementById('profile-way')).textContent = kept ? 'Open my passport' : 'Make a passport';
}
show();
// Another tab may have locked, forgotten or made a passport.
addEventListener('storage', show);
addEventListener('pageshow', (event) => { if (event.persisted) show(); });
if (BOARD_OPEN) /** @type {HTMLElement} */ (document.getElementById('board-note')).textContent = 'Choose what your card shows. On our page for grown-ups you sign in, pick a username or stay anonymous, and publish. You can delete your card there at any time.';
