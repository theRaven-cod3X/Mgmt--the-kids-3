// What the pages share: the account from Keplr, what a page says while a transaction is on its way, and small helpers.

import { inApp } from './in-app.js';
import { reword } from './names.js';
import { account, ask, sentence, sign } from './sign.js';

export { ask, fromBase64 } from './sign.js';

export const $ = (id) => document.getElementById(id);
const KEEP = 'dukat-practice-connected';

/** @type {{ me: null | { chainId: string, address: string, publicKey: string, name: string }, busy: boolean, look: () => Promise<void> }} */
export const page = { me: null, busy: false, look: async () => {} }; // "look" reads the page's own data again

/** Makes an element. Text always goes in as text: names and proposals are written by other people. */
export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null && c !== undefined));
  return node;
}

// On a phone the page has an https address in the owner's private network (docs/DEVICES.md), and Keplr is an app with a
// browser of its own.
const away = globalThis.location?.protocol === 'https:';
if (away) for (const n of document.querySelectorAll('.kick')) if (n.textContent === 'On this computer only') n.textContent = 'In your private network only';

function nowhere() {
  const missing = $('missing');
  if (away && !inApp) missing.replaceChildren('This page has to be opened inside the Keplr app. ',
    // Keplr's own scheme. Its https link would tell a server which address this is.
    el('a', { href: 'keplrwallet://web-browser?url=' + encodeURIComponent(location.href), textContent: 'Open it in Keplr' }),
    '. If nothing happens, copy the address and paste it into the browser that Keplr has.');
  missing.hidden = false;
}

export async function connect() {
  const me = await account();
  if (!me) { nowhere(); return; }
  page.me = me;
  localStorage.setItem(KEEP, '1');
  await page.look();
}

export function whyNot(error) {
  const text = String(error?.message || error);
  return /reject|denied|closed/i.test(text) ? 'You said no in Keplr. Nothing was sent.' : sentence(reword(text));
}

/** Signs and sends. "done" is the title at the end, or a function that shows the end itself. */
export async function carry(intent, done) {
  if (page.busy) return;
  page.busy = true;
  try {
    const { result, fee: most, free } = await sign(page.me, intent, () => {
      for (const d of document.querySelectorAll('dialog[open]')) d.close();
      tell('On its way', 'The next block takes about five seconds.', true);
    });
    const fee = most + (free ? ', and the treasury pays it' : '');
    await page.look();
    if (typeof done === 'function') await done(result, fee);
    else tell(done, landed(result, fee));
  } catch (e) {
    if (e.name === 'OtherAccount') await connect();
    throw e;
  } finally { page.busy = false; }
}

export const landed = ({ height }, fee) => 'It is in block ' + height.toLocaleString('en') + '. The network’s fee was at most ' + fee + '.';

export function tell(title, words, waiting = false) {
  $('told-title').textContent = title;
  $('told-words').textContent = words;
  $('told-box').classList.toggle('waiting', waiting);
  $('told-close').hidden = waiting;
  if (!$('told').open) $('told').showModal();
  $(waiting ? 'told-title' : 'told-close').focus();
}

/** For the buttons that have no form. */
export const press = (intent, done) => async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  try { await carry(intent, done); } catch (e) { tell('Not done', whyNot(e)); } finally { button.disabled = false; }
};

/** Sends a form through Keplr. "write" gives the intent and what to say when it is done. */
export function sends(form, write) {
  form.onsubmit = async (event) => {
    event.preventDefault();
    const go = form.querySelectorAll('.go,[data-go]');
    const wrong = form.querySelector('.wrong');
    wrong.hidden = true;
    for (const b of go) b.disabled = true;
    try {
      await carry(...write(Object.fromEntries(new FormData(form))));
    } catch (e) {
      if (!$('told').open) { wrong.textContent = whyNot(e); wrong.hidden = false; } else tell('Not done', whyNot(e));
    } finally { for (const b of go) b.disabled = false; }
  };
}

export const number = (text) => text.replace(' DUKT', '');
export const nice = (text) => { const [whole, rest] = number(text).split('.'); return Number(whole).toLocaleString('en') + (rest ? '.' + rest : ''); };

/** Changes a list only when it would look different, so a refresh takes nobody's focus. */
export function replace(list, items) {
  const next = el('ul', {}, ...items);
  if (list.innerHTML !== next.innerHTML) {
    const at = [...list.querySelectorAll('button')].indexOf(document.activeElement);
    list.replaceChildren(...next.childNodes);
    if (at >= 0) list.querySelectorAll('button')[at]?.focus();
  }
}

export function block(height) {
  $('beat').classList.toggle('on', height > 0);
  $('block').textContent = height > 0 ? 'Block ' + height.toLocaleString('en') : 'No chain';
}

const quietly = (e) => { $('trouble').textContent = whyNot(e); $('trouble').hidden = false; };

/** Starts a page: its buttons, and a look at the chain every few seconds. */
export async function begin(look) {
  page.look = async () => {
    try { await look(); $('trouble').hidden = true; } catch (e) {
      block(0);
      $('trouble').textContent = e.message;
      $('trouble').hidden = false;
    }
  };
  $('told-close').onclick = () => $('told').close();
  $('told').addEventListener('cancel', (e) => { if (page.busy) e.preventDefault(); });
  for (const button of document.querySelectorAll('[data-close]')) button.onclick = () => button.closest('dialog').close();
  $('connect').onclick = () => connect().catch(quietly);
  window.addEventListener('keplr_keystorechange', () => { if (page.me && !page.busy) connect().catch(quietly); });
  await page.look();
  setInterval(() => { if (!page.busy && !document.hidden) page.look(); }, 5000);
  if (inApp || (localStorage.getItem(KEEP) && window.keplr)) connect().catch(() => {});
}

// ---------- steering, on foot and at sea ----------

export const WAYS = { '0,-1': 1, '1,-1': 2, '1,0': 3, '1,1': 4, '0,1': 5, '-1,1': 6, '-1,0': 7, '-1,-1': 8 };
export const NAMED = { ArrowUp: [0, -1], w: [0, -1], ArrowDown: [0, 1], s: [0, 1], ArrowLeft: [-1, 0], a: [-1, 0], ArrowRight: [1, 0], d: [1, 0] };
export const typing = (e) => e.target.closest?.('input,select,textarea,dialog,summary,a') || e.ctrlKey || e.metaKey || e.altKey;

/** Fills a pad with eight arrows. "hold" gets the direction while a finger is down, and then null. "tap" gets the way of one press from the keyboard. "middle" is what stands between them. */
export function arrows(pad, hold, tap, middle = el('span')) {
  for (const [y, row] of ['↖↑↗', '← →', '↙↓↘'].entries()) for (const [x, arrow] of [...row].entries()) {
    const to = [x - 1, y - 1];
    if (arrow === ' ') { pad.append(middle); continue; }
    const b = el('button', { type: 'button', textContent: arrow, value: WAYS[to] });
    b.setAttribute('aria-label', [['up', '', 'down'][y], ['left', '', 'right'][x]].filter(Boolean).join(' and '));
    b.addEventListener('pointerdown', (e) => { hold(to); b.setPointerCapture(e.pointerId); });
    for (const end of ['pointerup', 'pointercancel']) b.addEventListener(end, () => hold(null));
    b.addEventListener('click', (e) => { if (e.detail === 0) tap(WAYS[to]); });
    pad.append(b);
  }
}
