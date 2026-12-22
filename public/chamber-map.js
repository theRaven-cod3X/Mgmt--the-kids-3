// The Senate's fields stay in Charter order. A nominee or an election result
// does not occupy a seat until the chamber lists its current holder.
import { SEATS } from './governance.js';
import { t } from './speak.js';

const rows = [
  { start: 0, count: 11, radius: 292 },
  { start: 11, count: 9, radius: 214 },
  { start: 20, count: 7, radius: 136 },
];
const width = 680, height = 336;

// Decorative guides share the coordinate system of the seat centres.
function guides() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.innerHTML = `<g transform="translate(${width / 2} ${height - 6})">
    <g fill="none" stroke="#cec4fd" stroke-opacity=".46" stroke-linecap="round" stroke-width="2.6" stroke-dasharray=".1 9">
      ${rows.map(({ radius }) => radius - 36).map(r => `<path d="M-${r} 0 A${r} ${r} 0 0 1 ${r} 0"/>`).join('')}
    </g>
    <g fill="#ffe1a3" transform="translate(0 -37)">
      <path d="M0 -34 Q3 -4 24 0 Q3 4 0 34 Q-3 4 -24 0 Q-3 -4 0 -34"/>
      <path fill="#d6c6ff" d="M-51 -19l3 8 8 3-8 3-3 8-3-8-8-3 8-3z M51 -19l3 8 8 3-8 3-3 8-3-8-8-3 8-3z"/>
      <path d="M-25 -25l12 12m26 26 12 12m-50 0 12-12m26-26 12-12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    </g>
  </g>`;
  return svg;
}

/** @param {Record<string, import('./chamber-types.js').Contest>} seats
 * @param {string} selected @param {(key: string) => void} select */
export function seatMap(seats, selected, select) {
  const map = document.createElement('div');
  map.className = 'chamber-map';
  map.setAttribute('role', 'group');
  const floor = document.createElement('div');
  floor.className = 'chamber-floor';
  floor.append(guides());
  map.append(floor);

  const buttons = SEATS.map((seat, index) => {
    const row = rows.findIndex(r => index < r.start + r.count);
    const { start, count, radius } = rows[row];
    const angle = Math.PI * (index - start + .5) / count;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'chamber-seat';
    button.dataset.seat = seat.key;
    button.dataset.row = String(row);
    button.style.setProperty('--seat-x', (50 - 100 * radius * Math.cos(angle) / width) + '%');
    button.style.setProperty('--seat-y', (100 * (height - 6 - radius * Math.sin(angle)) / height) + '%');
    const occupied = !!seats[seat.key]?.holder;
    button.classList.toggle('is-occupied', occupied);
    button.textContent = String(index + 1).padStart(2, '0');
    const label = [button.textContent, t(seat.name), occupied ? t('Occupied') : t('Vacant')].join(' · ');
    button.dataset.tip = label;
    button.title = label;
    button.setAttribute('aria-label', label);
    button.addEventListener('click', () => { setSelected(seat.key); select(seat.key); });
    button.addEventListener('keydown', event => move(event, index));
    floor.append(button);
    return button;
  });

  /** @param {number} index */
  function tabStop(index) {
    buttons.forEach((b, i) => { b.tabIndex = i === index ? 0 : -1; });
  }
  /** Update from a separate seat picker without moving its focus. @param {string} key */
  function setSelected(key) {
    const index = SEATS.findIndex(seat => seat.key === key);
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)));
    tabStop(Math.max(0, index));
  }

  // For a curved row use the seat directly across the aisle. In the compact
  // grid use the actual row positions, including any incomplete final row.
  /** @param {number} index @param {number} step */
  function across(index, step) {
    const here = buttons[index];
    const curved = getComputedStyle(here).position === 'absolute';
    const lines = buttons.map(b => curved ? b.dataset.row : b.offsetTop);
    const order = [...new Set(lines)];
    const next = order[order.indexOf(lines[index]) + step];
    let best = index, gap = Infinity;
    buttons.forEach((b, i) => {
      if (lines[i] !== next) return;
      const distance = Math.abs(b.offsetLeft - here.offsetLeft);
      if (distance < gap) { best = i; gap = distance; }
    });
    return best;
  }

  /** @param {KeyboardEvent} event @param {number} index */
  function move(event, index) {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const right = getComputedStyle(floor).direction === 'rtl' ? -1 : 1;
    let next;
    switch (event.key) {
      case 'ArrowLeft': next = index - right; break;
      case 'ArrowRight': next = index + right; break;
      case 'ArrowUp': next = across(index, -1); break;
      case 'ArrowDown': next = across(index, 1); break;
      case 'Home': next = 0; break;
      case 'End': next = buttons.length - 1; break;
      default: return; // Native button activation handles Enter and Space.
    }
    event.preventDefault();
    next = (next + buttons.length) % buttons.length;
    tabStop(next);
    buttons[next].focus();
  }

  setSelected(selected);
  return Object.assign(map, { setSelected });
}
