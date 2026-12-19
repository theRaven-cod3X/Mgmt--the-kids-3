// Private restore and public ranking are separate actions. The game verifier
// confirms legal moves and arithmetic, not who made a move or its physical timing.
import { safePlayerNumber } from '../public/handle.js';
import { canPublish, challengeDay, isNewGame, movesOf, verifyRound } from '../public/arcade-rules.js';
import { periods, publicResult, rankKey, rankPrefix } from './arcade-ranks.js';

/** @typedef {import('node:http').IncomingMessage} Request */
/** @typedef {import('node:http').ServerResponse} Response */
/** @typedef {import('./types.js').Store} Store */
/** @typedef {import('./types.js').ArcadeChange} Change */
/** @typedef {import('./types.js').ArcadeDoc} ArcadeDoc */

/** @param {string} game @param {string} slot @param {string} number */
const scoreId = (game, slot, number) => [game, slot, number].join('.');
/** @param {string} game @param {string} tag */
const saveId = (game, tag) => [game, 'save', tag].join('.');

/** @param {ArcadeDoc} doc */
function privateRound(doc) {
  if (doc.slot !== 'save' || !canPublish(doc.game)) return null;
  const round = verifyRound(doc.round);
  return round && round.game === doc.game ? movesOf(round) : null;
}

/** Never include the storage key, tag or hidden ranking key in an account copy.
 * @param {Store} store @param {import('./types.js').Account} account */
export async function exportArcade(store, account) {
  const arcade = [];
  for (const doc of await store.arcadeOf(account.tag)) {
    if (doc.tag !== account.tag || !canPublish(doc.game)) continue;
    if (doc.slot === 'save') {
      const round = privateRound(doc);
      if (round) arcade.push({ slot: 'save', round });
    } else {
      const result = publicResult(doc);
      if (result && result.userId === account.userId) arcade.push({ game: doc.game, slot: doc.slot, result });
    }
  }
  return arcade.length ? { arcade } : {};
}

/**
 * @param {{
 *   store: Store, accounts: ReturnType<typeof import('./auth.js').createAccounts>,
 *   now: () => Date, changing: Set<string>, tooMany: (req:Request) => boolean, allowed: (key:string) => boolean,
 *   adultBody: (req:Request, res:Response) => Promise<Record<string,unknown>|null>,
 *   send: (res:Response, status:number, body:unknown) => void
 * }} options
 */
export function createArcadeApi({ store, accounts, now, changing, tooMany, allowed, adultBody, send }) {
  /** @param {Request} req @param {Response} res @param {URL} url */
  return async function handle(req, res, url) {
    const { pathname, searchParams } = url;
    const readBoard = pathname === '/api/arcade' && req.method === 'GET';
    const share = pathname === '/api/arcade/share', save = pathname === '/api/arcade/save';
    const writing = (save && req.method === 'PUT') || (share && req.method === 'POST');
    const erase = (share || save) && req.method === 'DELETE';
    if (!readBoard && !writing && !erase && !(save && req.method === 'GET')) return send(res, 404, { error: 'Unknown arcade request.' });
    if (writing && !/^application\/json(?:;|$)/i.test(req.headers['content-type'] || ''))
      return send(res, 415, { error: 'Expected JSON.' });
    if (!readBoard && tooMany(req)) return send(res, 429, { error: 'Try again in a minute.' });
    const invalid = () => send(res, 400, { error: 'Invalid arcade request.' });
    const signIn = () => send(res, 401, { error: 'Please sign in again.' });
    const game = searchParams.get('game') || '';
    if (writing ? searchParams.size !== 0 : !canPublish(game)) return invalid();
    const owner = (await accounts.fromRequest(req))?.account;
    if (!owner && (!readBoard || req.headers.authorization !== undefined)) return signIn();
    const userId = safePlayerNumber(owner?.userId);
    if (readBoard) {
      const period = searchParams.get('period') ?? 'all';
      const slot = periods.find(p => p === period);
      for (const key of searchParams.keys()) {
        if (!['game', 'period', 'friends'].includes(key) || searchParams.getAll(key).length !== 1) return invalid();
      }
      const friends = searchParams.get('friends')?.split(',');
      if (!slot || (friends && (friends.length > 20 || friends.some(n => !safePlayerNumber(n))))) return invalid();
      const ids = friends ? [...new Set(friends)].map(n => scoreId(game, slot, n)) : undefined;
      const prefix = rankPrefix(game, slot, now().toISOString());
      const rows = [];
      for (const doc of await store.arcadeBoard(prefix, ids)) {
        if (doc.slot !== slot || doc.game !== game || !doc.rank.startsWith(prefix)) continue;
        const row = publicResult(doc);
        if (row && (!friends || friends.includes(row.userId))) rows.push(row);
      }
      rows.sort((a, b) => b.score - a.score || a.at.localeCompare(b.at) || a.userId.localeCompare(b.userId));
      return send(res, 200, { rows, userId });
    }
    if (!owner) return signIn();
    if (!writing && searchParams.size !== 1) return invalid();
    if (req.method === 'GET') {
      const record = await store.arcadeSave(saveId(game, owner.tag));
      return send(res, 200, { round: record?.tag === owner.tag && record.game === game ? privateRound(record) : null });
    }

    /** @type {Change[]} */
    let changes;
    /** @type {Record<string, unknown>} */
    let response;
    const { tag, subHash } = owner;
    if (erase) {
      if (share && !userId) return invalid();
      changes = share ? periods.map(slot => ({ id: scoreId(game, slot, String(userId)), doc: null }))
        : [{ id: saveId(game, tag), doc: null }];
      response = { deleted: true };
    } else {
      const input = await adultBody(req, res);
      if (!input) return;
      if (input.adult !== true || (share && input.publish !== true)) return send(res, 403, { error: 'A separate adult choice is required.' });
      if (Object.keys(input).length !== (share ? 3 : 2)) return invalid();
      const round = verifyRound(input.round);
      if (!round || !canPublish(round.game)) return invalid();
      // Body may have arrived after a sign-out. Use only a current, server-assigned player.
      if ((await accounts.fromRequest(req))?.account.id !== owner.id) return signIn();
      const { game: title, seed, score, stats, won } = round;
      if (share) {
        const clock = now();
        if (!userId || !round.done || round.relaxed) return invalid();
        if (isNewGame(title) && seed !== challengeDay(clock.getTime()))
          return send(res, 409, { error: 'Today’s challenge has changed. This score stays on this device.' });
        if (!allowed(owner.id)) return send(res, 429, { error: 'Today’s sharing allowance is used up.' });
        const result = { userId, score, stats, won, at: clock.toISOString() };
        changes = periods.map(slot => ({
          id: scoreId(title, slot, userId), doc: { game: title, tag, slot, rank: rankKey(title, slot, result), result },
        }));
        response = { shared: true, score, userId };
      } else {
        changes = [{ id: saveId(title, tag), doc: { game: title, tag, slot: 'save', round: movesOf(round) } }];
        response = { saved: true };
      }
    }
    if (changing.has(subHash)) return send(res, 423, { error: 'Please wait and try again.' });
    changing.add(subHash);
    try {
      await store.changeArcade(owner, changes);
      return send(res, 200, response);
    } catch {
      return send(res, 503, { error: 'Arcade changes could not be confirmed. Please try again.' });
    } finally { changing.delete(subHash); }
  };
}
