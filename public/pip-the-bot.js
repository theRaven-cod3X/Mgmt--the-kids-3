// One open conversation per unlocked adult. There is deliberately no inbox, profile
// name or device identifier in this module and no conversation state on disk.
import { api } from './api.js';
import { isAdult, reusableSession } from './gate.js';
import { language, t } from './speak.js';
import { needsCare, rudeText } from './nickname.js';
import { pipAnswer, pipTopic, preparedQuestion, similarQuestion, PIP_CARE, PIP_RETHINK, PIP_UNKIND } from './pip-chat.js';
import { seasonWords } from './stations.js';
import { pipWallet } from './wallet.js';

/** @typedef {{ answer: string, next: string, resting?: string | null }} Answer */
/** @param {unknown} error */
const status = error => /** @type {import('./api.js').ApiError | null} */ (error)?.status;

/**
 * @param {import('./store.js').Player} player
 * @param {() => boolean} current Is this still the same open view and unlocked profile?
 */
export function createPipClient(player, current) {
  const { session, pin } = player;
  const view = new AbortController();
  const open = () => !view.signal.aborted && current() && isAdult(player) && !!pin && player.pin === pin && player.session === session;
  const signed = () => open() && reusableSession(player)
    && (!player.sessionUntil || Date.parse(player.sessionUntil) > Date.now());
  const ready = () => signed() && !expired;
  const grantOffered = () => !!credits?.enabled && (credits.canGrant ?? !credits.active) &&
    credits.day === new Date().toISOString().slice(0, 10);
  const walletReady = () => ready() && player.cryptoReady === true && grantOffered();
  /** @type {import('./api.js').PipCredits | null} */
  let credits = null;
  /** @type {{ from: string, text: string }[]} */
  let context = [];
  let checking = false, talking = false, expired = false, notice = '';

  function state() {
    if (!signed() || expired) return 'sign-in';
    if (checking) return 'checking';
    if (!credits?.enabled || credits.day !== new Date().toISOString().slice(0, 10)) return 'unavailable';
    if (!credits.active) return grantOffered() ? (player.cryptoReady ? 'verify' : 'quiz') : 'prepared';
    return credits.remaining > 0 ? 'active' : 'empty';
  }

  // Only an explicit click on a wallet button can start an ADR-036 proof.
  /** @param {string} [walletId] */
  async function refresh(walletId) {
    if (!session || !ready() || checking || (walletId && (talking || !walletReady()))) return;
    checking = true;
    let waitingForWallet = false;
    notice = '';
    try {
      if (!walletId) {
        const balance = await api.pipCredits(session);
        if (ready()) credits = balance;
        return;
      }
      waitingForWallet = true;
      const wallet = await pipWallet(walletId, walletReady);
      waitingForWallet = false;
      if (!walletReady() || !wallet) return;
      const challenge = await api.pipChallenge(session, wallet.address);
      if (!walletReady()) return;
      waitingForWallet = true;
      const proof = await wallet.prove(challenge);
      waitingForWallet = false;
      if (!walletReady() || !proof) return;
      const balance = await api.pipGrant(session, proof);
      if (ready()) credits = balance;
    } catch (error) {
      if (!ready()) return;
      if (status(error) === 401) expired = true;
      else if (walletId && status(error) === 409) notice = t('No confirmed grant yet. Prepared questions are free.');
      else if (waitingForWallet) notice = t('The wallet did not sign. Nothing changed.');
      else if (walletId && status(error) === 403) notice = t('That did not work. Try again.');
      else credits = null;
    } finally { checking = false; }
  }

  /**
   * @param {string} text
   * @param {() => boolean} [stillHere] The player may erase the turn before the reply arrives.
   * @param {string} [selected] Selected topic ID keeps animal-language homophones distinct.
   * @returns {Promise<Answer | null>}
   */
  async function ask(text, stillHere = () => true, selected) {
    if (!open() || !stillHere() || talking) return null;
    text = text.replace(/\s+/gu, ' ').trim().slice(0, 500);
    if (!text) return null;
    const button = pipTopic(selected);
    if (button && text === t(button.question)) return { answer: t(button.answer), next: button.next };
    if (needsCare(text)) return { answer: t(PIP_CARE), next: 'rules' };
    // A reviewed whole question can contain a perfectly ordinary word that the
    // filter for free-form messages misreads in another language.
    const fixed = preparedQuestion(text, t);
    // A short look-alike of one reviewed question stays on this device too, after the kindness check.
    const near = !fixed && !rudeText(text) ? similarQuestion(text) : undefined;
    if (near) return { answer: t(near.answer), next: near.next };
    if (fixed) return { answer: t(fixed.answer), next: fixed.next };
    if (rudeText(text)) return { answer: t(PIP_UNKIND), next: 'rules' };

    const local = () => ({ answer: t(pipAnswer(text), { season: seasonWords() }), next: 'rules' });
    if (ready() && credits && credits.day < new Date().toISOString().slice(0, 10)) {
      // Midnight may restore live access. A question composed with an empty
      // or paused allowance must stay local until the new balance is shown.
      const wasLive = credits.enabled && credits.active && credits.remaining > 0;
      await refresh();
      if (!open() || !stillHere()) return null;
      if (!wasLive) return local();
    }
    if (!session || state() !== 'active') return local();
    const turn = { from: 'you', text };
    talking = true;
    try {
      const r = await api.pipChat([...context, turn], language(), session, view.signal);
      if (!ready() || !stillHere()) return null;
      if (credits && r.remaining !== undefined) credits.remaining = r.remaining;
      else await refresh();
      if (!ready() || !stillHere()) return null;
      // A shared pause or failed live service is different from an empty
      // personal allowance. Keep later questions local until a fresh check.
      if (credits && (r.voiceless || (r.reply === null && !r.moderated))) {
        credits = { ...credits, enabled: false, canGrant: false };
      }
      const topic = pipTopic(r.topic);
      const answer = r.moderated === 'care' ? t(PIP_CARE) : r.moderated === 'unkind' ? t(PIP_UNKIND)
        : r.fallback || r.reply === PIP_RETHINK ? t(PIP_RETHINK) : topic ? t(topic.answer) : r.reply;
      // Only successful reviewed open turns are eligible for the next request.
      if (answer && !topic && !r.moderated && !r.fallback && !r.voiceless && r.reply !== PIP_RETHINK) {
        context = [...context, turn, { from: 'pip', text: answer }].slice(-11);
      }
      return { answer: answer || local().answer, next: r.next || topic?.next || 'rules', resting: r.voiceless?.until };
    } catch (error) {
      if (!ready() || !stillHere()) return null;
      if (status(error) === 401) expired = true;
      else await refresh();
      return open() && stillHere() ? local() : null;
    } finally { talking = false; }
  }

  // Leaving the chat aborts the pending request, so a late answer is never shown.
  function dispose() { view.abort(); context = []; credits = null; }
  return { ask, refresh, open, state, dispose, get canGrant() { return ready() && grantOffered(); }, get remaining() { return credits?.remaining ?? 0; }, get notice() { return notice; } };
}
