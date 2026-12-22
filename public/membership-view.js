// The wallet drawer has a public lookup and a private, one-use review.
// Looking up an address cannot prove ownership or link an account.
import { el } from './elements.js';
import { baseLanguage, plain } from './speak.js';
import { api } from './api.js';
import { RULES } from './governance.js';
import { handbookText } from './handbook.js';
import { MEMBERSHIP_WORDS as words, membershipRequest, publicationTarget } from './membership.js';
import { ballotView } from './ballot-view.js';

/** @typedef {import('./api.js').DaoProfile} Profile */
/** @typedef {ReturnType<typeof publicationTarget>} Destination */
/** @param {string} key */
const tip = key => plain(handbookText('member.' + key));
/** @param {string} text @param {string} [style] */
const line = (text, style = 'soft') => el('p', { class: style, text });
/** @param {string} text @param {string} key @param {() => void} onclick @param {string} [style] */
const control = (text, key, onclick, style = '') =>
  el('button', { type: 'button', class: 'btn ' + style, text, 'data-tip': tip(key), onclick });
const destination = () => api.chainStatus().then(publicationTarget).catch(() => null);

/** @param {{ address: string, provider: string, session?: string | null, sessionUntil?: string | null, nickname: string, nameToken: string,
 *   member?: Profile | null, ready: boolean, current: () => boolean, canSign: () => boolean,
 *   commit: (profile: Profile | null) => void, login: () => void, signal: AbortSignal }} options */
export function membershipView(options) {
  const { address, provider, session, nickname, nameToken, ready, canSign, signal } = options;
  const member = el('p', { class: 'dao-member', role: 'status' });
  const progress = el('div', { class: 'dao-progress', role: 'status', 'aria-atomic': 'true', hidden: true });
  const result = el('p', { class: 'soft dao-result', role: 'status', 'aria-atomic': 'true' });
  const check = control(plain(words.check), 'check', () => lookup(true));
  const summary = el('summary', { text: plain(words.review), 'data-tip': tip('review') });
  const body = el('div', { class: 'dao-body' });
  const review = /** @type {HTMLDetailsElement} */ (el('details', { class: 'dao-review' }, [summary, body]));
  const box = el('div', { class: 'dao' }, [
    el('h3', { text: plain('The PIP the Bot LLM DAO') }), member, progress,
    el('div', { class: 'actions' }, check), result, review,
  ]);
  let linked = options.member?.address === address ? options.member : null;
  let busy = false, uncertain = false, revision = 0;
  const active = () => !signal.aborted && box.isConnected && options.current();
  const open = () => active() && review.open && !box.closest('details:not([open])');
  // Private counters live only in this open drawer. The server checks the
  // session even for installed players without a local expiration date.
  /** @type {AbortController | null} */
  let reading = null;
  const expires = options.sessionUntil ? Date.parse(options.sessionUntil) : Infinity;
  const available = () => ready && linked && !uncertain && active() && Date.now() < expires &&
    !box.closest('details:not([open])');
  const ballot = session && ready && canSign() ? ballotView({address, provider, session, expires, signal, login:options.login,
    active: () => !!available() && !busy && !review.open && canSign()}) : null;
  if (ballot) box.append(ballot.box);
  function clearProgress() {
    reading?.abort();
    reading = null;
    progress.hidden = true;
    progress.replaceChildren();
  }
  signal.addEventListener('abort', clearProgress, { once: true });
  async function readProgress() {
    if (!session || reading || busy || !available()) return;
    const request = reading = new AbortController();
    if (Number.isFinite(expires)) {
      const timer = setTimeout(clearProgress, Math.min(2_147_483_647, expires - Date.now()));
      request.signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
    }
    const data = await api.daoMembership(session, address, request.signal).catch(() => null);
    if (request.signal.aborted || !available()) return;
    const number = new Intl.NumberFormat(baseLanguage());
    /** @param {string} label @param {number | null} value @param {number} target */
    const row = (label, value, target) => el('p', { class: 'small' }, [
      plain(label) + ' ', el('bdi', { dir: 'ltr', class: 'dao-facts',
        text: value === null ? '—' : number.format(value) + ' / ' + number.format(target) }),
    ]);
    progress.replaceChildren(row(words.days, data?.days ?? null, RULES.maturityDays),
      row(words.playDays, data?.playDays ?? null, RULES.maturityPlayDays), line(plain(words.progress), 'soft small'));
    progress.hidden = false;
  }
  const describe = () => {
    if (ballot) {
      ballot.reset();
      ballot.box.hidden = !linked || !canSign() || uncertain || Date.now() >= expires;
    }
    member.textContent = linked ? plain('You are a member as {name}, since {date}.',
      { name: linked.name || linked.handle, date: linked.joinedAt.slice(0, 10) }) : '';
    review.hidden = !canSign() || (!linked && !ready);
  };
  if (!canSign()) box.append(line(plain('To join the DAO, connect the wallet app that holds this address.')));
  describe();

  /** @param {boolean} value */
  function pending(value) {
    busy = value;
    if (value) ballot?.reset();
    check.toggleAttribute('disabled', value);
    body.querySelectorAll('button, input').forEach(node => node.toggleAttribute('disabled', value));
  }
  function closeReview() {
    revision++;
    review.open = false;
    body.replaceChildren();
    pending(false);
    if (uncertain) result.textContent = plain(words.unknown);
  }
  // Only an explicit 404 means absent. Losing contact never counts as a
  // new membership and cannot switch a returning holder to a generated name.
  async function listing() {
    const profile = await api.daoProfile(address).catch(e => e?.status === 404 ? null : undefined);
    return profile && profile.address !== address ? undefined : profile;
  }
  /** @param {Profile | null} profile */
  function refreshLinked(profile) {
    if (!linked) return;
    if (!profile || profile.joinedAt !== linked.joinedAt) linked = null;
    else if (linked.name !== profile.name || linked.handle !== profile.handle) linked = profile;
    else return;
    if (!linked) clearProgress();
    options.commit(linked);
    describe();
  }
  /** @param {boolean} requested */
  async function lookup(requested) {
    if (requested && (!active() || busy)) return;
    if (requested) {
      clearProgress();
      closeReview();
      pending(true);
      result.textContent = '…';
    }
    const turn = ++revision;
    const profile = await listing();
    if (turn !== revision || !active()) return;
    pending(false);
    if (profile === undefined) {
      readProgress();
      if (requested) result.textContent = plain(uncertain ? words.unknown : words.lookupFailed);
      return;
    }
    uncertain = false;
    // A previous member leaving or rejoining elsewhere cancels local sharing.
    // A public read alone never attaches a wallet to this player.
    refreshLinked(profile);
    readProgress();
    if (requested || !profile) result.textContent = profile
      ? plain(words.listed, { name: profile.name || profile.handle }) : plain(words.absent);
  }

  /** Reconnect is an explicit choice. An existing public profile can be
   * removed without first attaching it to this player.
   * @param {number} turn */
  async function prepare(turn) {
    if (!open() || turn !== revision) return;
    body.replaceChildren(line('…'));
    const profile = await listing();
    if (turn !== revision || !open()) return;
    if (profile !== undefined) refreshLinked(profile);
    if (profile === undefined && !linked) {
      body.replaceChildren(line(plain(words.lookupFailed)), control(plain('Try again'), 'review', () => prepare(++revision)));
      return;
    }
    if (!linked && !ready) { closeReview(); return; }
    if (!linked && profile) {
      body.replaceChildren(showAddress(), line(plain(words.listed, { name: profile.name || profile.handle })),
        el('div', { class: 'actions' }, [
          control(plain(words.use), 'update', () => details(turn, false, profile)),
          control(plain('Leave the DAO'), 'leave', () => details(turn, true, profile)),
        ]));
      return;
    }
    details(turn, !!linked, profile);
  }
  const showAddress = () => el('bdi', { dir: 'ltr', class: 'dao-address', text: address });
  /** @param {number} turn @param {boolean} leave @param {Profile | null | undefined} profile */
  async function details(turn, leave, profile) {
    if (!open() || turn !== revision) return;
    body.replaceChildren(showAddress(), line(plain(leave ? words.leaving : words.joining), 'dao-facts'));
    if (profile === undefined) body.append(line(plain(words.lookupFailed)));
    if (!leave && profile) body.append(line(plain(session ? words.link : words.replace), 'hint'));
    else if (!leave && session) body.append(line(plain(words.account)));
    const note = line('…', 'soft small chain-note');
    body.append(note);
    const target = await destination();
    if (turn !== revision || !open()) return;
    note.textContent = target === 'server' ? plain(words.local) : !target ? plain(words.unavailable) :
      plain('Members are also written to {chain}, a Cosmos blockchain. A blockchain never forgets: after you leave, its history still shows that you were a member.', { chain: target.chainId });
    if (!target && !leave) {
      body.append(control(plain('Try again'), 'review', () => prepare(++revision)));
      return;
    }
    const named = /** @type {HTMLInputElement} */ (el('input', { type: 'radio', name: 'dao-name', value: 'public' }));
    if (!leave && nickname && nameToken) {
      const generated = el('input', { type: 'radio', name: 'dao-name', value: 'generated', checked: true });
      body.append(el('fieldset', { class: 'dao-names' }, [
        el('legend', { text: plain(words.confirm) }),
        el('label', { 'data-tip': tip('name') }, [generated, el('span', { text: plain(words.generated) })]),
        el('label', { 'data-tip': tip('name') }, [named, el('span', {}, [plain(words.public), ' · ', el('bdi', { text: nickname })])]),
      ]));
    } else {
      if (!leave) body.append(line(plain(words.generated)));
      body.append(line(plain(words.confirm), 'hint'));
    }
    const submit = control(plain(leave ? 'Leave the DAO' : profile ? words.update : 'Join the DAO'), leave ? 'leave' : 'sign', () => {
      if (open() && turn === revision && !busy && !uncertain && canSign() && (leave || ready)) {
        perform(turn, leave, target, named, profile);
      }
    }, leave ? 'clay' : 'primary');
    body.append(el('div', { class: 'actions' }, submit));
  }

  /** @param {number} turn @param {boolean} leave @param {Destination} target @param {HTMLInputElement} named
   * @param {Profile | null | undefined} profile */
  async function perform(turn, leave, target, named, profile) {
    const shareName = !leave && !!nickname && !!nameToken && named.checked;
    const current = () => turn === revision && open() && (leave || shareName === named.checked);
    clearProgress();
    pending(true);
    result.textContent = '…';
    if (!leave) {
      const [nextTarget, nextProfile] = await Promise.all([destination(), listing()]);
      if (!current()) return;
      const moved = JSON.stringify(target) !== JSON.stringify(nextTarget);
      if (moved || JSON.stringify(profile) !== JSON.stringify(nextProfile)) {
        closeReview();
        result.textContent = plain(moved ? words.unavailable : nextProfile === undefined ? words.lookupFailed : words.check);
        summary.focus();
        return;
      }
    }
    if (!current()) return;
    result.textContent = plain('Waiting for your wallet…');
    const change = await membershipRequest({ address, provider, session, action: leave ? 'leave' : 'join',
      name: shareName ? nickname : '', nameToken: shareName ? nameToken : '' }, current, api, undefined, () => { uncertain = true; });
    if (!current()) return;
    pending(false);
    if (change.state === 'confirmed') {
      uncertain = false;
      linked = change.profile;
      options.commit(linked);
      describe();
      result.textContent = linked ? '' : plain(words.absent);
    } else if (change.state === 'sign-in') {
      uncertain = false;
      result.replaceChildren(plain(words.login) + ' ', control(plain('Sign in'), 'sign', options.login));
    } else if (change.state === 'conflict') {
      uncertain = false;
      result.textContent = plain(words.conflict);
    } else result.textContent = plain(uncertain ? words.unknown : words.unsigned);
    closeReview();
    readProgress();
    (review.hidden || uncertain ? check : summary).focus();
  }

  review.addEventListener('toggle', () => {
    if (review.open) ballot?.reset();
    if (!review.open) {
      if (body.childElementCount) {
        if (busy) result.textContent = plain(uncertain ? words.unknown : words.unsigned);
        closeReview();
      }
    } else if (busy || uncertain) {
      review.open = false;
      if (uncertain) check.focus();
    } else {
      result.textContent = '';
      prepare(++revision);
    }
  });
  queueMicrotask(() => {
    const parent = box.closest('details');
    parent?.addEventListener('toggle', () => {
      if (parent.open) readProgress();
      else { clearProgress(); ballot?.reset(); }
      if (!parent.open && review.open) {
        if (busy) result.textContent = plain(uncertain ? words.unknown : words.unsigned);
        closeReview();
      }
    }, { signal });
    if (linked && active()) lookup(false);
  });
  return box;
}
