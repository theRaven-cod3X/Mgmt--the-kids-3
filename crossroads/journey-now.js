// Where Pip is now, on Mars: a cell for each of the twelve stations and the next date the Founder set, both read from
// the roadmap, counted in the visitor's own calendar. The words are the roadmap page's own. Nothing is kept or sent.
import { STAGES, stagesOn, progress, dateWords, daysBetween } from './roadmap.js';
import { today } from './season.js';

// The roadmap page's name for the start of each of these stages. Later stages have no exact day to count to yet.
/** @type {Record<string, string>} */
const NAMES = { '07': 'Alpha 0.1: ', '08': 'The official Alpha: ', '09': 'The founding term: ' };

/** The next date ahead (or today), or null when the named ones have passed. @param {string} [day] YYYY-MM-DD */
export function nextDate(day = today()) {
  for (const stage of STAGES) {
    const from = stage.window.from;
    if (NAMES[stage.id] && from && from >= day) return { name: NAMES[stage.id], from, left: daysBetween(day, from) };
  }
  return null;
}

/** The same endings as on the roadmap page. @param {number} left */
export const until = (left) => (left > 1 ? `, in ${left} days.` : left === 1 ? ', tomorrow.' : ', today.');

const line = globalThis.document?.getElementById('now-next');
if (line) {
  const { done, total, at } = progress(today());
  const cells = document.createElement('span');
  cells.className = 'now-cells';
  cells.setAttribute('role', 'img');
  cells.setAttribute('aria-label', `${done} of ${total} stations verified, station ${at} in progress`);
  cells.append(...stagesOn(today()).map((stage) => {
    const cell = document.createElement('i');
    cell.className = 'is-' + stage.status.replace(' ', '-');
    return cell;
  }));
  line.before(cells);
  const next = nextDate();
  if (next) {
    // Separate pieces, as on the roadmap page, so each is translated whole.
    const name = document.createElement('b'), when = document.createElement('span');
    name.textContent = next.name;
    when.append(dateWords(next.from), until(next.left));
    line.append(name, when);
    line.hidden = false;
  }
}
