// The game authenticates the caller. Neither the conversation nor Pip's library sees
// the account, wallet, signature, daily receipt, session token or device nickname.
import { randomBytes } from 'node:crypto';
import { pipGrantMessage } from '../public/pip-proof.js';
import { addressBytes } from '../public/bech32.js';
import { verifyWalletSignature } from './dao.js';
import { LANGUAGES } from '../public/config.js';
import { pipTopic, preparedQuestion, similarQuestion, PIP_FAQ, PIP_RETHINK, PIP_CARE, PIP_UNKIND } from '../public/pip-chat.js';
import { needsCare, rudeText } from '../public/nickname.js';
import { CHAT_TURNS, CHAT_TEXT_MAX } from './pip.js';

/** Send only the fields of a checked turn. Give a verbatim prepared answer
 * its topic even if the planner is off. This also keeps that exchange out of
 * the device's context for later live questions.
 * @param {import('./pip.js').ChatAnswer} result
 * @returns {import('./pip.js').ChatAnswer} */
function reviewedTurn(result) {
  if ('moderated' in result) return result.moderated === 'care' || result.moderated === 'unkind'
    ? { moderated: result.moderated } : { reply: null };
  if ('voiceless' in result) {
    const { until } = result.voiceless;
    if (until !== null && (typeof until !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(until) ||
        !Number.isFinite(Date.parse(until)) || new Date(until).toISOString().slice(0, 10) !== until)) return { reply: null };
    return { reply: null, voiceless: { until } };
  }
  const reply = typeof result.reply === 'string' ? result.reply.trim() : '';
  if (result.fallback || reply === PIP_RETHINK) return { reply: PIP_RETHINK, fallback: true };
  if (reply === PIP_CARE || reply === PIP_UNKIND) return { moderated: reply === PIP_CARE ? 'care' : 'unkind' };
  const fixed = PIP_FAQ.find(entry => entry.answer === reply);
  if (!reply || reply.length > 600 || ('topic' in result && (!fixed || fixed.id !== result.topic)) ||
      ('next' in result && !pipTopic(result.next))) return { reply: null };
  if (fixed) return { reply, topic: fixed.id, next: result.next ?? fixed.next };
  return result.next ? { reply, next: result.next } : { reply };
}

/** @typedef {import('node:http').IncomingMessage} Request */
/** @typedef {import('node:http').ServerResponse} Response */
/** @typedef {{address:string, message:string, session:string, expires:number, day:string}} Proof */
/**
 * @param {{
 *   accounts: ReturnType<typeof import('./auth.js').createAccounts>,
 *   credits: ReturnType<typeof import('./pip-credits.js').createPipCredits>,
 *   grant: ReturnType<typeof import('./pip-grant.js').createPipGrant>,
 *   chat: ReturnType<typeof import('./pip.js').createPipChat>,
 *   library: Pick<NonNullable<Awaited<ReturnType<typeof import('./pip-library.js').openPipLibrary>>>, 'lookup'> | null,
 *   allowance: ReturnType<typeof import('./pip-credits.js').dailyAnswers>,
 *   available: () => boolean, now: () => Date, budget: () => boolean, allow: (req:Request) => boolean,
 *   send: (res:Response, status:number, body:unknown) => void
 * }} options
 */
export function createPipAccess({ accounts, credits, grant, chat, library, allowance, available, now, budget, allow, send }) {
  /** @type {Map<string, Proof>} */
  const proofs = new Map();
  const day = () => now().toISOString().slice(0, 10);
  /** @param {string} id */
  const owner = (id, today = day()) => accounts.subHash('pip-account:' + today + ':' + id);
  const sweep = () => {
    const at = now().getTime();
    for (const [nonce, proof] of proofs) if (proof.expires <= at) proofs.delete(nonce);
    try { credits.prune(); } catch { /* Retry cleanup next minute. Authorization still checks the live ledger. */ }
  };

  // Read only the published catalogue, at startup, independently of visitors. No
  // question, transcript or narrator decision can trigger a read or a write.
  // Use the built-in words immediately if the reviewed copy is missing or slow.
  const catalogue = new Map(PIP_FAQ.map(entry => [entry.id, entry]));
  if (library) for (const entry of PIP_FAQ) {
    void library.lookup(entry.id).then(copy => {
      if (copy && copy.id === entry.id && copy.question === entry.question &&
          copy.answer === entry.answer && copy.next === entry.next) catalogue.set(entry.id, copy);
    }).catch(() => {});
  }

  /** @param {string} action @param {Request} req @param {Response} res @param {Record<string, unknown>} body */
  async function handle(action, req, res, body) {
    /** @param {number} status @param {string} error */
    const fail = (status, error) => send(res, status, { error });
    if (body.adult !== true) return fail(403, 'The game chat is for adults.');
    // Old clients supplied pipName. Never forward it.
    const fields = action === 'chat' ? ['messages', 'language', 'pipName'] : action === 'challenge' ? ['address']
      : action === 'grant' ? ['nonce', 'publicKey', 'signature'] : [];
    if (Object.keys(body).some(k => k !== 'adult' && !fields.includes(k))) return fail(400, 'Unexpected fields.');

    /** @type {import('./pip.js').ChatMessage[]} */
    let messages = [];
    if (action === 'chat') {
      /** @type {({ from?: unknown, text?: unknown } | null)[]} */
      const raw = Array.isArray(body.messages) ? body.messages.slice(-CHAT_TURNS) : [];
      for (const m of raw) {
        if (m && (m.from === 'pip' || m.from === 'you') && typeof m.text === 'string') {
          const text = m.text.replace(/\p{C}/gu, ' ').trim().slice(0, CHAT_TEXT_MAX);
          if (text) messages.push({ from: m.from, text });
        }
      }
      const last = messages.at(-1);
      if (!last || last.from !== 'you') return fail(400, 'A chat needs a message from you.');
      if (needsCare(last.text)) return send(res, 200, { moderated: 'care' });
      // A whole reviewed question, or a short look-alike of exactly one, never reaches a paid model.
      const fixed = preparedQuestion(last.text) || (!rudeText(last.text) ? similarQuestion(last.text) : undefined);
      if (fixed) {
        // Public questions cost nothing and work even when AI, the chain or Firestore is offline.
        const topic = catalogue.get(fixed.id) || fixed;
        return send(res, 200, { reply: topic.answer, topic: topic.id, next: topic.next });
      }
      if (rudeText(last.text)) return send(res, 200, { moderated: 'unkind' });
    }

    const signed = await accounts.fromRequest(req);
    if (!signed) return fail(401, 'Sign in first.');
    const today = day(), who = owner(signed.account.id, today);
    const base = allowance(signed.account.mfa);
    const status = () => {
      const balance = credits.balance(who, base);
      if (balance.day !== today) return fail(409, 'Please check the current allowance.');
      const enabled = !!chat && available();
      return send(res, 200, { enabled, canGrant: enabled && !!grant && !balance.granted, ...balance });
    };
    if (action === 'credits') return status();
    // A grant cannot turn a shared pause into live access. A turn in progress
    // still receives the purse's dated pause message if it runs out of room.
    if (!chat || (action !== 'chat' && !available())) return fail(503, 'Live chat is unavailable.');
    const current = async () => (await accounts.fromRequest(req))?.sessionHash === signed.sessionHash && !res.destroyed;
    if (action === 'challenge') {
      if (!grant) return fail(503, 'Grant verification unavailable.');
      const address = body.address;
      if (typeof address !== 'string' || addressBytes(address)?.prefix !== 'neutron') return fail(400, 'Use a Neutron testnet wallet.');
      if (proofs.size >= 2000) return fail(429, 'Please try again later.');
      const nonce = randomBytes(16).toString('hex'), expires = now().getTime() + 180000;
      const expiresAt = new Date(expires).toISOString();
      const message = pipGrantMessage({ address, nonce, expiresAt });
      proofs.set(nonce, { address, message, day: day(), session: signed.sessionHash, expires });
      return send(res, 200, { nonce, message, expiresAt });
    }
    if (action === 'grant') {
      if (!grant) return fail(503, 'Grant verification unavailable.');
      const nonce = String(body.nonce || ''), proof = proofs.get(nonce);
      proofs.delete(nonce);
      if (!proof || proof.session !== signed.sessionHash || proof.day !== day() || proof.expires <= now().getTime() ||
          typeof body.signature !== 'string' || typeof body.publicKey !== 'string' ||
          !verifyWalletSignature({ address: proof.address, message: proof.message, signature: body.signature, publicKey: body.publicKey })) {
        return fail(403, 'Verify the wallet again.');
      }
      if (credits.balance(who).granted) return status();
      // Only after ADR-036 proof can the configured LCD see this public address.
      let tx;
      try { tx = await grant.check(proof.address, proof.day); } catch { return fail(503, 'Grant verification unavailable.'); }
      if (!tx || !/^[A-F0-9]{64}$/.test(tx)) return fail(409, 'No confirmed grant today.');
      if (!await current() || proof.expires <= now().getTime()) return fail(403, 'Verify the wallet again.');
      if (!credits.claim(proof.day, who, accounts.subHash('pip-wallet:' + proof.day + ':' + proof.address),
          accounts.subHash('pip-receipt:' + proof.day + ':' + tx))) return fail(409, 'Grant already used or expired.');
      return status();
    }

    if (res.destroyed) return;
    const balance = credits.balance(who, base);
    if (!balance.active) return fail(403, 'No live allowance.');
    if (!balance.remaining) return fail(429, 'No new answers left today.');
    const settle = credits.reserve(who, base, today);
    if (!settle) return fail(409, 'Please wait for the previous answer.');
    // A disconnected phone can retry immediately, even when the previous
    // transport ignores cancellation. The reservation belongs to this turn.
    const turn = new AbortController();
    let finished = false;
    const release = () => {
      if (finished) return;
      finished = true;
      try { settle(false); } catch { /* The lease expires without charge if the ledger is unavailable. */ }
    };
    const cancel = () => { turn.abort(); release(); };
    res.once('close', cancel);
    try {
      if (!allow(req) || !budget()) return send(res, 200, { reply: null, remaining: balance.remaining });
      const language = typeof body.language === 'string' && Object.hasOwn(LANGUAGES, body.language) ? body.language : 'en';
      const safe = messages.filter(m => !needsCare(m.text) && !rudeText(m.text));
      const result = await chat({ messages: safe, language, pipName: 'Pip', budget }, turn.signal);
      if (turn.signal.aborted) return;
      if (!await current()) return fail(401, 'Sign in again.');
      if (turn.signal.aborted || res.destroyed) return;
      const reviewed = reviewedTurn(result);
      const remaining = settle('reply' in reviewed && !!reviewed.reply && !reviewed.topic && !reviewed.fallback);
      finished = true;
      if (remaining === null) return fail(409, 'Please check the current allowance.');
      // A reviewed follow-up is confined to this reply. In particular, a model
      // cannot write to pip-memory or change someone else's next question.
      return send(res, 200, { ...reviewed, remaining });
    } catch {
      if (!res.destroyed) return send(res, 200, { reply: null, remaining: balance.remaining });
    } finally {
      res.off('close', cancel);
      release();
    }
  }
  return { handle, sweep, erase: (/** @type {string} */ id) => credits.erase(owner(id)),
    balance: (/** @type {string} */ id, /** @type {string | undefined} */ method) => credits.balance(owner(id), allowance(method)) };
}
