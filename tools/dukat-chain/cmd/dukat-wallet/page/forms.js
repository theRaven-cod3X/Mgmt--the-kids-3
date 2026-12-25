// Forms made on the spot, and ballots that stay sealed. The pages of the Assembly and the Senate share them.
import { $, ask, carry, el, page, sends, tell, whyNot } from './keplr.js';

/** A field: { name, label, small, kind: 'text' | 'long' | 'choice' | 'pick' | 'number', options: [[value, words]], value, most, free } */
function field(f) {
  const props = { name: f.name, required: !f.free };
  if (f.most) props.maxLength = f.most;
  if (f.kind === 'pick') {
    return el('fieldset', { className: 'pick' }, el('legend', { textContent: f.label }), ...f.options.map(([value, words], i) =>
      el('label', {}, el('input', { type: 'radio', name: f.name, value, checked: f.value ? f.value === value : !i }), el('span', { textContent: words }))));
  }
  const input = f.kind === 'long' ? el('textarea', props) : f.kind === 'choice' ? el('select', props, ...f.options.map(([value, words]) => el('option', { value, textContent: words })))
    : el('input', { ...props, type: f.kind === 'number' ? 'number' : 'text', autocomplete: 'off', placeholder: f.hint || '' });
  if (f.kind === 'number') input.min = '0';
  if (/^(who|link|world|to)$/.test(f.name)) input.spellcheck = false;
  if (f.value !== undefined) input.value = f.value;
  return el('label', {}, f.label, f.small ? el('small', { textContent: f.small }) : null, input);
}

/** Opens a form. "write" gets the values and gives the intent and what to say at the end, as in sends(). */
export function form({ title, words, fields = [], more = [], go = 'Open Keplr', write }) {
  const id = 'form-' + Math.random().toString(36).slice(2);
  const box = el('form', { method: 'dialog' }, el('h2', { id, textContent: title }), words ? el('p', { className: 'quiet', textContent: words }) : null, ...fields.map(field), ...more,
    el('p', { className: 'wrong', role: 'alert', hidden: true }),
    el('div', { className: 'acts' }, el('button', { type: 'button', className: 'cancel', textContent: 'Cancel', onclick: () => dialog.close() }), el('button', { className: 'go', textContent: go })));
  const dialog = el('dialog', { onclose: () => dialog.remove() }, box);
  dialog.setAttribute('aria-labelledby', id);
  sends(box, write);
  document.body.append(dialog);
  dialog.showModal();
}

// ---------- sealed ballots ----------
// A sealed ballot is a fingerprint of the choice and of a random number. Only this browser knows both until the ballot
// is opened, so they are kept here. A ballot that was on its way when something broke is kept beside the one before.

const place = (b) => ['dukat-ballot', page.me.chainId, page.me.address, b.vote, b.id, b.stage].join(' ');
const kept = (b) => { try { return JSON.parse(localStorage.getItem(place(b))) || []; } catch { return []; } };
/** Does this browser know what was on that ballot? */
export const remembers = (b) => kept(b).length > 0;

export const SEALED = 'This browser keeps what is on it. Come back here with the same browser once the vote is closed and open it, or it does not count.';
const SEALED_ANSWER = 'This browser keeps what is in it. Come back here with the same browser once the time to seal is over and open it, or it does not count.';

const intentOf = (b, on, salt, how) => (b.vote === 'election' ? { do: how + '_ballot', id: b.id, stage: b.stage, ballot: on, salt }
  : { do: how + (b.vote === 'case' ? '_answer' : '_vote'), id: b.id, stage: b.stage, choice: on, salt });

/** b: { vote: 'election' | 'proposal' | 'case', id, stage }. "on" is the ballot paper, or yes, no or abstain, or a juror's true, false or between. */
export function sealed(b, on) {
  const salt = Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) => n.toString(16).padStart(2, '0')).join('');
  localStorage.setItem(place(b), JSON.stringify([{ on, salt }, ...kept(b)].slice(0, 4)));
  return [intentOf(b, on, salt, 'seal'), () => (b.vote === 'case' ? tell('Your sealed answer is in', SEALED_ANSWER) : tell('Your sealed ballot is in', SEALED))];
}

export const openSealed = (b) => async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const all = kept(b).map(({ on, salt }) => intentOf(b, on, salt, 'open'));
    if (!all.length) throw new Error('This browser does not know what you sealed. Open it where you sealed it.');
    let fits;
    let why;
    for (const intent of all) { // the newest first. The chain says which one it holds
      try {
        await ask('prepare', { address: page.me.address, publicKey: page.me.publicKey, intent });
        fits = intent;
        break;
      } catch (e) { why ||= e; }
    }
    if (!fits) throw why;
    await carry(fits, b.vote === 'case' ? 'Your answer is open and counts' : 'Your ballot is open and counts');
  } catch (e) { tell('Not done', whyNot(e)); } finally { button.disabled = false; }
};
