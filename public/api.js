import { pipTopic } from './pip-chat.js';
import { API_URL, VALUES } from './config.js';
import { TEAMS } from './life.js';
import { BADGES, isFacts } from './traits.js';
import { MAX_LEVEL, sizes } from './life.js';
import { RULES } from './governance.js';
import { ballotShapes } from './ballot.js';
import { LANTERN_ID, REPORT_REF, REPORT_STATUSES } from './reports.js';
import { validScore, isScoreGame, scoreFromEntry } from './game-scores.js';
import { MOST_PLANETS, readPlanet } from './saved-planets.js';
import { validInviteId, isInviteBoard } from './invite-code.js';

// What the server sends back, as server/server.js writes it. The checking goes both ways: the server checks
// everything the browser sends, and the browser checks every answer here before the game uses it. An answer that
// is not in the shape below is refused like a failed request, so a wrong or tampered answer never reaches a screen.
/**
 * @typedef {Error & { status?: number }} ApiError An error from call(): status is the server's answer, when there was one.
 * @typedef {{ chainId: string, txHash: string, height: number, url: string | null }} Anchor
 * @typedef {{ games: number, wins: number, generations: number, badges: Record<string, number> }} DeviceSummary Private totals from one device.
 * @typedef {{ id: string, metadata: { attributes: { value: number }[] }, measurements: { size: number, badges: import('./traits.js').Badge[] } }} NftWorld
 * @typedef {object} Mosaic One game as anyone may see it.
 * @property {string} id
 * @property {'lives' | 'dies'} guess
 * @property {boolean} alive
 * @property {boolean} right
 * @property {number} generations
 * @property {string} levels one digit per cell, 0 to 4
 * @property {string} createdAt
 * @property {boolean} [legacyProof] The original proof requires a private timestamp.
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
 * @typedef {Mosaic & { deleteToken: string, pip: string | null, facts?: import('./traits.js').Facts }} SavedMosaic
 * @typedef {{ mosaics: Mosaic[], next: string | null }} MosaicPage
 * @typedef {{ enabled: boolean, active: boolean, day: string, remaining: number, limit?: number, granted?: boolean, canGrant?: boolean }} PipCredits
 * @typedef {{ remaining?: number, fallback?: boolean, moderated?: 'care' | 'unkind', reply?: string | null, topic?: string, next?: string, voiceless?: { until: string | null } }} PipReply
 * @typedef {{ turnstileSiteKey: string | null, googleClientId: string | null, accountsRequired: boolean, firebaseAuth?: boolean, sharedWorlds?: true }} ServerConfig
 * @typedef {{ verdict: string, proof: string | null }} HumanVerdict
 * @typedef {{ session: string, expiresAt: string, tag: string, userId: string, human: string, created: boolean, method?: string }} SignIn method: how the account signs in (the app's sign-in through the browser says it)
 * @typedef {{ code: string, expiresAt: string }} AppCode A one-time code for the Android app (server/app-link.js)
 * @typedef {{ userId: string, human: string, humanAt: string, mfa: boolean, createdAt: string, lastAt: string }} Account
 * @typedef {{ erased: number, signIn?: unknown }} Erased
 * @typedef {{ side: 'left' | 'right', hash: string }} MerkleStep
 * @typedef {{ id: string, day: string, proof: string, root: string, closed: boolean, path: MerkleStep[], anchor: Anchor | null }} LedgerProof
 * @typedef {{ nonce: string, message: string, expiresAt: string }} DaoChallenge
 * @typedef {{ nonce: string, publicKey: string, signature: string }} DaoSigned
 * @typedef {{ address: string, handle: string, name: string | null, joinedAt: string }} DaoProfile
 * @typedef {{ days: number, playDays: number | null }} DaoMembership
 * @typedef {{ id: string, facts: import('./traits.js').Facts, root: string | null, receipt?: { day: string, proof: string } }} SharedWorld
 * @typedef {{ sharedGames: number, correctPredictions: number, generations: number, badges: Record<string, number>,
 *   crypto: { linked: boolean, linkedGames: number, network: 'off-chain', minted: false } }} CollectionTotals
 * @typedef {{ handle: string, named: boolean, wins: number, games: number }} LeaderboardRow
 * @typedef {{ ok: boolean, name?: string, token?: string, reason?: string, suggestion?: string | null, checkedBy?: 'ai' | 'rules' }} NicknameCheck
 * @typedef {{ milestone: string } & ({ enabled: false } | { enabled: true, network: string, chainId: string, prefix: string, operator: string, contract: string | null, admin: string | null, members: unknown, lastAnchor: object | null, lastSync: string | null, error: string | null })} ChainStatus
 * @typedef {{ games: number, wins: number }} Tally
 * @typedef {{ games: number, worldWins: number, pipWins: number, pip: { betContinues: Tally, betDiesOut: Tally }, values: { value: string, players: number }[], teams: Record<string, Tally> }} World
 * @typedef {{ ref: string, status: import('./reports.js').ReportStatus, receivedAt: string, decidedAt: string | null }} ReportReceipt
 * @typedef {{ kind: import('./reports.js').ReportKind, id?: string, handle?: string, reason: string, note?: string, goodFaith: true }} ReportNotice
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

// ---------- the browser's own checks of what the server answers ----------
const GAME_ID = /^L-[A-Z2-9]{6}$/, HEX64 = /^[0-9a-f]{64}$/, LEVELS = /^[0-4]+$/, TOKEN = /^[0-9a-f]{32}$/, SESSION = /^[A-Za-z0-9_-]{40,60}$/, PLAYER_TAG = /^[0-9a-f]{16}$/, PLAYER_NUMBER = /^\d{1,6}_\d{6}$/;
/** @param {unknown} v @returns {v is Record<string, unknown>} */
const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
/** @param {unknown} v @param {number} [max] */
const text = (v, max = 400) => typeof v === 'string' && v.length <= max;
/** @param {unknown} v @param {number} [max] */
const textOrNull = (v, max = 400) => v === null || v === undefined || text(v, max);
/** @param {unknown} v */
const count = (v) => Number.isInteger(v) && /** @type {number} */ (v) >= 0;
/** A private summary contains only the agreed counters. A new format needs a new reader.
 * @param {unknown} a */
function isCollection(a) {
  if (!isObject(a) || a.format !== 'violet-night-gaming-profile/v1' || a.game !== 'violet-night' ||
      Object.keys(a).length !== 10 || !isObject(a.badges) || !isObject(a.crypto) || !isObject(a.endings)) return false;
  const { sharedGames, originals, continuations, generations, correctPredictions, crypto, endings } = a;
  /** @param {unknown} n @returns {n is number} */
  const whole = n => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
  if (!whole(sharedGames) || !whole(originals) || !whole(continuations) || !whole(generations) ||
      originals + continuations !== sharedGames || generations > sharedGames * sizes(MAX_LEVEL).cap) return false;
  const within = (/** @type {unknown} */ n) => whole(n) && n <= sharedGames;
  const { empty, still, loop, restless } = endings;
  return within(correctPredictions) && Object.keys(endings).length === 4 && whole(empty) && whole(still) && whole(loop) && whole(restless) &&
    empty + still + loop + restless === sharedGames &&
    Object.entries(a.badges).every(([id, n]) => Object.hasOwn(BADGES, id) && within(n) && n !== 0) &&
    Object.keys(crypto).length === 4 && crypto.network === 'off-chain' && crypto.minted === false &&
    typeof crypto.linked === 'boolean' && within(crypto.linkedGames) && (crypto.linked || crypto.linkedGames === 0);
}
/** @param {unknown} v */
const pipCount = (v) => typeof v === 'number' && count(v) && v <= 5;
/** @param {unknown} v */
const pipDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
/** One game as anyone may see it. @param {unknown} m */
const isMosaic = (m) => isObject(m) && (m.legacyProof === undefined || m.legacyProof === true) && text(m.id) && GAME_ID.test(/** @type {string} */ (m.id)) && (m.guess === 'lives' || m.guess === 'dies') && typeof m.alive === 'boolean'
  && m.right === ((m.guess === 'lives') === m.alive) && count(m.generations) && text(m.levels, 20_000) && LEVELS.test(/** @type {string} */ (m.levels))
  && text(m.proof) && HEX64.test(/** @type {string} */ (m.proof)) && typeof m.crypto === 'boolean' && textOrNull(m.name, 40) && textOrNull(m.userId, 20) && textOrNull(m.team, 10) && textOrNull(m.parent, 20);
/** @param {unknown} v @returns {v is number} */
const counter = v => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
/** @param {unknown} v @returns {v is Tally} */
const tally = v => isObject(v) && counter(v.games) && counter(v.wins) && v.wins <= v.games;

// The server counts tagged games. Older games can lack a team, and small groups
// of answers are omitted. Neither breakdown has to add up to the total.
/** @param {unknown} answer */
function validWorld(answer) {
  if (!isObject(answer)) return false;
  const { games, worldWins, pipWins, pip, teams, values } = answer;
  if (!counter(games) || !counter(worldWins) || !counter(pipWins) || worldWins + pipWins !== games ||
      !isObject(pip) || !tally(pip.betContinues) || !tally(pip.betDiesOut) ||
      pip.betContinues.games + pip.betDiesOut.games !== games || pip.betContinues.wins + pip.betDiesOut.wins !== pipWins ||
      !isObject(teams) || Object.keys(teams).length !== TEAMS.length ||
      !Array.isArray(values) || values.length > VALUES.length) return false;
  let teamGames = 0, teamWins = 0;
  for (const team of TEAMS) {
    const row = teams[team];
    if (!tally(row)) return false;
    teamGames += row.games;
    teamWins += row.wins;
  }
  const seen = new Set();
  for (const row of values) {
    if (!isObject(row) || typeof row.value !== 'string' || !VALUES.includes(row.value) || seen.has(row.value) ||
        !counter(row.players) || !row.players) return false;
    seen.add(row.value);
  }
  return teamWins <= worldWins && teamGames - teamWins <= pipWins;
}
/** A private device snapshot: totals only, never a player number or a game.
 * @param {unknown} answer */
function validDeviceSummary(answer) {
  if (!isObject(answer) || Object.keys(answer).length !== 1 || !isObject(answer.summary)) return false;
  const { games, generations, wins, badges } = answer.summary;
  return Object.keys(answer.summary).length === 4 && counter(games) && games > 0 && games <= 50 &&
    counter(generations) && generations <= games * 132 && counter(wins) && wins <= games && isObject(badges) &&
    Object.entries(badges).every(([key, n]) => Object.hasOwn(BADGES, key) && counter(n) && n > 0 && n <= games);
}
/** Display only checked numbers, world IDs and translated badge labels.
 * @param {unknown} world */
function validNftWorld(world) {
  if (!isObject(world) || Object.keys(world).length !== 3 || typeof world.id !== 'string' || !GAME_ID.test(world.id) ||
      !isObject(world.metadata) || !isObject(world.measurements)) return false;
  const { attributes, history } = world.metadata;
  const { size, badges, ending, startCells, peakCells, endCells, territory } = world.measurements;
  return Object.keys(world.measurements).length === 7 &&
    Object.keys(world.metadata).every(key => ['name', 'description', 'attributes', 'history'].includes(key)) &&
    (world.metadata.name === undefined || world.metadata.name === 'World ' + world.id) &&
    (world.metadata.description === undefined || text(world.metadata.description, 250)) &&
    Array.isArray(attributes) && attributes.length === 3 &&
    attributes.every((item, index) => isObject(item) && Object.keys(item).length === 2 && item.trait_type === ['Generations', 'Revisions', 'Rank'][index] && counter(item.value)) &&
    Array.isArray(history) && history.length > 0 && history.length <= 3 && attributes[1].value === history.length &&
    history.every(proof => typeof proof === 'string' && HEX64.test(proof)) &&
    counter(size) && [32, 64, 128].includes(size) && [startCells, peakCells, endCells, territory].every(n => counter(n) && n <= size * size) &&
    typeof ending === 'string' && ['empty', 'still', 'loop', 'restless'].includes(ending) &&
    Array.isArray(badges) && badges.length <= 10 && badges.every(id => typeof id === 'string' && Object.hasOwn(BADGES, id));
}

/** @param {unknown} value */
function isDayReceipt(value) {
  if (!isObject(value) || Object.keys(value).length !== 2 || typeof value.day !== 'string' ||
      !/^\d{4}-\d\d-\d\d$/.test(value.day) || typeof value.proof !== 'string' || !HEX64.test(value.proof)) return false;
  const date = new Date(value.day);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value.day;
}
/** @type {Record<string, (answer: unknown) => boolean>} */
export const SHAPES = {
  ...ballotShapes,
  mosaic: isMosaic,
  gamingProfile: isCollection,
  deviceSummary: a => validDeviceSummary(a) || SHAPES.deletedSummary(a),
  savedSummary: validDeviceSummary,
  planets: a => isObject(a) && Object.keys(a).length === 1 && Array.isArray(a.planets) && a.planets.length <= MOST_PLANETS && a.planets.every((p) => !!readPlanet(p)),
  deletedSummary: a => isObject(a) && Object.keys(a).length === 1 && a.summary === null,
  nftProfile: a => isObject(a) && Object.keys(a).length === 4 && a.format === 'violet-night-nft-profile/v1' && a.network === 'off-chain' &&
    a.minted === false && Array.isArray(a.worlds) && a.worlds.every(validNftWorld),
  gameDetails: a => isObject(a) && Object.keys(a).length === 1 && counter(a.changed),
  accountWorlds: (a) => isObject(a) && Array.isArray(a.worlds) && a.worlds.length <= 5000 && a.worlds.every((w) =>
    isObject(w) && typeof w.id === 'string' && GAME_ID.test(w.id) && isFacts(w.facts) && isObject(w.facts) && w.facts.schema === 1 &&
    (w.root === null || (typeof w.root === 'string' && GAME_ID.test(w.root))) &&
    (w.receipt === undefined || (w.root !== null && isDayReceipt(w.receipt)))),
  saved: (a) => isMosaic(a) && isObject(a) && text(a.deleteToken) && TOKEN.test(/** @type {string} */ (a.deleteToken)) && textOrNull(a.pip, 400) && (a.facts === undefined || isFacts(a.facts)),
  page: (a) => isObject(a) && Array.isArray(a.mosaics) && a.mosaics.length <= 50 && a.mosaics.every(isMosaic) && textOrNull(a.next, 64),
  config: (a) => isObject(a) && textOrNull(a.turnstileSiteKey, 200) && textOrNull(a.googleClientId, 200) && typeof a.accountsRequired === 'boolean' && (a.sharedWorlds === undefined || a.sharedWorlds === true) && (a.firebaseAuth === undefined || a.firebaseAuth === true),
  lantern: (a) => isObject(a) && text(a.id, 10) && LANTERN_ID.test(/** @type {string} */ (a.id)),
  verdict: (a) => isObject(a) && ['possibly-human', 'unverified', 'ai', 'unchecked'].includes(/** @type {string} */ (a.verdict)) && textOrNull(a.proof, 200),
  signIn: (a) => isObject(a) && text(a.session) && SESSION.test(/** @type {string} */ (a.session)) && text(a.expiresAt, 40) && text(a.tag) && PLAYER_TAG.test(/** @type {string} */ (a.tag))
    && text(a.userId) && PLAYER_NUMBER.test(/** @type {string} */ (a.userId)) && text(a.human, 20) && typeof a.created === 'boolean'
    && (a.recoveryCode === undefined || (text(a.recoveryCode, 30) && /^[A-Z2-9-]{23}$/.test(/** @type {string} */ (a.recoveryCode)))),
  erased: (a) => isObject(a) && count(a.erased),
  appCode: (a) => isObject(a) && text(a.code, 43) && /^[A-Za-z0-9_-]{43}$/.test(/** @type {string} */ (a.code)) && text(a.expiresAt, 40) && !Number.isNaN(Date.parse(/** @type {string} */ (a.expiresAt))),
  pipCredits: (a) => isObject(a) && typeof a.enabled === 'boolean' && typeof a.active === 'boolean'
    && pipDay(a.day) && pipCount(a.remaining) && (a.active || a.remaining === 0)
    && ((a.limit === undefined && a.granted === undefined && a.canGrant === undefined)
      || (typeof a.limit === 'number' && pipCount(a.limit) && typeof a.remaining === 'number' && a.remaining <= a.limit
        && a.active === (a.limit > 0) && typeof a.granted === 'boolean' && typeof a.canGrant === 'boolean'
        && (!a.canGrant || a.enabled) && (a.granted ? a.limit === 5 && !a.canGrant : a.limit <= 3))),
  pipChallenge: (a) => isObject(a) && typeof a.nonce === 'string' && TOKEN.test(a.nonce) && text(a.message, 800)
    && typeof a.expiresAt === 'string' && Number.isFinite(Date.parse(a.expiresAt)) && new Date(a.expiresAt).toISOString() === a.expiresAt,
  chat: (a) => isObject(a) && (a.reply !== undefined || a.moderated !== undefined)
    && (a.remaining === undefined || pipCount(a.remaining)) && (a.fallback === undefined || typeof a.fallback === 'boolean')
    && (a.moderated === undefined || a.moderated === 'care' || a.moderated === 'unkind') && textOrNull(a.reply, 600)
    && (a.topic === undefined || (!!pipTopic(a.topic) && pipTopic(a.topic)?.answer === a.reply))
    && (a.next === undefined || !!pipTopic(a.next))
    && (a.voiceless === undefined || (isObject(a.voiceless) && (a.voiceless.until === null || pipDay(a.voiceless.until)))),
  nickname: (a) => isObject(a) && typeof a.ok === 'boolean' && textOrNull(a.name, 40) && textOrNull(a.token, 100) && textOrNull(a.suggestion, 40),
  challenge: (a) => isObject(a) && text(a.nonce, 64) && text(a.message, 800) && text(a.expiresAt, 40),
  daoChallenge: (a) => isObject(a) && typeof a.nonce === 'string' && TOKEN.test(a.nonce) && text(a.message, 800) && text(a.expiresAt, 40),
  daoMembership: (a) => isObject(a) && Object.keys(a).length === 2 &&
    typeof a.days === 'number' && count(a.days) && a.days <= RULES.maturityDays &&
    (a.playDays === null || (typeof a.playDays === 'number' && count(a.playDays) && a.playDays <= RULES.maturityPlayDays &&
      (a.days === RULES.maturityDays || a.playDays <= a.days + 2))), // A partial day can cross UTC midnight.
  profile: (a) => isObject(a) && Object.keys(a).length === 4 && text(a.address, 100) && text(a.handle, 40) &&
    (a.name === null || text(a.name, 40)) && text(a.joinedAt, 40),
  leaderboard: (a) => isObject(a) && Array.isArray(a.players) && a.players.length <= 100 &&
    a.players.every((r) => isObject(r) && typeof r.handle === 'string' && !!r.handle.trim() && text(r.handle, 60) && tally(r)),
  playerId: (a) => isObject(a) && text(a.id) && PLAYER_NUMBER.test(/** @type {string} */ (a.id)),
  world: validWorld,
  ledgerProof: (a) => isObject(a) && text(a.id) && GAME_ID.test(/** @type {string} */ (a.id)) && text(a.proof) && HEX64.test(/** @type {string} */ (a.proof)) && (a.root === null || (text(a.root) && HEX64.test(/** @type {string} */ (a.root))))
    && Array.isArray(a.path) && a.path.length <= 64 && a.path.every((p) => isObject(p) && (p.side === 'left' || p.side === 'right') && text(p.hash) && HEX64.test(/** @type {string} */ (p.hash))),
  chain: (a) => isObject(a) && text(a.milestone, 20) && typeof a.enabled === 'boolean',
  // A report's receipt, when it is sent and whenever its sender asks where it stands.
  report: (a) => isObject(a) && text(a.ref, 20) && REPORT_REF.test(/** @type {string} */ (a.ref)) && REPORT_STATUSES.includes(/** @type {import('./reports.js').ReportStatus} */ (a.status))
    && text(a.receivedAt, 40) && !Number.isNaN(Date.parse(/** @type {string} */ (a.receivedAt))) && (a.decidedAt === null || (text(a.decidedAt, 40) && !Number.isNaN(Date.parse(/** @type {string} */ (a.decidedAt)))))
    && (a.status === 'open') === (a.decidedAt === null),
};
/**
 * The answer, once it has the shape it must have. Otherwise an error, as if the server had not answered.
 * @template T @param {Promise<T>} answer @param {keyof typeof SHAPES} shape @returns {Promise<T>}
 */
async function checked(answer, shape) {
  const a = await answer;
  if (!SHAPES[shape](a)) { const error = /** @type {ApiError} */ (new Error('The server answered with something this game does not understand.')); error.status = 502; throw error; }
  return a;
}

/** Where a player deletes the sign-in that Firebase keeps after the game account is erased. */
export const FIREBASE_DELETE = '/firebase-access.html#delete';
/** What the erasing answer says is still kept. Only this one address is ever opened, whatever the answer holds.
 * @param {Erased} answer @returns {string | null} */
export const keptSignIn = ({ signIn }) => (isObject(signIn) && signIn.kept === 'firebase' && signIn.deleteAt === FIREBASE_DELETE ? FIREBASE_DELETE : null);

/** @param {string | null | undefined} session @returns {Record<string, string>} */
const bearer = (session) => (session ? { authorization: `Bearer ${session}` } : {});

/** @param {string} game @param {string} [session] @param {Record<string,unknown>} [entry] @returns {Promise<unknown>} */
const scoreRequest = (game, session, entry) => {
  if (!isScoreGame(game) || (session !== undefined && !session) ||
      (entry && (!session || scoreFromEntry(game, entry) === null))) throw new Error('Invalid score request');
  return call('/scores/' + game, {
    method: entry ? 'POST' : session ? 'DELETE' : 'GET', headers: bearer(session),
    credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store',
    ...(entry ? { body: JSON.stringify(entry) } : {}),
  });
};


// Send only the fields of the current operation to the game. No cookies or redirected requests.
// Closing the chat cancels the request as well as the timeout.
/** Only the private mode can reach this adapter. Each action needs its own user gesture.
 * @param {() => string | null} current @param {AbortSignal} signal */
export function privateInvitations(current,signal) {
  /** @param {string} suffix @param {Record<string,unknown>} fields */
  async function send(suffix,fields) {
    const session=current();
    if (!session || signal.aborted) throw Error('Locked');
    const data=await privateCall('/invites'+suffix,session,15000,signal,{adult:true,...fields});
    if (signal.aborted || session!==current() || !isObject(data)) throw Error('Invite unavailable');
    return data;
  }
  return {
    /** @param {import('./invite-code.js').InviteBoard} board @param {string} recipient */
    async create({game,seed},recipient) {
      if (!isInviteBoard(game,seed) || !PLAYER_NUMBER.test(recipient)) throw Error('Invalid invitation');
      const {code,expiresAt}=await send('',{game,seed,recipient});
      if (!validInviteId(code) || typeof expiresAt!=='string' || !Number.isFinite(Date.parse(expiresAt)))
        throw Error('Invalid response');
      return {code,expiresAt};
    },
    /** @param {string} code */
    async accept(code) {
      if (!validInviteId(code)) throw Error('Invalid invitation');
      const {game,seed}=await send('/accept',{code});
      if (typeof game!=='string' || typeof seed!=='number' || !isInviteBoard(game,seed)) throw Error('Invalid board');
      return {game,seed};
    },
    /** @param {string} [code] */
    async revoke(code) {
      if (code!==undefined && !validInviteId(code)) throw Error('Invalid invitation');
      if ((await send('/revoke',code ? {code} : {})).deleted!==true) throw Error('Invalid response');
    },
  };
}

/** @template T @param {string} action @param {string} shape @param {Record<string, unknown>} data @param {string} [session] @param {AbortSignal} [view] @returns {Promise<T>} */
async function pipRequest(action, shape, data, session, view) {
  // No AbortSignal.any: older installed browsers keep both the timeout and cancellation.
  const request = new AbortController();
  const cancel = () => request.abort();
  if (view?.aborted) cancel();
  view?.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(cancel, action === 'chat' && session ? 32000 : 15000);
  try {
    return await checked(call('/pip/' + action, {
      method: 'POST', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store',
      signal: request.signal, headers: bearer(session), body: JSON.stringify({ adult: true, ...data }),
    }), shape);
  } finally {
    clearTimeout(timer);
    view?.removeEventListener('abort', cancel);
  }
}

/** Keep both the timeout and cancellation on older installed browsers.
 * @template T
 * @param {string} path @param {'gamingProfile'|'accountWorlds'|'daoMembership'|'deviceSummary'|'planets'|'nftProfile'|keyof typeof ballotShapes} shape
 * @param {string} session @param {AbortSignal} [signal] @param {string} [body] @param {number} [ms]
 * @returns {Promise<T>} */
async function privateRead(path, shape, session, signal, body, ms = 15000) {
  const request = new AbortController();
  const cancel = () => request.abort();
  if (signal?.aborted) cancel();
  signal?.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(cancel, ms);
  try {
    return await checked(call(path, { ...membership, headers: bearer(session), signal: request.signal,
      ...(body ? { method: 'POST', body } : {}) }), shape);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}

/** A signed POST with its own timeout and cancellation. The answer is checked by the caller.
 * @param {string} path @param {string} session @param {number} ms @param {AbortSignal} signal @param {Record<string, unknown>} data
 * @returns {Promise<unknown>} */
async function privateCall(path, session, ms, signal, data) {
  const request = new AbortController();
  const cancel = () => request.abort();
  if (signal.aborted) cancel();
  signal.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(cancel, ms);
  try {
    return await call(path, { ...membership, method: 'POST', headers: bearer(session), signal: request.signal, body: JSON.stringify(data) });
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
  }
}

/** Keep the signed operation at its original endpoint. @type {Pick<RequestInit, 'credentials' | 'redirect' | 'referrerPolicy' | 'cache'>} */
const membership = { credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store' };

// Each function throws when the server cannot be reached; callers fall back to this device.
export const api = {
  /** @param {string} game @returns {Promise<{handle:string,score:number}[]>} */
  async scores(game) {
    const data = await scoreRequest(game);
    if (!isObject(data) || !Array.isArray(data.players) || data.players.length > 20) throw new Error('Invalid board');
    let last = Infinity;
    return data.players.map(row => {
      if (!isObject(row) || typeof row.handle !== 'string' || !row.handle || row.handle.length > 60 ||
          !validScore(game, row.score) || row.score > last) throw new Error('Invalid score');
      last = row.score;
      return { handle: row.handle, score: row.score };
    });
  },
  /** @param {string} game @param {string} session @param {{flaps:number[]}|{score:number}|{actions:number[]}} entry */
  async shareScore(game, session, entry) {
    const data = await scoreRequest(game, session, entry);
    if (!isObject(data) || typeof data.improved !== 'boolean') throw new Error('Invalid score receipt');
    return data.improved;
  },
  /** @param {string} game @param {string} session */
  async removeScore(game, session) {
    if (!session || await scoreRequest(game, session) !== null) throw new Error('Invalid score receipt');
  },
  /** @type {(messages: { from: string, text: string }[], language: string, session?: string, view?: AbortSignal) => Promise<PipReply>} */
  pipChat: (messages, language, session, view) => pipRequest('chat', 'chat', {
    messages: messages.slice(-12).map(({ from, text }) => ({ from, text })), language,
  }, session, view),
  /** @type {(session: string) => Promise<PipCredits>} */
  pipCredits: session => pipRequest('credits', 'pipCredits', {}, session),
  /** @type {(session: string, address: string) => Promise<DaoChallenge>} */
  pipChallenge: (session, address) => pipRequest('challenge', 'pipChallenge', { address }, session),
  /** @type {(session: string, proof: DaoSigned) => Promise<PipCredits>} */
  pipGrant: (session, { nonce, publicKey, signature }) => pipRequest('grant', 'pipCredits', { nonce, publicKey, signature }, session),
  /** @type {(game: Record<string, unknown>, session?: string | null) => Promise<SavedMosaic>} */
  saveGame: (game, session) => checked(call('/mosaics', { method: 'POST', headers: bearer(session), body: JSON.stringify(game) }), 'saved'),
  // Registration: the public keys for the bot check and Google sign-in, the bot check itself, and the account.
  /** @type {() => Promise<ServerConfig>} */
  config: () => checked(call('/config'), 'config'),
  /** @type {(body: Record<string, unknown>) => Promise<HumanVerdict>} */
  humanCheck: (body) => checked(call('/human/check', { method: 'POST', body: JSON.stringify(body) }), 'verdict'),
  // The player's tag is made by the server and comes back in the answer: the browser does not choose it.
  /** @type {(credential: string, human: string | null | undefined) => Promise<SignIn>} */
  signInWithGoogle: (credential, human) => checked(call('/account/google', { method: 'POST', body: JSON.stringify({ credential, human }) }), 'signIn'),
  /** @type {(credential: string, human: string | null | undefined) => Promise<SignIn>} */
  signInWithFirebase: (credential, human) => checked(call('/account/firebase', { method: 'POST', cache: 'no-store', body: JSON.stringify({ adult: true, credential, human }) }), 'signIn'),
  // MetaMask: the words to sign (Sign-In with Ethereum), then the signature. Only a keyed hash of the address is kept.
  /** @type {(address: string) => Promise<{ nonce: string, message: string, expiresAt: string }>} */
  walletChallenge: (address) => checked(call('/account/wallet/challenge', { method: 'POST', body: JSON.stringify({ address }) }), 'challenge'),
  /** @type {(nonce: string, signature: string, human: string | null | undefined) => Promise<SignIn>} */
  signInWithWallet: (nonce, signature, human) => checked(call('/account/wallet', { method: 'POST', body: JSON.stringify({ nonce, signature, human }) }), 'signIn'),
  // A name and a password, with no e-mail. Making the account, and setting a new password, answer with a recovery code.
  /** @type {(name: string, password: string, create: boolean, human: string | null | undefined) => Promise<SignIn & { recoveryCode?: string }>} */
  signInWithPassword: (name, password, create, human) => checked(call('/account/password', { method: 'POST', body: JSON.stringify({ name, password, create, human }) }), 'signIn'),
  /** @type {(name: string, recoveryCode: string, password: string, human: string | null | undefined) => Promise<SignIn & { recoveryCode?: string }>} */
  recoverPassword: (name, recoveryCode, password, human) => checked(call('/account/password/recover', { method: 'POST', body: JSON.stringify({ name, recoveryCode, password, human }) }), 'signIn'),
  // The Android app signs in through the phone's browser (server/app-link.js): the browser, signed in, asks for a code
  // that works once, for two minutes, and only with the app's verifier; the app trades the two for a session of its own.
  /** @type {(session: string, challenge: string) => Promise<AppCode>} */
  appHandoff: (session, challenge) => checked(call('/app/handoff', { method: 'POST', headers: bearer(session), body: JSON.stringify({ challenge }) }), 'appCode'),
  /** @type {(code: string, verifier: string) => Promise<SignIn>} */
  appRedeem: (code, verifier) => checked(call('/app/redeem', { method: 'POST', body: JSON.stringify({ code, verifier }) }), 'signIn'),
  /** @type {(session: string) => Promise<Account>} */
  account: (session) => call('/account', { headers: bearer(session) }),
  /** @type {(session: string, signal?: AbortSignal) => Promise<CollectionTotals>} */
  gamingProfile: (session, signal) => privateRead('/account/profile', 'gamingProfile', session, signal),
  /** @type {(session: string, signal?: AbortSignal) => Promise<{ summary: DeviceSummary | null }>} */
  deviceSummary: (session, signal) => privateRead('/account/device-summary', 'deviceSummary', session, signal),
  /** @type {(session: string, summary: DeviceSummary) => Promise<{ summary: DeviceSummary }>} */
  saveDeviceSummary: async (session, { games, wins, generations, badges }) => {
    const summary = { games, wins, generations, badges };
    if (!validDeviceSummary({ summary })) throw new Error('Invalid totals.');
    return checked(call('/account/device-summary', { ...membership, method: 'PUT', headers: bearer(session), body: JSON.stringify(summary) }), 'savedSummary');
  },
  /** @type {(session: string) => Promise<{ summary: null }>} */
  deleteDeviceSummary: session => checked(call('/account/device-summary', { ...membership, method: 'DELETE', headers: bearer(session) }), 'deletedSummary'),
  // The planets this player has named, on their game account. Only they can see them.
  /** @type {(session: string, signal?: AbortSignal) => Promise<{ planets: import('./saved-planets.js').SavedPlanet[] }>} */
  planets: (session, signal) => privateRead('/account/planets', 'planets', session, signal),
  /** @type {(session: string, planet: import('./saved-planets.js').SavedPlanet) => Promise<{ planets: import('./saved-planets.js').SavedPlanet[] }>} */
  savePlanet: (session, { seed, name }) => checked(call('/account/planets', { ...membership, method: 'PUT', headers: bearer(session), body: JSON.stringify({ seed, name }) }), 'planets'),
  /** @type {(session: string, seed: string) => Promise<{ planets: import('./saved-planets.js').SavedPlanet[] }>} */
  removePlanet: (session, seed) => checked(call('/account/planets?seed=' + encodeURIComponent(seed), { ...membership, method: 'DELETE', headers: bearer(session) }), 'planets'),
  // A finished lantern game, shared on purpose. The server plays it again and keeps only what comes of it.
  /** @type {(session: string, game: NonNullable<ReturnType<typeof import('./world-seed.js').gameAsText>>) => Promise<{ id: string }>} */
  shareLantern: (session, game) => checked(call('/community/worlds', { ...membership, method: 'POST', headers: bearer(session), body: JSON.stringify({ adult: true, ...game }) }), 'lantern'),
  /** @type {(session: string, signal?: AbortSignal) => Promise<{ worlds: NftWorld[] }>} */
  nftProfile: (session, signal) => privateRead('/account/nft-profile', 'nftProfile', session, signal, undefined, 60000),
  /** @type {(session: string) => Promise<{ changed: number }>} */
  removeGameDetails: session => checked(call('/account/game-details', {
    ...membership, method: 'DELETE', signal: AbortSignal.timeout(60000), headers: bearer(session),
  }), 'gameDetails'),
  /** @type {(session: string, signal?: AbortSignal, receipts?: boolean) => Promise<{ worlds: SharedWorld[] }>} */
  accountWorlds: (session, signal, receipts) => privateRead('/account/worlds' + (receipts ? '?receipts=1' : ''), 'accountWorlds', session, signal),
  // A copy of everything kept about the signed-in player, as one JSON file (GDPR Art. 15 and 20).
  /** @type {(session: string) => Promise<Record<string, unknown>>} */
  accountExport: (session) => call('/account/export', { headers: bearer(session) }),
  /** @type {(session: string) => Promise<Erased>} */
  deleteAccount: (session) => checked(call('/account', { method: 'DELETE', headers: bearer(session) }), 'erased'),
  /** @type {(session: string) => Promise<null>} */
  signOut: (session) => call('/session', { method: 'DELETE', keepalive: true, redirect: 'error', headers: bearer(session) }),
  // kinds: 'crypto' and/or 'public' to see only games from wallet players or public profiles.
  /** @type {(before?: string | null, kinds?: string[]) => Promise<MosaicPage>} */
  listMosaics: (before, kinds = []) => {
    const query = new URLSearchParams({ paging: '2', ...(before ? { before } : {}), ...(kinds.length ? { kinds: kinds.join(',') } : {}) }).toString();
    return checked(call('/mosaics?' + query), 'page');
  },
  /** @type {(id: string) => Promise<LedgerProof>} */
  ledgerProof: (id) => checked(call('/ledger/proof/' + encodeURIComponent(id)), 'ledgerProof'),
  // The DAO: ask for the words to sign, then send the wallet's signature to join (PUT) or leave (DELETE).
  /** @type {(address: string, action: 'join' | 'leave', name?: string, nameToken?: string, session?: string | null) => Promise<DaoChallenge>} */
  daoChallenge: (address, action, name = '', nameToken = '', session = '') => checked(call('/dao/challenge', {
    ...membership, method: 'POST', headers: bearer(session),
    body: JSON.stringify({ address, action, ...(action === 'join' && name ? { name, nameToken } : {}) }),
  }), 'daoChallenge'),
  /** @type {(address: string, signed: DaoSigned, session?: string | null) => Promise<DaoProfile>} */
  daoJoin: (address, signed, session) => checked(call('/dao/profiles/' + encodeURIComponent(address), { ...membership, method: 'PUT', headers: bearer(session), body: JSON.stringify(signed) }), 'profile'),
  /** @type {(address: string, signed: DaoSigned, session?: string | null) => Promise<null>} */
  daoLeave: (address, signed, session) => call('/dao/profiles/' + encodeURIComponent(address), { ...membership, method: 'DELETE', headers: bearer(session), body: JSON.stringify(signed) }),
  /** @type {(address: string) => Promise<DaoProfile>} */
  daoProfile: (address) => checked(call('/dao/profiles/' + encodeURIComponent(address), membership), 'profile'),
  /** @type {(session: string, address: string, signal?: AbortSignal) => Promise<DaoMembership>} */
  daoMembership: (session, address, signal) => privateRead('/dao/membership', 'daoMembership', session, signal,
    JSON.stringify({ adult: true, address })),
  /** @type {(session: string, address: string, signal?: AbortSignal) => Promise<import('./ballot.js').Status>} */
  ballotStatus: (session, address, signal) => privateRead('/dao/v1/ballot/status', 'ballotStatus', session, signal,
    JSON.stringify({ adult: true, address })),
  /** @type {(session: string, address: string, vote: import('./ballot.js').Vote, signal?: AbortSignal) => Promise<import('./ballot.js').Challenge>} */
  ballotChallenge: (session, address, { id, round, choice }, signal) => privateRead('/dao/v1/ballot/challenge', 'ballotChallenge', session, signal,
    JSON.stringify({ adult: true, address, id, round, choice, disclosed: true })),
  /** @type {(session: string, address: string, vote: import('./ballot.js').Vote, signed: DaoSigned, signal?: AbortSignal) => Promise<{receipt:string}>} */
  ballotCast: (session, address, { id, round, choice }, { nonce, publicKey, signature }, signal) => privateRead('/dao/v1/ballot/cast', 'ballotCast', session, signal,
    JSON.stringify({ adult: true, address, id, round, choice, disclosed: true, nonce, publicKey, signature })),
  /** @type {(session: string, address: string, signal?: AbortSignal) => Promise<import('./ballot.js').Proof>} */
  ballotProof: (session, address, signal) => privateRead('/dao/v1/ballot/proof', 'ballotProof', session, signal,
    JSON.stringify({ adult: true, address })),
  /** @type {() => Promise<import('./ballot.js').Results>} */
  ballotResults: () => checked(call('/dao/v1/ballot/results', membership), 'ballotResults'),
  /** @type {() => Promise<{ players: LeaderboardRow[] }>} */
  leaderboard: () => checked(call('/leaderboard'), 'leaderboard'),
  /** @type {() => Promise<{ id: string }>} */
  reservePlayerId: () => checked(call('/player-ids', { method: 'POST' }), 'playerId'), // a player number, 0_123456, before the player is made
  /** @type {(name: string) => Promise<NicknameCheck>} */
  checkNickname: (name) => checked(call('/nickname/check', { method: 'POST', body: JSON.stringify({ name }) }), 'nickname'),
  /** @type {() => Promise<ChainStatus>} */
  chainStatus: () => checked(call('/chain', membership), 'chain'),
  /** @type {() => Promise<World>} */
  world: () => checked(call('/world'), 'world'),
  /** @type {(id: string) => Promise<Mosaic>} */
  getMosaic: (id) => checked(call('/mosaics/' + encodeURIComponent(id)), 'mosaic'),
  // A registered player's shared games are erased with their session. The tag (in a header, so it stays out of address
  // logs) only counts on a server that still keeps games without an account.
  /** @type {(tag: string, session?: string | null) => Promise<Erased>} */
  erasePlayer: (tag, session) => checked(call('/players', { method: 'DELETE', headers: { 'x-player-tag': tag, ...bearer(session) } }), 'erased'),
  /** @type {(id: string, token: string) => Promise<null>} */
  deleteGame: (id, token) => call('/mosaics/' + encodeURIComponent(id), { method: 'DELETE', headers: { 'x-delete-token': token } }),
  // Reports (notice and action): send one, and ask later where it stands by its receipt number.
  /** @type {(notice: ReportNotice) => Promise<ReportReceipt>} */
  report: (notice) => checked(call('/reports', { method: 'POST', body: JSON.stringify(notice) }), 'report'),
  /** @type {(ref: string) => Promise<ReportReceipt>} */
  reportStatus: (ref) => checked(call('/reports/' + encodeURIComponent(ref)), 'report'),
};
