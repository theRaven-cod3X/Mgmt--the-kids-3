// The tokenomics page: the coin of a thousand squares, its two stages, and the calendar of the team's share.
// The words and numbers are in tokenomics.html, so the page reads without this file; test/tokenomics.test.js compares
// them with the plan in economy.js. Nothing is stored or sent.
import { PLAN, planPools, teamOpened } from './economy.js';

/** One letter for one square: o gold, b blue, r red, g green. The red and the green are the team's 200, the rest is the project's 800. */
export const COIN_ART = [
  '                                     ',
  '             ooooooooooo             ',
  '          ooooooooooooooooo          ',
  '         ooooooooooooooooooo         ',
  '       ooooooooooooooooooooooo       ',
  '      ooooooooooooooooooooooooo      ',
  '     oooooooooobbbbbbboooooooooo     ',
  '    oooooooobbbbbbbbbbbbooooooooo    ',
  '    ooooooobbbbbbbbbbbbbbbooooooo    ',
  '   ooooooobbbbbbbbrbbbbbbbbooooooo   ',
  '  ooooooobbbbrbbrrbrrbbrbbbboooooo   ',
  '  oooooobbbrrrbbrbbbrbbrrrbbboooooo  ',
  '  oooooobbbrbrbrrrbrrrbrbrbbboooooo  ',
  ' oooooobbbgbrbbrrrrrrrbbrbgbbboooooo ',
  ' oooooobbggbgbbbrrrrrbbbgbggbboooooo ',
  ' ooooobbbgbbggbbbgggbbbggbbgbbbooooo ',
  ' ooooobbbggbbgbggbgbggbgbbggbbbooooo ',
  ' ooooobbbbggbgggbbgbbgggbggbbbbooooo ',
  ' ooooobbgbbgggbbbgggbbbgggbbgbbooooo ',
  ' ooooobbggbbgbbgggggggbbgbbggbbooooo ',
  ' ooooobbbggbbbbrrgggrrbbbbggbbbooooo ',
  ' ooooobbgbggbbrrrrbrrrrbbggbgbbooooo ',
  ' oooooobggggbrrrrrrrrrrrbggggboooooo ',
  ' oooooobgggbbrrrrrrrrrrrbbgggboooooo ',
  '  oooooobbgbbbrrrrrrrrrbbbgbboooooo  ',
  '  oooooobbggbbbrrrrrrrbbbggbboooooo  ',
  '   oooooobbgggbbrrrrrbbgggbboooooo   ',
  '   ooooooobbbbbbbrrrbbbbbbbooooooo   ',
  '    ooooooobbbbbbbrbbbbbbbooooooo    ',
  '    ooooooooobbbbbbbbbbbooooooooo    ',
  '     oooooooooobbbbbbboooooooooo     ',
  '      ooooooooooooooooooooooooo      ',
  '       ooooooooooooooooooooooo       ',
  '         ooooooooooooooooooo         ',
  '           ooooooooooooooo           ',
  '             ooooooooooo             ',
  '                                     ',
];
/** The same coin before 25 April 2027: r the team's seed, o what is set aside for the project, . what is not open yet. */
export const SEED_ART = [
  '                                     ',
  '             ...........             ',
  '          .................          ',
  '         ...................         ',
  '       .......................       ',
  '      .........................      ',
  '     ...........................     ',
  '    .............................    ',
  '    .............................    ',
  '   ...............................   ',
  '  ................................   ',
  '  .................................  ',
  '  ............ooo...ooo............  ',
  ' ............ooooooooooo............ ',
  ' ...........ooooooooooooo........... ',
  ' ...........ooorrrorrrooo........... ',
  ' ...........oorrrrrrrrroo........... ',
  ' ...........oorrrrrrrrroo........... ',
  ' ...........oorrrrrrrrroo........... ',
  ' ...........ooorrrrrrrooo........... ',
  ' ............ooorrrrrooo............ ',
  ' ............oooorrroooo............ ',
  ' .............ooooroooo............. ',
  ' ..............ooooooo.............. ',
  '  ..............ooooo..............  ',
  '  ................o................  ',
  '   ...............................   ',
  '   ...............................   ',
  '    .............................    ',
  '    .............................    ',
  '     ...........................     ',
  '      .........................      ',
  '       .......................       ',
  '         ...................         ',
  '           ...............           ',
  '             ...........             ',
  '                                     ',
];

/** @type {Record<string, string>} */
const INK = { o: '--gold', b: '--blue', r: '--red', g: '--green', '.': '--off' };
/** The order of the squares when they are counted in rows of forty. */
const ORDER = 'rgob.';
const SIZE = 840, SIDE = COIN_ART.length, ROW = 40;

/** Every square of a drawing with its letter and its two places: in the coin, and in the rows.
 * @param {string[]} art @returns {{ ink: string, coin: [number, number], row: [number, number] }[]} */
export function squares(art) {
  const cells = art.flatMap((line, y) => [...line].flatMap((ink, x) => ink === ' ' ? [] : [{ ink, x, y }]));
  const place = new Map([...cells].sort((a, b) => ORDER.indexOf(a.ink) - ORDER.indexOf(b.ink) || a.y - b.y || a.x - b.x).map((cell, n) => [cell, n]));
  return cells.map((cell) => {
    const n = place.get(cell) ?? 0, unit = SIZE / SIDE, step = SIZE / ROW;
    return { ink: cell.ink, coin: [cell.x * unit, cell.y * unit], row: [(n % ROW) * step, 157 + Math.floor(n / ROW) * step] };
  });
}

/** The team's calendar: ten rows of forty months, a square for each tenth of its share that is open by the month's end.
 * @returns {('' | 'seed' | 'later')[][]} */
export function calendar() {
  const { team, seed } = planPools(), seedRows = Math.round(Number(seed) / Number(team) * 10);
  return Array.from({ length: 10 }, (_, line) => Array.from({ length: 40 }, (_, month) => {
    const row = 9 - line, open = Number(teamOpened(Date.UTC(2026, 12 + month, 25))) / Number(team) * 10;
    return Math.round(open) > row ? row < seedRows ? 'seed' : 'later' : '';
  }));
}

function start() {
  const find = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
  const canvas = /** @type {HTMLCanvasElement} */ (find('coin')), pen = canvas.getContext('2d');
  const button = find('sort'), calm = matchMedia('(prefers-reduced-motion: reduce)');
  const coins = { a: squares(SEED_ART), b: squares(COIN_ART) };
  /** @type {'a' | 'b'} */
  let stage = 'a';
  let sorted = true, frame = 0;
  const target = () => coins[stage].map((s) => sorted ? s.row : s.coin);
  let now = target();

  function paint() {
    if (!pen) return;
    const style = getComputedStyle(canvas), side = SIZE / (sorted ? ROW : SIDE) - 3;
    pen.clearRect(0, 0, SIZE, SIZE);
    now.forEach(([x, y], i) => { pen.fillStyle = style.getPropertyValue(INK[coins[stage][i].ink]); pen.fillRect(x + 1.5, y + 1.5, side, side); });
  }
  function move() {
    const from = now, to = target(), began = performance.now();
    cancelAnimationFrame(frame);
    if (calm.matches || document.documentElement.matches('.calm, .slow') || new URLSearchParams(location.search).get('slow') === '1') { now = to; paint(); return; }
    const step = (/** @type {number} */ time) => {
      let busy = false;
      now = to.map(([x, y], i) => {
        const part = Math.min(Math.max((time - began - (i % 250) * 1.6) / 620, 0), 1), eased = 1 - (1 - part) ** 3;
        if (part < 1) busy = true;
        return [from[i][0] + (x - from[i][0]) * eased, from[i][1] + (y - from[i][1]) * eased];
      });
      paint();
      if (busy) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }
  function show() {
    for (const key of ['a', 'b']) { const part = find('stage-' + key); part.hidden = key !== stage; part.dataset.shown = ''; }
  }
  const choices = /** @type {HTMLInputElement[]} */ ([...document.querySelectorAll('input[name="split"]')]);
  if (Date.now() >= PLAN.turns) for (const choice of choices) choice.checked = choice.value === 'b'; // the seed is over
  for (const choice of choices) {
    if (choice.checked && choice.value === 'b') stage = 'b'; // a browser may restore the choice on return
    choice.addEventListener('change', () => { stage = choice.value === 'b' ? 'b' : 'a'; show(); move(); });
  }
  button.addEventListener('click', () => {
    sorted = !sorted;
    button.setAttribute('aria-pressed', String(sorted));
    button.textContent = sorted ? 'Put the coin back' : 'Count them in rows';
    move();
  });
  // A link to either breakdown takes precedence over the date and any restored radio.
  function stageLink() {
    let requested;
    try { requested = decodeURIComponent(location.hash.slice(1)); } catch { return; }
    if (requested !== 'stage-a' && requested !== 'stage-b') return;
    stage = requested === 'stage-a' ? 'a' : 'b';
    for (const choice of choices) choice.checked = choice.value === stage;
    show();
    move();
  }
  window.addEventListener('hashchange', stageLink);
  stageLink();
  find('stages').hidden = find('coin-figure').hidden = false;
  now = target();
  show();
  paint();
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', paint);
  new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  find('stairs').append(...calendar().flat().map((kind) => { const cell = document.createElement('i'); cell.className = kind; return cell; }));
}
if (typeof document !== 'undefined') start();
