// The nickname check on the server: the shared rules first, then ChatGPT when OPENAI_API_KEY and OPENAI_MODEL are set.
// Only nicknames that will be shown to others (a public profile, a DAO name) are sent here. Nothing is stored:
// a passing name gets a signed approval that the browser sends back with the games it shares.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { checkNickname, safeNickname, suggestNickname } from '../public/nickname.js';
import { createOpenAiCall } from './openai.js';

/** @typedef {{ ok: boolean, suggestion: string | null }} AiVerdict */
/** @typedef {(name: string) => Promise<AiVerdict>} NicknameAi */

/** @param {string} name */
export function nicknamePrompt(name) {
  return [
    { role: 'system', content: [
      'You check player nicknames for PIP the Bot LLM, a friendly online game for players aged 18 and over.',
      'A nickname is not OK if, in any language or spelling, even disguised with numbers, symbols, spaces or accents, it is rude, insulting,',
      'sexual, hateful, a slur, violent, about drugs or self-harm, or pretends to be the game, its characters or its staff (Beep, Pip, admin, moderator, support).',
      'Reject contact details and apparent real full names. Accept friendly invented aliases and random letters and numbers.',
      'Reply with JSON only: {"ok": true}, or {"ok": false, "suggestion": "<one friendly nickname of at most 20 characters, in the same language and spirit>"}.',
    ].join(' ') },
    { role: 'user', content: JSON.stringify({ nickname: name }) },
  ];
}

// Paid from Pip's voice purse (server/office.js). With no money left the call is not made and the rules decide alone.
/**
 * @param {{ apiKey?: string, model?: string, fetchImpl?: typeof fetch, purse?: import('./office.js').Office['purse'] | null }} [options]
 * @returns {NicknameAi | null}
 */
export function createNicknameAi({ apiKey = process.env.OPENAI_API_KEY, model = process.env.OPENAI_MODEL, fetchImpl = fetch, purse = null } = {}) {
  if (!apiKey || !model) return null;
  const call = createOpenAiCall({ apiKey, fetchImpl, purse });
  /** @param {string} name */
  return async function judge(name) {
    const data = /** @type {{ choices?: { message?: { content?: unknown } }[] }} */ (await call('chat/completions',
      { model, messages: nicknamePrompt(name), response_format: { type: 'json_object' }, max_completion_tokens: 300 }, 8000, { purse: 'voice', purpose: 'nickname', audience: 'adults' }));
    const verdict = /** @type {{ ok?: unknown, suggestion?: unknown }} */ (JSON.parse(String(data.choices?.[0]?.message?.content || '{}')));
    if (typeof verdict.ok !== 'boolean') throw new Error('No verdict');
    return { ok: verdict.ok, suggestion: typeof verdict.suggestion === 'string' ? verdict.suggestion : null };
  };
}

// secret signs approvals. Set NICKNAME_SECRET so approvals survive a restart; without it a new one is made at each start
// and players are simply checked again.
// ChatGPT is asked at most dailyCap times in one UTC day (NICKNAME_DAILY_CAP); past that the rules decide alone until midnight.
/**
 * @param {{ ai?: NicknameAi | null, secret?: string, dailyCap?: number, now?: () => Date }} [options]
 */
export function createNicknameGate({ ai = null, secret = process.env.NICKNAME_SECRET || randomBytes(32).toString('hex'),
  dailyCap = Number.parseInt(process.env.NICKNAME_DAILY_CAP || '2000', 10), now = () => new Date() } = {}) {
  /** @type {Map<string, AiVerdict>} */
  const verdicts = new Map(); // ChatGPT's answers, so the same name is not asked about twice; memory only
  const calls = { day: '', count: 0 };
  const aiAllowed = () => {
    const day = now().toISOString().slice(0, 10);
    if (calls.day !== day) { calls.day = day; calls.count = 0; }
    if (!(calls.count < dailyCap)) return false;
    calls.count++;
    return true;
  };
  /** @type {(name: string) => string} */
  const sign = (name) => createHmac('sha256', secret).update(`nickname:v1:${name}`).digest('base64url');
  /** @type {(suggestion: string | null) => string} */
  const friendly = (suggestion) => { const s = checkNickname(suggestion); return s.ok && s.name ? s.name : suggestNickname(); };
  return {
    usesAi: !!ai,
    /** @param {unknown} text */
    async check(text) {
      const local = checkNickname(text);
      if (!local.name) return { ok: false, reason: 'empty', suggestion: suggestNickname() };
      if (!local.ok) return { ok: false, reason: local.reason, suggestion: suggestNickname() };
      const name = local.name, key = name.toLowerCase();
      let verdict = verdicts.get(key) || null;
      if (!verdict && ai && aiAllowed()) {
        try { verdict = await ai(name); verdicts.set(key, verdict); if (verdicts.size > 5000) verdicts.delete(/** @type {string} */ (verdicts.keys().next().value)); } catch { verdict = null; }
      }
      if (verdict && !verdict.ok) return { ok: false, reason: 'rude', suggestion: friendly(verdict.suggestion), checkedBy: 'ai' };
      return { ok: true, name, token: sign(name), checkedBy: verdict ? 'ai' : 'rules' };
    },
    // The approved name, or null.
    /** @param {unknown} text @param {unknown} token @returns {string | null} */
    approved(text, token) {
      const name = safeNickname(text);
      if (!name || typeof token !== 'string') return null;
      const expected = Buffer.from(sign(name)), given = Buffer.from(token);
      return given.length === expected.length && timingSafeEqual(given, expected) ? name : null;
    },
  };
}
/** @typedef {ReturnType<typeof createNicknameGate>} NicknameGate */
