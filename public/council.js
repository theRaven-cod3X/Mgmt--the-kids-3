// Fictional exercises for the adult DAO guide. No player, account, wallet or remote ballot.
import { el } from './elements.js';
import { FOUNDING_START } from './economy.js';
import { showViews } from './page-views.js';
import {
  RULES, SEATS, mayStand, countSeat, countRunoff, proposalStage, charterAdopted, tally,
  handoverAt, founderRole, electionCalendar,
} from './governance.js';

const DAY = 86_400_000;
const start = FOUNDING_START;
const handover = handoverAt(start);
const calendar = electionCalendar(handover);
const candidates = ['Cedar', 'Kestrel', 'Brook'];

// Four fictional approval ballots. The reader supplies the fifth. The fixed lot
// lets a reader repeat an example and is unsuitable for a real election.
/** @param {boolean} qualified @param {string[]} approvals */
export function sampleElection(qualified, approvals) {
  const names = qualified ? candidates : candidates.slice(1);
  const papers = [['Cedar', 'Kestrel'], ['Cedar', 'Brook'], ['Kestrel'], [], approvals];
  return countSeat(names, papers.map(ballot => ballot.filter(name => names.includes(name))), 'sample-approval');
}

/** @param {string[]} pair @param {string} choice */
export function sampleRunoff(pair, choice) {
  if (pair.length !== 2 || !pair.includes(choice)) throw new Error('Choose a finalist.');
  const [a, b] = pair;
  return { winner: countRunoff([a, b], [a, a, b, choice], 'sample-runoff'), tied: choice === b };
}

/** @param {string} role @param {number} endorsements @param {number} terms */
export function nomination(role, endorsements, terms) {
  const check = mayStand({ member: role !== 'guest', adult: true, endorsements,
    consecutiveTerms: terms, standingElsewhere: role === 'other' });
  if (!check.ok) return check;
  if (role === 'validator') return { ok: false, why: 'Part I bars senators from running a validator. Cedar must give up one role.' };
  return { ok: true, why: 'Cedar can stand for this seat.' };
}

/** @param {string} attendance @param {string} position @param {boolean} consent */
export function opinionNote(attendance, position, consent) {
  if (attendance === 'absent') return 'Absent. This senator missed the meeting and gave no opinion.';
  if (attendance === 'interest') return 'Interest declared. The senator works for a caption supplier and must leave this discussion. The other senators continue.';
  if (position === 'amend') return consent
    ? 'Amendment agreed with the proposer. Keep the last caption on screen until the player dismisses it, so slower readers have time.'
    : 'The proposer has not agreed. Keep the original question on the ballot.';
  if (position === 'against') return 'Against. Another control could obscure the board on a small screen.';
  return 'In favour. Readers could replay the line without restarting the game.';
}

/** @param {string} text */
const copy = text => el('p', { text });
/** @param {string} text @param {string} href */
const link = (text, href) => el('a', { text, href });
/** @param {string} text @param {() => void} onclick */
const button = (text, onclick) => el('button', { type: 'button', text, onclick });
const outcome = () => el('div', { class: 'council-note', role: 'status', 'aria-atomic': 'true' });
/** @param {string} label @param {string} title @param {...HTMLElement} children */
function panel(label, title, ...children) {
  return el('article', { class: 'panel council-panel' }, [
    el('p', { class: 'eyebrow', text: label }), el('h2', { text: title }), ...children,
  ]);
}
/** The screen of its room that shows an exercise (page-views.js). @param {string} name @param {HTMLElement} node @param {boolean} [own] */
function screen(name, node, own = true) {
  node.dataset.view = name;
  if (own) node.id = name; // the room itself already has the name of its first screen
  return node;
}
/** @param {...HTMLElement} controls */
const controls = (...controls) => el('div', { class: 'council-controls' }, controls);
/** @param {string} id @param {string} title @param {[string,string][]} choices */
function picker(id, title, choices) {
  const select = document.createElement('select');
  select.id = id;
  for (const [value, text] of choices) select.add(new Option(text, value));
  return { select, label: el('label', { class: 'council-pick' }, [title, select]) };
}
/** @param {string} text */
function check(text) {
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.autocomplete = 'off';
  return { input, label: el('label', { class: 'council-check' }, [input, text]) };
}

/** @param {string} field */
function election(field) {
  const role = picker('nominee-role', 'Cedar’s status', [
    ['member', 'Adult member'], ['guest', 'Guest'], ['other', 'Standing elsewhere'], ['validator', 'Runs a validator'],
  ]);
  const support = picker('nominee-support', 'Endorsements', [['10', '10'], ['9', '9'], ['0', '0'], ['12', '12']]);
  const terms = picker('nominee-terms', 'Terms in a row', [['0', '0'], ['1', '1'], ['2', '2']]);
  const eligibility = outcome();
  const choices = candidates.map(check);
  const results = outcome();
  const runoff = el('div', { class: 'council-runoff' });
  const final = outcome();
  function clearCount() {
    results.replaceChildren();
    runoff.replaceChildren();
    final.replaceChildren();
  }
  function qualify() {
    const verdict = nomination(role.select.value, Number(support.select.value), Number(terms.select.value));
    choices[0].input.disabled = !verdict.ok;
    if (!verdict.ok) choices[0].input.checked = false;
    eligibility.textContent = verdict.why || '';
    clearCount();
  }
  for (const p of [role, support, terms]) p.select.onchange = qualify;
  for (const { input } of choices) input.onchange = clearCount;
  qualify();
  function count() {
    clearCount();
    const vote = sampleElection(!choices[0].input.disabled, candidates.filter((_, i) => choices[i].input.checked));
    const totals = Object.entries(vote.approvals).map(([name, n]) => name + ' ' + n).join(' · ');
    const pair = vote.runoff;
    results.append(el('strong', { text: totals }), copy(vote.winner
      ? vote.winner + ' wins this example with a clear lead and more than half of the five ballots.'
      : 'No sole leader above half. The top two go to a seven-day runoff. A sample draw settles ties.'));
    if (!pair) return;
    runoff.append(el('h3', { text: 'Runoff · pick one' }),
      copy('Three sample ballots favour ' + pair[0] + ' by 2 to 1. Add the final choice.'),
      el('div', { class: 'row' }, pair.map(name => button(name, () => {
        const { winner, tied } = sampleRunoff(pair, name);
        final.textContent = tied ? 'Tied 2 to 2. The sample draw selects ' + winner + '.'
          : winner + ' wins this example, 3 to 1.';
      }))));
  }
  return panel('Fictional candidates · ' + field, 'Try a Senate election',
    copy('This rehearsal stays on this page. No nomination or vote is sent. The Assembly elects one adult for each field.'),
    el('h3', { text: 'Can Cedar stand?' }),
    copy('A candidate needs ten endorsements and can stand for only one seat. After two consecutive terms they must take a break.'),
    controls(role.label, support.label, terms.label), eligibility,
    el('h3', { text: 'Try an approval ballot' }),
    copy('Kestrel and Brook already qualify. Add a fifth ballot to four fictional ones. Choose any number of candidates, including none.'),
    el('fieldset', { class: 'council-ballot' }, [el('legend', { text: 'Approvals for ' + field }), ...choices.map(c => c.label)]),
    el('div', { class: 'row' }, [button('Count approvals', count), button('Clear ballot', () => {
      for (const choice of choices) choice.input.checked = false;
      clearCount();
    })]), results, runoff, final,
    el('small', { text: 'Real elections use secret ballots and public results. This example repeats the same draw. A real tie needs public randomness unknown in advance.' }));
}

/** @param {string} field */
function opinion(field) {
  const attendance = picker('opinion-attendance', 'Attendance', [
    ['present', 'Present'], ['interest', 'Declare a conflict'], ['absent', 'Absent'],
  ]);
  const view = picker('opinion-view', 'Position', [
    ['for', 'In favour'], ['against', 'Against'], ['amend', 'Amend the proposal'],
  ]);
  const consent = check('The proposer agrees to the amendment');
  const note = outcome();
  function explain() {
    view.select.disabled = attendance.select.value !== 'present';
    consent.label.hidden = view.select.disabled || view.select.value !== 'amend';
    if (consent.label.hidden) consent.input.checked = false;
    note.textContent = opinionNote(attendance.select.value, view.select.value, consent.input.checked);
  }
  attendance.select.onchange = view.select.onchange = consent.input.onchange = explain;
  explain();
  const { votingOpens } = proposalStage({ kind: 'ordinary', submitted: 0 }, 0);
  return panel('Sample meeting · ' + field, 'Replay a caption',
    copy('Should players be able to replay Pip’s last tutorial line? Try recording one senator’s attendance, position and reasons.'),
    controls(attendance.label, view.label), consent.label, note,
    copy('The Senate publishes its reasons and each senator’s position. The Assembly vote opens after ' +
      votingOpens / DAY + ' days even if the Senate gives no opinion.'),
    el('div', { class: 'row' }, [link('Try the Assembly vote', '#practice'), link('Read the Charter', '#constitution')]));
}

// Topic guide, in the same order as docs/CHARTER.md. The complete original and
// edition history are available beside the search, including earlier wording.
/** @type {readonly [string,string][]} */
const parts = [
  ['I. Promises that no vote can change',
    'One member, one vote. No veto. One person per seat and one seat per person. Every Senate serves three years. Members can leave at any time. No personal data on the chain. Members are adults. Democracy is free. No coins for children, sales or pay for play. Senators cannot run validators. Only the Assembly can approve new contracts.'],
  ['II. The Assembly',
    'An adult may hold one membership. Voting starts after 30 membership days and games shared on seven different days. Members who neither voted nor played for a year sleep until they return. A members’ initiative needs 1% of all members and at least ten signatures. The Senate answers petitions within 30 days.'],
  ['III. The Senate',
    'One adult represents each field. Senators publish opinions and reasons, disclose conflicts and step aside when affected. The Assembly decides. The Senate proposes continuation in its last year and reports at the end of its term.'],
  ['IV. The Founder',
    'The Founder serves in the Senate’s place during the founding term. At handover the DAO contract takes control. The Founder keeps an honorary chair and one Assembly vote. The 99 personally signed books give no governing powers.'],
  ['V. How the DAO decides',
    'The Senate has 21 days to deliberate. Voting lasts 14 days. Ordinary decisions need 10% turnout and more yes than no votes. Abstentions count for turnout. A jury of 25 reviews challenges to protected promises. Elections, recall and censure use secret ballots. Other votes are public.'],
  ['VI. Elections',
    'Nominations open 120 days before handover and close 60 days before it. Ten endorsements are required. Approval voting lasts 21 days. A runoff takes seven days. Ties are settled by lot. A vacancy with more than 180 days left triggers a by-election.'],
  ['VII. Holding the Senate to account',
    'Recall removes one senator. Censure replaces the Senate within 60 days for the rest of the same term. Both require 20% turnout and two-thirds support. Senators publish their agenda and positions.'],
  ['VIII. Worlds and their facts',
    'The draft describes a shared world as one NFT with a growing history. A jury decides proposed facts as true, false or contested. A member can appeal through an initiative. Rank pays nothing.'],
  ['IX. The dukát',
    'The proposed coin covers chain fees and staking. The Assembly decides treasury spending. The game never sells coins or rewards play with them. Only adults with wallets may receive them. Testnet coins have no monetary value.'],
  ['X. The validators and the three proofs',
    'Validators bond stake, hold an Assembly licence and replay games as proof of game. The public testnet requires at least four validators on separate machines. A senator cannot also be a validator.'],
  ['XI. Honours, grants and the Games',
    'Honours recognise service without giving extra votes. The Assembly decides field grants for work everyone can use. The Games of Life open halfway through a term and last 30 days. The prize is an olive wreath.'],
  ['XII. Emergencies',
    'Two thirds of seated senators, or the Founder in the founding term, may pause game writes to the chain for seven days. Only the Assembly can extend a pause. Voting, counting, elections and leaving remain available.'],
  ['XIII. Changing the Charter, going on, and ending',
    'Amendments and dissolution need two votes at least 30 days apart. Each needs 20% turnout and two-thirds support. A panel of 99 members drawn by lot advises between votes. Part I stays protected. Continuation comes to a vote every three years.'],
  ['XIV. The road there',
    'The draft schedules a testnet founding term from 25 April 2027 to 25 April 2030. A new chain genesis carries that term and the history of testnet worlds forward. The clock does not restart.'],
];

/** @param {string} text */
const fold = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** @param {string} query */
export function charterTopics(query) {
  const words = fold(query).trim().split(/\s+/);
  return parts.filter(([title, summary]) => {
    const seats = title.startsWith('III.') ? SEATS.map(s => s.name + ' ' + (s.patron || '')).join(' ') : '';
    const source = fold(title + ' ' + summary + ' ' + seats);
    return words.every(word => source.includes(word));
  });
}

function constitution() {
  const input = document.createElement('input');
  input.id = 'charter-search';
  input.type = 'search';
  input.autocomplete = 'off';
  input.maxLength = 100;
  const list = el('div', { class: 'charter-list' });
  const result = el('small', { role: 'status' });
  function search() {
    const found = charterTopics(input.value);
    result.textContent = found.length ? found.length + ' of ' + parts.length + ' parts'
      : 'No matching part. Try “elections”, “wallet” or “jury”.';
    list.replaceChildren(...found.map(([title, summary]) => el('details', { open: found.length <= 3 }, [
      el('summary', { text: title }), copy(summary),
      title.startsWith('III.') ? el('p', {}, link('Explore all 27 fields', '#senate')) : null,
      title.startsWith('IV.') ? el('p', {}, link('Explore the handover', '#founder')) : null,
    ])));
  }
  input.oninput = search;
  search();
  const books = document.documentElement.classList.contains('slow') ? 'books.html?slow=1#dao' : 'books.html#dao';
  return panel('Constitution · Draft for the beta', 'The Charter',
    copy('Search these short guides to all 14 parts. For the full wording, open the DAO book. Earlier editions preserve the text as it appeared then.'),
    el('div', { class: 'row' }, [
      link('Current book (PDF)', 'dao/the-dao-book.pdf'),
      link('First draft (PDF)', 'dao/the-dao-book-c18236fdcc13.pdf'),
      link('All editions', books),
    ]),
    el('label', { class: 'council-pick' }, ['Search the Charter guide', input]),
    el('div', { class: 'row' }, [result, button('Clear search', () => { input.value = ''; search(); input.focus(); })]), list);
}

const ballots = [
  { yes: 12, no: 6, abstain: 2 },
  { yes: 13, no: 7, abstain: 0 },
  { yes: 18, no: 1, abstain: 0 },
];

/** @param {number} first @param {number} second @param {number} gap @param {boolean} protectedRule */
export function amendmentResult(first, second, gap, protectedRule) {
  if (protectedRule) return 'Part I protects the three-year term. Even two unanimous votes cannot change it.';
  const a = { votes: ballots[first], at: 0, members: 100 };
  const b = { votes: ballots[second], at: gap * DAY, members: 100 };
  const outcome = charterAdopted(a, b);
  return outcome.passed
    ? 'Both votes pass. The draft allows ' + RULES.executionDelayDays.charter + ' days for review before the change takes effect.'
    : outcome.why;
}

function amendment() {
  const proposal = picker('amendment-rule', 'Proposed change', [
    ['report', 'Add a midterm report'], ['fixed', 'Extend Senate terms'],
  ]);
  /** @type {[string, string][]} */
  const examples = ballots.map(({ yes, no, abstain }, i) => [String(i), yes + ' yes, ' + no + ' no, ' + abstain + ' abstain']);
  const first = picker('amendment-first', 'First count', examples);
  const second = picker('amendment-second', 'Second count', examples);
  const gap = picker('amendment-gap', 'Days between counts', [['30', '30'], ['29', '29'], ['45', '45']]);
  const result = outcome();
  function count() {
    const fixed = proposal.select.value === 'fixed';
    first.select.disabled = second.select.disabled = gap.select.disabled = fixed;
    const one = Number(first.select.value), two = Number(second.select.value);
    result.replaceChildren();
    if (!fixed) {
      const summary = [one, two].map(i => tally('charter', ballots[i], 100).passed ? 'passes' : 'fails');
      result.append(el('strong', { text: 'First count ' + summary[0] + ' · Second count ' + summary[1] }));
    }
    result.append(copy(amendmentResult(one, two, Number(gap.select.value), fixed)));
  }
  for (const p of [proposal, first, second, gap]) p.select.onchange = count;
  count();
  return panel('Fictional votes · Parts I, V and XIII', 'Try an amendment',
    copy('In this example 100 members are eligible and awake. Each vote needs 20 participants and at least two thirds of the yes and no votes. Abstentions count toward turnout.'),
    controls(proposal.label, first.label),
    copy('Between the votes, 99 members drawn by lot publish their advice. The Assembly decides again at least 30 days after the first vote.'),
    controls(gap.label, second.label), result);
}

/** @param {number} at */
export function handoverStatus(at) {
  if (at < start) return { phase: 'Before the founding term', role: null };
  const role = founderRole(start, at);
  const phase = !role.founding ? 'Elected Senate term'
    : at >= calendar.runoffClose ? 'Handover preparations'
    : at >= calendar.votingClose ? 'Runoff if needed'
    : at >= calendar.votingOpen ? 'Assembly election'
    : at >= calendar.nominationsOpen ? 'Nominations'
    : 'Founding term';
  return { phase, role };
}

function founder() {
  const time = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' });
  const dates = [start, calendar.nominationsOpen, calendar.votingOpen, calendar.votingClose, calendar.runoffClose, handover];
  const date = picker('founder-date', 'View the draft schedule on', [
    ['today', 'Today (UTC)'], ...dates.map(at => /** @type {[string, string]} */ ([String(at), time.format(at)])),
  ]);
  const result = outcome();
  function explain() {
    const at = date.select.value === 'today' ? Date.now() : Number(date.select.value);
    const { phase, role } = handoverStatus(at);
    result.replaceChildren(el('strong', { text: time.format(at) + ' · ' + phase }));
    if (!role) {
      result.append(copy('The draft awaits the founding term and Assembly confirmation. The first election takes place during that term.'));
      return;
    }
    result.append(copy(role.stewardsSenate
      ? 'The Founder prepares proposals and opinions. Control is limited to implementing Assembly decisions and an emergency pause of game writes.'
      : 'The elected Senate prepares proposals. The DAO contract takes control permanently. The Founder keeps an honorary chair and may stand in future elections.'),
    copy('The Assembly decides. The Founder has one vote and no veto.'));
  }
  date.select.onchange = explain;
  explain();
  return panel('Parts IV and XIV · Draft timetable', 'Who holds responsibility?',
    copy('Explore the planned transfer of control. These dates describe the draft and cannot confirm a live election or a transfer.'),
    date.label, result, copy('The 99 signed books are the Founder’s personal work. They give no extra vote or office.'),
    el('div', { class: 'row' }, [link('Study the Charter', '#constitution'), link('Try a Senate election', '#election')]));
}

/** Install after the DAO router so the selected field is current on each hash change. */
export function setupCouncil() {
  const work = document.getElementById('council-work');
  const field = /** @type {HTMLSelectElement | null} */ (document.getElementById('field'));
  let selected = '';
  function followSeat() {
    const seat = SEATS.find(s => s.key === field?.value);
    if (!work || !seat || selected === seat.key) return;
    selected = seat.key;
    work.replaceChildren(screen('election', election(seat.name)), screen('meeting', opinion(seat.name)));
    showViews();
  }
  followSeat();
  window.addEventListener('hashchange', followSeat);
  document.getElementById('charter-work')?.replaceChildren(screen('constitution', constitution(), false), screen('change', amendment()));
  document.getElementById('founder-work')?.replaceChildren(founder());
}
