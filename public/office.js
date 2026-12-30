// The back office page (office.html): sign in with a wallet, then see what the role allows. Everything comes from
// /api/office, which checks the role again on every request; this page only shows what the server sends.
import { applyReadingView, setupFlights } from './views.js';
import { adultAnswer } from './age-door.js';
import { adultVisit } from './gate.js';
import { officeView, officeCounts, dkt, reserveCoverage, endorsementCount, reviewErased } from './office-view.js';
import { BOOKS } from './config.js';
import { languageLabel } from './book-quiz.js';
import { starRow } from './book-reviews.js';
import { LANTERN_ID, REPORT_STATEMENT_MAX } from './reports.js';
import { connectWallet, signMessage, availableWallets } from './wallet.js';

/** @typedef {{ request: (args: { method: string, params?: unknown[] }) => Promise<unknown> }} EthereumProvider */
/** @typedef {{ purse: string, cap: number, dayCap: number, spent: number, held: number, calls: number, refused: number }} PurseMonth */
/** @typedef {{ purse: string, month: string, cap: number, spent: number, held: number, left: number, calls: number, refused: number, day: string, dayCap: number, daySpent: number, dayLeft: number }} PurseNow */
/** @typedef {{ key: string | null, purse: string, calls: number, cost: number }} Group */
/** @typedef {{ month: string, pricesChecked: string, combined: { cap: number, spent: number, held: number, left: number }, purses: PurseMonth[], byPurpose: Group[], byModel: Group[], byAudience: Group[], outcomes: { key: string, calls: number }[], days: { day: string, purse: string, spent: number, calls: number, refused: number }[], months: { month: string, purse: string, spent: number, calls: number, refused: number }[], status: PurseNow[] }} Money */
/** @typedef {{ label: string, given: string, means: string }} TagInfo */
/** @typedef {{ address: string, role: 'owner' | 'viewer' | 'funder' | 'member', expiresAt: string, tags: string[], badgesPublic: boolean, tagInfo: Record<string, TagInfo> }} Me */

const KEY = 'office.session';
/** @param {string} id */
const byId = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
/**
 * @param {string} tag @param {Record<string, string | boolean | ((e: Event) => void)>} [attrs] @param {(Node | string | null)[]} [kids]
 * @returns {HTMLElement}
 */
function h(tag, attrs = {}, kids = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (typeof v === 'function') node.addEventListener(k.replace(/^on/, ''), v);
    else if (k === 'text') node.textContent = String(v);
    else if (typeof v === 'boolean') { if (v) node.setAttribute(k, ''); } else node.setAttribute(k, v);
  }
  for (const kid of kids) if (kid !== null) node.append(kid);
  return node;
}
/** Dollars from nano-dollars: two decimals, or four for small sums. @param {number} nano */
const usd = (nano) => `$${(nano / 1e9).toFixed(nano > 0 && nano < 1e7 ? 4 : 2)}`;
const PURSE_NAMES = /** @type {Record<string, string>} */ ({ voice: 'Pip’s voice', guardian: 'The guardian' });
const PURSE_SAYS = /** @type {Record<string, string>} */ ({ voice: 'Live chat, game commentary, nickname checks, review and suggested questions.', guardian: 'Postcard uploads are closed. Earlier usage may still appear here.' });
const REASONS = /** @type {Record<string, string>} */ ({ 'not-kind': 'not kind for children', people: 'a person in it', personal: 'a name or a place', unclear: 'could not tell', serious: 'flagged as sexual content involving a minor' });

let token = '';
/** @param {string} method @param {string} path @param {unknown} [body] */
async function call(method, path, body) {
  const signal = currentVisit();
  if (!signal) throw new Error('Confirm your age to continue.');
  const r = await fetch(`/api${path}`, { signal, credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store', method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  signal.throwIfAborted();
  const data = /** @type {Record<string, unknown>} */ (text ? JSON.parse(text) : {});
  if (!r.ok) throw Object.assign(new Error(String(data.error || `The server answered ${r.status}.`)), { status: r.status });
  return data;
}
/** @param {string} text @param {boolean} [bad] */
const note = (text, bad = false) => { const n = byId('signin-note'); n.textContent = text; n.classList.toggle('bad', bad); };

// ---------- signing in ----------
/** @param {AbortSignal} signal */
async function withMetaMask(signal) {
  const eth = /** @type {EthereumProvider | undefined} */ (/** @type {Record<string, unknown>} */ (/** @type {unknown} */ (window)).ethereum);
  if (!eth) return note('MetaMask was not found in this browser. Install it, or open this page in its browser.', true);
  try {
    note('MetaMask is asking which account to use…');
    const accounts = /** @type {string[]} */ (await eth.request({ method: 'eth_requestAccounts' }));
    const address = accounts[0];
    if (signal.aborted) return;
    const c = await call('POST', '/office/challenge', { address });
    note('Read the words in MetaMask, then sign. Nothing is paid.');
    const message = String(c.message);
    const signature = /** @type {string} */ (await eth.request({ method: 'personal_sign', params: ['0x' + [...new TextEncoder().encode(message)].map((b) => b.toString(16).padStart(2, '0')).join(''), address] }));
    if (signal.aborted) return;
    await begin(await call('POST', '/office/session', { nonce: c.nonce, signature }));
  } catch (error) { if (!signal.aborted) note(error instanceof Error ? error.message : 'Signing in did not work.', true); }
}
/** @param {AbortSignal} signal */
async function withCosmos(signal) {
  const wallet = availableWallets()[0];
  if (!wallet) return note('Neither Keplr nor Leap was found in this browser.', true);
  try {
    const address = await connectWallet(wallet.id);
    if (signal.aborted) return;
    const c = await call('POST', '/office/challenge', { address });
    note(`Read the words in ${wallet.name}, then sign. Nothing is paid.`);
    const signed = await signMessage(wallet.id, address, String(c.message));
    if (signal.aborted) return;
    await begin(await call('POST', '/office/session', { nonce: c.nonce, ...signed }));
  } catch (error) { if (!signal.aborted) note(error instanceof Error ? error.message : 'Signing in did not work.', true); }
}
/** @param {Record<string, unknown>} session */
async function begin(session) {
  token = String(session.token);
  try { sessionStorage.setItem(KEY, token); } catch { /* memory only */ }
  note('');
  await show();
}

// ---------- the desk ----------
async function show() {
  const signal = currentVisit();
  if (!signal) return;
  let me;
  try { me = /** @type {Me} */ (/** @type {unknown} */ (await call('GET', '/office/me'))); } catch {
    if (signal.aborted) return;
    forget();
    signIn();
    return;
  }
  const view = officeView(me.role);
  if (!view) {
    forget();
    signIn();
    note('This role is unavailable. Check your access before trying again.', true);
    return;
  }
  byId('signin').hidden = true;
  byId('desk').hidden = false;
  paintMe(me, view.title);
  byId('summary').hidden = !view.summary;
  if (view.summary) paintSummary();
  for (const id of ['money', 'calls']) byId(id).hidden = !view.spending;
  for (const id of ['reports', 'reviews', 'postcards', 'wallets']) byId(id).hidden = !view.directory;
  byId('contracts').hidden = !view.contracts;
  byId('practice').hidden = true; // paintPractice shows it where a node is set
  byId('office-title').focus();
  await Promise.all([
    view.spending && spendingPanels(),
    view.directory && panel('reports', 'Reports', paintReports),
    view.directory && panel('reviews', 'Book reviews', paintReviews),
    view.directory && panel('postcards', 'Postcards', paintPostcards),
    view.directory && panel('wallets', 'Wallet directory', () => paintWallets(me.tagInfo)),
    view.contracts && panel('practice', 'The practice chain', paintPractice),
    view.contracts && panel('contracts', 'Contracts', paintContracts),
  ]);
}

/** A missing section must not interrupt the other sections or expose a server diagnostic.
 * @param {string} id @param {string} label @param {() => Promise<void | HTMLElement[]>} render */
async function panel(id, label, render) {
  const signal = currentVisit();
  if (!signal) return;
  const section = byId(id);
  const restore = section.contains(document.activeElement);
  const placeholder = h('p', { role: 'status', text: 'Loading ' + label.toLowerCase() + '…' });
  section.replaceChildren(placeholder);
  try {
    const content = await render();
    // A newer month replaces the placeholder. Discard both stale data and stale errors.
    if (signal.aborted || (content && !placeholder.isConnected)) return;
    if (content) section.replaceChildren(...content);
  } catch {
    if (signal.aborted || !placeholder.isConnected) return;
    section.replaceChildren(h('h2', { text: label }),
      h('p', { role: 'status', text: 'This section is unavailable. Try again or check your access.' }),
      h('button', { type: 'button', class: 'btn', text: 'Retry ' + label.toLowerCase(), onclick: () => panel(id, label, render) }));
  }
  if (restore && document.activeElement === document.body) {
    const heading = section.querySelector('h2');
    if (heading) { heading.tabIndex = -1; heading.focus(); }
  }
}

/** @param {string} [month] */
async function spendingPanels(month) {
  await Promise.all([
    panel('money', 'Money', () => paintMoney(month || new Date().toISOString().slice(0, 7))),
    panel('calls', 'Calls', () => paintCalls(month)),
  ]);
}

function paintSummary() {
  const load = /** @type {HTMLButtonElement} */ (h('button', { type: 'button', class: 'btn', text: 'Show counts' }));
  const result = h('div', { role: 'status', 'aria-atomic': 'true' });
  load.addEventListener('click', async () => {
    if (load.hasAttribute('aria-disabled')) return;
    load.setAttribute('aria-disabled', 'true');
    result.textContent = 'Checking counts…';
    try {
      const counts = officeCounts(await call('GET', '/office/analytics/summary'));
      result.replaceChildren(h('dl', { class: 'office-counts' }, [
        h('div', {}, [h('dt', { text: 'Games' }), h('dd', { text: counts.games })]),
        h('div', {}, [h('dt', { text: 'DAO profiles' }), h('dd', { text: counts.members })]),
      ]));
      load.textContent = 'Refresh counts';
    } catch {
      result.textContent = 'Counts unavailable. Try again or check your access.';
    } finally { load.removeAttribute('aria-disabled'); }
  });
  byId('summary').replaceChildren(
    h('h2', { text: 'Community counts' }),
    h('p', { text: 'Small groups stay hidden. The profile count does not establish who can vote.' }),
    load, result,
  );
}

/** @param {Me} me @param {string} title */
function paintMe(me, title) {
  const toggle = /** @type {HTMLInputElement} */ (h('input', { type: 'checkbox', id: 'show-badges', 'aria-describedby': 'badge-scope' }));
  const save = /** @type {HTMLButtonElement} */ (h('button', { type: 'button', class: 'btn', id: 'badge-save' }));
  const state = h('p', { class: 'office-note', role: 'status', id: 'badge-state' });
  let published = me.badgesPublic;
  toggle.checked = published;
  function describe() {
    const changed = toggle.checked !== published;
    save.disabled = !changed;
    save.textContent = changed ? (toggle.checked ? 'Publish badges' : 'Hide badges') : 'Save choice';
    state.textContent = changed ? 'Your change has not been saved.' : published ? 'Your badges are public.' : 'Your badges are hidden.';
  }
  describe();
  toggle.addEventListener('change', describe);
  save.addEventListener('click', async () => {
    if (save.disabled || !save.isConnected) return;
    const hadFocus = document.activeElement === save;
    toggle.disabled = save.disabled = true;
    state.textContent = 'Saving…';
    try {
      const data = await call('PUT', '/office/badges', { show: toggle.checked });
      if (data.badgesPublic !== toggle.checked) throw Error();
      published = toggle.checked;
      toggle.disabled = false;
      describe();
    } catch {
      if (!toggle.isConnected) return;
      // The write may have succeeded even if its response was lost.
      try {
        const current = await call('GET', '/office/me');
        if (current.address !== me.address || typeof current.badgesPublic !== 'boolean') throw Error();
        published = current.badgesPublic;
        toggle.disabled = false;
        describe();
        if (toggle.checked !== published) state.textContent = 'The change was not saved. Your badges are still ' + (published ? 'public.' : 'hidden.');
      } catch {
        toggle.indeterminate = true;
        state.textContent = 'Visibility unknown. Reload and check your badges before leaving.';
      }
    }
    if (hadFocus && document.activeElement === document.body && toggle.isConnected && !toggle.disabled) toggle.focus();
  });
  byId('me').replaceChildren(
    h('h2', { text: title, id: 'office-title', tabindex: '-1' }),
    h('p', { class: 'mono', text: me.address }),
    h('p', { text: `Signed in until ${new Date(me.expiresAt).toLocaleTimeString()}.` }),
    h('ul', { class: 'tags', 'aria-label': 'Your badges' }, me.tags.length ? me.tags.map((t) => h('li', { class: me.tagInfo[t].given === 'auto' ? 'auto' : '', title: me.tagInfo[t].means, text: me.tagInfo[t].label })) : [h('li', { text: 'No badges yet' })]),
    h('label', { class: 'office-row' }, [toggle, ' Show my badges publicly']),
    h('p', { id: 'badge-scope', class: 'soft', text: 'Anyone could look up your badges by wallet address. Your address would also appear in the full owner and viewer report and the DAO export. Public badges can be used as NFT metadata on a blockchain. They are honours with no cash value. Hiding badges later cannot erase copies already made.' }),
    h('div', { class: 'office-row' }, [save, state]),
  );
}
/** @param {HTMLElement} where @param {unknown} error */
const alertIn = (where, error) => where.append(h('p', { class: 'office-note bad', text: error instanceof Error ? error.message : 'Something went wrong.' }));

/** @param {string} month */
async function paintMoney(month) {
  const m = /** @type {Money} */ (/** @type {unknown} */ (await call('GET', `/office/money?month=${month}`)));
  const picker = /** @type {HTMLInputElement} */ (h('input', { type: 'text', value: month, pattern: '\\d{4}-\\d{2}', 'aria-label': 'Month, as YYYY-MM', size: '8' }));
  picker.addEventListener('change', () => { if (/^\d{4}-\d{2}$/.test(picker.value)) spendingPanels(picker.value); });
  const current = m.status.some(s => s.month === m.month);
  const overall = m.combined;
  const figures = [
    { label: 'Spent', value: overall.spent },
    { label: 'Reserved', value: overall.held },
    { label: 'Monthly ceiling', value: overall.cap },
  ];
  if (current) figures.push({ label: 'Left under the ceiling', value: overall.left });
  const purses = m.purses.map((p) => {
    const now = m.status.find((s) => s.purse === p.purse && s.month === m.month);
    const used = p.spent + p.held, share = p.cap ? Math.min(100, (used / p.cap) * 100) : 100;
    const bar = h('div', { class: `bar${share >= 99 ? ' full' : ''}`, role: 'img', 'aria-label': `${usd(used)} of ${usd(p.cap)}` }, [h('span', { style: `width:${share}%` })]);
    return h('article', { class: 'purse' }, [
      h('h3', { text: PURSE_NAMES[p.purse] || p.purse }),
      h('p', { class: 'soft', text: PURSE_SAYS[p.purse] || '' }),
      h('p', { class: 'big', text: `${usd(p.spent)} of ${usd(p.cap)}` }), bar,
      h('dl', { class: 'facts' }, [
        h('dt', { text: 'Set aside for calls running now' }), h('dd', { text: usd(p.held) }),
        h('dt', { text: 'Calls' }), h('dd', { text: String(p.calls) }),
        h('dt', { text: 'Refused, no money left' }), h('dd', { text: String(p.refused) }),
        ...(now ? [h('dt', { text: 'Today, at most' }), h('dd', { text: `${usd(now.daySpent)} of ${usd(now.dayCap)}` }), h('dt', { text: 'Left this month' }), h('dd', { text: usd(now.left) })] : []),
      ]),
    ]);
  });
  const most = Math.max(1, ...m.days.map((d) => d.spent));
  /** @param {string} title @param {Group[]} rows */
  const table = (title, rows) => h('div', { class: 'table-wrap' }, [h('table', {}, [
    h('caption', { class: 'kicker', text: title }),
    h('thead', {}, [h('tr', {}, [h('th', { text: title }), h('th', { text: 'Purse' }), h('th', { class: 'num', text: 'Calls' }), h('th', { class: 'num', text: 'Cost' })])]),
    h('tbody', {}, rows.length ? rows.map((r) => h('tr', {}, [h('td', { text: r.key ?? '—' }), h('td', { text: PURSE_NAMES[r.purse] || r.purse }), h('td', { class: 'num', text: String(r.calls) }), h('td', { class: 'num', text: usd(r.cost) })]))
      : [h('tr', {}, [h('td', { colspan: '4', text: 'Nothing this month.' })])]),
  ])]);
  return [
    h('h2', { text: 'Money' }),
    h('p', { class: 'office-row' }, [h('span', { text: 'Month (UTC)' }), picker, h('span', { class: 'soft', text: `Model prices last checked on ${m.pricesChecked}.` })]),
    h('h3', { text: 'All AI services · USD' }),
    h('dl', { class: 'office-counts office-budgets' }, figures.map(({ label, value }) =>
      h('div', {}, [h('dt', { text: label }), h('dd', { text: usd(value) })]))),
    h('p', { class: 'soft', text: current
      ? 'Voice and guardian share this ceiling. Both have separate daily and monthly limits. Reservations count until settled.'
      : 'Spending is historical. The ceilings shown here are the current limits for comparison.' }),
    h('a', { class: 'office-pool-link', href: document.documentElement.classList.contains('slow') ? 'support.html?slow=1' : 'support.html',
      rel: 'noreferrer', text: 'Pip’s Love Pool · public view' }),
    h('div', { class: 'purses' }, purses),
    h('div', { class: 'days', role: 'img', 'aria-label': 'What each day cost' }, m.days.filter((d) => d.purse === 'voice').map((d) => h('i', { class: d.refused ? 'refused' : '', title: `${d.day}: ${usd(d.spent)}, ${d.calls} calls, ${d.refused} refused`, style: `height:${Math.max(3, (d.spent / most) * 100)}%` }))),
    table('What for', m.byPurpose), table('Model', m.byModel), table('Who it spoke to', m.byAudience),
    h('div', { class: 'table-wrap' }, [h('table', {}, [
      h('caption', { class: 'kicker', text: 'The last months' }),
      h('thead', {}, [h('tr', {}, [h('th', { text: 'Month' }), h('th', { text: 'Purse' }), h('th', { class: 'num', text: 'Spent' }), h('th', { class: 'num', text: 'Calls' }), h('th', { class: 'num', text: 'Refused' })])]),
      h('tbody', {}, m.months.map((r) => h('tr', {}, [h('td', { text: r.month }), h('td', { text: PURSE_NAMES[r.purse] || r.purse }), h('td', { class: 'num', text: usd(r.spent) }), h('td', { class: 'num', text: String(r.calls) }), h('td', { class: 'num', text: String(r.refused) })]))),
    ])]),
  ];
}
/** @param {string} [month] */
async function paintCalls(month) {
  const r = await call('GET', `/office/calls?limit=60${month ? `&month=${month}` : ''}`);
  const calls = /** @type {{ at: string, purse: string, purpose: string, model: string, audience: string | null, reserved: number, cost: number | null, inputTokens: number | null, outputTokens: number | null, outcome: string }[]} */ (r.calls);
  return [h('h2', { text: 'The latest calls' }), h('p', { class: 'soft', text: 'One line per call to OpenAI. What was said is never kept.' }), h('div', { class: 'table-wrap' }, [h('table', {}, [
    h('thead', {}, [h('tr', {}, ['When', 'Purse', 'What for', 'Model', 'Tokens in / out', 'Cost', 'Outcome'].map((t, i) => h('th', { class: i === 4 || i === 5 ? 'num' : '', text: t })))]),
    h('tbody', {}, calls.map((c) => h('tr', {}, [h('td', { text: c.at.replace('T', ' ').slice(0, 19) }), h('td', { text: PURSE_NAMES[c.purse] || c.purse }), h('td', { text: c.purpose }), h('td', { text: c.model }),
      h('td', { class: 'num', text: c.inputTokens === null ? '—' : `${c.inputTokens} / ${c.outputTokens}` }), h('td', { class: 'num', text: usd(c.cost ?? c.reserved) }), h('td', { text: c.outcome })]))),
  ])])];
}
/** @typedef {{ kind: 'world' | 'name', target: string, state: 'shown' | 'hidden' | 'flagged' | 'kept' | 'removed', statement: string | null, world: { size: number, right: boolean, levels: string, big: string } | { ground: string, name: string | null } | null }} Moderated */
/** @typedef {Moderated & { reporters: number, reports: { ref: string, reason: string, note: string | null, receivedAt: string }[] }} Reported */
/** @typedef {Moderated & { since: string }} Decided */
const REPORT_SAYS = /** @type {Record<string, string>} */ ({ illegal: 'illegal', hateful: 'hateful', sexual: 'sexual', 'personal-data': 'personal data', spam: 'spam', other: 'something else' });
const STATE_SAYS = { shown: 'Still shown to everyone.', hidden: 'Hidden until you decide.', flagged: 'Flagged as sensitive. People see it after a warning.', kept: 'You kept it earlier, so it is shown.', removed: 'Removed. Nobody sees it.' };
// The finished ground of a lantern world (SOIL in shared-world.js).
const SOIL = ['#0A1F38', '#12385C', '#5A5238', '#22593F', '#174632', '#454A5C', '#6A7488'];
// The mosaic's five shades, as the gallery paints them (WIN and LOSE in app.js; test/office-view.test.js compares them).
const SHADES = { won: ['#EFE6D2', '#BFD6EE', '#7FAEDD', '#1F5FA8', '#12305C'], lost: ['#EFE6D2', '#F1C9B8', '#E08E6F', '#C8553D', '#6E2415'] };

/** A square picture, one pixel for each cell. @param {string} cells @param {string[]} shades @param {string} label */
function cellPicture(cells, shades, label) {
  const canvas = /** @type {HTMLCanvasElement} */ (h('canvas', { role: 'img', 'aria-label': label })), side = Math.round(Math.sqrt(cells.length));
  canvas.width = canvas.height = side;
  const ctx = canvas.getContext('2d');
  if (ctx) for (let i = 0; i < side * side; i++) { ctx.fillStyle = shades[Number(cells[i])]; ctx.fillRect(i % side, Math.floor(i / side), 1, 1); }
  return h('figure', {}, [canvas, h('figcaption', { class: 'soft', text: label })]);
}

/** Reported worlds and nicknames. The server gives them to the owner only, and applies a decision at once. */
async function paintReports() {
  const r = await call('GET', '/office/reports');
  const counts = /** @type {{ open: number, decided: number }} */ (r.counts), open = /** @type {Reported[]} */ (r.open), decided = /** @type {Decided[]} */ (r.decided);
  const said = h('p', { class: 'office-note', role: 'status', id: 'reports-status' });
  const head = h('h3', { tabindex: '-1', id: 'reports-waiting', text: counts.open ? `Waiting for you: ${counts.open}` : 'Nothing is waiting' });
  /** @param {Moderated} item */
  const nameOf = (item) => (item.kind === 'world' ? `World ${item.target}` : `Nickname “${item.target}”`);
  /** @param {Reported | Decided} item */
  function card(item) {
    const name = nameOf(item), waiting = 'reports' in item;
    const problem = h('p', { class: 'office-note bad', role: 'alert' });
    const words = /** @type {HTMLTextAreaElement} */ (h('textarea', { rows: '2', maxlength: String(REPORT_STATEMENT_MAX) }));
    const row = h('div', { class: 'office-row' });
    const lantern = LANTERN_ID.test(item.target);
    /** @param {'keep' | 'flag' | 'remove'} decision */
    const decide = (decision) => async () => {
      if (row.hasAttribute('aria-busy')) return;
      if (decision === 'remove' && !words.value.trim()) { problem.textContent = 'Write a reason first. It is kept with the decision.'; words.focus(); return; }
      row.setAttribute('aria-busy', 'true');
      problem.textContent = '';
      try {
        const now = await call('POST', '/office/reports', { kind: item.kind, target: item.target, decision, statement: words.value });
        if (now.target !== item.target || now.state !== { keep: 'kept', flag: 'flagged', remove: 'removed' }[decision]) throw new Error();
        await panel('reports', 'Reports', paintReports);
        byId('reports-status').textContent = `${name}: ${{ keep: 'kept, and shown to everyone.', flag: 'stays flagged as sensitive. People see it after a warning.', remove: 'removed. Nobody sees it now.' }[decision]}`;
        byId('reports-waiting').focus();
      } catch {
        if (!row.isConnected) return;
        // The decision may have arrived although its answer was lost, so the list is read again before the next try.
        problem.replaceChildren('Could not confirm this. ', h('button', { type: 'button', class: 'btn', text: 'Reload the reports', onclick: () => panel('reports', 'Reports', paintReports) }));
        problem.querySelector('button')?.focus();
      } finally { row.removeAttribute('aria-busy'); }
    };
    if (waiting || item.state === 'removed' || item.state === 'flagged') row.append(h('button', { type: 'button', class: 'btn', text: waiting ? 'Keep it' : lantern ? 'Take the flag off' : 'Show it again', 'aria-label': `${waiting ? 'Keep' : lantern ? 'Take the flag off' : 'Show again'}: ${name}`, onclick: decide('keep') }));
    if (lantern && (waiting || item.state !== 'flagged')) row.append(h('button', { type: 'button', class: 'btn', text: 'Flag as sensitive', 'aria-label': `Flag as sensitive: ${name}`, onclick: decide('flag') }));
    if (waiting || item.state === 'kept' || item.state === 'flagged') row.append(h('button', { type: 'button', class: 'btn clay', text: 'Remove it', 'aria-label': `Remove: ${name}`, onclick: decide('remove') }));
    const world = item.world, shades = world && 'levels' in world && (world.right ? SHADES.won : SHADES.lost);
    return h('article', { class: 'review-card' }, [
      h('h4', { dir: 'auto', text: name }),
      world && 'ground' in world ? h('div', { class: 'report-pictures' }, [cellPicture(world.ground, SOIL, 'The finished land')])
        : world && shades ? h('div', { class: 'report-pictures' }, [cellPicture(world.big, [shades[0], shades[4]], 'The drawing'), cellPicture(world.levels, shades, 'The mosaic')])
        : item.kind === 'world' ? h('p', { class: 'soft', text: 'Its maker has erased this world.' }) : null,
      world && 'ground' in world && world.name ? h('p', { dir: 'auto', text: `Its maker calls it “${world.name}”.` }) : null,
      h('p', { text: STATE_SAYS[item.state] }),
      ...(waiting ? [h('p', { text: item.reporters === 1 ? 'Reported by one person:' : `Reported by ${item.reporters} people:` }),
        h('ul', { class: 'report-notes' }, item.reports.map((n) => h('li', { dir: 'auto', text: `${n.receivedAt.slice(0, 10)} · ${REPORT_SAYS[n.reason] || n.reason}${n.note ? ` · ${n.note}` : ''}` })))]
        : [h('p', { class: 'soft', dir: 'auto', text: `Decided on ${item.since.slice(0, 10)}${item.statement ? ` · ${item.statement}` : ''}` })]),
      h('label', { class: 'report-reason' }, ['Your reason', words]),
      row, problem,
    ]);
  }
  /** @param {(Reported | Decided)[]} list @param {number} all */
  const cards = (list, all) => h('div', { class: 'review-cards' }, [...list.map(card), all > list.length ? h('p', { class: 'soft', text: `The first ${list.length} are here.` }) : null]);
  return [
    h('h2', { text: 'Reports' }),
    h('p', { class: 'soft', text: 'Worlds and nicknames that visitors reported. Three different people hide one until you decide. A shared lantern world is flagged as sensitive instead, and shown after a warning. The sender can see your decision by the report’s number, not your reason.' }),
    said, head, cards(open, counts.open),
    counts.decided ? h('details', { class: 'review-shown' }, [h('summary', { text: `Decided: ${counts.decided}` }), cards(decided, counts.decided)]) : h('span'),
  ];
}

/** @typedef {{ id: string, at: string, book: string, language: string, stars: number, words: string, status: 'waiting' | 'shown', decidedAt: string | null }} BookReview */
/** Reviews of the books: the owner's list. The server gives it to the owner only, and checks every decision again. */
async function paintReviews() {
  const r = await call('GET', '/office/reviews');
  const counts = /** @type {{ waiting: number, shown: number }} */ (r.counts);
  /** @type {Record<'waiting' | 'shown', BookReview[]>} */
  const lists = { waiting: /** @type {BookReview[]} */ (r.waiting), shown: /** @type {BookReview[]} */ (r.shown) };
  const said = h('p', { class: 'office-note', role: 'status', id: 'reviews-status' });
  const waitingHead = h('h3', { tabindex: '-1' }), waitingBox = h('div', { class: 'review-cards' });
  const shownHead = h('summary'), shownBox = h('div', { class: 'review-cards' });
  /** @param {BookReview} review */
  function card(review) {
    const title = BOOKS.find((b) => b.key === review.book)?.title || review.book;
    const problem = h('p', { class: 'office-note bad', role: 'alert' });
    const row = h('div', { class: 'office-row' });
    /** @param {'show' | 'hide' | 'erase'} action @param {string} done */
    const decide = (action, done) => async () => {
      if (row.hasAttribute('aria-busy')) return;
      row.setAttribute('aria-busy', 'true');
      for (const b of row.querySelectorAll('button')) b.setAttribute('aria-disabled', 'true');
      problem.textContent = '';
      try {
        const now = await call('POST', `/office/reviews/${review.id}`, { action });
        if (now.id !== review.id || now.status !== (action === 'show' ? 'shown' : action === 'hide' ? 'waiting' : 'erased')) throw new Error();
        const from = review.status, at = lists[from].findIndex((x) => x.id === review.id);
        lists[from].splice(at, 1);
        counts[from]--;
        if (action !== 'erase') {
          const moved = /** @type {BookReview} */ (/** @type {unknown} */ (now));
          lists[moved.status].push(moved);
          lists[moved.status].sort((a, b) => (moved.status === 'waiting' ? 1 : -1) * a.at.localeCompare(b.at));
          counts[moved.status]++;
        }
        paint();
        said.textContent = `${title}: ${done}`;
        // The keyboard goes on to the review that took this one's place, or to the list's heading.
        const box = from === 'waiting' ? waitingBox : shownBox;
        const next = box.children[Math.min(at, box.children.length - 1)]?.querySelector('button');
        (next || (from === 'waiting' ? waitingHead : shownHead)).focus();
      } catch {
        if (!row.isConnected) return;
        // The decision may have arrived although its answer was lost, so the list is read again before the next try.
        problem.replaceChildren('Could not confirm this. ', h('button', { type: 'button', class: 'btn', text: 'Reload the reviews', onclick: () => panel('reviews', 'Book reviews', paintReviews) }));
        problem.querySelector('button')?.focus();
      } finally {
        row.removeAttribute('aria-busy');
        for (const b of row.querySelectorAll('button')) b.removeAttribute('aria-disabled');
      }
    };
    const choices = () => {
      const erase = h('button', { type: 'button', class: 'btn clay', text: 'Erase', 'aria-label': `Erase this review of ${title}`, onclick: () => {
        const keep = h('button', { type: 'button', class: 'btn', text: 'Keep it', onclick: () => { choices(); row.querySelector('button')?.focus(); } });
        row.replaceChildren(h('p', { text: 'Erase these words for good? This cannot be undone.' }),
          h('button', { type: 'button', class: 'btn clay', text: 'Erase for good', onclick: decide('erase', 'erased.') }), keep);
        keep.focus();
      } });
      row.replaceChildren(review.status === 'waiting'
        ? h('button', { type: 'button', class: 'btn primary', text: 'Show to everyone', 'aria-label': `Show this review of ${title} to everyone`, onclick: decide('show', 'shown on the bookshelf now.') })
        : h('button', { type: 'button', class: 'btn', text: 'Hide', 'aria-label': `Hide this review of ${title}`, onclick: decide('hide', 'hidden, and waiting for you again.') }), erase);
    };
    choices();
    return h('article', { class: 'review-card' }, [
      h('h4', { text: title }), starRow(review.stars, `${review.stars} of 5 stars`),
      h('p', { class: 'review-words', dir: 'auto', text: review.words }),
      h('p', { class: 'soft', text: `${review.at.slice(0, 10)} · read in ${languageLabel(review.language, 'en')}${review.status === 'waiting' ? ` · erased on ${reviewErased(review)} if you decide nothing` : ''}` }),
      row, problem,
    ]);
  }
  /** @param {'waiting' | 'shown'} which @param {string} order */
  const partial = (which, order) => counts[which] > lists[which].length ? [h('p', { class: 'soft', text: `The ${lists[which].length} ${order} are here.` })] : [];
  function paint() {
    waitingHead.textContent = counts.waiting ? `Waiting for you: ${counts.waiting}` : 'Nothing is waiting';
    shownHead.textContent = `Shown on the bookshelf: ${counts.shown}`;
    waitingBox.replaceChildren(...lists.waiting.map(card), ...partial('waiting', 'oldest'));
    shownBox.replaceChildren(...lists.shown.map(card), ...partial('shown', 'newest'));
  }
  paint();
  return [
    h('h2', { text: 'Book reviews' }),
    h('p', { class: 'soft', text: 'Written by grown-ups who opened the book. Nobody else sees a review until you show it. Nothing about the writer is kept.' }),
    said, waitingHead, waitingBox, h('details', { class: 'review-shown' }, [shownHead, shownBox]),
  ];
}
async function paintPostcards() {
  const signal = currentVisit();
  if (!signal) return;
  const r = await call('GET', '/office/postcards');
  const list = /** @type {{ id: string, at: string, kind: string, status: string, bytes: number }[]} */ (r.postcards);
  const counts = /** @type {{ status: string, reason: string | null, count: number }[]} */ (r.counts);
  const refused = counts.filter((c) => c.status === 'refused');
  const cards = await Promise.all(list.map(async (p) => {
    const blob = await (await fetch(`/api/office/postcards/${p.id}/file`, { signal, credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store', headers: { authorization: `Bearer ${token}` } })).blob();
    signal.throwIfAborted();
    const url = URL.createObjectURL(blob);
    signal.addEventListener('abort', () => URL.revokeObjectURL(url), { once: true });
    const media = p.kind === 'film' ? h('video', { src: url, controls: true, muted: true, 'aria-label': `Film ${p.id}` }) : h('img', { src: url, alt: `Picture ${p.id}` });
    /** @param {'seen' | 'erase'} action */
    const act = (action) => async () => { try { await call('POST', `/office/postcards/${p.id}`, { action }); await paintPostcards(); } catch (error) { alertIn(byId('postcards'), error); } };
    return h('article', { class: 'postcard' }, [media, h('p', { class: 'soft', text: `${p.at.slice(0, 10)}, ${p.status === 'new' ? 'new' : 'seen'}` }),
      h('div', { class: 'office-row' }, [p.status === 'new' ? h('button', { class: 'btn', type: 'button', text: 'Seen', onclick: act('seen') }) : null, h('button', { class: 'btn clay', type: 'button', text: 'Erase', onclick: act('erase') })])]);
  }));
  byId('postcards').replaceChildren(...[
    h('h2', { text: 'Kids’ postcards' }),
    h('p', { class: 'soft', text: r.open ? 'Open: the garden may send pictures and silent films. Only what the guardian let through is here, for 90 days at most.' : 'Closed: KIDS_POSTCARDS is not set to 1, or the guardian is off. Nothing can be sent.' }),
    refused.length ? h('p', { text: 'Not kept: ' + refused.map((c) => `${c.count} × ${REASONS[c.reason || ''] || c.reason}`).join(', ') + '.' }) : null,
    refused.some((c) => c.reason === 'serious') ? h('p', { class: 'office-note bad', text: 'The moderation check flagged sexual content involving a minor. Nothing of it was kept. See docs/PIP.md for what to do.' }) : null,
    list.length ? h('div', { class: 'cards' }, cards) : h('p', { text: 'No postcards waiting.' }),
  ].filter((n) => n !== null));
}
/** @param {Record<string, TagInfo>} info */
async function paintWallets(info) {
  const r = await call('GET', '/office/wallets');
  const wallets = /** @type {{ address: string, linked: string | null, lastSeen: string | null, badgesPublic: boolean, tags: { tag: string, note: string | null }[], allTags: string[] }[]} */ (r.wallets);
  const log = /** @type {{ at: string, address: string, tag: string, action: string, note: string | null }[]} */ (r.log);
  const byHand = Object.entries(info).filter(([, t]) => t.given === 'owner').map(([k]) => k);
  const address = /** @type {HTMLInputElement} */ (h('input', { type: 'text', placeholder: '0x… or cosmos1…', 'aria-label': 'Wallet address', size: '44' }));
  const tag = /** @type {HTMLSelectElement} */ (h('select', { 'aria-label': 'Tag' }, byHand.map((t) => h('option', { value: t, text: info[t].label }))));
  const why = /** @type {HTMLInputElement} */ (h('input', { type: 'text', placeholder: 'Why (optional)', 'aria-label': 'Why', size: '24' }));
  const linked = /** @type {HTMLInputElement} */ (h('input', { type: 'text', placeholder: 'cosmos1… (for an 0x wallet)', 'aria-label': 'Member address to link to', size: '44' }));
  /** @param {() => Promise<unknown>} work */
  const doit = (work) => async () => { try { await work(); await paintWallets(info); } catch (error) { alertIn(byId('wallets'), error); } };
  byId('wallets').replaceChildren(
    h('h2', { text: 'Wallets, roles and tags' }),
    h('p', { class: 'soft', text: 'Tags with a dashed edge are worked out by the game itself (member, founding member, active, asleep). The others are given here and kept in the log. A funder also needs to be a DAO member: link an 0x wallet to its owner’s cosmos1 address.' }),
    h('div', { class: 'office-row' }, [address, tag, why,
      h('button', { class: 'btn primary', type: 'button', text: 'Give the tag', onclick: doit(() => call('PUT', `/office/wallets/${address.value.trim()}/tags/${tag.value}`, { note: why.value })) }),
      h('button', { class: 'btn clay', type: 'button', text: 'Take it away', onclick: doit(() => call('DELETE', `/office/wallets/${address.value.trim()}/tags/${tag.value}`)) })]),
    h('div', { class: 'office-row' }, [linked, h('button', { class: 'btn', type: 'button', text: 'Link to this member', onclick: doit(() => call('PUT', `/office/wallets/${address.value.trim()}/link`, { linked: linked.value.trim() || null })) })]),
    h('div', { class: 'table-wrap' }, [h('table', {}, [
      h('thead', {}, [h('tr', {}, ['Wallet', 'Tags', 'Linked to', 'Last game', 'Badges shown'].map((t) => h('th', { text: t })))]),
      h('tbody', {}, wallets.map((w) => h('tr', {}, [h('td', { class: 'mono', text: w.address }),
        h('td', {}, [h('ul', { class: 'tags' }, w.allTags.map((t) => h('li', { class: info[t] && info[t].given === 'auto' ? 'auto' : '', title: info[t] ? info[t].means : '', text: info[t] ? info[t].label : t })))]),
        h('td', { class: 'mono', text: w.linked || '' }), h('td', { text: w.lastSeen ? w.lastSeen.slice(0, 10) : '' }), h('td', { text: w.badgesPublic ? 'yes' : 'no' })]))),
    ])]),
    h('p', { class: 'office-row' }, [h('a', { class: 'btn', href: '#', text: 'Download the DAO export (JSON)', onclick: (e) => { e.preventDefault(); download(); } })]),
    h('details', {}, [h('summary', { text: 'The log of tags given and taken' }), h('ul', {}, log.map((l) => h('li', { text: `${l.at.slice(0, 16).replace('T', ' ')}: ${l.action} ${l.tag} for ${l.address}${l.note ? ` (${l.note})` : ''}` })))]),
  );
}
/** @param {[string, string][]} rows */
const facts = (rows) => h('dl', { class: 'facts' }, rows.map(([k, v]) =>
  h('div', {}, [h('dt', { text: k }), h('dd', { text: v })])));
// Keep the table relationships when rows stack. Only sighted readers need the repeated labels.
/** @param {string} title @param {string[]} heads @param {string[][]} rows */
const table = (title, heads, rows) => h('div', { class: 'table-wrap' }, [
  h('table', { role: 'table', 'aria-label': title }, [
    h('thead', { role: 'rowgroup' }, [h('tr', { role: 'row' },
      heads.map((text) => h('th', { role: 'columnheader', scope: 'col', text })))]),
    h('tbody', { role: 'rowgroup' }, rows.map((row) => h('tr', { role: 'row' },
      row.map((text, i) => h('td', { role: 'cell' }, [
        h('span', { class: 'contract-label', 'aria-hidden': 'true', text: heads[i] }), h('span', { text }),
      ]))))),
  ]),
]);
/** @param {number | null} s seconds @returns {string} */
const when = (s) => (s === null ? '—' : new Date(s * 1000).toISOString().slice(0, 16).replace('T', ' ') + ' UTC');
/** @typedef {{ configured: boolean, chainId: string, height: string, at: string, testnet: boolean, warnings: string[],
 *   addresses: Record<string, string>, contracts: Record<string, { admin: string | null, codeId: string | null }>,
 *   token: { symbol: string | null, supply: string | null, inflation: string | null, issueRecipient: string | null, nextIssueAt: number | null },
 *   treasury: { balance: string, year: number | null, spent: string | null, ceiling: string | null },
 *   timelock: { more: boolean, queued: { id: number | null, proposalId: number | null, kind: string | null, actions: (string | null)[], readyAt: number | null, done: boolean, ready: boolean }[] },
 *   members: { count: number | null, pausedUntil: number | null, dailyCap: number | null },
 *   assembly: { more: boolean, founding: boolean, foundingUntil: number | null, proposals: { id: number | null, title: string | null, kind: string | null, status: string | null, endorsements: number | null, endorsementsNeeded: number | null }[] },
 *   rewards: { apr: string | null, yearlyBudget: string | null, reserve: string | null, contributors: string | null, promised: string | null, totalBonded: string | null, activeOperators: number | null, paidThisYear: string | null, yearlyNeed: string | null, runwayYears: number | null } | null,
 *   vesting: { locked: string, pools: { name: string | null, total: string | null, vested: string | null, claimed: string | null }[] } }} Contracts */
async function paintContracts() {
  const c = /** @type {Contracts} */ (/** @type {unknown} */ (await call('GET', '/office/contracts')));
  const head = h('h2', { text: 'The DAO’s contracts' });
  if (!c.configured) {
    return [head, h('p', { text: 'No contract snapshot is configured for this office.' }),
      h('details', {}, [h('summary', { text: 'Setup notes for operators' }),
        h('p', { text: 'See docs/NEUTRON.md for the deployment steps and the server settings DAO_ADDRESSES_FILE and DAO_REST_URL.' })])];
  }
  /** @param {string | null} value */
  const rate = (value) => !value?.trim() || !Number.isFinite(Number(value)) ? '—' : (Number(value) * 100).toFixed(2) + '% a year';
  const pause = c.members.pausedUntil;
  const joining = pause === null ? 'Not paused' :
    (pause * 1000 <= Date.parse(c.at) ? 'Pause expired ' : 'Paused until ') + when(pause);
  const network = c.testnet ? 'Testnet' : 'Outside the approved testnet';
  return [head,
    h('div', { class: 'contract-snapshot' }, [
      h('strong', { text: network + ' · Read-only' }),
      h('p', { text: c.chainId + ' · Block ' + c.height }),
      h('time', { datetime: c.at, text: c.at.slice(0, 16).replace('T', ' ') + ' UTC' }),
    ]),
    h('p', { class: 'soft', text: 'The server holds no contract keys. Members sign in their own wallets. Governance changes require an Assembly vote and a wait in the timelock.' }),
    c.warnings.length ? h('div', { class: 'office-note bad', role: 'status' }, [
      h('strong', { text: c.warnings.length === 1 ? 'One warning' : c.warnings.length + ' warnings' }),
      h('ul', {}, c.warnings.map((w) => h('li', { text: w }))),
    ]) : h('p', { class: 'office-note', text: 'No warnings reported by the checks in this snapshot.' }),
    h('h3', { text: 'Coin and treasury' }),
    facts([['Supply', dkt(c.token.supply)], ['Inflation', rate(c.token.inflation)], ['New coins go to', c.token.issueRecipient || 'No recipient named yet'],
      ['Next issuance check', when(c.token.nextIssueAt)], ['Treasury', dkt(c.treasury.balance)],
      ['Spent this year', dkt(c.treasury.spent) + ' of at most ' + dkt(c.treasury.ceiling)], ['Locked for the team', dkt(c.vesting.locked)]]),
    table('Team pool', ['Pool', 'Total', 'Released', 'Taken'], c.vesting.pools.map((p) => [p.name || '—', dkt(p.total), dkt(p.vested), dkt(p.claimed)])),
    h('h3', { text: 'Validators and contributors' }),
    ...(c.testnet && c.rewards ? [h('p', { class: 'soft', text: 'This contract models validator pay and training work. Neutron’s own validators secure the testnet.' })] : []),
    c.rewards ? facts([['Annual rate on bonded stake', rate(c.rewards.apr)],
      ['Bonded', dkt(c.rewards.totalBonded)], ['Active operators', String(c.rewards.activeOperators ?? '—')],
      ['Reserve', dkt(c.rewards.reserve)], ['A year at today’s stake', dkt(c.rewards.yearlyNeed)],
      ['Reserve coverage', reserveCoverage(c.rewards)],
      ['Paid this year', dkt(c.rewards.paidThisYear) + ' of at most ' + dkt(c.rewards.yearlyBudget)],
      ['Contributor pool', dkt(c.rewards.contributors) + ', ' + dkt(c.rewards.promised) + ' promised to open tasks']])
      : h('p', { text: 'This snapshot has no rewards contract. See “The rewards contract” in docs/NEUTRON.md.' }),
    h('h3', { text: 'Members and Assembly' }),
    facts([['Members', String(c.members.count ?? '—')], ['New members a day', String(c.members.dailyCap ?? '—')],
      ['Joining', joining], ['Founding term', c.assembly.founding ? 'Until ' + when(c.assembly.foundingUntil) : 'Over']]),
    ...(c.assembly.more ? [h('p', { class: 'office-note', text: 'Partial list. More proposals may exist.' })] : []),
    c.assembly.proposals.length ? table('Assembly proposals, up to 10', ['ID', 'Title', 'Kind', 'Status', 'Endorsed'], c.assembly.proposals.map((p) =>
      [String(p.id ?? '—'), p.title || '—', p.kind || '—', p.status || '—', endorsementCount(p)])) : h('p', { text: 'No proposals in this snapshot.' }),
    h('h3', { text: 'Timelock activity' }),
    ...(c.timelock.more ? [h('p', { class: 'office-note', text: 'Partial list. More timelock entries may exist.' })] : []),
    c.timelock.queued.length ? table('Timelock entries, up to 10', ['ID', 'Proposal', 'Kind', 'Actions', 'Ready at', 'State'], c.timelock.queued.map((q) =>
      [String(q.id ?? '—'), String(q.proposalId ?? '—'), q.kind || '—', q.actions.filter(Boolean).join(', ') || '—',
        when(q.readyAt), q.done ? 'Done' : q.ready ? 'Ready' : 'Waiting'])) : h('p', { text: 'No timelock entries in this snapshot.' }),
    h('p', { class: 'soft', text: 'This view shows up to 10 proposals and 10 timelock entries.' }),
    h('details', {}, [h('summary', { text: 'Core addresses and admins' }), table('Core contracts', ['Contract', 'Address', 'Code', 'Admin'],
      Object.entries(c.addresses).map(([n, addr]) => [n, addr, c.contracts[n]?.codeId || '—', c.contracts[n]?.admin || 'None listed']))]),
  ];
}
/** @typedef {{ configured: boolean, answers: boolean, started: boolean, chainId: string, height: string, at: string, blockAge: number, warnings: string[],
 *   network: { working: number, isNetwork: boolean, peers: number }, supply: string, gasPrice: string,
 *   treasury: { balance: string, staked: string, spent: string | null, ceiling: string | null },
 *   reserve: { balance: string, owed: string }, training: { balance: string, promised: string },
 *   validators: { name: string, operator: string, stake: string, working: boolean, jailed: boolean, licensedUntil: number | null }[],
 *   assembly: { members: number | null, quickDays: boolean, more: boolean, proposals: { id: number | null, title: string | null, kind: string | null, status: string | null, yes: number | null, no: number | null, abstain: number | null, closes: number | null }[] },
 *   timelock: { more: boolean, waiting: { proposalId: number | null, readyAt: number | null }[] } }} Practice */
async function paintPractice() {
  const c = /** @type {Practice} */ (/** @type {unknown} */ (await call('GET', '/office/practice')));
  byId('practice').hidden = !c.configured;
  if (!c.configured) return [];
  const head = h('h2', { text: 'The practice chain' });
  const again = h('p', { class: 'office-row' }, [h('button', { type: 'button', class: 'btn', text: 'Look again', onclick: () => panel('practice', 'The practice chain', paintPractice) })]);
  if (!c.answers) {
    return [head, h('div', { class: 'office-note bad', role: 'status' }, [h('strong', { text: 'The chain does not answer' }),
      h('p', { text: 'It is stopped, or it runs somewhere else. On a laptop, “dukat-laptop status” says which. On the server, “bash deploy/dukat-node.sh status”.' })]), again];
  }
  if (!c.started) return [head, h('p', { text: c.chainId + ' has no blocks yet.' }), again];
  return [head,
    h('div', { class: 'contract-snapshot' }, [
      h('strong', { text: 'Test coins · Read-only' }),
      h('p', { text: c.chainId + ' · Block ' + c.height }),
      h('time', { datetime: c.at, text: c.at.slice(0, 19).replace('T', ' ') + ' UTC' }),
    ]),
    h('p', { class: 'soft', text: 'These coins are worth nothing. This page cannot send, stake or vote: that happens in your own wallet.' }),
    c.warnings.length ? h('div', { class: 'office-note bad', role: 'status' }, [
      h('strong', { text: c.warnings.length === 1 ? 'One warning' : c.warnings.length + ' warnings' }),
      h('ul', {}, c.warnings.map((w) => h('li', { text: w }))),
    ]) : h('p', { class: 'office-note', text: 'The chain is making blocks. No warnings.' }),
    h('h3', { text: 'Coins' }),
    facts([['Supply', dkt(c.supply)], ['Treasury', dkt(c.treasury.balance)], ['Staked by the treasury', dkt(c.treasury.staked)],
      ['Spent this year', dkt(c.treasury.spent) + ' of at most ' + dkt(c.treasury.ceiling)], ['Validators’ reserve', dkt(c.reserve.balance)],
      ['Owed to validators', dkt(c.reserve.owed)], ['Training pool', dkt(c.training.balance) + ', ' + dkt(c.training.promised) + ' promised'],
      ['Fee for a million gas', dkt(c.gasPrice)]]),
    h('h3', { text: 'Validators' }),
    h('p', { class: 'soft', text: c.network.isNetwork ? `${c.network.working} at work, ${c.network.peers} other nodes connected.`
      : `${c.network.working} at work. Below four this is a workshop: one failure stops the chain.` }),
    table('Validators', ['Name', 'Stake', 'State', 'Licence until'], c.validators.map((v) => [v.name || '—', dkt(v.stake),
      v.jailed ? 'Jailed' : v.working ? 'At work' : 'Waiting', v.licensedUntil === null ? 'None' : when(v.licensedUntil)])),
    h('h3', { text: 'Assembly' }),
    facts([['Members', String(c.assembly.members ?? '—')], ['One day of a vote lasts', c.assembly.quickDays ? 'One minute, for practice' : 'A day']]),
    ...(c.assembly.more || c.timelock.more ? [h('p', { class: 'office-note', text: 'Partial list. More proposals may exist.' })] : []),
    c.assembly.proposals.length ? table('Proposals, up to 10', ['ID', 'Title', 'Status', 'Votes', 'Closes'], c.assembly.proposals.map((p) =>
      [String(p.id ?? '—'), p.title || '—', p.status || '—', p.yes === null ? '—' : `${p.yes} yes, ${p.no} no, ${p.abstain} abstained`, when(p.closes)]))
      : h('p', { text: 'No proposals yet.' }),
    ...(c.timelock.waiting.length ? [table('Waiting to be carried out', ['Proposal', 'Ready at'], c.timelock.waiting.map((q) => [String(q.proposalId ?? '—'), when(q.readyAt)]))] : []),
    again,
  ];
}
async function download() {
  const data = await call('GET', '/office/export');
  const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })), download: `violent-night-meta-${new Date().toISOString().slice(0, 10)}.json` });
  a.click();
}

function forget() {
  token = '';
  try { sessionStorage.removeItem(KEY); } catch { /* memory only */ }
}
function signIn() {
  byId('desk').hidden = true;
  byId('signin').hidden = false;
  byId('metamask').focus();
}

applyReadingView();
setupFlights(true);
// Never inspect a stored office session or ask a wallet before this visit's answer to the birth-year question.
const currentVisit = adultVisit(adultAnswer, (signal) => {
  byId('metamask').addEventListener('click', () => withMetaMask(signal), { signal });
  byId('keplr').addEventListener('click', () => withCosmos(signal), { signal });
  byId('signout').addEventListener('click', async () => {
    try { await call('DELETE', '/office/session'); } catch { /* signed out anyway */ }
    forget();
    location.reload();
  }, { signal });
  try { token = sessionStorage.getItem(KEY) || ''; } catch { /* memory only */ }
  if (token) show().catch((error) => { if (!signal.aborted) alertIn(byId('me'), error); });
  else byId('signin').hidden = false; // the page starts at its title, where the birth-year question leaves the focus
}, () => {
  token = '';
  byId('signin').hidden = true;
  byId('desk').hidden = true;
  for (const id of ['me', 'summary', 'money', 'calls', 'practice', 'contracts', 'reports', 'reviews', 'postcards', 'wallets']) byId(id).replaceChildren();
  note('');
});
