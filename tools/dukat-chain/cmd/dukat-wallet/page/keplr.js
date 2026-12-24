// What both pages share: Keplr, and the road of a transaction. A page asks dukat-wallet to write it, Keplr shows and
// signs it, and dukat-wallet sends it. No key and no secret word ever comes here.

export const $ = (id) => document.getElementById(id);
const KEEP = 'dukat-practice-connected';

/** @type {{ me: null | { chainId: string, address: string, publicKey: string, name: string }, busy: boolean, look: () => Promise<void> }} */
export const page = { me: null, busy: false, look: async () => {} }; // "look" reads the page's own data again

const toBase64 = (bytes) => btoa(String.fromCharCode(...bytes));
export const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export async function ask(path, body) {
  let res;
  try {
    res = await fetch('/api/' + path, body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw new Error('dukat-wallet no longer answers. Start "dukat-wallet page" again.');
  }
  const out = await res.json();
  if (!res.ok) throw new Error(sentence(out.error));
  return out;
}

const sentence = (text) => (text ? text[0].toUpperCase() + text.slice(1) + (/[.!?]$/.test(text) ? '' : '.') : 'Something went wrong.');

/** Makes an element. Text always goes in as text: names and proposals are written by other people. */
export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null && c !== undefined));
  return node;
}

export async function connect() {
  const keplr = window.keplr;
  if (!keplr) { $('missing').hidden = false; return; }
  const chain = await ask('chain');
  await keplr.experimentalSuggestChain(chain);
  await keplr.enable(chain.chainId);
  const key = await keplr.getKey(chain.chainId);
  page.me = { chainId: chain.chainId, address: key.bech32Address, publicKey: toBase64(key.pubKey), name: key.name };
  localStorage.setItem(KEEP, '1');
  await page.look();
}

export function whyNot(error) {
  const text = String(error?.message || error);
  return /reject|denied|closed/i.test(text) ? 'You said no in Keplr. Nothing was sent.' : sentence(text);
}

/** The same value always gives the same text, whatever order its fields are in. */
const steady = (v) => (Array.isArray(v) ? '[' + v.map(steady).join() + ']'
  : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + steady(v[k])).join() + '}' : JSON.stringify(v));

/** For messages Keplr does not know. It shows them field by field, with a sentence in the memo, where it would show bytes. */
async function signReadable(keplr, draft) {
  const doc = JSON.parse(draft.readable);
  const { signed, signature } = await keplr.signAmino(draft.chainId, page.me.address, doc, { preferNoSetFee: true, preferNoSetMemo: true });
  if (steady(signed) !== steady(JSON.parse(draft.readable))) throw new Error('Keplr changed the fee or the memo. Leave both as they are, then try again.');
  return { signed: { bodyBytes: fromBase64(draft.body), authInfoBytes: fromBase64(draft.authInfo) }, signature };
}

/** Writes, signs, sends, and waits for the block. "done" is the title at the end, or a function that shows the end itself. */
export async function carry(intent, done) {
  if (page.busy) return;
  page.busy = true;
  try {
    const keplr = window.keplr;
    const key = await keplr.getKey(page.me.chainId);
    if (key.bech32Address !== page.me.address) {
      await connect();
      throw new Error('Keplr now shows another account. Look at the page again, then repeat this.');
    }
    const draft = await ask('prepare', { address: page.me.address, publicKey: page.me.publicKey, intent });
    const fee = draft.fee + (draft.free ? ', and the treasury pays it' : '');
    const { signed, signature } = draft.readable ? await signReadable(keplr, draft) : await keplr.signDirect(draft.chainId, page.me.address, {
      bodyBytes: fromBase64(draft.body), authInfoBytes: fromBase64(draft.authInfo), chainId: draft.chainId,
      // Keplr takes anything that can write itself as a number. A plain 0, the first account's, it would leave out.
      accountNumber: { toString: () => draft.accountNumber },
    }, { preferNoSetFee: true, preferNoSetMemo: true });
    for (const d of document.querySelectorAll('dialog[open]')) d.close();
    tell('On its way', 'The next block takes about five seconds.', true);
    const { hash } = await ask('send', { body: toBase64(signed.bodyBytes), authInfo: toBase64(signed.authInfoBytes), signature: signature.signature });
    for (let tries = 0; ; tries++) {
      const result = await ask('result?hash=' + hash);
      if (result.height) {
        await page.look();
        if (typeof done === 'function') await done(result, fee);
        else tell(done, landed(result, fee));
        return;
      }
      if (tries > 60) throw new Error('No block has it after a minute. Look at your balance before you send it again.');
      await new Promise((r) => setTimeout(r, 1000));
    }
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
    const go = form.querySelector('.go');
    const wrong = form.querySelector('.wrong');
    wrong.hidden = true;
    go.disabled = true;
    try {
      await carry(...write(Object.fromEntries(new FormData(form))));
    } catch (e) {
      if (!$('told').open) { wrong.textContent = whyNot(e); wrong.hidden = false; } else tell('Not done', whyNot(e));
    } finally { go.disabled = false; }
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
  if (localStorage.getItem(KEEP) && window.keplr) connect().catch(() => {});
}
