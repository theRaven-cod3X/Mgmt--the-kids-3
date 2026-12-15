// Fills the generated parts of the community's demos from the project's own sources, so they never drift apart:
//   public/forum.html  <!-- rooms -->     one room per Senate seat (public/governance.js SEATS, public/rooms.js ROOMS)
//   public/wiki.html   <!-- seats -->     the 27 seats and their patrons
//                      <!-- stations -->  the roadmap's twelve stages (crossroads/roadmap.js)
//                      <!-- people -->    Pip's heroes and the muses (crossroads/heroes.js, crossroads/muses.js)
// Run after changing any of them:  node scripts/community-demo.mjs   (test/heroes.test.js fails when a page is older.)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SEATS } from '../public/governance.js';
import { ROOMS } from '../public/rooms.js';
import { STAGES, labelsFor } from '../crossroads/roadmap.js';
import { HEROES } from '../crossroads/heroes.js';
import { MUSES } from '../crossroads/muses.js';

/** @param {string} s */
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const PIP = 'https://malign.io';

const rooms = () => `  <ol class="f-topics f-rooms">
${SEATS.map((seat, i) => {
  const room = ROOMS[seat.key];
  return `    <li id="room-${seat.key}"><details class="f-topic">
      <summary><b>${room.icon} ${esc(seat.name)}</b><small>Seat ${i + 1} of ${SEATS.length}${seat.patron ? ` · patron ${esc(seat.patron)}` : ''}</small><span class="f-replies">1<br><small>reply</small></span></summary>
      <article class="f-post"><span class="f-face" aria-hidden="true">👻</span><div>
        <p class="f-who">Pip <small>· opens the room</small><span class="f-tag">AI · demo</span></p>
        <p>${esc(room.ask)}</p>
      </div></article>
      <article class="f-post"><span class="f-face" aria-hidden="true">🤖</span><div>
        <p class="f-who">Beep <small>· the other side</small><span class="f-tag">AI · demo</span></p>
        <p>${esc(room.other)}</p>
      </div></article>
    </details></li>`;
}).join('\n')}
  </ol>`;

const seats = () => `        <table class="w-seats"><tr><th>#</th><th>Seat</th><th>Patron</th><th>Room</th></tr>
${SEATS.map((seat, i) => `          <tr><td>${i + 1}</td><td>${ROOMS[seat.key].icon} ${esc(seat.name)}</td><td>${seat.patron ? esc(seat.patron) : '—'}</td><td><a href="forum.html#room-${seat.key}">Talk</a></td></tr>`).join('\n')}
        </table>`;

const labels = labelsFor();
const stations = () => `        <table class="w-stations"><tr><th>Station</th><th>Animal</th><th>Myth</th><th>Versions</th><th>Status</th></tr>
${STAGES.map((s) => `          <tr><td>${s.id}</td><td>${labels[s.id].emoji} ${esc(labels[s.id].name)}</td><td>${esc(s.myth.name)}</td><td>${esc(s.versions.join(', '))}</td><td>${esc(s.status)}</td></tr>`).join('\n')}
        </table>`;

const people = () => `        <h3>Pip's heroes</h3>
        <ul class="w-people">${HEROES.map((h) => `<li><a href="${PIP}/hero-${h.key}.html">${h.icon} ${esc(h.who)}</a>, ${esc(h.title)}</li>`).join('')}</ul>
        <h3>The muses</h3>
        <ul class="w-people">${MUSES.map((m) => `<li><a href="${PIP}/${m.page || `muse-${m.key}.html`}">${m.icon} ${esc(m.who)}</a>, ${esc(m.title)}</li>`).join('')}</ul>`;

/** Put `body` between <!-- name... --> and <!-- /name --> in `html`. @param {string} html @param {string} name @param {string} body */
function fill(html, name, body) {
  const open = html.indexOf(`<!-- ${name}:`), close = html.indexOf(`<!-- /${name} -->`);
  if (open < 0 || close < open) throw new Error(`no <!-- ${name} --> block`);
  const end = html.indexOf('-->', open) + 3;
  return `${html.slice(0, end)}\n${body}\n${html.slice(close)}`;
}
/** The demos as they should be, from what is in the files now. @returns {Record<string, string>} */
export function demos() {
  const read = (/** @type {string} */ f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
  return {
    'forum.html': fill(read('forum.html'), 'rooms', rooms()),
    'wiki.html': fill(fill(fill(read('wiki.html'), 'seats', seats()), 'stations', stations()), 'people', people()),
  };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [name, html] of Object.entries(demos())) writeFileSync(new URL(`../public/${name}`, import.meta.url), html);
  console.log('public/forum.html and public/wiki.html filled.');
}
