// Three illustrated interpretations of a mosaic. Only the little window in
// the corner is the actual board. Everything outside it is Pip's imagination.
import { pipFace } from './scenes.js';
import { N } from './life.js';

const house = `<path fill="#ad565b" d="M136 106h110v59H136z"/>
  <path fill="#6a3959" d="M190 99h56v65h-56z"/>
  <path fill="#cd6347" d="M136 106l27-40 29 40v57h-56z"/>
  <path fill="#5a3850" d="M215 61h14v32h-14z"/>
  <path d="M210 59q13-7 24 0v7h-24z" fill="#fff5da"/>
  <path d="M124 111l39-52h57l39 52h-70l-26-33-27 33z" fill="#3c2954"/>
  <path d="M122 103l34-45q5-7 14-6l50 1q7 1 11 8l30 40q1 10-12 5l-33-1q-12 7-25 0l-28-34-31 38q-17 7-10-6" fill="#fffbed"/>
  <path d="M170 58h50l31 41h-48z" fill="#c7def2"/>
  <path d="M150 161v-32q0-16 13-16t13 16v32" fill="#442e51"/>
  <path d="M155 140v-13q0-9 8-9t8 9v13zM202 118h31v23h-31z" fill="#ffd47a"/>
  <path d="M163 118v23m-9-11h18m45-12v24m-15-12h31" stroke="#ad565b" stroke-width="3"/>
  <path d="M220 47q-24-9-11-18t-5-13" fill="none" stroke="#dfdef8" stroke-linecap="round" stroke-width="6" opacity=".58"/>
  <path fill="url(#jury-warm)" d="M154 160h18l24 28h-80z"/>`;

const heart = `<g transform="translate(189 100)">
  <path d="M0 64C-10 57-63 25-63-14C-63-50-24-63 0-35C24-63 63-50 63-14C63 25 10 57 0 64Z" fill="#841e52" stroke="#ffda92" stroke-width="4"/>
  <path d="M0 55C-10 49-58 17-58-15C-58-52-16-56 0-28C16-56 58-52 58-15C58 17 10 49 0 55Z" fill="url(#jury-rose)"/>
  <path d="M-46-17q2-17 18-17" stroke="#ffe2c0" stroke-width="7" stroke-linecap="round" fill="none"/>
  <path d="M-77 1h55l9-15L0 22l13-42 9 21h56" fill="none" stroke="#fff4cc" stroke-width="4" stroke-linejoin="round"/>
</g>`;

const rocket = `<g transform="translate(191 89) rotate(34)">
  <path d="M-10 41q-6 28 10 64 16-36 10-64z" fill="#ff954a"/>
  <path d="M-6 38q-6 19 6 46 12-27 6-46z" fill="#fff6ad"/>
  <path d="M-22 8q-25 19-17 47l25-16h28l25 16q8-28-17-47z" fill="#df5454"/>
  <path d="M-17 37h34v10h-34z" fill="#6c719e"/>
  <path d="M0-67Q-40-26-18 37h36Q40-26 0-67" fill="#f3f5ff"/>
  <path d="M0-67q33 42 13 104h5Q40-26 0-67" fill="#badcec"/>
  <path d="M0-67Q-14-55-20-32q20-6 40 0Q14-55 0-67" fill="#e45651"/>
  <circle cy="-6" r="15" fill="#2f446d"/>
  <circle cy="-6" r="11" fill="#61c9f0"/>
  <path d="M-10-11h8l5 4-4 3-4 1-3 4a11 11 0 0 1-2-12M10-10l-5 1-1 5 4 5q5-7 2-11" fill="#9cf3b1"/>
  <path d="M-21 25h42" stroke="#dc4f4b" stroke-width="6"/>
</g>`;

/** Use numeric paths only. No raw text from a saved game enters the drawing.
 * @param {string} levels */
function windowArt(levels) {
  const paths = ['', '', '', '', ''];
  for (let i = 0; i < N * N; i++) {
    const n = Number(levels[i]);
    if (n >= 1 && n <= 4) paths[n] += 'M' + i % N + ' ' + Math.floor(i / N) + 'h1v1h-1z';
  }
  return `<g transform="translate(286 18)">
    <rect width="80" height="80" rx="13" fill="#0a1634" stroke="#ffe29d" stroke-width="2"/>
    <rect x="8" y="8" width="64" height="64" fill="url(#jury-grid)"/>
    <g transform="translate(8 8) scale(2)" shape-rendering="crispEdges">
    ${['#709ed4', '#61e5e3', '#ffe56d', '#fffbea'].map((colour, i) => `<path fill="${colour}" d="${paths[i + 1]}"/>`).join('')}
    </g></g>`;
}

const stars = Array.from({ length: 60 }, (_, i) =>
  `<circle cx="${(i * 43 + 22) % 372 + 6}" cy="${(i * i * 7 + 4 * i) % 146 + 8}" r="${i % 7 ? .85 : 1.65}" opacity="${i % 3 ? .8 : .45}"/>`).join('');
const pines = [[12, 144, 1.3], [36, 148, .9], [94, 148, .65], [119, 162, .86], [282, 151, .76], [310, 142, .6], [352, 155, 1.15], [369, 157, 1.5]]
  .map(([x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s})">
    <path d="M-5 12V0h-16l11-18h-6l11-17h-5L0-56l11 21H6l11 17h-7L21 0H5v12" fill="#19284b"/>
    <path d="M-11-34L0-57l10 23-10-6zM-16-16l9-15 7-4 7 4 9 15-16-8z" fill="#bfebf9"/>
  </g>`).join('');

/** One card on screen at a time. @param {number} round @param {string} levels */
export function juryArt(round, levels) {
  return `<svg class="jury-art" viewBox="0 0 384 206" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="jury-sky" x2="0" y2="1">
      <stop stop-color="#101439"/><stop offset=".48" stop-color="#36386f"/>
      <stop offset=".77" stop-color="#895c9b"/><stop offset="1" stop-color="#f8a17b"/>
    </linearGradient>
    <linearGradient id="jury-lights" x2="1" y2=".3">
      <stop stop-color="#4fcbf9" stop-opacity=".06"/><stop offset=".37" stop-color="#98ffda" stop-opacity=".58"/>
      <stop offset="1" stop-color="#328bfa" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="jury-warm">
      <stop stop-color="#ffd88b" stop-opacity=".82"/><stop offset="1" stop-color="#f4ad78" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="jury-rose" x2="0" y2="1"><stop stop-color="#ff8676"/><stop offset="1" stop-color="#d92655"/></linearGradient>
    <pattern id="jury-grid" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M8 0H0V8" stroke="#304370" stroke-width="1" fill="none"/></pattern>
  </defs>
  <rect width="384" height="206" fill="url(#jury-sky)"/>
  <path d="M-4 132C99 93 131 15 218 32S340 85 396 0V-1H283Q172 13 130 40T-4 108" fill="url(#jury-lights)"/>
  <path d="M-4 108Q62 111 133 57T288 21Q207 6 129 42T-4 79" fill="url(#jury-lights)"/>
  <g fill="#fffdf3">${stars}
    <path d="M105 17l2 9 8 2-8 2-2 9-2-9-8-2 8-2zM268 66l2 9 8 2-8 2-2 9-2-9-8-2 8-2z"/>
  </g>
  <circle cx="53" cy="49" r="44" fill="url(#jury-warm)" opacity=".55"/>
  <path d="M60 26a25 25 0 1 0 18 35A23 23 0 0 1 60 26" fill="#fff3c1"/>
  <path d="M0 131l40-39 21 11 28-35 42 46 102 23 35-45 33 32 39-30 44 31v81H0" fill="#444d81"/>
  <path d="M56 110l33-42 32 35-30-14-6 7-1-8zM246 120l22-28 33 32-27-15-7 6-1-9z" fill="#b9c9ee"/>
  <path d="M0 136Q93 105 165 151Q226 113 384 135V182H0Z" fill="#283965"/>
  <path d="M0 152Q148 144 205 152T384 151V206H0Z" fill="#a2cde7"/>
  ${pines}
  <circle cx="188" cy="115" r="87" fill="url(#jury-warm)" opacity=".68"/>
  <g class="jury-myth">${[house, heart, rocket][round]}</g>
  <path d="M0 158Q81 194 182 166Q320 142 384 162V206H0Z" fill="#e1f4ff"/>
  <path d="M0 182Q66 156 203 186T384 165V206H0" fill="#91bdda"/>
  <path d="M3 206Q64 176 219 197Q294 202 384 179V206" fill="#6589b7"/>
  <ellipse cx="70" cy="178" rx="33" ry="5" fill="#5c80aa"/>
  <g transform="translate(25 84) rotate(-8 44 50)">
    <g class="jury-pip">${pipFace('', '#fff').replace('<svg ', '<svg width="90" height="96" ')}</g>
  </g>
  ${windowArt(levels)}
  <rect x="4" y="4" width="376" height="198" rx="15" fill="none" stroke="#ffedbd" stroke-width="1.25" opacity=".8"/>
  </svg>`;
}
