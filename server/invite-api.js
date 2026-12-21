// An invitation selects a board. It never authenticates a visitor or records a score.
import { createHash, randomBytes } from 'node:crypto';
import { safePlayerNumber } from '../public/handle.js';
import { isInviteBoard, validInviteId } from '../public/invite-code.js';

/** @typedef {import('node:http').IncomingMessage} Request */
/** @typedef {import('node:http').ServerResponse} Response */
/** @typedef {import('./types.js').Store} Store */

/** @param {string} code */
const digest = code => createHash('sha256').update(code).digest('hex');

/** Only the sender's pending board. No recipient, delivery status, code or hash.
 * @param {Store} store @param {import('./types.js').Account} owner @param {Date} now */
export async function exportInvite(store, owner, now) {
  const invite = await store.outgoingInvite(owner);
  if (!invite || !isInviteBoard(invite.game, invite.seed) || !(Date.parse(invite.expiresAt) > now.getTime())) return {};
  const { game, seed, expiresAt } = invite;
  return { invitation: { game, seed, expiresAt } };
}

/**
 * @param {{
 *   store: Store, accounts: ReturnType<typeof import('./auth.js').createAccounts>,
 *   now: () => Date, changing: Set<string>, tooMany: (req:Request) => boolean,
 *   issue: (key:string) => boolean, accept: (key:string) => boolean,
 *   adultBody: (req:Request, res:Response) => Promise<Record<string,unknown>|null>,
 *   send: (res:Response, status:number, body:unknown) => void
 * }} options
 */
export function createInviteApi({ store, accounts, now, changing, tooMany, issue, accept, adultBody, send }) {
  /** @param {Request} req @param {Response} res @param {URL} url */
  return async function handle(req, res, url) {
    const create = url.pathname === '/api/invites', revoke = url.pathname === '/api/invites/revoke';
    const unavailable = () => send(res, 404, { error: 'Invitation unavailable.' });
    const invalid = () => send(res, 400, { error: 'Invalid invitation request.' });
    const limit = () => send(res, 429, { error: 'Please try again later.' });
    if (req.method !== 'POST' || (!create && !revoke && url.pathname !== '/api/invites/accept')) return unavailable();
    if (tooMany(req)) return limit();
    if (url.search) return invalid();
    if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || ''))
      return send(res, 415, { error: 'Expected JSON.' });
    const body = await adultBody(req, res);
    if (!body) return;
    if (body.adult !== true) return send(res, 403, { error: 'For adults only.' });
    const owner = (await accounts.fromRequest(req))?.account;
    if (!owner || !safePlayerNumber(owner.userId)) return send(res, 401, { error: 'Please sign in again.' });
    if (changing.has(owner.subHash)) return send(res, 423, { error: 'Please wait and try again.' });
    changing.add(owner.subHash);
    try {
      const fields = Object.keys(body).length;
      if (create) {
        const { game, seed } = body;
        const recipient = safePlayerNumber(body.recipient);
        if (fields !== 4 || !recipient || recipient === owner.userId || typeof game !== 'string' ||
            typeof seed !== 'number' || !isInviteBoard(game, seed)) return invalid();
        if (!issue(owner.id)) return limit();
        const code = randomBytes(16).toString('hex');
        const expiresAt = new Date(now().getTime() + 86_400_000).toISOString();
        await store.issueInvite(owner, recipient, { digest: digest(code), game, seed, expiresAt });
        return send(res, 200, { code, expiresAt });
      }
      if (revoke && fields === 1) {
        await store.revokeInvite(owner);
        return send(res, 200, { deleted: true });
      }
      if (fields !== 2 || !validInviteId(body.code)) return invalid();
      const hash = digest(body.code);
      if (revoke) {
        await store.revokeInvite(owner, hash);
        return send(res, 200, { deleted: true });
      }
      if (!accept(owner.id)) return limit();
      const invite = await store.acceptInvite(owner, hash, now);
      if (!invite || !isInviteBoard(invite.game, invite.seed)) return unavailable();
      return send(res, 200, { game: invite.game, seed: invite.seed });
    } catch {
      return send(res, 503, { error: 'Could not confirm the invitation.' });
    } finally { changing.delete(owner.subHash); }
  };
}
