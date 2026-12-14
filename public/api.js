import { API_URL } from './config.js';

// What the server sends back, as server/server.js writes it. The browser trusts its own server's shapes.
/**
 * @typedef {Error & { status?: number }} ApiError An error from call(): status is the server's answer, when there was one.
 * @typedef {{ chainId: string, txHash: string, height: number, url: string | null }} Anchor
 * @typedef {object} Mosaic One game as anyone may see it.
 * @property {string} id
 * @property {'lives' | 'dies'} guess
 * @property {boolean} alive
 * @property {boolean} right
 * @property {number} generations
 * @property {string} levels one digit per cell, 0 to 4
 * @property {string} createdAt
 * @property {string} proof
 * @property {boolean} crypto
 * @property {string | null} name
 * @property {string | null} userId
 * @property {number} level
 * @property {number} size
 * @property {string | null} parent
 * @property {string | null} team
 * @property {string} [small] the drawings, one digit per cell (not on a preview)
 * @property {string} [big]
 * @property {string | null} [end] how the board ended (only for one game in full)
 * @property {boolean} [preview] a big world shrunk to 32 x 32, without its drawings
 * @typedef {Mosaic & { deleteToken: string, pip: string | null }} SavedMosaic
 * @typedef {{ mosaics: Mosaic[], next: string | null }} MosaicPage
 * @typedef {{ moderated?: 'care' | 'unkind', reply?: string | null }} PipReply
 * @typedef {{ turnstileSiteKey: string | null, googleClientId: string | null, accountsRequired: boolean }} ServerConfig
 * @typedef {{ verdict: string, proof: string | null }} HumanVerdict
 * @typedef {{ session: string, expiresAt: string, tag: string, userId: string, human: string, created: boolean }} SignIn
 * @typedef {{ userId: string, human: string, humanAt: string, mfa: boolean, createdAt: string, lastAt: string }} Account
 * @typedef {{ erased: number }} Erased
 * @typedef {{ side: 'left' | 'right', hash: string }} MerkleStep
 * @typedef {{ id: string, day: string, proof: string, root: string, closed: boolean, path: MerkleStep[], anchor: Anchor | null }} LedgerProof
 * @typedef {{ nonce: string, message: string, expiresAt: string }} DaoChallenge
 * @typedef {{ nonce: string, publicKey: string, signature: string }} DaoSigned
 * @typedef {{ address: string, handle: string, name: string | null, joinedAt: string }} DaoProfile
 * @typedef {{ handle: string, named: boolean, wins: number, games: number }} LeaderboardRow
 * @typedef {{ ok: boolean, name?: string, token?: string, reason?: string, suggestion?: string | null, checkedBy?: 'ai' | 'rules' }} NicknameCheck
 * @typedef {{ milestone: string } & ({ enabled: false } | { enabled: true, network: string, chainId: string, prefix: string, operator: string, contract: string | null, admin: string | null, members: unknown, lastAnchor: object | null, lastSync: string | null, error: string | null })} ChainStatus
 * @typedef {{ games: number, wins: number }} Tally
 * @typedef {{ games: number, worldWins: number, pipWins: number, pip: { betContinues: Tally, betDiesOut: Tally }, values: { value: string, players: number }[], teams: Record<string, Tally> }} World
 */

/**
 * Calls the game's API. Resolves to the parsed answer (null for 204), rejects with an ApiError.
 * @template T
 * @param {string} path
 * @param {RequestInit & { headers?: Record<string, string> }} [options]
 * @returns {Promise<T>}
 */
async function call(path, options = {}) {
  const response = await fetch(API_URL + path, { signal: AbortSignal.timeout(15000), ...options, headers: { 'content-type': 'application/json', ...(options.headers || {}) } });
  if (!response.ok) { const error = /** @type {ApiError} */ (new Error(`Server answered ${response.status}`)); error.status = response.status; throw error; }
  return /** @type {Promise<T>} */ (/** @type {unknown} */ (response.status === 204 ? null : response.json()));
}

/** @param {string | null | undefined} session @returns {Record<string, string>} */
const bearer = (session) => (session ? { authorization: `Bearer ${session}` } : {});

// Each function throws when the server cannot be reached; callers fall back to this device.
export const api = {
  // Pip the Bot's chat: the last messages, the language and Pip's name; nothing is kept on the server.
  /** @type {(messages: { from: string, text: string }[], language: string, pipName: string) => Promise<PipReply>} */
  pipChat: (messages, language, pipName) => call('/pip/chat', { method: 'POST', body: JSON.stringify({ messages, language, pipName }) }),
  /** @type {(game: Record<string, unknown>, session?: string | null) => Promise<SavedMosaic>} */
  saveGame: (game, session) => call('/mosaics', { method: 'POST', headers: bearer(session), body: JSON.stringify(game) }),
  // Registration: the public keys for the bot check and Google sign-in, the bot check itself, and the account.
  /** @type {() => Promise<ServerConfig>} */
  config: () => call('/config'),
  /** @type {(body: Record<string, unknown>) => Promise<HumanVerdict>} */
  humanCheck: (body) => call('/human/check', { method: 'POST', body: JSON.stringify(body) }),
  /** @type {(credential: string, human: string | null | undefined, tag: string) => Promise<SignIn>} */
  signInWithGoogle: (credential, human, tag) => call('/account/google', { method: 'POST', body: JSON.stringify({ credential, human, tag }) }),
  /** @type {(session: string) => Promise<Account>} */
  account: (session) => call('/account', { headers: bearer(session) }),
  /** @type {(session: string) => Promise<Erased>} */
  deleteAccount: (session) => call('/account', { method: 'DELETE', headers: bearer(session) }),
  /** @type {(session: string) => Promise<null>} */
  signOut: (session) => call('/session', { method: 'DELETE', headers: bearer(session) }),
  // kinds: 'crypto' and/or 'public' to see only games from wallet players or public profiles.
  /** @type {(before?: string | null, kinds?: string[]) => Promise<MosaicPage>} */
  listMosaics: (before, kinds = []) => {
    const query = new URLSearchParams({ ...(before ? { before } : {}), ...(kinds.length ? { kinds: kinds.join(',') } : {}) }).toString();
    return call('/mosaics' + (query ? '?' + query : ''));
  },
  /** @type {(id: string) => Promise<LedgerProof>} */
  ledgerProof: (id) => call('/ledger/proof/' + encodeURIComponent(id)),
  // The DAO: ask for the words to sign, then send the wallet's signature to join (PUT) or leave (DELETE).
  /** @type {(address: string, action: 'join' | 'leave', name?: string, nameToken?: string) => Promise<DaoChallenge>} */
  daoChallenge: (address, action, name = '', nameToken = '') => call('/dao/challenge?' + new URLSearchParams({ address, action, ...(name ? { name, nameToken } : {}) })),
  /** @type {(address: string, signed: DaoSigned, session?: string | null) => Promise<DaoProfile>} */
  daoJoin: (address, signed, session) => call('/dao/profiles/' + encodeURIComponent(address), { method: 'PUT', headers: bearer(session), body: JSON.stringify(signed) }),
  /** @type {(address: string, signed: DaoSigned) => Promise<null>} */
  daoLeave: (address, signed) => call('/dao/profiles/' + encodeURIComponent(address), { method: 'DELETE', body: JSON.stringify(signed) }),
  /** @type {(address: string) => Promise<DaoProfile>} */
  daoProfile: (address) => call('/dao/profiles/' + encodeURIComponent(address)),
  /** @type {() => Promise<{ players: LeaderboardRow[] }>} */
  leaderboard: () => call('/leaderboard'),
  /** @type {() => Promise<{ id: string }>} */
  reservePlayerId: () => call('/player-ids', { method: 'POST' }), // a player number, 0_123456, before the player is made
  /** @type {(name: string) => Promise<NicknameCheck>} */
  checkNickname: (name) => call('/nickname/check', { method: 'POST', body: JSON.stringify({ name }) }),
  /** @type {() => Promise<ChainStatus>} */
  chainStatus: () => call('/chain'),
  /** @type {() => Promise<World>} */
  world: () => call('/world'),
  /** @type {(id: string) => Promise<Mosaic>} */
  getMosaic: (id) => call('/mosaics/' + encodeURIComponent(id)),
  /** @type {(tag: string) => Promise<Erased>} */
  erasePlayer: (tag) => call('/players', { method: 'DELETE', headers: { 'x-player-tag': tag } }), // in a header, so it stays out of address logs
  /** @type {(id: string, token: string) => Promise<null>} */
  deleteGame: (id, token) => call('/mosaics/' + encodeURIComponent(id), { method: 'DELETE', headers: { 'x-delete-token': token } }),
};
