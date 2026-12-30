// The visitors' board (owner, 27 Dec 2026): a signed-in adult puts one card on it, by their own choice, and takes it off
// again. Off until the owner opens it: BOARD_OPEN in crossroads/passport-core.js is the only switch, and while it is
// false every address here answers "Not found".
//   GET    /api/visitors        the cards, the fullest first
//   GET    /api/visitors/mine   the signed-in adult's own card
//   PUT    /api/visitors        { adult: true, name: 'Raven' | null, animal?, stamps?, stars? } puts it up, or replaces it
//   DELETE /api/visitors        takes it off
// A card holds what was ticked and nothing else. A field that is not on the list (an element, an age, a language) refuses
// the whole request. No name means an anonymous card: "Visitor" and a number. Ages are self-declared, as in all of the game.
import { nameKey } from '../public/reports.js';
import { readFacts, saysYoung, suggestVisitorName, visitorLabel, visitorName } from '../public/visitor-card.js';

/** @typedef {import('node:http').IncomingMessage} Request */
/** @typedef {import('node:http').ServerResponse} Response */
/** @typedef {import('./types.js').Store} Store */
/** @typedef {import('../public/visitor-card.js').VisitorCard} VisitorCard */
/** @typedef {{ names: Map<string, unknown> }} Hidden */

export const VISITORS_SHOWN = 100;

/** Only what the card holds, whatever the storage gives back. @param {VisitorCard} card @returns {VisitorCard} */
const shown = ({ name, number, animal, stamps, stars }) => ({ name, number, ...(animal === undefined ? {} : { animal }), ...(stamps ? { stamps } : {}), ...(stars === undefined ? {} : { stars }) });

/** The account's card for its private download, also while the board is closed. @param {Store} store @param {string} accountId */
export async function exportVisitorCard(store, accountId) {
  const card = await store.visitorCardOf(accountId);
  return card ? { visitorCard: shown(card) } : {};
}

/**
 * @param {{
 *   open: boolean, store: Store, accounts: ReturnType<typeof import('./auth.js').createAccounts>,
 *   nicknames: import('./nickname.js').NicknameGate, hiddenNow: () => Promise<Hidden>,
 *   now: () => Date, changing: Set<string>, tooMany: (req: Request) => boolean, publish: (key: string) => boolean,
 *   methodAllowed: (method: string) => boolean,
 *   adultBody: (req: Request, res: Response) => Promise<Record<string, unknown> | null>,
 *   send: (res: Response, status: number, body?: unknown) => void
 * }} options
 */
export function createVisitorsBoard({ open, store, accounts, nicknames, hiddenNow, now, changing, tooMany, publish, methodAllowed, adultBody, send }) {
  /** Cards whose username was hidden by reports, or removed by the owner, are not shown.
   * @returns {Promise<VisitorCard[]>} */
  async function cards() {
    const { names } = await hiddenNow();
    // Hidden cards take places in the storage too: read further down until the board is full or there are no more.
    for (let limit = 2 * VISITORS_SHOWN; ; limit *= 2) {
      const found = await store.visitorCards(limit), seen = found.filter((card) => card.name === null || !names.has(nameKey(card.name)));
      if (seen.length >= VISITORS_SHOWN || found.length < limit) return seen.slice(0, VISITORS_SHOWN).map(shown);
    }
  }
  /** @param {unknown} asked @returns {Promise<{ name: string } | { reason: string }>} */
  async function checked(asked) {
    const name = visitorName(asked);
    if (!name) return { reason: 'shape' };
    if (saysYoung(name, now().getUTCFullYear())) return { reason: 'young' };
    if ((await hiddenNow()).names.has(nameKey(name))) return { reason: 'reported' };
    const verdict = await nicknames.check(name);
    if (!verdict.ok) return { reason: verdict.reason || 'rude' };
    // It shortens a long name before it reads it. Only a name that was read whole goes on the board.
    return verdict.name === name ? { name } : { reason: 'long' };
  }

  return {
    /** The username of a card as the board shows it now, for a report: "Raven#1234". @param {unknown} label @returns {Promise<string | null>} */
    async reported(label) {
      if (!open || typeof label !== 'string' || label.length > 120) return null;
      return (await cards()).find((card) => card.name !== null && visitorLabel(card) === label)?.name ?? null;
    },
    /** @param {Request} req @param {Response} res @param {URL} url */
    async handle(req, res, url) {
      const mine = url.pathname === '/api/visitors/mine';
      if (!open || url.search || (!mine && url.pathname !== '/api/visitors')) return send(res, 404, { error: 'Not found.' });
      if (req.method === 'GET' && !mine) return send(res, 200, { cards: await cards() });
      if (mine ? req.method !== 'GET' : req.method !== 'PUT' && req.method !== 'DELETE') return send(res, 405, { error: 'Method not allowed.' });
      if (tooMany(req)) return send(res, 429, { error: 'Too many requests. Try again in a minute.' });
      if (mine) {
        const who = await accounts.fromRequest(req);
        if (!who || !methodAllowed(who.account.mfa)) return send(res, 401, { error: 'Not signed in.' });
        const card = await store.visitorCardOf(who.account.id);
        return send(res, 200, { card: card && shown(card) });
      }
      // Even a local tool must say which page it writes from.
      if (!req.headers.origin) return send(res, 403, { error: 'Use the adult game to change a card.' });
      if (!req.headers.authorization) return send(res, 401, { error: 'Not signed in.' });
      let asked = null, facts = null;
      if (req.method === 'PUT') {
        if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) return send(res, 415, { error: 'Expected JSON.' });
        const body = await adultBody(req, res);
        if (!body) return;
        const { adult, name, ...rest } = body;
        if (adult !== true) return send(res, 403, { error: 'For adults only.' });
        facts = readFacts(rest);
        if (!facts || (name !== null && typeof name !== 'string')) return send(res, 400, { error: 'A card holds a username, an animal, stamps and stars only.' });
        if (name === null && !Object.keys(facts).length) return send(res, 400, { error: 'An anonymous card needs something to show.' });
        asked = name;
      }
      // Resolve the session after the body, so that a slow upload cannot outlive sign-out.
      const who = await accounts.fromRequest(req);
      if (!who || !methodAllowed(who.account.mfa)) return send(res, 401, { error: 'Not signed in.' });
      const { id, subHash } = who.account;
      if (changing.has(subHash)) return send(res, 423, { error: 'Please wait and try again.' });
      changing.add(subHash);
      try {
        if (!facts) {
          await store.removeVisitorCard(id);
          return send(res, 200, { deleted: true });
        }
        if (!publish(id)) return send(res, 429, { error: 'That is enough changes for today. You can still delete your card.' });
        let name = null;
        if (asked !== null) {
          const verdict = await checked(asked);
          if ('reason' in verdict) return send(res, 422, { reason: verdict.reason, suggestion: suggestVisitorName(), error: 'Choose another username.' });
          name = verdict.name;
        }
        return send(res, 200, { card: shown(await store.saveVisitorCard(id, { name, ...facts })) });
      } finally { changing.delete(subHash); }
    },
  };
}
