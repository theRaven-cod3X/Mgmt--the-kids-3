// Private, advisory only. No vote, receipt, consent or signing material is stored on the device.
import { el } from './elements.js';
import { baseLanguage, plain } from './i18n.js';
import { api } from './api.js';
import { choices, proofMatches, voteRequest } from './ballot.js';

export const BALLOT_WORDS = {
  title: 'Advisory vote',
  none: 'No ballot is available.',
  upcoming: 'Voting has not started.',
  closed: 'Voting has closed.',
  ineligible: 'This wallet cannot vote in this round.',
  abstain: 'Abstain',
  review: 'Review vote',
  terms: 'One final vote. Signing moves no funds. Only totals and receipt hashes may be published after closing.',
  consent: 'I agree that private reviewers can see my wallet address, vote and signature until 30 days after closing.',
  submit: 'Sign and submit',
  download: 'Download private receipt',
  private: 'This receipt reveals your vote and wallet. Keep it private.',
  recorded: 'Vote recorded',
  unknown: 'We could not confirm your vote. Check again before retrying.',
};
const w = BALLOT_WORDS;
/** @param {string} text @param {string} [style] */
const line = (text, style = 'soft') => el('p', {class:style, text});
/** @param {string} text @param {() => void} onclick @param {string} [style] */
const button = (text, onclick, style = '') => el('button', { type:'button', class:'btn ' + style, text, onclick });
/** @param {import('./ballot.js').Choice} choice */
const label = choice => plain(choice === 'yes' ? 'Yes' : choice === 'no' ? 'No' : w.abstain);

/** @param {{ address:string, session:string, provider:string, expires:number, signal:AbortSignal,
 * active:()=>boolean, login:()=>void }} options */
export function ballotView({ address, session, provider, expires, signal, active, login }) {
  const title = el('summary', {text:plain(w.title)});
  const body = el('div', {class:'dao-body', 'aria-live':'polite'});
  const box = /** @type {HTMLDetailsElement} */ (el('details', {class:'dao-review advisory'}, [title, body]));
  /** @type {AbortController|null} */
  let request = null;
  let sent = false;
  function clear() {
    request?.abort();
    request = null;
    body.replaceChildren();
    sent = false;
  }
  function reset() { clear(); box.open = false; }
  function cancel() {
    if (sent) return retry(w.unknown);
    reset();
    title.focus();
  }
  const enabled = () => !signal.aborted && box.isConnected && box.open && active() && Date.now() < expires;
  /** @param {AbortSignal} visit */
  const current = visit => !visit.aborted && enabled();
  /** @param {string} message */
  function retry(message) {
    clear();
    body.append(line(plain(message)), button(plain('Try again'), read));
  }
  function loginAgain() {
    clear();
    body.append(button(plain('Sign in'), login));
  }
  /** @param {number} until @param {AbortSignal} visit */
  function expire(until, visit) {
    if (!Number.isFinite(until) || visit.aborted) return;
    const timer = setTimeout(() => {
      if (Date.now() < until) expire(until, visit);
      else if (Date.now() >= expires) loginAgain();
      else retry(sent ? w.unknown : w.closed);
    }, Math.min(2147483647, Math.max(0, until - Date.now())));
    visit.addEventListener('abort', () => clearTimeout(timer), {once:true});
  }
  async function read() {
    clear();
    if (Date.now() >= expires) return loginAgain();
    if (!enabled()) return reset();
    const visit = (request = new AbortController()).signal;
    expire(expires, visit);
    body.append(line('…'));
    const status = await api.ballotStatus(session, address, visit).catch(error => error?.status === 401 ? 'login' : null);
    if (!current(visit)) return;
    if (status === 'login') return loginAgain();
    if (!status || !status.enabled) return retry(status ? w.none : 'That did not work. Try again.');
    const {proposal:p, phase, totals, receipt} = status;
    const date = new Intl.DateTimeFormat(baseLanguage(), {dateStyle:'medium', timeStyle:'short', timeZone:'UTC'});
    body.replaceChildren(el('strong', {dir:'auto', text:p.title}), line(p.summary, 'dao-brief'),
      el('bdi', {dir:'ltr', class:'small', text:p.id + ' · #' + p.round}),
      line(date.format(new Date(p.opensAt)) + ' – ' + date.format(new Date(p.closesAt)) + ' UTC', 'soft small'));
    // Keep an existing proof available even if the public count cannot be verified.
    if (receipt) recorded(visit, p, receipt);
    if (phase === 'closed') {
      body.append(line(plain(w.closed), 'dao-facts'));
      if (totals) {
        const results = await api.ballotResults().catch(() => null);
        if (!current(visit)) return;
        if (!results || !Object.keys(p).every(k => p[/** @type {keyof typeof p} */(k)] === results.proposal[/** @type {keyof typeof p} */(k)]) ||
            choices.some(k => totals[k] !== results.totals[k]) || (receipt && !results.receipts.includes(receipt))) {
          body.append(line(plain(w.unknown)), button(plain('Try again'), read));
          return;
        }
        const number = new Intl.NumberFormat(baseLanguage());
        body.append(el('div', {class:'ballot-counts'}, choices.map(k => el('span', {text:label(k) + ' · ' + number.format(totals[k])}))));
      }
    }
    if (receipt || phase === 'closed') return;
    if (phase === 'upcoming' || !status.eligible) {
      body.append(line(plain(phase === 'upcoming' ? w.upcoming : w.ineligible)), button(plain('Try again'), read));
      return;
    }
    expire(Date.parse(p.closesAt), visit);
    const choose = el('div', {class:'actions'});
    const action = el('div', {class:'ballot-action'});
    body.append(line(plain(w.terms), 'hint'), choose, action);
    for (const choice of choices) choose.append(button(label(choice), () => {
      if (!current(visit)) return;
      choose.replaceChildren(line(plain(w.review) + ' · ' + label(choice), 'dao-facts'));
      const consent = /** @type {HTMLInputElement} */ (el('input', {type:'checkbox', autocomplete:'off'}));
      const submit = button(plain(w.submit), async () => {
        if (!consent.checked || consent.disabled || !current(visit)) return;
        consent.disabled = true;
        submit.setAttribute('disabled', '');
        const note = line(plain('Waiting for your wallet…'));
        action.append(note);
        const stillHere = () => current(visit) && consent.checked && consent.isConnected;
        const result = await voteRequest({address, session, provider, round:status, choice, consent:consent.checked},
          stillHere, visit, api, undefined, () => { sent = true; note.textContent = '…'; });
        if (!stillHere()) return;
        if (result.state === 'recorded') {
          sent = false;
          clear();
          const saved = (request = new AbortController()).signal;
          expire(expires, saved);
          recorded(saved, p, result.proof.receipt, result.proof);
        } else if (result.state === 'sign-in') loginAgain();
        else retry(result.state === 'unknown' || result.state === 'refresh' ? w.unknown : 'No signed request was sent.');
      }, 'primary');
      submit.setAttribute('disabled', '');
      consent.addEventListener('change', () => submit.toggleAttribute('disabled', !consent.checked));
      action.replaceChildren(el('bdi', {dir:'ltr', class:'dao-address', text:address}),
        el('label', {class:'ballot-consent'}, [consent, plain(w.consent)]),
        el('div', {class:'actions'}, [submit, button(plain('Cancel'), cancel)]));
      consent.focus();
    }));
  }

  /** @param {AbortSignal} visit @param {import('./ballot.js').Proposal} proposal @param {string} receipt
   * @param {import('./ballot.js').Proof} [local] */
  function recorded(visit, proposal, receipt, local) {
    const download = button(plain(w.download), async () => {
      if (!current(visit) || !download.isConnected) return;
      download.setAttribute('disabled', '');
      try {
        const proof = local || await api.ballotProof(session, address, visit);
        if (!await proofMatches(proof, address, proposal, receipt)) throw new Error('Unconfirmed ballot');
        if (!current(visit)) return;
        const url = URL.createObjectURL(new Blob([JSON.stringify(proof, null, 2)], {type:'application/json'}));
        try { el('a', {href:url, download:'pip-ballot.json'}).click(); }
        finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
      } catch {
        if (current(visit)) retry(w.unknown);
      } finally { download.removeAttribute('disabled'); }
    });
    if (local) body.append(el('strong', {dir:'auto',text:proposal.title}));
    body.append(line(plain(w.recorded), 'dao-member'), el('bdi', {dir:'ltr', class:'dao-address', text:receipt}),
      line(plain(w.private), 'soft small'), download);
  }

  signal.addEventListener('abort', reset, {once:true});
  box.addEventListener('toggle', () => { if (box.open) read(); else clear(); });
  for (const event of ['keplr_keystorechange', 'leap_keystorechange', 'pagehide']) {
    window.addEventListener(event, reset, {signal});
  }
  return {box, reset};
}
