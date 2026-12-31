// Pip's goodbye, the end of a visit to malign.io. It opens only when the pilot taps "Say goodbye": nothing pops up when
// somebody leaves, and nothing asks them to come back. It is evening in Bonnie's street, one window is lit for each
// screen played with on this visit, and the pilot's print grows while a thumb rests on the glass. The glass is a button:
// it knows that it is pressed and nothing else. Keeping on, saving the picture and leaving are three buttons of one size,
// there from the start. Nothing here is counted, kept or sent; the picture is made on the device, for the pilot to save.
import { S, glow, hills, house, pip, puppyHead, sheet, sky } from './film-art.js';
import { SCALE, cheer, heart, make, tone } from './tour-kit.js';
import { INK, openChoices, patternOf, pilotPattern } from './passport-pattern.js';
import { forget, keptKnock, keptPassport, keptTrip } from './passport-store.js';
import { HOME, tripStart } from './navigation.js';
import { BEATS, has, playKnock } from './knock.js';

const WIDE = 960, HIGH = 420, LAYERS = 10, PACE = 240;
const NIGHT = ['#0a1130', '#101a45', '#18265c', '#223472', '#314785', '#4a6199', '#6f86b5'];
const LIT = '#ffd982', DARK = '#1a1238';

/** The street: Bonnie's house in the middle, with Pip and Bonnie at the window, and one small house for each screen of the tour.
 * @param {readonly boolean[]} played @returns {string} the inside of a picture of 960 by 420 */
export function street(played) {
  const back = sheet(S), homes = sheet(S), front = sheet(S), left = Math.floor(played.length / 2);
  hills(back, [0, WIDE], (x) => 236 + 22 * Math.sin(x * .0066 + 2) + 10 * Math.sin(x * .017 + 4), '#2b3b73', '#6f86b5');
  /** @type {string[]} */
  const lights = [];
  played.forEach((lit, i) => {
    const first = i < left, many = first ? left : played.length - left, room = 318 / many, place = first ? i : i - left;
    const wide = Math.floor((room - 9) / S) * S, x = Math.round((first ? 6 + place * room : 642 + place * room) / S) * S, top = 246 + [0, 30, 12, 42, 18, 6][i % 6];
    house(homes, x, top, wide, i);
    // One large window for the screen, over the little ones.
    homes.rect(x, top + 6, wide - S, 300, ['#4a3270', '#3b2a5c', '#573a72'][i % 3]).rect(x + 6, top + 18, wide - 18, 42, '#120c2a').rect(x + 12, top + 24, wide - 30, 30, lit ? LIT : DARK).rect(x + 12, top + 78, 18, 60, '#120c2a');
    if (lit) lights.push(`<g transform="translate(${x + wide / 2 - 3} ${top + 39})">${glow(42, '#ffd166')}</g>`);
  });
  // Bonnie's house.
  front.rect(336, 126, 288, 300, '#7a3f58').rect(612, 126, 12, 300, '#4a2342');
  for (let i = 0; i < 9; i++) front.rect(324 + i * 12, 120 - i * S, 312 - i * 24, S, i % 2 ? '#d5dfff' : '#ffffff');
  front.rect(360, 156, 240, 162, '#ffd9a0').rect(372, 168, 216, 138, '#ffc16b').rect(360, 318, 240, 12, '#fff');
  hills(front, [0, WIDE], (x) => 384 + 9 * Math.sin(x * .011 + 1), '#e2eafc', '#ffffff', '#c5d2f2');
  return `${sky(NIGHT, 300)}<use href="#fa-moon" x="150" y="84"/>${back.svg()}${homes.svg()}${lights.join('')}${front.svg()}
    <svg x="372" y="168" width="216" height="138" viewBox="0 0 216 138"><g transform="translate(56 86) scale(1.1)"><g class="bye-wave">${sheet(4).shape([31, 0, 31, 12, 44, 6, 60, -20, 52, -24, 40, -6], '#f6f3ff').svg(true)}</g>${pip(4)}</g><g transform="translate(168 108) scale(.8)">${puppyHead}</g></svg>`;
}

/** The picture to save: the street above and the print below. No name, no sign, no drawn badge and no words.
 * @param {readonly boolean[]} played @param {import('./passport-pattern.js').Choices} choices the open ones @returns {string} */
export function goodbyePicture(played, choices) {
  const { cover, rings, dots } = patternOf(choices), ink = INK[/** @type {keyof typeof INK} */ (cover)];
  const colour = { stamp: ink, gift: '#1F8A5B', star: '#E39B1C', animal: ink };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="0 0 960 960"><path fill="#e2eafc" d="M0 0H960V960H0z"/>
    <svg width="960" height="420" viewBox="0 0 960 420">${street(played)}</svg><path fill="#e2eafc" d="M0 414H960V430H0z"/>
    <g transform="translate(480 690) scale(2)"><path fill="#FFF6E6" stroke="${ink}" stroke-width="3" d="M-120-120H120V120H-120z"/>
    <g fill="none" stroke="${ink}" stroke-linecap="round" stroke-linejoin="round">${rings.flat().map(({ d, bold }) => `<path stroke-width="${bold ? 5 : 1.4}" d="${d}"/>`).join('')}</g>
    ${dots.map(({ kind, x, y }) => kind === 'gift' ? `<path fill="${colour.gift}" d="M${x - 4} ${y - 4}h8v8h-8z"/>` : `<circle cx="${x}" cy="${y}" r="${kind === 'stamp' ? 4.5 : 3}" fill="${colour[kind]}"/>`).join('')}</g></svg>`;
}

/** @param {string} drawing @returns {Promise<Blob>} */
async function png(drawing) {
  const image = new Image(), canvas = document.createElement('canvas');
  image.src = 'data:image/svg+xml,' + encodeURIComponent(drawing);
  await image.decode();
  canvas.width = canvas.height = 1080;
  /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d')).drawImage(image, 0, 0, 1080, 1080);
  return new Promise((done, fail) => canvas.toBlob((blob) => blob ? done(blob) : fail(new Error('no picture')), 'image/png'));
}

/** @param {HTMLElement} root @param {{ played: boolean[], stamps: import('./passport-core.js').Stamp[], gifts: number[], still: boolean, signal: AbortSignal }} visit
 * stamps and gifts: of this visit, for a pilot without a passport */
export function openGoodbye(root, { played, stamps, gifts, still, signal }) {
  const own = keptPassport()?.passport, hour = new Date().getHours();
  const choices = openChoices(own || { stamps, gifts });
  const dialog = /** @type {HTMLDialogElement} */ (make('dialog', 'tour-sheet tour-bye')), head = make('header'), title = make('h2', '', 'Goodbye!'), close = make('button', 'tour-btn tour-close', 'Close');
  const body = make('div', 'bye-in'), scene = make('div', 'bye-street'), said = make('p', 'bye-said', hour >= 18 || hour < 5 ? 'Good night! Thank you for playing with me.' : 'Goodbye! Thank you for playing with me.');
  title.id = 'tour-bye-title';
  title.tabIndex = -1;
  dialog.dataset.place = 'village';
  dialog.setAttribute('aria-labelledby', title.id);
  close.addEventListener('click', () => dialog.close());
  head.append(title, close);
  scene.innerHTML = `<svg class="film-art" aria-hidden="true" focusable="false" viewBox="0 0 ${WIDE} ${HIGH}">${street(played)}</svg>`;

  // ---------- the glass ----------
  const glass = make('button', 'bye-glass'), hint = make('b', '', 'Hold your thumb here'), note = make('p', 'tour-note', 'This is only a button. Pip reads nothing from your finger.'), print = pilotPattern(choices);
  const layers = [...print.children];
  print.style.setProperty('--pp-cover', INK[/** @type {keyof typeof INK} */ (print.dataset.cover)] || INK.blue);
  note.setAttribute('role', 'status');
  glass.append(/** @type {HTMLElement} */ (/** @type {unknown} */ (print)), hint);
  let grown = 0, timer = 0, held = false;
  // The knock that the pilot taught Pip at his door: once the print is ready, Pip knocks it on the window.
  const knock = keptKnock(), lamps = make('div', 'bye-knock');
  let wait = 0, hush = () => {};
  lamps.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < BEATS; i++) lamps.append(make('i', has(knock, i) ? 'on' : ''));
  const quiet = () => { clearTimeout(wait); hush(); };
  function paint() { layers.forEach((layer) => layer.classList.toggle('on', Number(/** @type {SVGElement} */ (layer).style.getPropertyValue('--turn')) < grown)); }
  function rest() { clearInterval(timer); timer = 0; }
  function whole() {
    rest();
    if (glass.classList.contains('done')) return;
    grown = LAYERS;
    paint();
    glass.classList.add('done');
    const stamp = make('span', 'bye-stamp');
    stamp.setAttribute('aria-hidden', 'true');
    stamp.innerHTML = heart;
    glass.append(stamp);
    hint.hidden = true;
    glass.setAttribute('aria-disabled', 'true');
    glass.setAttribute('aria-label', 'Your print is ready. It grew from what you played.');
    note.textContent = 'Your print is ready. It grew from what you played.';
    cheer();
    if (knock) wait = window.setTimeout(() => { hush = playKnock(knock, (beat) => [...lamps.children].forEach((lamp, i) => lamp.classList.toggle('now', i === beat))); }, 900);
  }
  function grow() {
    if (grown >= LAYERS) return;
    grown++;
    paint();
    tone(SCALE[Math.min(grown, SCALE.length) - 1], .16);
    if (grown === LAYERS) whole();
  }
  // Every press adds at least one ring, so short taps get there too. Letting go loses nothing.
  function press() {
    held = true;
    if (still) { whole(); return; }
    rest();
    grow();
    if (grown < LAYERS) timer = window.setInterval(grow, PACE);
  }
  glass.addEventListener('pointerdown', (event) => { if (event.button === 0) press(); });
  for (const end of ['pointerup', 'pointercancel', 'pointerleave', 'blur']) glass.addEventListener(end, rest);
  glass.addEventListener('contextmenu', (event) => event.preventDefault());
  glass.addEventListener('keydown', (event) => { if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) press(); });
  glass.addEventListener('keyup', rest);
  // A screen reader or a switch only clicks.
  glass.addEventListener('click', () => { if (!held) whole(); held = false; });
  paint();

  // ---------- three ways on ----------
  const acts = make('div', 'tour-acts bye-acts'), stay = make('button', 'tour-btn', 'Keep playing'), save = make('button', 'tour-btn', 'Save my picture'), leave = make('button', 'tour-btn', 'Leave and forget me');
  stay.addEventListener('click', () => dialog.close());
  save.addEventListener('click', async () => {
    try {
      const link = make('a'), address = URL.createObjectURL(await png(goodbyePicture(played, choices)));
      Object.assign(link, { href: address, download: 'pip-goodbye.png' }).click();
      setTimeout(() => URL.revokeObjectURL(address), 60_000);
    } catch { note.textContent = 'Pip couldn’t make the picture. You can try again.'; }
  });
  leave.addEventListener('click', sure);
  acts.append(stay, save, leave);
  const all = [scene, said, ...(played.some(Boolean) ? [make('p', 'bye-lit', 'A window is lit for everything you played on this visit.')] : []), glass, note, ...(knock ? [lamps] : []), acts];

  /** @param {string} heading @param {string} words @param {...HTMLElement} buttons */
  function say(heading, words, ...buttons) {
    rest();
    quiet();
    const row = make('div', 'tour-acts bye-acts');
    row.append(...buttons);
    title.textContent = heading;
    body.classList.add('asks');
    body.replaceChildren(scene, ...(words ? [make('p', 'bye-said', words)] : []), row);
    dialog.scrollTop = 0;
    title.focus({ preventScroll: true });
  }
  function sure() {
    const keep = make('button', 'tour-btn', own ? 'Keep my passport' : 'Keep playing'), go = make('button', 'tour-btn', 'Yes, forget me');
    keep.addEventListener('click', () => { title.textContent = 'Goodbye!'; body.classList.remove('asks'); body.replaceChildren(...all); leave.focus(); });
    go.addEventListener('click', () => {
      forget();
      document.dispatchEvent(new CustomEvent('pip-passport', { detail: 'forgotten' }));
      // malign.me keeps the same passport or age group once the two sites have met: it is told at once, and ends on its passport page.
      if (keptTrip()?.theirs && navigator.onLine !== false && location.origin === 'https://malign.io') { location.replace(tripStart(HOME + 'passport.html')); return; }
      const back = make('button', 'tour-btn', 'Back to Mars'), again = () => location.replace(location.pathname + location.search);
      back.addEventListener('click', again);
      dialog.addEventListener('close', again); // the page behind still shows who was here
      close.hidden = true;
      say('Goodbye!', 'You are forgotten on this device.', back);
    });
    if (own) say('Forget your passport?', 'Your name, your animal and your stamps are removed from this device. This cannot be undone.', keep, go);
    else say('Leave and forget me', 'This device forgets your age group. This cannot be undone.', keep, go);
  }

  body.append(...all);
  dialog.append(head, body);
  dialog.addEventListener('cancel', (event) => event.stopPropagation()); // Escape closes the goodbye, not the landing
  dialog.addEventListener('close', () => { rest(); quiet(); dialog.remove(); }, { once: true });
  signal.addEventListener('abort', () => { if (dialog.open) dialog.close(); }, { once: true });
  root.append(dialog);
  dialog.showModal();
  title.focus({ preventScroll: true });
}
