// The Senate and the common life: elections with sealed ballots, letters, the brake, the Games of Life, grants, honours.
import { $, ask, begin, block, el, nice, page, press, replace } from './keplr.js';
import { NAMELESS, form, opened, openSealed, remembers, sealed } from './forms.js';

let seen = null; // the last answer to "look"
let ahead = 0;
const now = () => Date.now() / 1000 + ahead;
const count = (n) => n.toLocaleString('en');
const plural = (n, one, more) => count(n) + ' ' + (n === 1 ? one : more);
function until(then) {
  const s = Math.max(0, Math.round(then - now()));
  return s < 90 ? s + ' seconds' : s < 5400 ? Math.round(s / 60) + ' minutes' : s < 172800 ? Math.round(s / 3600) + ' hours' : Math.round(s / 86400) + ' days';
}
const time = (s) => new Date(s * 1000).toLocaleString('en-GB', seen.daySeconds < 86400 ? { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'long', year: 'numeric' });
const terms = (n) => (n === 0 ? 'the founding term' : 'term ' + n);
const short = (a) => a.slice(0, 12) + '…' + a.slice(-6);
const quiet = (textContent) => el('p', { className: 'quiet', textContent });
const small = (textContent) => el('p', { className: 'quiet small', textContent });
const none = (textContent) => el('li', { className: 'block quiet', textContent });
const button = (textContent, onclick, className = '') => el('button', { textContent, onclick, className });

/** Who an address is, as far as the Senate knows. */
function name(address) {
  if (address === page.me?.address) return 'You';
  if (address === seen.senate.founder) return 'The Founder';
  return [...seen.senate.seats.map((s) => s.holder), ...seen.senate.elections.flatMap((e) => e.candidates)].find((x) => x?.addr === address)?.name ?? short(address);
}
function acts(...buttons) {
  const all = buttons.filter(Boolean);
  return page.me && all.length ? el('div', { className: 'acts' }, ...all) : null;
}
const stages = (names, at) => el('ol', { className: 'stages' }, ...names.map((textContent, i) => {
  const li = el('li', { textContent, className: i < at ? 'done' : i === at ? 'now' : '' });
  if (i === at) li.setAttribute('aria-current', 'step');
  return li;
}));
const card = (...children) => el('li', { className: 'block proposal' }, ...children);

// ---------- elections ----------

const OCCASIONS = { term: 'The election of a whole Senate', empty_seat: 'A by-election for an empty seat', censure: 'The election after a censure' };
const running = (e, seat) => e.candidates.filter((c) => c.seat === seat && !c.stood_down);
const onPaper = (e, seat) => {
  const two = e.vote === 2 ? e.results.find((r) => r.seat === seat)?.runoff ?? [] : null;
  return running(e, seat).filter((c) => (two ? two.includes(c.number) : c.endorsements >= c.needed));
};
const ballot = (e) => ({ vote: 'election', id: e.id, stage: e.vote });

function says(e) {
  switch (e.state) {
    case 'soon': return 'Candidates can stand in ' + until(e.opens) + ', on ' + time(e.opens) + '.';
    case 'nominations': return 'Members stand for a seat and back each other for ' + until(e.closes) + ' more. Then the vote opens.';
    case 'voting': return e.vote === 2 ? 'The runoff between the two best is open for ' + until(e.runoff_ends) + ' more.' : 'The vote is open for ' + until(e.votes_end) + ' more. Nobody can see what is on a ballot until the vote is closed.';
    case 'opening': return 'The vote is closed. Everyone opens their own ballot within ' + until(e.vote === 2 ? e.runoff_opened_by : e.opened_by) + '. One that stays closed does not count.';
    case 'ready': return 'The outcome is certain. Anyone can have it counted.';
    default: return 'Counted.' + (e.takes_seat > now() ? ' The winners sit down in ' + until(e.takes_seat) + '.' : '');
  }
}

function fillPaper(e) {
  const seats = e.seats.filter((s) => onPaper(e, s).length);
  const papers = seats.map((s) => {
    const tick = (value, words) => el('label', { className: 'tick' }, el('input', { type: 'checkbox', name: 'seat' + s, value }), el('span', { textContent: words }));
    const box = el('fieldset', { className: 'paper' }, el('legend', { textContent: 'Seat ' + s + ': ' + seen.senate.seats[s - 1].name }),
      ...onPaper(e, s).map((c) => tick(c.number, c.name)), e.vote === 2 ? null : tick('none', 'None of them'));
    box.onchange = ({ target }) => { // "none" stands alone, and a runoff takes one of the two
      if (target.checked) for (const other of box.querySelectorAll('input')) if (other !== target && (e.vote === 2 || target.value === 'none' || other.value === 'none')) other.checked = false;
    };
    return box;
  });
  form({
    title: e.vote === 2 ? 'Your ballot for the runoff' : 'Your ballot',
    words: (e.vote === 2 ? 'One of the two for each seat.' : 'Tick everyone you find fit, as many as you like.') + ' It goes out sealed. Until the vote closes you can hand in another one, and the last one counts. A seat without a tick is left out.' + (seen.nameless ? ' ' + NAMELESS : ''),
    more: papers,
    write: () => {
      const marks = seats.flatMap((s, i) => {
        const ticked = [...papers[i].querySelectorAll(':checked')].map((x) => x.value);
        return ticked.length ? [s + '=' + ticked.filter((v) => v !== 'none').join(',')] : [];
      });
      if (!marks.length) throw new Error('This ballot is empty. Tick someone, or “None of them”.');
      return sealed(ballot(e), marks.join(';'));
    },
  });
}

function stand(e) {
  form({
    title: 'Stand for a seat',
    words: 'Other members have to back you before you are on the paper. A senator cannot run a validator or receive a grant. What you write here stays on the chain.',
    fields: [
      { name: 'seat', label: 'Which seat?', kind: 'choice', options: e.seats.map((n) => [n, n + ': ' + seen.senate.seats[n - 1].name]) },
      { name: 'name', label: 'The name people know you by', small: 'It can be a pen name. Everyone can read it for ever', most: 60 },
      { name: 'text', label: 'What do you stand for?', kind: 'long', most: 2000 },
      { name: 'link', label: 'A link to more', small: 'You can leave this empty', free: true },
    ],
    write: (f) => [{ do: 'stand', id: e.id, ...f, seat: Number(f.seat) }, 'You stand for a seat'],
  });
}

function electionCard(e) {
  const me = page.me?.address;
  const shown = e.shown || (e.handed && opened(ballot(e)));
  const second = e.vote === 2 || e.results.some((r) => r.runoff?.length);
  const names = ['Candidates', 'Vote', 'Ballots open', ...(second ? ['Runoff', 'Its ballots open'] : []), 'Count'];
  const at = { soon: -1, nominations: 0, voting: e.vote === 2 ? 3 : 1, opening: e.vote === 2 ? 4 : 2 }[e.state] ?? names.length - 1;
  const li = card(small('Election ' + e.id + ' · ' + (e.takes_seat ? '' : 'the rest of ') + terms(e.term)), el('h3', { textContent: OCCASIONS[e.occasion] || 'An election' }),
    e.state === 'counted' ? null : stages(names, at), el('p', { textContent: says(e) }));
  if (e.sealed[0]) li.append(quiet(plural(e.sealed[0], 'ballot', 'ballots') + ' came in' + (e.state === 'voting' && e.vote === 1 ? ' so far' : ', ' + count(e.opened[0]) + ' opened') + '.' + (e.sealed[1] ? ' In the runoff ' + count(e.sealed[1]) + ' came in, ' + count(e.opened[1]) + ' opened.' : '')));
  const lots = e.lots.filter((l) => !l.drawn);
  for (const l of lots) li.append(el('p', { textContent: 'Two or more have the same number of votes. A public number that nobody knows beforehand breaks the tie' + (l.round_at > now() ? ', in ' + until(l.round_at) : '') + '.' }));
  const row = acts(
    e.state === 'nominations' && seen.member && !e.candidates.some((c) => c.addr === me && !c.stood_down) && button('Stand for a seat', () => stand(e), 'go'),
    e.state === 'voting' && e.may && e.seats.some((s) => onPaper(e, s).length) && button(e.handed ? 'Hand in another ballot' : 'Fill in your ballot', () => fillPaper(e), 'go'),
    e.state === 'opening' && e.handed && !shown && button('Open my ballot', openSealed(ballot(e)), 'go'),
    ...lots.filter((l) => l.round_at <= now()).map((l) => button('Break the tie', press({ do: 'draw_election', id: e.id, stage: l.stage }, 'The tie is broken'), 'go')),
    e.state === 'ready' && button('Count it', press({ do: 'count', id: e.id }, 'Counted'), 'go'));
  if (row) li.append(row);
  if (page.me && e.state === 'voting' && !e.may) li.append(quiet('Your vote counts in votes that open after you have been a member long enough.'));
  else if (e.handed && !shown && ['voting', 'opening'].includes(e.state)) li.append(quiet('Your sealed ballot is in.' + (remembers(ballot(e)) ? ' This browser knows what is on it.' : ' It was sealed somewhere else, and only that browser or program can open it.')));
  else if (e.state === 'opening' && shown) li.append(quiet('Your ballot is open and counts.'));

  const filled = e.seats.filter((s) => running(e, s).length);
  for (const s of filled) {
    const r = e.results.find((x) => x.seat === s);
    const all = running(e, s);
    const end = r?.state === 'won' ? ' · ' + (all.find((c) => c.number === r.won)?.name ?? '') + ' won' : r?.state === 'empty' && ['ready', 'counted'].includes(e.state) ? ' · nobody won' : '';
    const box = el('details', { open: filled.length < 4 || e.state === 'nominations' }, el('summary', { textContent: 'Seat ' + s + ': ' + seen.senate.seats[s - 1].name + ' · ' + plural(all.length, 'candidate', 'candidates') + end }));
    if (r?.ballots && e.state !== 'nominations') box.append(el('div', { className: 'count' }, ...all.filter((c) => c.endorsements >= c.needed).flatMap((c) => {
      const again = r.runoff_ballots && r.runoff?.includes(c.number);
      const bar = el('i', { className: 'yes' });
      bar.style.setProperty('--w', (100 * (again ? c.runoff_votes : c.approvals)) / (again ? r.runoff_ballots : r.ballots) + '%');
      return [el('span', { textContent: c.name }), bar, el('b', { textContent: again ? c.runoff_votes : c.approvals })];
    })));
    box.append(el('ul', { className: 'people' }, ...all.map((c) => el('li', {}, el('h4', { textContent: c.name }), el('p', { textContent: c.statement }), c.link ? small(c.link) : null,
      small(short(c.addr) + (c.addr === me ? ' · you' : '') + (e.state === 'nominations' ? ' · ' + c.endorsements + ' of ' + c.needed + ' members back them' : '')),
      e.state !== 'nominations' ? null : c.addr === me ? acts(button('Stand down', press({ do: 'stand_down', id: e.id }, 'You stood down')))
        : c.backed ? quiet('You back them') : seen.votes ? acts(button('Back ' + c.name, press({ do: 'endorse_candidate', id: e.id, to: c.addr }, 'You back ' + c.name), 'go')) : null))));
    li.append(box);
  }
  if (!filled.length && e.state !== 'soon') li.append(quiet('Nobody stands yet. A seat without a winner stays empty until the next election.'));
  return li;
}

// ---------- the Senate's work ----------

const write = (what) => form({
  title: { petition: 'Write to the Senate', agenda: 'An agenda', report: 'A report' }[what],
  words: what === 'petition' ? 'You can have one letter waiting at a time. Everyone can read it, so write nothing private.' : 'Everyone can read it, and it stays on the chain.',
  fields: [{ name: 'text', label: what === 'petition' ? 'What do you ask?' : 'What does it say?', kind: 'long', most: what === 'petition' ? 2000 : 4000 }, { name: 'link', label: 'A link to more', small: 'You can leave this empty', free: true }],
  write: (f) => (what === 'petition' ? [{ do: 'petition', ...f }, 'The Senate has your letter'] : [{ do: 'publish', choice: what, ...f }, 'Published']),
});

function showWork(s) {
  replace($('letters'), s.petitions.length ? s.petitions.map((p) => card(small('Letter ' + p.id + ' · ' + name(p.by) + ' · ' + time(p.at)), el('p', { textContent: p.text }), p.link ? small(p.link) : null,
    p.answer ? el('p', { className: 'does', textContent: name(p.answer.by) + ' answered: ' + p.answer.text }) : quiet(p.due > now() ? 'The Senate has ' + until(p.due) + ' to answer.' : 'The time for an answer is over. Everyone can see that none came.'),
    s.steers && !p.answer ? acts(button('Answer it', () => form({ title: 'Answer letter ' + p.id, words: p.text, fields: [{ name: 'text', label: 'The answer', kind: 'long', most: 2000 }], write: (f) => [{ do: 'answer_petition', id: p.id, text: f.text }, 'Answered'] }), 'go')) : null))
    : [none('Nobody has written yet.')]);
  replace($('write'), page.me && seen.member ? [button('Write to the Senate', () => write('petition'), 'raised')] : []);
  replace($('papers'), [...(s.steers ? [card(quiet('You speak for the Senate.'), acts(button('Publish an agenda', () => write('agenda')), button('Publish a report', () => write('report'))))] : []),
    ...(s.papers.length ? s.papers.map((p) => card(small((p.paper === 'agenda' ? 'Agenda' : 'Report') + ' · ' + name(p.by) + ' · ' + time(p.at)), el('p', { textContent: p.text }), p.link ? small(p.link) : null)) : [none('Nothing is published yet.')])]);
  const early = s.pause.next_from > now();
  replace($('danger'), [card(el('h3', { textContent: s.pause.paused ? 'The game’s writes are paused' : 'The brake' }),
    quiet((s.founding ? 'The Founder' : plural(s.pause.needed, 'senator', 'senators') + ' together') + ' can stop new worlds, growth and matches for up to seven days. Votes, payments and staking always go on. Only the Assembly makes it longer.'),
    s.pause.asked.length ? el('p', { textContent: plural(s.pause.asked.length, 'senator asks', 'senators ask') + ' for a pause: ' + s.pause.asked_reason }) : null,
    s.steers ? acts(s.pause.paused ? button('End the pause', press({ do: 'lift' }, 'Your word is in'), 'go')
      : !early && button('Pause the game', () => form({ title: 'Pause the game’s writes?', words: 'New worlds, growth and matches stop for seven days, or until you end the pause.', fields: [{ name: 'text', label: 'What is the danger?', kind: 'long', most: 500 }], write: (f) => [{ do: 'pause', text: f.text }, 'Your word for a pause is in'] }), 'cancel')) : null)]);
  $('paused').hidden = !s.pause.paused;
  $('paused').textContent = s.pause.paused ? 'The game’s writes are paused for ' + until(s.pause.until) + ' more. ' + s.pause.reason : '';
}

// ---------- the common life ----------

const COLOURS = ['Red', 'Orange', 'Yellow', 'Green', 'Turquoise', 'Blue', 'Violet', 'Pink', 'White'];
const INKS = ['#E5484D', '#F2A33A', '#FFD84D', '#3E9B5F', '#3CC7C0', '#5A6BF0', '#9B5BD6', '#E86FB4', '#FBF6FF'];
const SVG = 'http://www.w3.org/2000/svg';

function picture(squares, words) {
  const svg = document.createElementNS(SVG, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 16 16', class: 'mosaic', role: 'img', 'aria-label': words, 'shape-rendering': 'crispEdges' })) svg.setAttribute(k, v);
  INKS.forEach((fill, c) => {
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('fill', fill);
    path.setAttribute('d', [...squares].flatMap((s, i) => (Number(s) === c + 1 ? ['M' + (i % 16) + ' ' + (i >> 4) + 'h1v1h-1z'] : [])).join(''));
    svg.append(path);
  });
  return svg;
}

function drawMosaic() {
  const cells = Array(256).fill(0);
  let ink = 1;
  let line = null;
  let at = 0;
  const inks = el('div', { className: 'inks', role: 'radiogroup', ariaLabel: 'Colour' }, ...INKS.map((c, i) => {
    const patch = el('span');
    patch.style.background = c;
    return el('label', { title: COLOURS[i] }, el('input', { type: 'radio', name: 'ink', checked: !i, ariaLabel: COLOURS[i], onchange: () => { ink = i + 1; } }), patch);
  }));
  const board = el('div', { className: 'board', role: 'group', ariaLabel: 'Your mosaic, sixteen by sixteen squares' });
  const put = (i, c) => {
    cells[i] = c;
    board.children[i].style.background = c ? INKS[c - 1] : '';
    board.children[i].ariaLabel = 'Row ' + ((i >> 4) + 1) + ', column ' + ((i % 16) + 1) + ': ' + (c ? COLOURS[c - 1] : 'empty');
  };
  board.append(...cells.map((_, i) => el('button', { type: 'button', tabIndex: i ? -1 : 0, onclick: (e) => { if (!e.detail) put(i, cells[i] === ink ? 0 : ink); } })));
  cells.forEach((_, i) => put(i, 0));
  const under = (e) => [...board.children].indexOf(document.elementFromPoint(e.clientX, e.clientY));
  board.onpointerdown = (e) => { const i = under(e); if (i < 0 || e.button) return; board.setPointerCapture(e.pointerId); line = cells[i] === ink ? 0 : ink; put(i, line); };
  board.onpointermove = (e) => { const i = line === null ? -1 : under(e); if (i >= 0) put(i, line); };
  board.onpointerup = board.onpointercancel = () => { line = null; };
  board.onkeydown = (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -16, ArrowDown: 16 }[e.key];
    if (!step) return;
    e.preventDefault();
    const to = at + step;
    if (to < 0 || to > 255 || (Math.abs(step) === 1 && to >> 4 !== at >> 4)) return;
    board.children[at].tabIndex = -1;
    at = to;
    board.children[at].tabIndex = 0;
    board.children[at].focus();
  };
  form({ title: 'Your mosaic', words: 'One for each member in each Games. It stays on the chain and cannot be changed.', more: [inks, board], fields: [{ name: 'title', label: 'Its title', most: 60 }],
    write: (f) => {
      if (!cells.some(Boolean)) throw new Error('This mosaic is empty.');
      return [{ do: 'mosaic', name: f.title, big: cells.join('') }, 'Your mosaic hangs'];
    } });
}

function showGames(s, c) {
  const g = c.games[0];
  const plays = page.me && seen.member && g.on;
  $('games-words').textContent = 'The Games of ' + terms(g.term) + '. ' + (g.on ? 'Open for ' + until(g.closes) + ' more.' : g.closes <= now() ? 'They closed on ' + time(g.closes) + '.' : 'They open in ' + until(g.opens) + ', on ' + time(g.opens) + ', and last ' + c.rules.games_days + ' days.') + ' Three contests, a wreath for each, and never a coin.';
  const enter = (choice, title, words) => plays ? acts(button('Enter a world', () => form({ title, words, fields: [{ name: 'world', label: 'Which world?', small: 'Its ID on this chain, 64 letters and digits' }], write: (f) => [{ do: 'enter', choice, world: f.world }, 'You are in the Games'] }), 'go')) : null;
  const ranks = (all, line) => (all.length ? all.slice(0, 5).map((x, i) => el('p', { textContent: i + 1 + '. ' + line(x) })) : [quiet('No entry yet.')]);
  replace($('contests'), [
    card(el('h3', { textContent: 'The long life' }), quiet('Whose world lives through the most generations before it settles?'), ...ranks(g.long_life, (x) => name(x.by) + ', ' + count(x.generations) + ' generations'),
      enter('long_life', 'Enter the long life', 'A world that you brought to the chain while the Games are on, and that settled. Your best one counts.')),
    card(el('h3', { textContent: 'The shared world' }), quiet('Which world do the most members grow together?'), ...ranks(g.shared_world, (x) => plural(x.members.length, 'member', 'members') + ', ' + count(x.generations) + ' generations, world ' + x.world.slice(0, 6)),
      enter('shared_world', 'Enter the shared world', 'A world that you helped to grow while the Games are on. Everyone who grew it shares the wreath.')),
    card(el('h3', { textContent: 'The mosaics' }), quiet('Sixteen by sixteen squares. Members say which ones they like, as many as they want.' + (g.mosaics.length ? '' : ' No mosaic hangs yet.')),
      g.tie ? el('p', { textContent: 'Two or more lead. A public number breaks the tie.' }) : null,
      acts(plays && !g.mosaics.some((m) => m.by === page.me.address) && button('Make a mosaic', drawMosaic, 'go'), g.tie && g.tie[1] <= now() && button('Break the tie', press({ do: 'draw_games', id: g.term }, 'The tie is broken'), 'go'))),
  ]);
  replace($('mosaics'), g.mosaics.toSorted((a, b) => a.struck - b.struck || b.approvals - a.approvals || a.id - b.id).map((m) => {
    const liked = g.approved?.includes(m.id);
    const entries = liked ? g.approved.filter((n) => n !== m.id) : [...(g.approved || []), m.id];
    return el('li', {}, m.struck ? el('p', { className: 'block quiet', textContent: 'A jury took it down' }) : picture(m.squares, m.title + ', a mosaic'),
      el('h4', { textContent: m.struck ? 'Mosaic ' + m.id : m.title }), small('by ' + name(m.by) + ' · liked by ' + count(m.approvals) + (g.best_mosaic === m.id ? ' · the wreath' : '')),
      plays && !m.struck && m.by !== page.me.address ? acts(button(liked ? 'Take it back' : 'I like it', press({ do: 'approve', entries }, liked ? 'Taken back' : 'You like it'), liked ? '' : 'go'),
        seen.votes && button('Report', () => form({ title: 'Ask a jury about it?', words: 'A jury decides whether it keeps the rules. If it does not, it is taken down.', write: () => [{ do: 'open_case', matter: { mosaic: { term: g.term, entry: m.id } } }, 'The case is open'] }))) : null);
  }));
}

function grantSays(g) {
  if (g.stage === 'working') return now() > g.due ? 'The year is over and no work was published. Anyone can send the second half back to the treasury.' : 'The first half is paid. The work is due in ' + until(g.due) + '.';
  if (g.stage === 'published') return g.objections_until > now() ? 'The work is published. Members may object for ' + until(g.objections_until) + ' more. If nobody does, the second half follows.' : 'Nobody objected. Anyone can have the second half paid.';
  return { judged: 'A jury looks at whether the work was done.', paid: 'The work is done and paid.' }[g.stage] || 'The second half went back to the treasury.';
}

function showGrants(s, c) {
  replace($('grants'), c.grants.length ? c.grants.map((g) => card(small('Grant ' + g.id + ' · seat ' + g.seat + ', ' + s.seats[g.seat - 1].name), el('h3', { textContent: g.purpose }),
    el('p', { textContent: nice(g.amount) + ' DUKT to ' + name(g.to) }), g.link ? el('p', { className: 'does', textContent: g.link }) : null, quiet(grantSays(g)),
    acts(g.to === page.me?.address && ['working', 'published'].includes(g.stage) && button(g.stage === 'working' ? 'Publish the work' : 'Correct the link', () => form({ title: 'Publish the work', words: g.purpose + '. Members have a week to look at it and to object.', fields: [{ name: 'link', label: 'Where can everyone find it?', small: 'A web address' }], write: (f) => [{ do: 'deliver', id: g.id, link: f.link }, 'Your work is published'] }), 'go'),
      ((g.stage === 'published' && g.objections_until <= now()) || (g.stage === 'working' && g.due < now())) && button('Settle it', press({ do: 'settle', id: g.id }, 'Settled'), 'go'),
      g.stage === 'published' && g.objections_until > now() && g.to !== page.me?.address && seen.votes && button('Object', () => form({ title: 'Was this work not done?', words: 'A jury looks at the published work. If it says the work was not done, the second half goes back to the treasury.', write: () => [{ do: 'open_case', matter: { grant: { grant: g.id } } }, 'The case is open'] })))))
    : [none('No grant is given yet. A programme for a field is a proposal in the Assembly.')]);
}

function showHonours(s, c) {
  $('honours-box').hidden = !page.me;
  const line = (h, words, act) => el('li', { className: 'block row' }, el('div', {}, el('h3', { textContent: h.name }), quiet(words)), act);
  replace($('honours'), [
    ...(c.may_watch ? [line({ name: 'The watch' }, 'Whoever keeps the chain through a whole term can take an honour for it.', button('Begin the watch', press({ do: 'watch' }, 'You keep the watch'), 'go'))] : c.watching ? [none('You keep the watch in ' + terms(s.term) + '. At its end you can take the honour.')] : []),
    ...c.earned.map((h) => line(h, h.for + '. It is yours to take.', button('Take it', press({ do: 'claim', honour: h.honour, fact: h.fact }, h.name + ' is yours'), 'go'))),
    ...c.honours.map((h) => line(h, h.for + ', ' + time(h.at) + (h.ended === 'renounced' ? '. You gave it back' : h.ended ? '. A jury struck it' : ''), h.ended ? null
      : button('Give back', () => form({ title: 'Give it back?', words: '“' + h.name + '” ends for good. The record keeps that you had it and gave it back.', write: () => [{ do: 'renounce', honour: h.honour, fact: h.fact }, 'Given back'] })))),
    ...(c.honours.length + c.earned.length ? [] : [none('None yet. Sit on a jury, work for a grant, play in the Games or serve a term, and the record shows it.')]),
  ]);
}

// ---------- the page ----------

function show() {
  const s = seen.senate;
  block(seen.height);
  $('closed').hidden = Boolean(page.me);
  $('none').hidden = Boolean(s);
  $('all').hidden = !s;
  if (!s) return;
  const goesOn = (e) => e.state !== 'counted' || e.takes_seat > now(); // until its winners sit down
  const live = s.elections.filter(goesOn);
  const past = s.elections.filter((e) => !goesOn(e));
  $('term').textContent = s.founding ? 'The Founder steers until ' + time(s.term_ends) + '. Then the first Senate sits down.' : s.seated + ' of 27 seats are taken. This is ' + terms(s.term) + ', until ' + time(s.term_ends) + '.';
  replace($('seats'), s.seats.map((x) => {
    const won = live.flatMap((e) => (e.state === 'counted' ? running(e, x.seat).filter((c) => c.number === e.results.find((r) => r.seat === x.seat)?.won) : []))[0];
    const up = won ? [won] : live.flatMap((e) => (e.state === 'counted' ? [] : running(e, x.seat)));
    return el('li', { value: x.seat, className: x.holder ? 'held' : up.length ? 'run' : '' }, el('b', { textContent: x.name }),
      el('small', { textContent: x.holder ? x.holder.name + (x.holder.addr === page.me?.address ? ', that is you' : '') : up.length ? up.map((c) => c.name).join(', ') + (won ? ' won this seat' : up.length === 1 ? ' stands' : ' stand') : 'Empty' }));
  }));
  replace($('elections'), [...live.map(electionCard), ...(live.length ? [] : [none('There is no election now.')]),
    ...(s.seat && !s.founding ? [el('li', { className: 'block row' }, el('p', { textContent: 'You sit in seat ' + s.seat + '.' }), button('Give up my seat', () => form({ title: 'Give up your seat?', words: 'It becomes empty at once. If enough of the term is left, a new election fills it.', write: () => [{ do: 'resign' }, 'Your seat is free'] })))] : [])]);
  replace($('past'), past.map(electionCard));
  $('past-box').hidden = !past.length;
  showWork(s);
  if (seen.civic) {
    showGames(s, seen.civic);
    showGrants(s, seen.civic);
    showHonours(s, seen.civic);
  }
}

async function look() {
  const who = page.me?.address;
  const next = await ask('look' + (who ? '?address=' + who : ''));
  if (who !== page.me?.address) return;
  if (page.me && next.chainId !== page.me.chainId) { page.me = null; seen = null; return look(); }
  seen = next;
  ahead = seen.time - Date.now() / 1000;
  show();
}
await begin(look);
