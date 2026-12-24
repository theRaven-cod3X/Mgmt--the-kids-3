// Private, advisory only. No vote, receipt, consent or signing material is stored on the device.
import { el } from './elements.js';
import { baseLanguage, dateLanguage, plain } from './speak.js';
import { api } from './api.js';
import { choices, proofMatches, voteRequest } from './ballot.js';
import { countEvidence, reviewEndsAt } from './pilot-data.js';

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
  status: 'Check vote status',
  deadline: 'The private review ends {date} UTC. Withdrawing ends your access sooner.',
  countFailed: 'We couldn’t check the public count. Your recorded vote is not affected.',
  countAbsent: 'No public count is available. A count is published only after closing, with at least five ballots.',
  countMismatch: 'The public count does not match this proposal, round or receipt, so its totals are withheld. Your recorded vote is not affected.',
  countAgain: 'Check public count again',
  countCheck: 'Check public count',
  fileFailed: 'The receipt file pip-ballot.json could not be downloaded. Your recorded vote is not affected.',
  fileAgain: 'Retry download',
  advisory: 'Advisory only. The result is advice to the DAO: it cannot move funds, release software or change the Charter.',
  included: 'Your receipt appears in this round. Inclusion alone does not authorize any action or certify the election.',
  fileEnded: 'The private review has ended, so pip-ballot.json is no longer available. Your recorded vote is not affected.',
  fileRevoked: 'This wallet no longer has access to pip-ballot.json. Your recorded vote is not affected.',
};
// The private review ends 30 days after closing (reviewEndsAt). The journal's clock decides; this date grants no access.
const w = BALLOT_WORDS;
/** @param {string} text @param {string} [style] */
const line = (text, style = 'soft') => el('p', {class:style, text});
/** @param {string} text @param {() => void} onclick @param {string} [style] */
const button = (text, onclick, style = '') => el('button', { type:'button', class:'btn ' + style, text, onclick });
/** @param {import('./ballot.js').Choice} choice */
const label = choice => plain(choice === 'yes' ? 'Yes' : choice === 'no' ? 'No' : w.abstain);

/** A problem and its own retry stay together. The button is never moved, so a focused retry keeps its focus.
 * @param {HTMLElement | null} retry */
function problem(retry) {
  const box = el('div', {class:'ballot-problem'});
  /** @type {HTMLElement | null} */
  let note = null;
  return {
    box,
    /** Replace the message with a new node so that it is announced again. @param {string} text */
    say(text) {
      const next = el('p', {role:'alert', class:'ballot-note', text});
      if (note?.isConnected) note.replaceWith(next); else box.replaceChildren(next, ...(retry ? [retry] : []));
      note = next;
    },
  };
}
/** The player's focus was on this element, or was lost with a removed one. Focus they moved elsewhere stays there.
 * @param {Element} element */
const hadFocus = element => {
  const active = document.activeElement;
  return active === element || !active || active === document.body;
};
/** Keep the focused control and its message fully between the game's bars. @param {Element} area */
const reveal = area => area.scrollIntoView({block:'nearest', inline:'nearest'});
/** @param {Element} element @returns {Element | null} the nearest ancestor that scrolls vertically */
function scroller(element) {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const {overflowY} = getComputedStyle(node);
    if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight) return node;
  }
  return null;
}
/** Show the whole group when it fits. Otherwise start at the anchor, so the answer, the checkbox and the full
 * statement are in view; the wallet stays one scroll up and the buttons one scroll down.
 * @param {Element} group @param {Element} anchor */
function fit(group, anchor) {
  const box = scroller(group);
  const area = box?.getBoundingClientRect() ?? {top:0, bottom:innerHeight};
  const room = area.bottom - area.top;
  // Pair the wallet with the answer only if that makes everything fit; otherwise keep them stacked.
  if (group.getBoundingClientRect().height > room) {
    group.classList.add('paired');
    if (group.getBoundingClientRect().height > room) group.classList.remove('paired');
  }
  const g = group.getBoundingClientRect();
  const edge = Math.max(0, Math.min(6, (room - g.height) / 2));
  const delta = g.height > room ? anchor.getBoundingClientRect().top - area.top - 2 :
    g.top < area.top + edge ? g.top - area.top - edge : g.bottom > area.bottom - edge ? g.bottom - area.bottom + edge : 0;
  if (delta) (box || document.scrollingElement)?.scrollBy({top:delta});
}

/** @param {{ address:string, session:string, provider:string, expires:number, signal:AbortSignal,
 * active:()=>boolean, login:()=>void }} options */
export function ballotView({ address, session, provider, expires, signal, active, login }) {
  const title = el('summary', {text:plain(w.title)});
  // The question and round stay while a retry runs. Only the part below them changes.
  const head = el('div', {class:'ballot-head'});
  const main = el('div', {class:'ballot-main'});
  const body = el('div', {class:'dao-body', 'aria-live':'polite'}, [head, main]);
  const box = /** @type {HTMLDetailsElement} */ (el('details', {class:'dao-review advisory'}, [title, body]));
  /** @type {AbortController|null} */
  let request = null;
  let sent = false;
  function clear() {
    request?.abort();
    request = null;
    main.replaceChildren();
    sent = false;
  }
  function reset() { clear(); head.replaceChildren(); box.open = false; }
  function cancel() {
    if (sent) return uncertain();
    reset();
    title.focus();
  }
  const enabled = () => !signal.aborted && box.isConnected && box.open && active() && Date.now() < expires;
  /** @param {AbortSignal} visit */
  const current = visit => !visit.aborted && enabled();
  /** Put focus on the new first action when the old one disappeared with the player's focus. @param {boolean} had */
  function settle(had) {
    const next = main.querySelector('button:not([disabled])') || main.querySelector('[tabindex="-1"]');
    if (had && next instanceof HTMLElement && hadFocus(next)) { next.focus(); reveal(next); }
  }
  /** @param {string} message */
  function retry(message) {
    const had = box.contains(document.activeElement) || hadFocus(main);
    clear();
    main.append(line(plain(message)), button(plain('Try again'), () => read()));
    settle(had);
  }
  // A submission whose result is unknown is never signed or sent again here: the player can only read its status.
  function uncertain() {
    const had = box.contains(document.activeElement) || hadFocus(main);
    clear();
    const again = button(plain(w.status), () => read({count:false, pending:{note, again}}));
    const note = problem(again);
    note.say(plain(w.unknown));
    main.append(note.box);
    settle(had);
  }
  function loginAgain() {
    clear();
    head.replaceChildren();
    main.append(button(plain('Sign in'), login));
  }
  /** @param {number} until @param {AbortSignal} visit */
  function expire(until, visit) {
    if (!Number.isFinite(until) || visit.aborted) return;
    const timer = setTimeout(() => {
      if (Date.now() < until) expire(until, visit);
      else if (Date.now() >= expires) loginAgain();
      else if (sent) uncertain();
      else retry(w.closed);
    }, Math.min(2147483647, Math.max(0, until - Date.now())));
    visit.addEventListener('abort', () => clearTimeout(timer), {once:true});
  }
  /** Reads the private status, then the public count unless only the status was asked for. While a vote is unconfirmed,
   * the status check runs in place: its message and button stay, and a failure is announced again beside them.
   * @param {{count?:boolean, pending?:{note:ReturnType<typeof problem>, again:HTMLElement}}} [only] */
  async function read({count = true, pending} = {}) {
    const had = box.contains(document.activeElement);
    const keep = !!pending?.again.isConnected;
    if (keep && pending?.again.hasAttribute('aria-disabled')) return;
    if (keep) { request?.abort(); request = null; } else clear();
    if (Date.now() >= expires) return loginAgain();
    if (!enabled()) return reset();
    const visit = (request = new AbortController()).signal;
    expire(expires, visit);
    if (keep) pending?.again.setAttribute('aria-disabled', 'true'); else main.append(line('…'));
    const status = await api.ballotStatus(session, address, visit).catch(error => error?.status === 401 ? 'login' : null);
    pending?.again.removeAttribute('aria-disabled');
    if (!current(visit)) return;
    if (status === 'login') return loginAgain();
    if (!status && keep && pending) {
      const focused = hadFocus(pending.again);
      pending.note.say(plain(w.unknown));
      if (focused) { pending.again.focus(); reveal(pending.note.box); }
      return;
    }
    if (!status || !status.enabled) {
      if (status) head.replaceChildren();
      return retry(status ? w.none : 'That did not work. Try again.');
    }
    const {proposal:p, phase, totals, receipt} = status;
    const date = new Intl.DateTimeFormat(dateLanguage(), {dateStyle:'medium', timeStyle:'short', timeZone:'UTC'});
    head.replaceChildren(el('strong', {dir:'auto', text:p.title}), line(p.summary, 'dao-brief'),
      el('bdi', {dir:'ltr', class:'small', text:p.id + ' · #' + p.round}),
      line(date.format(new Date(p.opensAt)) + ' – ' + date.format(new Date(p.closesAt)) + ' UTC', 'soft small'));
    main.replaceChildren();
    // A recorded vote and its private receipt stay, whatever happens to the public count.
    if (receipt) recorded(visit, p, receipt);
    if (phase === 'closed') {
      main.append(line(plain(w.closed), 'dao-facts'));
      if (totals) publicCount(visit, p, totals, receipt, count);
    }
    settle(had);
    if (receipt || phase === 'closed') return;
    if (phase === 'upcoming' || !status.eligible) {
      main.append(line(plain(phase === 'upcoming' ? w.upcoming : w.ineligible)), button(plain('Try again'), () => read()));
      return settle(had);
    }
    expire(Date.parse(p.closesAt), visit);
    const choose = el('div', {class:'actions'});
    const action = el('div', {class:'ballot-action'});
    main.append(line(plain(w.advisory), 'dao-facts ballot-advisory'), line(plain(w.terms), 'hint'), choose, action);
    for (const choice of choices) choose.append(button(label(choice), () => {
      if (!current(visit)) return;
      // Choosing only opens the review. A fresh review always starts unchecked, with signing disabled.
      choose.replaceChildren();
      const consent = /** @type {HTMLInputElement} */ (el('input', {type:'checkbox', autocomplete:'off'}));
      consent.checked = false;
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
          const focused = box.contains(document.activeElement) || hadFocus(submit);
          sent = false;
          clear();
          const saved = (request = new AbortController()).signal;
          expire(expires, saved);
          recorded(saved, p, result.proof.receipt, result.proof);
          settle(focused);
        } else if (result.state === 'sign-in') loginAgain();
        else if (result.state === 'unknown' || result.state === 'refresh') uncertain();
        else retry('No signed request was sent.');
      }, 'primary');
      submit.setAttribute('disabled', '');
      consent.addEventListener('change', () => submit.toggleAttribute('disabled', !consent.checked));
      const answer = line(plain(w.review) + ' · ' + label(choice), 'dao-facts ballot-answer');
      // The wallet, the exact answer and the whole disclosure stay together, in reading order.
      const review = el('div', {class:'ballot-review', role:'group', 'aria-label':plain(w.review)}, [
        el('div', {class:'ballot-pick'}, [
          el('p', {class:'ballot-wallet'}, [el('span', {class:'small soft', text:plain('Wallet') + ' '}),
            el('bdi', {dir:'ltr', class:'dao-address', text:address})]),
          answer]),
        el('label', {class:'ballot-consent'}, [consent, el('span', {text:plain(w.consent)})]),
      ]);
      action.replaceChildren(review, el('div', {class:'actions'}, [submit, button(plain('Cancel'), cancel)]));
      consent.focus({preventScroll:true});
      fit(review, answer);
    }));
  }

  /** The public count is checked on its own: no private status, receipt, signature or vote is requested again.
   * Unverified or inconsistent totals are never shown.
   * @param {AbortSignal} visit @param {import('./ballot.js').Proposal} p @param {import('./ballot.js').Totals} totals
   * @param {string | null} receipt @param {boolean} now */
  function publicCount(visit, p, totals, receipt, now) {
    const slot = el('div', {class:'ballot-count'});
    const again = button(plain(now ? w.countAgain : w.countCheck), () => check(again));
    const note = problem(again);
    let busy = false;
    /** @param {HTMLElement} [trigger] */
    async function check(trigger) {
      if (busy || !current(visit)) return;
      busy = true;
      trigger?.setAttribute('aria-disabled', 'true');
      /** @type {'failed'|'absent'|'mismatch'|'published'|'included'} */
      let outcome = 'failed';
      try {
        // Missing optional fields are left out, as the shared contract asks.
        const evidence = countEvidence(await api.ballotResults(), {proposal:p, totals, ...(receipt ? {receipt} : {})}, Date.now());
        outcome = evidence === 'published' || evidence === 'included' ? evidence : evidence === 'early' ? 'absent' : 'mismatch';
      } catch (error) {
        const failure = /** @type {import('./api.js').ApiError & {code?:string}} */ (error);
        // A reply the game cannot read is evidence that does not match, not an outage (marker proposed for api.js).
        outcome = failure?.code === 'invalid-shape' ? 'mismatch' : failure?.status === 404 ? 'absent' : 'failed';
      } finally {
        busy = false;
        trigger?.removeAttribute('aria-disabled');
      }
      if (!current(visit) || !slot.isConnected) return;
      const focused = !!trigger && hadFocus(trigger);
      again.textContent = plain(w.countAgain);
      if (outcome === 'failed') {
        note.say(plain(w.countFailed));
        if (!note.box.isConnected) slot.replaceChildren(note.box);
        if (focused) { again.focus(); reveal(note.box); }
        return;
      }
      const number = new Intl.NumberFormat(baseLanguage());
      const shown = outcome === 'published' || outcome === 'included' ?
        el('div', {class:'ballot-counts', tabindex:'-1'}, choices.map(k => el('span', {text:label(k) + ' · ' + number.format(totals[k])}))) :
        el('p', {role:'status', class:'ballot-note', tabindex:'-1',
          text:plain(outcome === 'absent' ? w.countAbsent : w.countMismatch)});
      // Only a matching receipt in a verified count says so. It certifies nothing beyond that.
      slot.replaceChildren(shown, ...(outcome === 'included' ? [line(plain(w.included), 'soft small ballot-included')] : []));
      if (focused) { shown.focus(); reveal(shown); }
    }
    if (now) check();
    else slot.append(again);
    main.append(slot);
  }

  /** @param {AbortSignal} visit @param {import('./ballot.js').Proposal} proposal @param {string} receipt
   * @param {import('./ballot.js').Proof} [local] */
  function recorded(visit, proposal, receipt, local) {
    const slot = el('div', {class:'ballot-file'});
    const download = button(plain(w.download), () => save(download));
    const again = button(plain(w.fileAgain), () => save(again));
    const note = problem(again);
    const end = reviewEndsAt(proposal.closesAt);
    const ends = end ? Date.parse(end) : Infinity;
    /** @type {import('./ballot.js').Proof | undefined} */
    let kept = local;
    let busy = false;
    /** Access to the file has ended for good: no retry is offered, and the vote itself is untouched.
     * @param {string} text @param {boolean} focused */
    function ended(text, focused) {
      kept = undefined;
      const status = el('p', {role:'status', class:'ballot-note', tabindex:'-1', text:plain(text)});
      slot.replaceChildren(status);
      if (focused) { status.focus(); reveal(status); }
    }
    // Only the authorized proof for this wallet and round is read again. A file is never a reason to sign or vote again.
    /** @param {HTMLElement} trigger */
    async function save(trigger) {
      if (busy || !current(visit) || !trigger.isConnected) return;
      if (Date.now() >= ends) return ended(w.fileEnded, hadFocus(trigger));
      busy = true;
      trigger.setAttribute('aria-disabled', 'true');
      /** @type {'ok'|'failed'|'login'|'ended'|'revoked'} */
      let outcome = 'failed';
      try {
        const proof = kept || await api.ballotProof(session, address, visit);
        if (!await proofMatches(proof, address, proposal, receipt)) throw new Error('Unconfirmed ballot');
        if (!current(visit)) return;
        const url = URL.createObjectURL(new Blob([JSON.stringify(proof, null, 2)], {type:'application/json'}));
        try { el('a', {href:url, download:'pip-ballot.json'}).click(); }
        finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
        outcome = 'ok';
      } catch (error) {
        // 401: signed out. 404: the review ended and the proof was erased. 403: withdrawn, rejoined or no longer eligible.
        const code = /** @type {import('./api.js').ApiError} */ (error)?.status;
        outcome = code === 401 ? 'login' : code === 404 ? 'ended' : code === 403 ? 'revoked' : 'failed';
      } finally {
        busy = false;
        trigger.removeAttribute('aria-disabled');
      }
      if (!current(visit) || !slot.isConnected) return;
      if (outcome === 'login') return loginAgain();
      const focused = hadFocus(trigger);
      if (outcome === 'ended' || outcome === 'revoked') return ended(outcome === 'ended' ? w.fileEnded : w.fileRevoked, focused);
      if (outcome === 'ok') {
        if (note.box.isConnected) {
          slot.replaceChildren(download);
          if (focused) download.focus();
        }
        return;
      }
      note.say(plain(w.fileFailed));
      if (!note.box.isConnected) slot.replaceChildren(note.box);
      if (focused) { again.focus(); reveal(note.box); }
    }
    // An open wallet that crosses the review deadline drops the file it kept and stops offering it.
    /** @param {number} until */
    function deadline(until) {
      if (!Number.isFinite(until) || visit.aborted) return;
      const timer = setTimeout(() => {
        if (Date.now() < until) return deadline(until);
        if (!busy && slot.isConnected && current(visit)) ended(w.fileEnded, slot.contains(document.activeElement));
        else kept = undefined;
      }, Math.min(2147483647, Math.max(0, until - Date.now())));
      visit.addEventListener('abort', () => clearTimeout(timer), {once:true});
    }
    const date = new Intl.DateTimeFormat(dateLanguage(), {dateStyle:'long', timeStyle:'short', timeZone:'UTC', hourCycle:'h23'});
    if (Date.now() >= ends) ended(w.fileEnded, false); else { slot.append(download); deadline(ends); }
    main.append(line(plain(w.recorded), 'dao-member'), el('bdi', {dir:'ltr', class:'dao-address', text:receipt}),
      line(plain(w.private), 'soft small'),
      ...(end ? [el('p', {class:'soft small ballot-deadline'}, [el('time', {dateTime:end, dir:'auto',
        text:plain(w.deadline, {date:date.format(new Date(end))})})])] : []),
      slot);
  }

  signal.addEventListener('abort', reset, {once:true});
  box.addEventListener('toggle', () => { if (box.open) read(); else { clear(); head.replaceChildren(); } });
  // Keyboard focus never lands under the game's bars.
  box.addEventListener('focusin', event => {
    if (event.target instanceof HTMLButtonElement) reveal(event.target.closest('.ballot-problem') || event.target);
  });
  for (const event of ['keplr_keystorechange', 'leap_keystorechange', 'pagehide']) {
    window.addEventListener(event, reset, {signal});
  }
  return {box, reset};
}
