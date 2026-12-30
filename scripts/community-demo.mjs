// Fills the generated parts of the community's demos from the project's own sources, so they never drift apart:
//   forum and wiki    <!-- header -->    both reading modes use the same set of destinations (site-menu.mjs)
//   public/forum.html  <!-- rooms -->     one room per Senate seat (public/governance.js SEATS, public/rooms.js ROOMS)
//   public/books.html  <!-- catalogue --> and <!-- print -->  the reader's catalogue and print levels, including without JS
//   public/wiki.html   <!-- seats -->     the 27 seats and their patrons
//                      <!-- stations -->  the roadmap's twelve stages (crossroads/roadmap.js)
//                      <!-- people -->    Pip's heroes and the muses (crossroads/heroes.js, crossroads/muses.js)
//   public/patrons.html and public/patron-<seat>.html, whole pages: a page for each seat's patron (public/patrons.js)
//   public/senate.html and public/senator-<seat>.html, whole pages: the Senate and each seat's senator (public/senate.js)
// Run after changing any of them:  node scripts/community-demo.mjs   (test/heroes.test.js fails when a page is older.)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { siteMenu } from './site-menu.mjs';
import { SEATS } from '../public/governance.js';
import { ROOMS } from '../public/rooms.js';
import { PATRONS } from '../public/patrons.js';
import { SENATE_WORDS, senateParts, senatorParts, senatorFile, toHtml } from '../public/senate.js';
import { STAGES, labelsFor } from '../crossroads/roadmap.js';
import { HEROES } from '../crossroads/heroes.js';
import { MUSES } from '../crossroads/muses.js';
import { SHELVES } from '../crossroads/artists.js';
import { LISTENING } from '../public/listening.js';
import { CURRENT_BOOKS, SITE_URL } from '../public/config.js';
import { PRINT_LEVELS, SIGNED_EDITION, priceText } from '../public/tags.js';
import { quizzes, pipBook } from '../public/book-quiz.js';
import { BOOK_WORDS } from '../public/book-words.js';

/** @param {string} s */
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const PIP = 'https://malign.io';
/** A shared link's preview: the page's own title and description, with the game's picture. @param {{ title: string, description: string, file: string }} p */
const preview = (p) => `<link rel="canonical" href="${SITE_URL}/${p.file}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="PIP the Bot LLM">
<meta property="og:title" content="${esc(p.title)}">
<meta property="og:description" content="${esc(p.description)}">
<meta property="og:url" content="${SITE_URL}/${p.file}">
<meta property="og:image" content="${SITE_URL}/og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Pip’s little spaceship over a town at night, beside a big green Play button">
<meta name="twitter:card" content="summary_large_image">`;

/** @param {'wiki'|'forum'} page */
function headers(page) {
  return [false, true].map(large => {
    const query = large ? '?slow=1' : '';
    const roadmap = large ? 'https://crypto.gameoflife.digital' : 'https://raven.gameoflife.digital';
    return `  <header class="demo-top views-${large ? 'large' : 'regular'}">
    <a class="demo-brand" href="./${query}"><img src="wolf.svg" alt="" width="40" height="40"> PIP the Bot LLM</a>
    <details class="demo-more">
      <summary>More links</summary>
      <nav class="tw:grid tw:grid-cols-2 tw:md:grid-cols-4 tw:gap-2" aria-label="The community">
        <a href="community.html${query}">Community</a>
        <a href="senate.html${query}">🏛️ Senate</a>
        <a href="patrons.html${query}">🏛️ Patrons</a>
        <a href="${PIP}/map.html${large ? '?slow=1' : ''}#adults" rel="noreferrer">🗺️ Pip’s map</a>
        <a href="${roadmap}/roadmap.html" rel="noreferrer">Roadmap</a>
      </nav>
    </details>
    ${siteMenu(page, large)}
  </header>`;
  }).join('\n');
}

// Direct links also work in the plain, continuous document.
/** @param {string} html */
function topics(html) {
  const links = [...html.matchAll(/<summary id="(topic-[a-z]+)"><b>(.*?)<\/b>/g)];
  return `  <nav data-directory="Topics" aria-label="Topics">
${links.map(([, id, title]) => `    <a href="#${id}">${title}</a>`).join('\n')}
  </nav>`;
}

// Quiz addresses still open the puzzle. A distinct catalogue address opens the book itself.
function catalogue() {
  const shelves = [['muses', 'Maya and Tayo: the project’s idea and its cryptography'],
    ['children', 'Pip’s books, for kids and grown-ups'], ['project', 'The books of the Game of Life']];
  const rows = shelves.map(([key, title]) => {
    const books = CURRENT_BOOKS.filter(book => book.shelf === key);
    return `      <h2 id="shelf-${key}">${esc(title)}</h2>
${books.map(book => {
      const quiz = quizzes.find(([id]) => book.key === id);
      const id = quiz ? 'title-' + book.key : book.key;
      const hint = pipBook(book.key) ? BOOK_WORDS.hint : quiz ? BOOK_WORDS[quiz[2]] : '';
      const fallback = book.key === 'dao' ? '<a href="dao/the-dao-book.pdf">Download the DAO book (PDF)</a>'
        : book.adult ? 'For readers aged 18 and over. Sign in to read it.'
        : book.read ? `<a href="${esc(book.read)}">Read it</a>` : esc(hint);
      return `      <a href="#${id}">${esc(book.title)}</a>
      <noscript><span id="${id}">${quiz ? `<b id="${book.key}">${quiz[1]}</b> ` : ''}${fallback}</span></noscript>`;
    }).join('\n')}`;
  });
  return `    <nav data-directory="Browse all books" aria-label="Book collection">
${rows.join('\n')}
    </nav>`;
}
const printList = () => `    <ul id="level-list">${PRINT_LEVELS.map(l => `<li><b>${esc(l.name)}</b> ${priceText(l)}</li>`).join('')}</ul>
    <p class="soft" id="signed-line">Each quality costs ten times the one before. There are also ${SIGNED_EDITION.size} signed copies, numbered and signed by the maker, at ${priceText(SIGNED_EDITION)} each.</p>`;

const rooms = () => `  <nav data-directory="All rooms" class="f-jump tw:grid tw:grid-cols-2 tw:md:grid-cols-3 tw:gap-2" aria-label="Go to a room">${SEATS.map((seat) => `<a href="#room-${seat.key}">${ROOMS[seat.key].icon} ${esc(seat.name)}</a>`).join('')}</nav>
  <ol data-entries="rooms" class="f-topics f-rooms tw:grid tw:grid-cols-1 tw:gap-3">
${SEATS.map((seat, i) => {
  const room = ROOMS[seat.key];
  return `    <li id="room-${seat.key}"><details class="f-topic" open>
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
      <p class="room-returns">${seat.key === 'games' ? '<a href="index.html#games">Pip’s games</a> <a href="index.html#gallery">Mosaic gallery</a> ' : ''}<a href="dao.html#senate-${seat.key}">Senate seat ${i + 1}</a> <a href="${senatorFile(seat.key)}">The senator’s page</a> <a href="wiki.html#field-${seat.key}">${esc(seat.name)} in the guide</a> ${seat.key === 'music' ? '<a href="community.html#proposal">Try a note you can see</a> ' : ''}<a href="#rooms">All rooms</a> <a href="wiki.html#seats">Senate seats</a></p>
    </details></li>`;
}).join('\n')}
  </ol>`;

const seatPage = 9;
const seats = () => `        <nav class="seat-pages" aria-label="The Senate’s 27 seats">
${SEATS.flatMap((seat, i) => i % seatPage ? [] : [`          <a href="#field-${seat.key}">${i + 1}–${Math.min(i + seatPage, SEATS.length)}</a>`]).join('\n')}
        </nav>
        <table class="w-seats"><thead><tr><th scope="col">Field room</th><th scope="col">Senate</th><th scope="col">Patron</th></tr></thead>
${SEATS.map((seat, i) => `${i % seatPage === 0 ? (i ? '        </tbody>\n' : '') + '        <tbody>\n' : ''}          <tr id="field-${seat.key}" tabindex="-1"><th scope="row"><span aria-hidden="true">${ROOMS[seat.key].icon}</span> <a href="forum.html#room-${seat.key}" aria-label="Talk about ${esc(seat.name)}">${esc(seat.name)}</a></th><td><a href="dao.html#senate-${seat.key}" aria-label="Seat ${i + 1} in the Senate · ${esc(seat.name)}">Seat ${i + 1}</a> · <a href="${senatorFile(seat.key)}" aria-label="The senator for ${esc(seat.name)}">senator</a></td><td>${seat.patron ? `<a href="patron-${seat.key}.html">${esc(seat.patron)}</a>` : '—'}</td></tr>`).join('\n')}
        </tbody>
        </table>`;

const labels = labelsFor();
const stations = () => `        <table class="w-stations"><tr><th>Station</th><th>Animal</th><th>Myth</th><th>Versions</th><th>Status</th></tr>
${STAGES.map((s) => `          <tr><td>${s.id}</td><td>${labels[s.id].emoji} ${esc(labels[s.id].name)}</td><td>${esc(s.myth.name)}</td><td>${esc(s.versions.join(', '))}</td><td>${esc(s.status)}</td></tr>`).join('\n')}
        </table>`;

const people = () => `        <h3>Pip’s heroes</h3>
        <ul class="w-people">${HEROES.map((h) => `<li><a href="${PIP}/hero-${h.key}.html">${h.icon} ${esc(h.who)}</a>, ${esc(h.title)}</li>`).join('')}</ul>
        <h3>The muses</h3>
        <ul class="w-people">${MUSES.map((m) => `<li><a href="${m.page ? `${PIP}/${m.page}` : `https://malign.me/makers/muse-${m.key}.html`}">${m.icon} ${esc(m.who)}</a>, ${esc(m.title)}</li>`).join('')}</ul>`;

// The view switch at the bottom of the game site's community pages: the same four ages as on Pip's sites, each leading
// to the matching page for that age. The script-free demos use a native popover with a footer fallback. Kids and
// teenagers go to their own talk corners from the forum. The guide leads them to their island of
// Pip's map. The forum and guide also use a CSS target for copies served without the game's server.
/** @type {Record<string, Record<string, [string, string]>>} */
const VIEWS = {
  support: { kids: ['https://shop.malign.me/', 'the idea box'], teens: ['https://shop.malign.tech/', 'the idea box'] },
  talk: { kids: ['https://malign.me/kids-talk.html', 'their talk corner'], teens: ['https://malign.tech/teens-talk.html', 'their talk corner'] },
  books: { kids: ['https://malign.me/pip-books.html', 'Pip’s little books'], teens: ['https://malign.tech', 'the workshop'] },
  guide: { kids: [`${PIP}/map.html#kids`, 'their island of Pip’s map'], teens: [`${PIP}/map.html#teens`, 'their island of Pip’s map'] },
};
const AGES = [['kids', '🌱', 'Kids', 'under 13'], ['teens', '🔧', 'Teens', '13 to 17'],
  ['youngadults', '🌇', 'Young adults', '18 to 24'], ['adults', '🎮', 'Adults', '25 and over'],
  // Not an age: the reading size anyone can choose.
  ['larger', '🔍', 'Bigger and slower', 'for anyone']];
/** @param {'talk' | 'guide' | 'books' | 'support'} kind @param {string[]} [topics] */
const views = (kind, topics) => {
  const title = `<span class="views-now"><span aria-hidden="true">🎮</span> Adults</span> <span class="views-caret" aria-hidden="true">▴</span>`;
  const trigger = topics
    ? `<nav class="views demo-views" aria-label="Choose a view">
  <button type="button" class="view-trigger" popovertarget="reading-views">${title}</button>`
    : `<details class="views">
  <summary>${title}</summary>`;
  return `${trigger}
  <div class="views-panel"${topics ? ' id="reading-views" popover="auto"' : ''}>${topics ? `
    <button type="button" class="views-close" popovertarget="reading-views" popovertargetaction="hide" aria-label="Close"><span aria-hidden="true">✕</span></button>` : ''}
    <h2>Who’s looking?</h2>
    <p>These pages are for adults, 18 and over. Switch the view, and Pip takes you to the matching page:</p>
    <ul>
${AGES.map(([key, icon, name, who]) => {
    const slow = key === 'larger' ? '1' : '0';
    const same = '?slow=' + slow + (topics && slow === '1' ? '#larger' : '');
    const [href, label] = VIEWS[kind][key] || (key === 'youngadults' ? [`${PIP}/rooftop.html`, 'Pip’s rooftop'] : null) || [same, ''];
    const action = label ? 'To ' + label : slow === '1' ? 'Larger text' : 'Standard text';
    if (topics && !label) {
      // Only a published section can be carried into a fresh tab. The URL fragment is
      // invisible to the server, so CSS exposes the one matching pair of plain links.
      const option = (/** @type {string} */ id) => `<a class="views-to" href="?slow=${slow}#${id}" data-slow="${slow}" data-section="${id}">${action}</a>`;
      return `      <li class="views-age view-choice" data-mode="${slow}"><span aria-hidden="true">${icon}</span><b>${name}</b><small>${who}</small>
        <a class="views-to" href="${same}" data-slow="${slow}">${action}</a>
        ${topics.map(option).join('\n        ')}
      </li>`;
    }
    return `      <li><a class="views-age" href="${href}"${label ? '' : ` data-slow="${slow}"`}><span aria-hidden="true">${icon}</span><b>${name}</b><small>${who}</small><span class="views-to">${action}</span></a></li>`;
  }).join('\n')}
    </ul>
  </div>
${topics ? '</nav>' : '</details>'}`;
};

// The birth-year question (public/age-door.js) in front of every patron's and senator's page, word for word as on the forum's page.
const DOOR_HEAD = `<link rel="stylesheet" href="age-door.css">
<noscript><link rel="stylesheet" href="age-door-open.css"></noscript>
<script type="module" src="age-door.js"></script>
`;
const DOOR = readFileSync(new URL('../public/forum.html', import.meta.url), 'utf8').match(/<section class="age-door"[\s\S]*?<\/section>\n/)?.[0] || '';
if (!DOOR) throw new Error('public/forum.html has no birth-year question.');

// The patrons' pages: one for each seat that has a patron, and one page with all of them.
const withPatron = SEATS.filter((seat) => seat.patron);
/** @param {{ file: string, title: string, description: string, body: string, crumbs?: string, script?: string }} p */
const patronPage = (p) => `<!doctype html>
<html lang="en" data-theme="night">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.description)}">
${preview(p)}
<meta name="author" content="R.P.T.P">
<meta name="theme-color" content="#1F5FA8">
<link rel="icon" href="icons/favicon-32.png" type="image/png">
<link rel="stylesheet" href="styles.css">
<link rel="stylesheet" href="views.css">
<link rel="stylesheet" href="demo.css">
<link rel="stylesheet" href="lands.css">
${DOOR_HEAD}</head>
<!-- Written by node scripts/community-demo.mjs from public/patrons.js and public/governance.js: do not edit by hand. -->
<body class="demo-body" data-place="temple" data-page="patrons">
${DOOR}<main class="demo patrons">
  <header class="demo-top">
    <a class="demo-brand" href="./"><img src="wolf.svg" alt="" width="40" height="40"> PIP the Bot LLM</a>
    <details class="demo-more">
      <summary>More links</summary>
      <nav class="demo-tabs" aria-label="The community">
      <a href="community.html">Community</a><a href="forum.html">💬 Forum</a><a href="wiki.html">📖 Guide</a><a href="senate.html">🏛️ Senate</a><a href="patrons.html"${p.title.startsWith('The patrons') ? ' aria-current="page"' : ''}>🏛️ Patrons</a>
      <a class="views-regular" href="${PIP}/map.html#adults" rel="noreferrer">🗺️ Pip’s map</a>
      <a class="views-large" href="${PIP}/map.html?slow=1#adults" rel="noreferrer">🗺️ Pip’s map</a>
      <a class="views-regular" href="https://raven.gameoflife.digital/" rel="noreferrer">Project map</a>
      <a class="views-large" href="https://crypto.gameoflife.digital/" rel="noreferrer">Project map</a>
      <a class="views-regular" href="https://raven.gameoflife.digital/roadmap.html" rel="noreferrer">Roadmap</a>
      <a class="views-large" href="https://crypto.gameoflife.digital/roadmap.html" rel="noreferrer">Roadmap</a>
      </nav>
    </details>
    ${siteMenu('community', false, 'patrons.html')}
  </header>
  <nav class="p-crumbs" aria-label="You are here"><ol><li><a href="community.html">💬 Community</a></li>${p.crumbs ? `<li><a href="patrons.html">🏛️ The patrons</a></li><li><span aria-current="page">${esc(p.crumbs)}</span></li>` : '<li><span aria-current="page">🏛️ The patrons</span></li>'}</ol></nav>
${p.body}
  <footer class="demo-foot">
    <p>The patrons are figures of the old Greek stories, chosen in the DAO’s Charter to watch over a field. A patron is a story, not a member: no patron has a vote. Nothing on this page is sent anywhere.</p>
    <p class="codes-sign"><img class="wolf" src="wolf.svg" width="44" height="44" alt="A wolf’s head drawn in square cells, R.P.T.P’s mark"> R.P.T.P 🙏❤️</p>
  </footer>
</main>
${views('guide')}
<script type="module" src="turn.js"></script>${p.script ? `
<script type="module" src="${p.script}"></script>` : ''}
</body>
</html>
`;
const patronIndex = () => patronPage({
  file: 'patrons.html',
  title: 'The patrons of the Senate · PIP the Bot LLM',
  description: `The patrons of the DAO's Senate: ${withPatron.length} figures of the old Greek stories, each watching over a field of human life, each with a page of its own and a letter from the Raven.`,
  body: `  <p class="p-kicker">The Senate’s 27 seats</p>
  <h1>The patrons</h1>
  <div class="pl-land" aria-hidden="true"></div>
  <p class="soft">Each seat of the Senate stands for a field of human life. Where a figure of the old stories truly fits, the Charter gives the seat a patron: ${withPatron.length} of the 27 have one. The others stay without, on purpose, until a fitting story is found; the seat for faiths and beliefs has none because it stands for every faith and for none.</p>
  <ol class="p-grid">
${withPatron.map((seat) => `    <li><a class="p-card" href="patron-${seat.key}.html"><span class="p-medal" aria-hidden="true">${PATRONS[seat.key].icon}</span><b>${esc(seat.patron || '')}</b><small>${esc(PATRONS[seat.key].title)}</small><span class="p-seat">${esc(seat.name)}</span></a></li>`).join('\n')}
  </ol>
  <p class="actions"><a class="btn" href="wiki.html#seats">All 27 seats in the guide</a> <a class="btn" href="forum.html#rooms">The field rooms</a></p>`,
});
/** A plain YouTube link, checked here so a typo never reaches the page. @param {string} href */
const youtube = (href) => {
  const url = new URL(href);
  if (url.protocol !== 'https:' || url.hostname !== 'www.youtube.com' || url.username || url.password) throw new Error(`not an official YouTube link: ${href}`);
  return esc(url.href);
};
// Euterpe's shelves: the maker's artists by genre (crossroads/artists.js) with their official YouTube links
// (public/listening.js). The links sit in a <template> until the birth-year question is answered for this visit
// (listening-gate.js); nothing is embedded, played or remembered.
const listening = () => {
  for (const shelf of SHELVES) for (const a of shelf.artists) if (!LISTENING[a.key]) throw new Error(`no listening links for ${a.key}`);
  const shelves = SHELVES.map((shelf) => `      <details class="p-shelf"><summary>${esc(shelf.genre)}<small>${shelf.artists.length} artists</small></summary>
      <ul class="p-listen">
${shelf.artists.map((a) => { const l = LISTENING[a.key]; return `        <li><b>${esc(a.name)}</b> <a href="${youtube(l.channel)}" rel="noreferrer noopener">Official channel</a>${l.songs.map((song) => ` · <a href="${youtube(song.url)}" rel="noreferrer noopener">${esc(song.title)}</a>`).join('')}</li>`; }).join('\n')}
      </ul></details>`).join('\n');
  return `
  <section class="p-box" id="listening" aria-labelledby="listening-title">
    <h2 id="listening-title">The maker’s shelves: official listening</h2>
    <p>The artists the maker keeps coming back to, by genre, with a song from each one’s own YouTube channel. These are plain links: they open YouTube, where YouTube’s own privacy policy applies. Nothing plays on this page.</p>
    <p class="soft">A dedication from the maker of the game. Nobody named here takes part in it or stands behind it.</p>
    <noscript><p>Turn on JavaScript to confirm your age and show the links for this visit.</p></noscript>
    <template id="listening-shelves">
${shelves}
    </template>
    <div id="listening-links"></div>
  </section>`;
};

/** @param {(typeof SEATS)[number]} seat @param {number} i */
const onePatron = (seat, i) => {
  const who = seat.patron || '', pat = PATRONS[seat.key], room = ROOMS[seat.key];
  const prev = withPatron[(i + withPatron.length - 1) % withPatron.length], next = withPatron[(i + 1) % withPatron.length];
  return patronPage({
    file: `patron-${seat.key}.html`,
    crumbs: who,
    ...(seat.key === 'music' ? { script: 'listening-gate.js' } : {}),
    title: `${who}, patron of ${seat.name} · PIP the Bot LLM`,
    description: `${who}, ${pat.title.toLowerCase()}, the patron of the Senate's seat for ${seat.name}: ${pat.why}`,
    body: `  <p class="p-kicker">The patrons · ${i + 1} of ${withPatron.length} · seat ${SEATS.indexOf(seat) + 1} of ${SEATS.length}</p>
  <header class="p-hero">
    <span class="p-medal big" aria-hidden="true">${pat.icon}</span>
    <div><h1>${esc(who)}</h1><p class="p-title">${esc(pat.title)}</p><p class="p-seat">Patron of <b>${esc(seat.name)}</b></p></div>
  </header>
  <div class="pl-land" aria-hidden="true"></div>
  <section class="p-box" aria-labelledby="why-title">
    <h2 id="why-title">Why ${esc(who)} watches over this field</h2>
    <p>${esc(pat.why)}</p>${pat.see ? `
    <p><a href="${pat.see}">${seat.key === 'music' ? 'Pip’s music page, the shrine for Saul' : `${esc(who)}’s page among the muses`}</a></p>` : ''}
  </section>
  <section class="p-box p-letter" aria-labelledby="letter-title">
    <h2 id="letter-title">A letter, from one myth to another</h2>
    <p>${esc(pat.letter)}</p>
    <p class="p-from">— the Raven, R.P.T.P 🙏❤️</p>
  </section>${seat.key === 'music' ? listening() : ''}
  <section class="p-box" aria-labelledby="room-title">
    <h2 id="room-title">${room.icon} The room</h2>
    <p><b>Pip asks:</b> ${esc(room.ask)}</p>
    <p><b>Beep, the other side:</b> ${esc(room.other)}</p>
    <p class="soft">Both written by AI to start the talk.</p>
    <p class="actions"><a class="btn" href="forum.html#room-${seat.key}">Open the room in the forum</a> <a class="btn" href="${senatorFile(seat.key)}">Meet the seat’s senator</a> <a class="btn" href="wiki.html#field-${seat.key}">Read the field in the wiki</a></p>
  </section>
  <nav class="p-bar" aria-label="The patrons">
    <a class="p-prev" href="patron-${prev.key}.html"><span aria-hidden="true">‹</span> ${esc(prev.patron || '')}</a>
    <a class="p-all" href="patrons.html" aria-label="All the patrons"><span aria-hidden="true">🏛️</span></a>
    <a class="p-next" href="patron-${next.key}.html">${esc(next.patron || '')} <span aria-hidden="true">›</span></a>
  </nav>`,
  });
};

// The Senate's pages: the chamber and one page for each seat's senator. The same parts as senate-page.js draws in the
// reader's language (public/senate.js), here in English, so the pages work with no script.
/** @param {{ file: string, title: string, description: string, seat?: string, body: string }} p */
const senatePage = (p) => `<!doctype html>
<html lang="en" data-theme="night">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="referrer" content="no-referrer">
<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.description)}">
${preview(p)}
<meta name="author" content="R.P.T.P">
<meta name="theme-color" content="#1F5FA8">
<link rel="icon" href="icons/favicon-32.png" type="image/png">
<link rel="stylesheet" href="styles.css">
<link rel="stylesheet" href="views.css">
<link rel="stylesheet" href="demo.css">
<link rel="stylesheet" href="lands.css">
${DOOR_HEAD}</head>
<!-- Written by node scripts/community-demo.mjs from public/senate.js and public/governance.js: do not edit by hand. -->
<body class="demo-body" data-place="temple" data-page="senate"${p.seat ? ` data-seat="${p.seat}"` : ''}>
${DOOR}<main class="demo patrons senate">
  <header class="demo-top">
    <a class="demo-brand" href="./"><img src="wolf.svg" alt="" width="40" height="40"> PIP the Bot LLM</a>
    <label class="s-language" hidden><span aria-hidden="true">🌐</span> <select id="senate-language" aria-label="Language"></select></label>
    <details class="demo-more">
      <summary>More links</summary>
      <nav class="demo-tabs" aria-label="The community">
      <a href="community.html">Community</a><a href="forum.html">💬 Forum</a><a href="wiki.html">📖 Guide</a><a href="senate.html"${p.seat ? '' : ' aria-current="page"'}>🏛️ Senate</a><a href="patrons.html">🏛️ Patrons</a><a href="dao.html">DAO</a>
      <a class="views-regular" href="${PIP}/map.html#adults" rel="noreferrer">🗺️ Pip’s map</a>
      <a class="views-large" href="${PIP}/map.html?slow=1#adults" rel="noreferrer">🗺️ Pip’s map</a>
      <a class="views-regular" href="https://raven.gameoflife.digital/roadmap.html" rel="noreferrer">Roadmap</a>
      <a class="views-large" href="https://crypto.gameoflife.digital/roadmap.html" rel="noreferrer">Roadmap</a>
      </nav>
    </details>
    ${siteMenu('community', false, 'senate.html')}
  </header>
  <div id="senate-main">
${p.body}
  </div>
  <footer class="demo-foot">
    <p id="senate-foot">${esc(SENATE_WORDS.footer)}</p>
    <p class="codes-sign"><img class="wolf" src="wolf.svg" width="44" height="44" alt="A wolf’s head drawn in square cells, R.P.T.P’s mark"> R.P.T.P 🙏❤️</p>
  </footer>
</main>
${views('guide')}
<script type="module" src="turn.js"></script>
<script type="module" src="senate-page.js"></script>
</body>
</html>
`;
/** @param {import('../public/senate.js').Part[]} parts */
const body = (parts) => parts.map((part) => `  ${toHtml(part)}`).join('\n');
const senateIndex = () => senatePage({
  file: 'senate.html',
  title: 'The Senate · PIP the Bot LLM',
  description: `The DAO's Senate: ${SEATS.length} seats, one for each field of human life. Each seat has a senator's page with its forum room and its place in the wiki.`,
  body: body(senateParts()),
});
/** @param {(typeof SEATS)[number]} seat */
const oneSenator = (seat) => senatePage({
  file: senatorFile(seat.key),
  seat: seat.key,
  title: `${seat.name} · Senator · PIP the Bot LLM`,
  description: `The Senate's seat for ${seat.name}: what its senator does, how to stand, and where the field talks.`,
  body: body(senatorParts(seat.key)),
});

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
  const board = fill(read('forum.html'), 'header', headers('forum'));
  const forum = fill(fill(board, 'topics', topics(board)), 'rooms', rooms());
  const books = fill(fill(read('books.html'), 'catalogue', catalogue()), 'print', printList());
  const wiki = fill(read('wiki.html'), 'header', headers('wiki'));
  const guide = fill(fill(fill(wiki, 'seats', seats()), 'stations', stations()), 'people', people());
  // Page sections are the single source for the script-free topic switch. Leave the
  // fallback views and the body’s #larger target out of this list.
  const sections = (/** @type {string} */ html) => [...html.slice(html.indexOf('<main'), html.indexOf('</main>')).matchAll(/ id="([a-z][a-z0-9-]*)"/g)].map(m => m[1]);
  const roomsList = sections(forum), articles = sections(guide);
  const rules = [...new Set([...roomsList, ...articles])].map(id =>
    `body:has(#${id}:target) .view-choice [data-section="${id}"]`);
  return {
    'forum.html': fill(forum, 'views', views('talk', roomsList)),
    'wiki.html': fill(guide, 'views', views('guide', articles)),
    'demo-topics.css': `/* Generated by node scripts/community-demo.mjs. Only known reading destinations. */
body:has(.demo:target, .demo :target) .view-choice a:not([data-section]) { display: none; }
${rules.join(',\n')} { display: block; }
`,
    'community.html': fill(read('community.html'), 'views', views('talk')),
    'books.html': fill(books, 'views', views('books')),
    'support.html': fill(read('support.html'), 'views', views('support')),
    'patrons.html': patronIndex(),
    ...Object.fromEntries(withPatron.map((seat, i) => [`patron-${seat.key}.html`, onePatron(seat, i)])),
    'senate.html': senateIndex(),
    ...Object.fromEntries(SEATS.map((seat) => [senatorFile(seat.key), oneSenator(seat)])),
  };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [name, html] of Object.entries(demos())) writeFileSync(new URL(`../public/${name}`, import.meta.url), html);
  console.log('public/forum.html and public/wiki.html filled; the patrons\' and the Senate\'s pages written.');
}
