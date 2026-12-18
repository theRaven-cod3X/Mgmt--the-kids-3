// The game authenticates the caller. Neither the conversation nor Pip's library sees
// the account, wallet, signature, daily receipt, session token or device nickname.
import { randomBytes } from 'node:crypto';
import { pipGrantMessage } from '../public/pip-proof.js';
import { addressBytes } from '../public/bech32.js';
import { verifyWalletSignature } from './dao.js';
import { LANGUAGES } from '../public/config.js';
import { pipTopic, preparedQuestion, PIP_FAQ, PIP_RETHINK, PIP_CARE, PIP_UNKIND } from '../public/pip-chat.js';
import { needsCare, rudeText } from '../public/nickname.js';
import { CHAT_TURNS, CHAT_TEXT_MAX } from './pip.js';

/** @typedef {import('node:http').IncomingMessage} Request */
/** @typedef {import('node:http').ServerResponse} Response */
/** @typedef {{address:string, message:string, session:string, expires:number, day:string}} Proof */
/**
 * @param {{
 *   accounts: ReturnType<typeof import('./auth.js').createAccounts>,
 *   credits: ReturnType<typeof import('./pip-credits.js').createPipCredits>,
 *   grant: ReturnType<typeof import('./pip-grant.js').createPipGrant>,
 *   chat: ReturnType<typeof import('./pip.js').createPipChat>,
 *   library: Awaited<ReturnType<typeof import('./pip-library.js').openPipLibrary>>,
 *   now: () => Date, budget: () => boolean, allow: (req:Request) => boolean,
 *   send: (res:Response, status:number, body:unknown) => void
 * }} options
 */
export function createPipAccess({ accounts, credits, grant, chat, library, now, budget, allow, send }) {
  /** @type {Map<string, Proof>} */
  const proofs = new Map();
  const day = () => now().toISOString().slice(0, 10);
  /** @param {string} id */
  const owner = id => accounts.subHash('pip-account:' + day() + ':' + id);
  const sweep = () => {
    const at = now().getTime();
    for (const [nonce, proof] of proofs) if (proof.expires <= at) proofs.delete(nonce);
    try { credits.prune(); } catch { /* Retry cleanup next minute. Authorization still checks the live ledger. */ }
  };

  // At most five entries per process. Free questions return immediately, even during a
  // database outage. A slower refresh cannot replace a newer narrator decision.
  /** @type {Map<string, { next:string, refresh:number }>} */
  const suggestions = new Map();
  /** @param {typeof PIP_FAQ[number]} fixed */
  function nextQuestion(fixed) {
    const { id } = fixed;
    const at = now().getTime();
    const cached = suggestions.get(id);
    if (cached && cached.refresh > at) return cached.next;
    const state = { next: cached?.next || fixed.next, refresh: at + 60000 };
    suggestions.set(id, state);
    void library?.remember?.(id).catch(() => {});
    void library?.suggest?.(id).then(next => {
      state.next = next && next !== id && pipTopic(next) ? next : fixed.next;
    }).catch(() => {});
    return state.next;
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
      if (rudeText(last.text)) return send(res, 200, { moderated: 'unkind' });
      const fixed = preparedQuestion(last.text);
      if (fixed) {
        // Public questions cost nothing and work even when AI, the chain or Firestore is offline.
        return send(res, 200, { reply: fixed.answer, topic: fixed.id, next: nextQuestion(fixed) });
      }
    }

    const signed = await accounts.fromRequest(req);
    if (!signed) return fail(401, 'Sign in first.');
    const who = owner(signed.account.id);
    const enabled = !!(grant && chat);
    const status = () => send(res, 200, { enabled, ...credits.balance(who) });
    if (action === 'credits') return status();
    if (!grant || !chat) return fail(503, 'Live chat is unavailable.');
    const current = async () => (await accounts.fromRequest(req))?.sessionHash === signed.sessionHash && !res.destroyed;
    if (action === 'challenge') {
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
      const nonce = String(body.nonce || ''), proof = proofs.get(nonce);
      proofs.delete(nonce);
      if (!proof || proof.session !== signed.sessionHash || proof.day !== day() || proof.expires <= now().getTime() ||
          typeof body.signature !== 'string' || typeof body.publicKey !== 'string' ||
          !verifyWalletSignature({ address: proof.address, message: proof.message, signature: body.signature, publicKey: body.publicKey })) {
        return fail(403, 'Verify the wallet again.');
      }
      if (credits.balance(who).active) return status();
      // Only after ADR-036 proof can the configured LCD see this public address.
      let tx;
      try { tx = await grant.check(proof.address, proof.day); } catch { return fail(503, 'Grant verification unavailable.'); }
      if (!tx || !/^[A-F0-9]{64}$/.test(tx)) return fail(409, 'No confirmed grant today.');
      if (!await current() || proof.expires <= now().getTime()) return fail(403, 'Verify the wallet again.');
      if (!credits.claim(proof.day, who, accounts.subHash('pip-wallet:' + proof.day + ':' + proof.address),
          accounts.subHash('pip-receipt:' + tx))) return fail(409, 'Grant already used or expired.');
      return status();
    }

    if (res.destroyed) return;
    const balance = credits.balance(who);
    if (!balance.active) return fail(403, 'Verify a testnet grant first.');
    if (!balance.remaining) return fail(429, 'No new answers left today.');
    const settle = credits.reserve(who);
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
      const reply = 'reply' in result && typeof result.reply === 'string' ? result.reply.trim() : '';
      const prepared = PIP_FAQ.find(entry => entry.answer === reply);
      if (reply.length > 600 || ('topic' in result && (!prepared || prepared.id !== result.topic)) ||
          ('next' in result && !pipTopic(result.next))) {
        return send(res, 200, { reply: null, remaining: balance.remaining });
      }
      const answer = !!reply && !prepared && ![PIP_RETHINK, PIP_CARE, PIP_UNKIND].includes(reply) &&
        !('fallback' in result && result.fallback) && !('moderated' in result) && !('voiceless' in result);
      const remaining = settle(answer);
      finished = true;
      if (remaining === null) return fail(409, 'Please check the current allowance.');
      if (prepared && 'topic' in result && result.topic) {
        void library?.remember?.(result.topic).catch(() => {});
        if (result.next && pipTopic(result.next) && result.next !== result.topic) {
          suggestions.set(result.topic, { next: result.next, refresh: now().getTime() + 60000 });
          void library?.narrate?.(result.topic, result.next).catch(() => {});
        }
      }
      return send(res, 200, { ...result, remaining });
    } catch {
      if (!res.destroyed) return send(res, 200, { reply: null, remaining: balance.remaining });
    } finally {
      res.off('close', cancel);
      release();
    }
  }
  return { handle, sweep, erase: (/** @type {string} */ id) => credits.erase(owner(id)),
    balance: (/** @type {string} */ id) => credits.balance(owner(id)) };
}
