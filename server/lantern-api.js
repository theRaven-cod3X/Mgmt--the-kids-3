// Lantern worlds that signed-in adults share on purpose (/api/community/worlds). Others see a world and how many like
// it, never whose it is or who likes it. Its maker may name it, and marks a name for adults as 18+: whoever has not asked for
// sensitive content gets a made-up name instead. A world that three people report is not hidden: it is flagged as sensitive, and the page
// covers it until a visitor chooses to look. Only the owner's own decision takes one away, for what the law forbids.
import { createHash } from 'node:crypto';
import { checkNickname, rudeText } from '../public/nickname.js';
import { planetName, readyName } from '../public/planet-atlas.js';
import { LANTERN_ID } from '../public/reports.js';
import { readLanternGame, replayLanterns } from './lantern-replay.js';

/** @typedef {import('./types.js').LanternWorld} LanternWorld */
/** @typedef {import('./types.js').Moderation['state']} State */

const SIGNS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32, without I, O, 0 and 1
export const MOST_WORLDS = 50; // of one account
const LIST = 40; // of the newest, and of the most liked
const UNITS = 8; // the work of one replay, beside a continued world's (server.js)

/** The same game always has the same name, so nobody shares it twice. @param {import('./lantern-replay.js').LanternGame} game */
export const nameOf = (game) => 'W-' + [...createHash('sha256').update(JSON.stringify([game.number, game.drawings.map((d) => [d.drawn, d.added])])).digest().subarray(0, 8)].map((b) => SIGNS[b % 32]).join('');

/** `name` is fit for everyone: the world's own, or a made-up one where it has none or the own one is sensitive. `ownName` is
 * that sensitive one, and is there only for a visitor who asked for it.
 * @param {LanternWorld} w @param {State | undefined} state @param {boolean} [all] did the visitor ask for sensitive content? */
function shown(w, state, all = false) {
  const kept = !!w.name && (w.adultName || state === 'flagged');
  return { id: w.id, name: w.name && !kept ? w.name : readyName(w.id), ...(all && kept ? { ownName: w.name } : {}), adultName: w.adultName, number: w.number, land: w.land, stars: w.stars, won: w.won, picture: w.picture, likes: w.likes, day: w.createdAt.slice(0, 10), sensitive: state === 'flagged' };
}

/**
 * @param {object} o
 * @param {import('./types.js').Store} o.store
 * @param {{ fromRequest: (req: import('node:http').IncomingMessage) => Promise<{ account: import('./types.js').Account } | null> }} o.accounts
 * @param {() => Date} o.now
 * @param {Set<string>} o.changing accounts with a change under way
 * @param {(req: import('node:http').IncomingMessage) => boolean} o.tooMany
 * @param {(units: number) => boolean} o.heavyAllowed
 * @param {(id: string) => boolean} o.allowed how many worlds an account shares in a day
 * @param {() => Promise<Map<string, State>>} o.states what was decided about reported worlds
 * @param {(req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => Promise<Record<string, unknown> | null>} o.adultBody
 * @param {(res: import('node:http').ServerResponse, status: number, body?: unknown) => void} o.send
 */
export function createLanternApi({ store, accounts, now, changing, tooMany, heavyAllowed, allowed, states, adultBody, send }) {
  /** One change of an account at a time, for whoever is still signed in when it starts.
   * @param {import('node:http').IncomingMessage} req @param {import('node:http').ServerResponse} res @param {(a: import('./types.js').Account) => Promise<void>} work */
  async function asAccount(req, res, work) {
    const a = (await accounts.fromRequest(req))?.account;
    if (!a) return send(res, 401, { error: 'Not signed in.' });
    if (changing.has(a.subHash)) return send(res, 423, { error: 'Please wait and try again.' });
    changing.add(a.subHash);
    try { await work(a); } catch { send(res, 503, { error: 'The change could not be confirmed. Please try again.' }); } finally { changing.delete(a.subHash); }
  }

  /** @param {import('node:http').IncomingMessage} req @param {import('node:http').ServerResponse} res @param {string[]} parts after /api/community/worlds @param {boolean} [all] sensitive names too: asked for, and on the adults' site @returns {Promise<void>} */
  return async function handle(req, res, [id, what, ...more], all = false) {
    const { method } = req;
    if (!id && method === 'GET') {
      const known = await states(), found = [...await store.listLanterns('new', LIST), ...await store.listLanterns('likes', LIST)];
      const worlds = [...new Map(found.map((w) => [w.id, w])).values()].filter((w) => known.get(w.id) !== 'removed');
      return send(res, 200, { worlds: worlds.map((w) => shown(w, known.get(w.id), all)) });
    }
    // What this account shared and likes. Nobody else can ask.
    if (id === 'mine' && !what && method === 'GET') {
      if (tooMany(req)) return send(res, 429, { error: 'Too many requests. Try again in a minute.' });
      const a = (await accounts.fromRequest(req))?.account;
      if (!a) return send(res, 401, { error: 'Not signed in.' });
      const known = await states();
      return send(res, 200, { worlds: (await store.lanternsOf(a.tag)).map((w) => ({ ...shown(w, known.get(w.id), true), named: !!w.name, removed: known.get(w.id) === 'removed' })), liked: await store.lanternLikesOf(a.tag) });
    }
    if (more.length || (id && !LANTERN_ID.test(id)) || (what && what !== 'like' && what !== 'name')) return send(res, 404, { error: 'Not found.' });
    if (!(id ? what === 'name' ? ['PUT'] : what ? ['PUT', 'DELETE'] : ['DELETE'] : ['POST']).includes(method ?? '')) return send(res, 404, { error: 'Not found.' });
    if (tooMany(req)) return send(res, 429, { error: 'Too many requests. Try again in a minute.' });
    if (method === 'DELETE') {
      return asAccount(req, res, async (a) => {
        if (what) return send(res, 200, { likes: await store.likeLantern(id, a.tag, false) ?? 0 });
        return await store.deleteLantern(id, a.tag) ? send(res, 200, { id }) : send(res, 404, { error: 'You have not shared this world.' });
      });
    }
    if (!await accounts.fromRequest(req)) return send(res, 401, { error: 'Not signed in.' });
    const body = await adultBody(req, res);
    if (!body) return;
    if (what === 'name') {
      // An empty name gives the world its made-up one back. A rude name is for adults, whether its maker says so or not.
      const name = typeof body.name === 'string' && body.name.length < 200 ? planetName(body.name.normalize('NFC')) : null, none = body.name === '';
      if (!none && (!name || checkNickname(name).reason === 'contact')) return send(res, 400, { error: 'A name has 2 to 24 letters or digits, and no telephone number.' });
      const adultName = !none && (body.adultName === true || rudeText(name));
      return asAccount(req, res, async (a) => {
        const world = await store.nameLantern(id, a.tag, none ? null : name, adultName);
        return world ? send(res, 200, { ...shown(world, (await states()).get(id), true), named: !none }) : send(res, 404, { error: 'You have not shared this world.' });
      });
    }
    if (what) {
      return asAccount(req, res, async (a) => {
        const likes = (await states()).get(id) === 'removed' ? null : await store.likeLantern(id, a.tag, true);
        send(res, likes === null ? 404 : 200, likes === null ? { error: 'This world is no longer shown.' } : { likes });
      });
    }
    const game = readLanternGame(body);
    if (!game) return send(res, 400, { error: 'Expected a finished game of six boards.' });
    return asAccount(req, res, async (a) => {
      const name = nameOf(game), known = await states(), before = await store.getLantern(name);
      if (known.get(name) === 'removed') return send(res, 451, { error: 'This world was removed after reports.' });
      if (before) return before.tag === a.tag ? send(res, 200, shown(before, known.get(name))) : send(res, 409, { error: 'This very game is already shared.' });
      if ((await store.lanternsOf(a.tag)).length >= MOST_WORLDS) return send(res, 409, { error: `An account shares at most ${MOST_WORLDS} worlds. Take one back first.` });
      if (!allowed(a.id)) return send(res, 429, { error: 'You have shared many worlds today. Try again tomorrow.' });
      if (!heavyAllowed(UNITS)) return send(res, 503, { error: 'Many worlds are being checked right now. Try again in a minute.' });
      const facts = await replayLanterns(game);
      if (!facts) return send(res, 400, { error: 'This game does not follow the rules.' });
      /** @type {LanternWorld} */
      const world = { id: name, tag: a.tag, name: null, adultName: false, number: game.number, ...facts, createdAt: now().toISOString(), likes: 0 };
      return await store.saveLantern(world) ? send(res, 201, shown(world, known.get(name))) : send(res, 409, { error: 'This very game is already shared.' });
    });
  };
}
