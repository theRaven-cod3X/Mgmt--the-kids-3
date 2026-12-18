// Fills the generated parts of the community's demos from the project's own sources, so they never drift apart:
//   public/forum.html  <!-- rooms -->     one room per Senate seat (public/governance.js SEATS, public/rooms.js ROOMS)
//   public/wiki.html   <!-- seats -->     the 27 seats and their patrons
//                      <!-- stations -->  the roadmap's twelve stages (crossroads/roadmap.js)
//                      <!-- people -->    Pip's heroes and the muses (crossroads/heroes.js, crossroads/muses.js)
//   public/patrons.html and public/patron-<seat>.html, whole pages: a page for each seat's patron (public/patrons.js)
// Run after changing any of them:  node scripts/community-demo.mjs   (test/heroes.test.js fails when a page is older.)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SEATS } from '../public/governance.js';
import { ROOMS } from '../public/rooms.js';
import { PATRONS } from '../public/patrons.js';
import { STAGES, labelsFor } from '../crossroads/roadmap.js';
import { HEROES } from '../crossroads/heroes.js';
import { MUSES } from '../crossroads/muses.js';

/** @param {string} s */
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const PIP = 'https://malign.io';

const rooms = () => `  <nav class="f-jump" aria-label="Go to a room">${SEATS.map((seat) => `<a href="#room-${seat.key}">${ROOMS[seat.key].icon} ${esc(seat.name)}</a>`).join('')}</nav>
  <ol class="f-topics f-rooms">
${SEATS.map((seat, i) => {
  const room = ROOMS[seat.key];
  return `    <li id="room-${seat.key}"><details class="f-topic">
      <summary><b>${room.icon} ${esc(seat.name)}</b><small>Seat ${i + 1} of ${SEATS.length}${seat.patron ? ` · patron ${esc(seat.patron)}` : ''}</small><span class="f-replies">1<br><small>reply</small></span></summary>
      <article class="f-post"><span class="f-face" aria-hidden="true">👻</span><div>
        <p class="f-who">Pip <small>· opens the room</small><span class="f-tag">AI · demo</span></p>
        <p>${esc(room.ask)}</p>${seat.patron ? `
        <p class="f-patron"><a href="patron-${seat.key}.html">${esc(seat.patron)}, the room’s patron</a></p>` : ''}
      </div></article>
      <article class="f-post"><span class="f-face" aria-hidden="true">🤖</span><div>
        <p class="f-who">Beep <small>· the other side</small><span class="f-tag">AI · demo</span></p>
        <p>${esc(room.other)}</p>
      </div></article>
    </details></li>`;
}).join('\n')}
  </ol>`;

const seats = () => `        <div class="w-table" role="region" aria-labelledby="seats" tabindex="0">
        <table class="w-seats"><tr><th>#</th><th>Seat</th><th>Patron</th><th>Room</th></tr>
${SEATS.map((seat, i) => `          <tr><td>${i + 1}</td><td>${ROOMS[seat.key].icon} ${esc(seat.name)}</td><td>${seat.patron ? `<a href="patron-${seat.key}.html">${esc(seat.patron)}</a>` : '—'}</td><td><a href="forum.html#room-${seat.key}" aria-label="Talk about ${esc(seat.name)} (demo)">Talk</a></td></tr>`).join('\n')}
        </table>
        </div>`;

const labels = labelsFor();
const stations = () => `        <div class="w-table" role="region" aria-labelledby="stations" tabindex="0">
        <table class="w-stations"><tr><th>Station</th><th>Animal</th><th>Myth</th><th>Versions</th><th>Status</th></tr>
${STAGES.map((s) => `          <tr><td>${s.id}</td><td>${labels[s.id].emoji} ${esc(labels[s.id].name)}</td><td>${esc(s.myth.name)}</td><td>${esc(s.versions.join(', '))}</td><td>${esc(s.status)}</td></tr>`).join('\n')}
        </table>
        </div>`;

const people = () => `        <h3>Pip's heroes</h3>
        <ul class="w-people">${HEROES.map((h) => `<li><a href="${PIP}/hero-${h.key}.html">${h.icon} ${esc(h.who)}</a>, ${esc(h.title)}</li>`).join('')}</ul>
        <h3>The muses</h3>
        <ul class="w-people">${MUSES.map((m) => `<li><a href="${PIP}/${m.page || `muse-${m.key}.html`}">${m.icon} ${esc(m.who)}</a>, ${esc(m.title)}</li>`).join('')}</ul>`;

// The view switch at the bottom of the game site's community pages: the same four ages as on Pip's sites, each leading
// to the matching page for that age. Plain links in a <details>, so it needs no script: a talk page leads kids and
// teenagers to their own talk corners (they never post in the forum), and the guide leads them to their island of
// Pip's map. The forum and guide also use a CSS target for copies served without the game's server.
/** @type {Record<string, Record<string, [string, string]>>} */
const VIEWS = {
  talk: { kids: ['https://malign.me/kids-talk.html', 'their talk corner'], teens: ['https://malign.tech/teens-talk.html', 'their talk corner'] },
  books: { kids: ['https://malign.me/pip-books.html', 'Pip’s little books'], teens: ['https://malign.tech', 'the workshop'] },
  guide: { kids: [`${PIP}/map.html#kids`, 'their island of Pip’s map'], teens: [`${PIP}/map.html#teens`, 'their island of Pip’s map'] },
};
const AGES = [['kids', '🌱', 'Kids', 'under 13'], ['teens', '🔧', 'Teens', '13 to 17'], ['adults', '🎮', 'Adults', '18 and over'], ['seniors', '🫖', 'Seniors', 'bigger and slower']];
/** @param {'talk' | 'guide' | 'books'} kind @param {boolean} [plain] */
const views = (kind, plain = false) => `<details class="views">
  <summary><span class="views-regular"><span aria-hidden="true">🎮</span> Adults</span><span class="views-large"><span aria-hidden="true">🫖</span> Seniors</span> <span class="views-caret" aria-hidden="true">▴</span></summary>
  <div class="views-panel">
    <h2>Who’s looking?</h2>
    <p>These pages are for adults, 18 and over. Switch the view, and Pip takes you to the matching page:</p>
    <ul>
${AGES.map(([key, icon, name, who]) => {
    const slow = key === 'seniors' ? '1' : '0';
    const same = '?slow=' + slow + (plain && slow === '1' ? '#seniors' : '');
    const [href, label] = VIEWS[kind][key] || [same, ''];
    const action = label ? 'To ' + label : slow === '1' ? 'Larger text' : 'Standard text';
    return `      <li><a class="views-age" href="${href}"${label ? '' : ` data-slow="${slow}"`}><span aria-hidden="true">${icon}</span><b>${name}</b><small>${who}</small><span class="views-to">${action}</span></a></li>`;
  }).join('\n')}
    </ul>
  </div>
</details>`;

// The patrons' pages: one for each seat that has a patron, and one page with all of them.
const withPatron = SEATS.filter((seat) => seat.patron);
/** @param {{ title: string, description: string, body: string, crumbs?: string }} p */
const patronPage = (p) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.description)}">
<meta name="author" content="RTPP">
<meta name="theme-color" content="#1F5FA8">
<link rel="icon" href="icons/favicon-32.png" type="image/png">
<link rel="stylesheet" href="styles.css">
<link rel="stylesheet" href="views.css">
<link rel="stylesheet" href="demo.css">
</head>
<!-- Written by node scripts/community-demo.mjs from public/patrons.js and public/governance.js: do not edit by hand. -->
<body class="demo-body">
<main class="demo patrons">
  <header class="demo-top">
    <a class="demo-brand" href="./"><img src="wolf.svg" alt="" width="40" height="40"> Violet Night</a>
    <nav class="demo-tabs" aria-label="The community">
      <a href="community.html">Community</a><a href="forum.html">💬 Forum</a><a href="wiki.html">📖 Guide</a><a href="patrons.html"${p.title.startsWith('The patrons') ? ' aria-current="page"' : ''}>🏛️ Patrons</a><a href="${PIP}/map.html">🗺️ Pip’s map</a>
    </nav>
  </header>
  <nav class="p-crumbs" aria-label="You are here"><ol><li><a href="community.html">💬 Community</a></li>${p.crumbs ? `<li><a href="patrons.html">🏛️ The patrons</a></li><li><span aria-current="page">${esc(p.crumbs)}</span></li>` : '<li><span aria-current="page">🏛️ The patrons</span></li>'}</ol></nav>
${p.body}
  <footer class="demo-foot">
    <p>The patrons are figures of the old Greek stories, chosen in the DAO’s Charter to watch over a field. A patron is a story, not a member: no patron has a vote. Nothing on this page is sent anywhere.</p>
    <p class="codes-sign"><img class="wolf" src="wolf.svg" width="44" height="44" alt="A wolf’s head drawn in square cells, RTPP’s mark"> RTPP 🙏❤️</p>
  </footer>
</main>
${views('guide')}
<script type="module" src="turn.js"></script>
</body>
</html>
`;
const patronIndex = () => patronPage({
  title: 'The patrons of the Senate · Violet Night',
  description: `The patrons of the DAO's Senate: ${withPatron.length} figures of the old Greek stories, each watching over a field of human life, each with a page of its own and a letter from the Raven.`,
  body: `  <p class="p-kicker">The Senate’s 27 seats</p>
  <h1>The patrons</h1>
  <p class="soft">Each seat of the Senate stands for a field of human life. Where a figure of the old stories truly fits, the Charter gives the seat a patron: ${withPatron.length} of the 27 have one. The others stay without, on purpose, until a fitting story is found; the seat for faiths and beliefs has none because it stands for every faith and for none.</p>
  <ol class="p-grid">
${withPatron.map((seat) => `    <li><a class="p-card" href="patron-${seat.key}.html"><span class="p-medal" aria-hidden="true">${PATRONS[seat.key].icon}</span><b>${esc(seat.patron || '')}</b><small>${esc(PATRONS[seat.key].title)}</small><span class="p-seat">${esc(seat.name)}</span></a></li>`).join('\n')}
  </ol>
  <p class="actions"><a class="btn" href="wiki.html#seats">All 27 seats in the guide</a> <a class="btn" href="forum.html#rooms">The field rooms</a></p>`,
});
/** @param {(typeof SEATS)[number]} seat @param {number} i */
const onePatron = (seat, i) => {
  const who = seat.patron || '', pat = PATRONS[seat.key], room = ROOMS[seat.key];
  const prev = withPatron[(i + withPatron.length - 1) % withPatron.length], next = withPatron[(i + 1) % withPatron.length];
  return patronPage({
    crumbs: who,
    title: `${who}, patron of ${seat.name} · Violet Night`,
    description: `${who}, ${pat.title.toLowerCase()}, the patron of the Senate's seat for ${seat.name}: ${pat.why}`,
    body: `  <p class="p-kicker">The patrons · ${i + 1} of ${withPatron.length} · seat ${SEATS.indexOf(seat) + 1} of ${SEATS.length}</p>
  <header class="p-hero">
    <span class="p-medal big" aria-hidden="true">${pat.icon}</span>
    <div><h1>${esc(who)}</h1><p class="p-title">${esc(pat.title)}</p><p class="p-seat">Patron of <b>${esc(seat.name)}</b></p></div>
  </header>
  <section class="p-box" aria-labelledby="why-title">
    <h2 id="why-title">Why ${esc(who)} watches over this field</h2>
    <p>${esc(pat.why)}</p>${pat.see ? `
    <p><a href="${pat.see}">${seat.key === 'music' ? 'Pip’s music page, the shrine for Saul' : `${esc(who)}’s page among the muses`}</a></p>` : ''}
  </section>
  <section class="p-box p-letter" aria-labelledby="letter-title">
    <h2 id="letter-title">A letter, from one myth to another</h2>
    <p>${esc(pat.letter)}</p>
    <p class="p-from">— the Raven, RTPP 🙏❤️</p>
  </section>
  <section class="p-box" aria-labelledby="room-title">
    <h2 id="room-title">${room.icon} The room</h2>
    <p><b>Pip asks:</b> ${esc(room.ask)}</p>
    <p><b>Beep, the other side:</b> ${esc(room.other)}</p>
    <p class="soft">Both written by AI to start the talk.</p>
    <p class="actions"><a class="btn" href="forum.html#room-${seat.key}">Open the room in the forum</a></p>
  </section>
  <nav class="p-bar" aria-label="The patrons">
    <a class="p-prev" href="patron-${prev.key}.html"><span aria-hidden="true">‹</span> ${esc(prev.patron || '')}</a>
    <a class="p-all" href="patrons.html" aria-label="All the patrons"><span aria-hidden="true">🏛️</span></a>
    <a class="p-next" href="patron-${next.key}.html">${esc(next.patron || '')} <span aria-hidden="true">›</span></a>
  </nav>`,
  });
};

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
    'forum.html': fill(fill(read('forum.html'), 'rooms', rooms()), 'views', views('talk', true)),
    'wiki.html': fill(fill(fill(fill(read('wiki.html'), 'seats', seats()), 'stations', stations()), 'people', people()), 'views', views('guide', true)),
    'community.html': fill(read('community.html'), 'views', views('talk', false)),
    'books.html': fill(read('books.html'), 'views', views('books')),
    'patrons.html': patronIndex(),
    ...Object.fromEntries(withPatron.map((seat, i) => [`patron-${seat.key}.html`, onePatron(seat, i)])),
  };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [name, html] of Object.entries(demos())) writeFileSync(new URL(`../public/${name}`, import.meta.url), html);
  console.log('public/forum.html and public/wiki.html filled; the patrons\' pages written.');
}
