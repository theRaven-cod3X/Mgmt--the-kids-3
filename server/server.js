// One small server for the whole game: it serves the site in public/ and the API under /api.
// No dependencies. Needs Node 22.13 or newer (for the built-in SQLite).
// Storage is SQLite on this machine by default, or Firebase Firestore with STORAGE=firestore (see server/storage/).
// The link to a Cosmos chain (anchoring and DAO members) is off unless CHAIN_ENABLED=1 (see server/chain.js).
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRun, createWorld, mosaic, newGameId, place, placeContinued, sizes, MAX_LEVEL, TEAMS, colorOf, endState, fromDigits, shrinkLevels } from '../public/life.js';
import { worldFacts } from '../public/traits.js';
import { AGE_GROUPS, VALUES, LANGUAGES, MILESTONE } from '../public/config.js';
import { createPipWriter, createPipChat, CHAT_TURNS, CHAT_TEXT_MAX } from './pip.js';
import { rudeText, needsCare } from '../public/nickname.js';
import { handleFor, TAG } from '../public/handle.js';
import { addressBytes, withPrefix } from '../public/bech32.js';
import { createSqliteStore } from './storage/sqlite.js';
import { createNicknameAi, createNicknameGate } from './nickname.js';
import { createAccounts, createGoogleVerifier, createTurnstile, verdictSigner } from './auth.js';
import { daoMessage, dayLedger, gameProof, merklePath, verifyWalletSignature } from './dao.js';

/** @typedef {import('node:http').IncomingMessage} ServerRequest */
/** @typedef {import('node:http').ServerResponse} ServerReply */
/** @typedef {import('./types.js').Game} Game */
/** @typedef {import('./types.js').Store} Store */
/** @typedef {import('./types.js').LedgerEntry} LedgerEntry */
/** @typedef {import('./pip.js').ChatMessage} ChatMessage */
// A request body: a JSON object, nothing in it checked yet.
/** @typedef {Record<string, unknown>} Body */
// A DAO sign-in challenge, kept in memory until it is used or runs out.
/** @typedef {{ address: string, action: string, name: string | null, nonce: string, expires: number }} Challenge */
/** @typedef {{ day: string, games: number, root: string | null, closed: boolean, entries: LedgerEntry[] }} DayLedger */
// A world run to its end by finish(): by then it knows whether life goes on, and how it ended.
/** @typedef {import('../public/life.js').World & { alive: boolean, ending: 'empty' | 'still' | 'loop' | 'restless' }} FinishedWorld */
/**
 * @typedef {object} ServerOptions
 * @property {Store} [store]
 * @property {string} [dbPath]
 * @property {string} [adminToken]
 * @property {ReturnType<typeof createPipWriter>} [pipWriter]
 * @property {boolean} [trustProxy]
 * @property {number} [minGroup] an answer is shown only once this many players chose it
 * @property {number} [pipDailyCap]
 * @property {() => Date} [now]
 * @property {import('./nickname.js').NicknameGate} [nicknames]
 * @property {import('./chain.js').ChainWorker | null} [chain]
 * @property {ReturnType<typeof createTurnstile>} [turnstile]
 * @property {ReturnType<typeof createGoogleVerifier>} [google]
 * @property {string} [accountSecret]
 * @property {boolean} [requireAccount]
 * @property {ReturnType<typeof createPipChat>} [pipChat]
 * @property {number} [chatDailyCap]
 * @property {string[]} [prefixes] the wallet address prefixes accepted for the DAO
 * @property {number} [trackedAddresses] how many visitors' request counts are kept at once
 * @property {number} [gamesDailyCap] shared games one account may add in a UTC day
 * @property {number} [chatVisitorCap] chat messages one visitor may send to the AI in a UTC day
 */

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PUBLIC = path.join(ROOT, 'public');
/** @type {Record<string, string>} */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
// The Android app (Tauri) serves the game's files itself and calls this API from its own origin.
const APP_ORIGINS = new Set(['tauri://localhost', 'http://tauri.localhost', 'https://tauri.localhost']);
const NO_CACHE = new Set(['.html', '.webmanifest']);

/** @type {(length: number) => RegExp} */
const bits = (length) => new RegExp(`^[01]{${length}}$`);
/** @type {(text: string) => string} */
const sha = (text) => createHash('sha256').update(text).digest('hex');
/**
 * @template T
 * @param {readonly T[]} list
 * @param {unknown} value
 * @returns {T | null}
 */
const oneOf = (list, value) => (list.includes(/** @type {T} */ (value)) ? /** @type {T} */ (value) : null);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const USER_ID = /^\d{1,6}_\d{6}$/; // a player number: series, underscore, six digits
const GAME_ID = /^L-[A-Z2-9]{6}$/; // a game's ID as newGameId() makes it. Anything else never reaches the storage.
const MIN_CELLS = 3; // a shared game needs this many living squares: an empty board "dies" every time, which is no prophecy

// Sent with every response. The game loads only its own files: scripts and stylesheets from this server,
// style attributes set by its own code, and data: addresses for the icon. Nothing may frame it.
const SECURITY_HEADERS = {
  // Two outside services, loaded only on the screens that need them: Cloudflare Turnstile (the bot check) and Google sign-in.
  'content-security-policy': "default-src 'self'; script-src 'self' https://challenges.cloudflare.com https://accounts.google.com/gsi/client; style-src 'self' https://accounts.google.com/gsi/style; style-src-attr 'unsafe-inline'; img-src 'self' data:; media-src 'self' data: blob:; connect-src 'self' https://accounts.google.com/gsi/; frame-src https://challenges.cloudflare.com https://accounts.google.com/gsi/; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY',
  'cross-origin-opener-policy': 'same-origin-allow-popups', // Google sign-in opens a popup that must be able to answer
  'cross-origin-resource-policy': 'same-origin',
  'permissions-policy': 'accelerometer=(), camera=(), display-capture=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), midi=(), payment=(), usb=()',
};
const MAX_BODY = 64_000; // bytes; a classic game is under 1,000, the biggest continued world about 22,000
const STATIC_MAX_AGE = 300; // seconds a browser may reuse a static file before asking again
const CHALLENGE_MS = 5 * 60_000; // how long a wallet has to sign a DAO message
const WRITES_PER_MINUTE = 30; // per address: games, player numbers, nickname checks, DAO and erasing
const READS_PER_MINUTE = 300; // per address: every API call, reads included
const HEAVY_PER_MINUTE = 240; // for the whole server: units of work for continued worlds (a 64 x 64 world costs 4, 128 x 128 costs 16)
const TRACKED_ADDRESSES = 50_000; // request counts kept at once, so memory stays bounded
const OVERFLOW = '*'; // when the table is full, newcomers share this one count instead of being shut out
const OVERFLOW_SHARE = 1000; // ...which allows as much as a thousand visitors would get

// The same visitor, for request limits: an IPv4 address, or an IPv6 address's /64 network (one home or phone usually has a whole /64).
/** @type {(address: unknown) => string} */
export const visitorKey = (address) => {
  const a = String(address || '').replace(/^::ffff:(?=\d+\.)/, '');
  if (!a.includes(':')) return a;
  const [head, tail = ''] = a.split('::');
  const left = head ? head.split(':') : [], right = tail ? tail.split(':') : [];
  const groups = a.includes('::') ? [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right] : left;
  return groups.slice(0, 4).map((g) => g.toLowerCase().replace(/^0+(?=.)/, '')).join(':') + '::/64';
};
/** @type {(given: unknown, expected: unknown) => boolean} */
const sameSecret = (given, expected) => {
  const a = createHash('sha256').update(String(given)).digest(), b = createHash('sha256').update(String(expected)).digest();
  return timingSafeEqual(a, b);
};

/** @type {(text: string | undefined) => number} */
const capFrom = (text) => { const n = Number(text); return text !== undefined && text !== '' && Number.isInteger(n) && n >= 0 ? n : 500; };

// The board a game ended on: stored for every game since worlds could grow; worked out again for older ones.
/** @type {(g: Game) => string | null} */
export const endOf = (g) => g.end || (g.level ? null : endState(createRun(fromDigits(g.small), fromDigits(g.big), colorOf(g.team)).finish()));

/** @param {ServerOptions} [options] */
export function createServer({ store, dbPath = path.join(ROOT, 'data', 'life.db'), adminToken = process.env.ADMIN_TOKEN || '', pipWriter = createPipWriter(),
  trustProxy = process.env.TRUST_PROXY === '1', minGroup = 5, pipDailyCap = capFrom(process.env.PIP_DAILY_CAP), now = () => new Date(),
  nicknames = createNicknameGate({ ai: createNicknameAi() }), chain = null,
  turnstile = createTurnstile(), google = createGoogleVerifier(), accountSecret = process.env.ACCOUNT_SECRET || randomBytes(32).toString('hex'), requireAccount = false, pipChat = createPipChat(), chatDailyCap = capFrom(process.env.PIP_CHAT_DAILY_CAP ?? '1000'),
  prefixes = (process.env.DAO_PREFIXES || 'cosmos').split(',').map((p) => p.trim()).filter(Boolean),
  trackedAddresses = TRACKED_ADDRESSES, gamesDailyCap = capFrom(process.env.GAMES_DAILY_CAP ?? '200'), chatVisitorCap = capFrom(process.env.PIP_CHAT_VISITOR_CAP ?? '100') } = {}) {
  store = store || createSqliteStore({ dbPath });
  // A wallet address from any accepted chain is kept in its cosmos1… form: the same account everywhere.
  const accepted = new Set([...prefixes, ...(chain ? [chain.status().prefix] : [])]);
  /** @type {(text: unknown) => string | null} */
  const account = (text) => { const a = addressBytes(text); return a && accepted.has(a.prefix) ? withPrefix(text, 'cosmos') : null; };

  // Registered players: a signed bot-check verdict, Google sign-in, sessions. With requireAccount (production), only their games are kept.
  const verdicts = verdictSigner(accountSecret);
  const accounts = createAccounts({ store, secret: accountSecret, now });
  // Request limiting keeps addresses in memory for a minute. They are never written to storage or a log.
  /** @type {(req: ServerRequest) => string} */
  const visitor = (req) => {
    // Behind nginx or Caddy every request comes from 127.0.0.1, so with TRUST_PROXY=1 the forwarded address is used instead.
    // The proxy appends the address it saw, so the last entry is the trustworthy one; earlier ones are whatever the client claimed.
    const forwarded = trustProxy && /** @type {string} */ (String(req.headers['x-forwarded-for'] || '').split(',').pop()).trim(); // split always gives at least one part
    return visitorKey(forwarded || req.socket.remoteAddress);
  };
  /** @param {number} limit */
  const limiter = (limit) => {
    /** @type {Map<string, { count: number, reset: number }>} */
    const counts = new Map();
    let swept = 0;
    return {
      counts,
      /** @param {ServerRequest} req @param {number} [units] */
      over(req, units = 1) {
        let who = visitor(req);
        const at = Date.now();
        // A full table (someone sending from very many addresses) must not shut real newcomers out. First make room
        // from visitors whose minute is over, at most once a second; if it is still full, newcomers share one count.
        if (!counts.has(who) && counts.size >= trackedAddresses) {
          if (at - swept >= 1000) { swept = at; for (const [k, v] of counts) if (v.reset < at) counts.delete(k); }
          if (counts.size >= trackedAddresses) who = OVERFLOW;
        }
        const cap = who === OVERFLOW ? limit * OVERFLOW_SHARE : limit;
        const entry = counts.get(who);
        if (!entry || entry.reset < at) {
          counts.set(who, { count: units, reset: at + 60_000 });
          return units > cap;
        }
        entry.count += units;
        return entry.count > cap;
      },
    };
  };
  const writes = limiter(WRITES_PER_MINUTE), reads = limiter(READS_PER_MINUTE);
  /** @type {(req: ServerRequest, units?: number) => boolean} */
  const tooMany = (req, units = 1) => writes.over(req, units);
  // Continued worlds take real work to decide (a 128 x 128 world about half a second), so the whole server takes only so many a minute.
  const heavy = { reset: 0, used: 0 };
  /** @type {(units: number) => boolean} */
  const heavyAllowed = (units) => {
    const at = Date.now();
    if (heavy.reset < at) { heavy.reset = at + 60_000; heavy.used = 0; }
    if (heavy.used + units > HEAVY_PER_MINUTE) return false;
    heavy.used += units;
    return true;
  };
  // DAO sign-in challenges: one random nonce per request, usable once, for five minutes. Memory only.
  /** @type {Map<string, Challenge>} */
  const challenges = new Map();
  const sweep = setInterval(() => {
    const at = Date.now();
    for (const map of [writes.counts, reads.counts]) for (const [k, v] of map) if (v.reset < at) map.delete(k);
    for (const [k, v] of challenges) if (v.expires < now().getTime()) challenges.delete(k);
    for (const [k, until] of usedVerdicts) if (until < now().getTime()) usedVerdicts.delete(k);
  }, 60_000);
  sweep.unref();

  /** @type {(res: ServerReply, status: number, body?: unknown) => void} */
  const send = (res, status, body) => {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(body === undefined ? '' : JSON.stringify(body));
  };
  // A body over the limit is refused with 413. What was sent is read and thrown away, up to a point, so the refusal
  // reaches the sender; a body that keeps coming is cut off.
  const tooLarge = () => Object.assign(new Error('too large'), { status: 413 });
  /** @type {(req: ServerRequest) => Promise<unknown>} */
  const readBody = (req) => new Promise((resolve, reject) => {
    /** @type {Buffer[]} */
    const chunks = [];
    let size = 0;
    req.on('data', (/** @type {Buffer} */ chunk) => {
      size += chunk.length;
      if (size <= MAX_BODY) chunks.push(chunk);
      else if (size > 20 * MAX_BODY) { reject(tooLarge()); req.destroy(); }
    });
    req.on('end', () => {
      if (size > MAX_BODY) return reject(tooLarge());
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch { reject(new Error('bad json')); }
    });
    req.on('error', reject);
  });
  /** @type {(req: ServerRequest, res: ServerReply) => Promise<Body | null>} */
  const bodyOf = async (req, res) => {
    try { const body = await readBody(req); if (body && typeof body === 'object' && !Array.isArray(body)) return /** @type {Body} */ (body); } catch (error) {
      if (/** @type {{ status?: number }} */ (error).status === 413) { send(res, 413, { error: 'That is too much for one request.' }); return null; }
    }
    send(res, 400, { error: 'Could not read the request.' });
    return null;
  };
  // One count per key for the current UTC day, forgotten at midnight. Memory only.
  /** @param {number} cap @param {number} most how many keys are kept: past that, new keys are refused until midnight */
  const daily = (cap, most = 200_000) => {
    /** @type {Map<string, number>} */
    const used = new Map();
    let day = '';
    /** @param {string} key */
    return (key) => {
      const today = now().toISOString().slice(0, 10);
      if (day !== today) { day = today; used.clear(); }
      const n = used.get(key) || 0;
      if (n >= cap || (!used.has(key) && used.size >= most)) return false;
      used.set(key, n + 1);
      return true;
    };
  };
  // A registered player may share only so many games a day, so one account cannot flood the gallery or the leaderboard.
  const gamesAllowed = daily(gamesDailyCap);
  // One visitor may ask the chat AI only so often a day, so one visitor cannot use up everybody's allowance.
  const chatVisitorAllowed = daily(chatVisitorCap);
  // A bot-check verdict is used for one registration only. Remembered (as a hash) until it would have run out anyway.
  /** @type {Map<string, number>} */
  const usedVerdicts = new Map();
  // Pip's chat costs money too, with its own daily allowance (PIP_CHAT_DAILY_CAP).
  const chatCalls = { day: '', count: 0 };
  const chatAllowed = () => {
    const day = now().toISOString().slice(0, 10);
    if (chatCalls.day !== day) { chatCalls.day = day; chatCalls.count = 0; }
    if (chatCalls.count >= chatDailyCap) return false;
    chatCalls.count++;
    return true;
  };
  // Pip's AI replies cost money, so only so many are asked for in one UTC day. The count is kept in memory:
  // it starts again at midnight UTC and when the server restarts. Past the cap the browser uses Pip's built-in lines.
  const pipCalls = { day: '', count: 0 };
  const pipAllowed = () => {
    const day = now().toISOString().slice(0, 10);
    if (pipCalls.day !== day) { pipCalls.day = day; pipCalls.count = 0; }
    if (pipCalls.count >= pipDailyCap) return false;
    pipCalls.count++;
    return true;
  };
  // What anyone may see about a game. The wallet, the age group, the answer and the player tag never leave the server;
  // the player number only for a public profile.
  /** @param {Game} g */
  const publicRow = (g) => ({ id: g.id, guess: g.guess, alive: g.alive, right: g.right, generations: g.generations, levels: g.levels, createdAt: g.createdAt,
    proof: g.proof, crypto: g.crypto, name: g.isPublic ? g.publicName : null, userId: g.isPublic ? g.userId : null,
    level: g.level, size: g.size, parent: g.parentId, team: g.team });
  // The gallery: big worlds come shrunk to 32 x 32 and without their drawings; one game in full comes with both, and how it ended.
  /** @param {Game} g */
  const listed = (g) => (g.size > 32 ? { ...publicRow(g), levels: shrinkLevels(g.levels, g.size), preview: true } : { ...publicRow(g), small: g.small, big: g.big });
  /** @param {Game} g */
  const full = (g) => ({ ...publicRow(g), small: g.small, big: g.big, end: endOf(g) });
  /** @type {<K extends string>(key: K) => (a: Record<K, number> & { value?: unknown }, b: Record<K, number> & { value?: unknown }) => number} */
  const byCount = (key) => (a, b) => b[key] - a[key] || String(a.value ?? '').localeCompare(String(b.value ?? ''));

  // A day's ledger: the Merkle root over that day's game fingerprints. A day is closed once it is over in UTC;
  // closed days never change, so they are kept in memory after the first ask.
  /** @type {Map<string, DayLedger>} */
  const closedDays = new Map();
  /** @type {(day: string) => Promise<DayLedger>} */
  const ledgerFor = async (day) => {
    if (closedDays.has(day)) return /** @type {DayLedger} */ (closedDays.get(day));
    const { entries, root } = dayLedger(await store.ledgerDay(day));
    const result = { day, games: entries.length, root, closed: day < now().toISOString().slice(0, 10), entries };
    if (result.closed) { closedDays.set(day, result); if (closedDays.size > 400) closedDays.delete(/** @type {string} */ (closedDays.keys().next().value)); }
    return result;
  };
  /** @param {string} day */
  const anchorOf = async (day) => {
    const a = await store.getAnchor(day);
    return a && { chainId: a.chainId, txHash: a.txHash, height: a.height, url: chain ? chain.explorer(a.txHash) : null };
  };

  // A function expression, not a declaration, so the store chosen above is known to be set inside it.
  /** @param {ServerRequest} req @param {ServerReply} res @param {URL} url */
  const api = async function api(req, res, url) {
    const parts = url.pathname.split('/').filter(Boolean); // ['api', 'mosaics', id?]
    // Only the app's own origins may call the API from elsewhere. No cookies are used, so none are allowed.
    const origin = String(req.headers.origin || '');
    if (APP_ORIGINS.has(origin)) {
      res.setHeader('access-control-allow-origin', origin);
      res.setHeader('vary', 'Origin');
      if (req.method === 'OPTIONS') {
        res.writeHead(204, { 'access-control-allow-methods': 'GET, POST, PUT, DELETE', 'access-control-allow-headers': 'content-type, authorization, x-player-tag, x-delete-token', 'access-control-max-age': '600' });
        return res.end();
      }
    }
    if (reads.over(req)) return send(res, 429, { error: 'Too many requests. Try again in a minute.' });

    if (parts[1] === 'mosaics' && parts.length === 2 && req.method === 'POST') {
      if (tooMany(req)) return send(res, 429, { error: 'Too many games at once. Try again in a minute.' });
      const body = await bodyOf(req, res);
      if (!body) return;
      // Who is asking comes first, and what they sent second. Only then is any work done.
      // Only registered players' games are kept (requireAccount). Their tag, number and team come from the account, not the browser.
      const signedIn = await accounts.fromRequest(req);
      if (requireAccount && !signedIn) return send(res, 401, { error: 'Sign in to share your games. Without an account they stay on your device.' });
      if (!['lives', 'dies'].includes(/** @type {string} */ (body.guess))) return send(res, 400, { error: 'A game needs two drawings and a prophecy.' });
      // A continued world grows from a shared game: twice as wide, with drawings twice as big and twice the generations.
      /** @type {Game | null} */
      let parent = null;
      if (body.parent !== undefined) {
        parent = typeof body.parent === 'string' && GAME_ID.test(body.parent) ? await store.getGame(body.parent) : null;
        if (!parent) return send(res, 404, { error: 'The world to continue was not found.' });
        if (parent.level + 1 > MAX_LEVEL) return send(res, 400, { error: 'This world cannot grow any bigger yet.' });
      }
      const level = parent ? parent.level + 1 : 0, { small: s, big: b, board: size, cap } = sizes(level);
      if (typeof body.small !== 'string' || typeof body.big !== 'string' || !bits(s * s).test(body.small) || !bits(b * b).test(body.big)) {
        return send(res, 400, { error: 'A game needs two drawings and a prophecy.' });
      }
      if ((body.small + body.big).split('1').length - 1 < MIN_CELLS) return send(res, 400, { error: `A shared game needs at least ${MIN_CELLS} living squares. This one stays on your device.` });
      if (signedIn && !gamesAllowed(signedIn.account.id)) return send(res, 429, { error: 'You have shared a great many games today. New ones stay on your device until tomorrow.' });
      if (parent) { // big worlds take real work: counted only now that the request is known to be a proper one
        const units = 4 ** (parent.level + 1);
        if (tooMany(req, units - 1)) return send(res, 429, { error: 'Too many games at once. Try again in a minute.' });
        if (!heavyAllowed(units)) return send(res, 503, { error: 'Many big worlds are growing right now. Try again in a minute.' });
      }
      // A registered player has one team: the one of their first shared game. Nobody can add wins to every team.
      let team = oneOf(TEAMS, body.team);
      if (signedIn) {
        if (signedIn.account.team) team = oneOf(TEAMS, signedIn.account.team);
        else if (team) { signedIn.account.team = team; await store.saveAccount(signedIn.account); }
      }
      // The outcome is decided here, on the server, from the drawings alone (and, for a continued world, how the earlier one ended).
      const color = colorOf(team);
      // A continued world (level 1 and up) always has its end stored, so endOf gives a board here.
      const start = parent ? placeContinued(fromDigits(/** @type {string} */ (endOf(parent))), fromDigits(body.small), fromDigits(body.big), level, color)
        : place(fromDigits(body.small), fromDigits(body.big), color);
      const run = /** @type {FinishedWorld} */ (createWorld(start, size, cap).finish());
      const answers = /** @type {Body} */ (body.answers && typeof body.answers === 'object' ? body.answers : {});
      // A wallet is kept with a registered player's game only when the account proved it with a signature (by joining
      // the DAO). Typing someone else's address proves nothing.
      const claimed = account(body.wallet);
      const wallet = requireAccount ? (signedIn && signedIn.account.wallet && signedIn.account.wallet === claimed ? claimed : null) : claimed;
      const tag = signedIn ? signedIn.account.tag : typeof body.tag === 'string' && TAG.test(body.tag) ? body.tag : null;
      // A nickname is kept only for a public profile, and only with the approval the nickname check gave it.
      const publicName = body.public === true ? nicknames.approved(body.name, body.nameToken) : null;
      const userId = signedIn ? signedIn.account.userId : tag && typeof body.userId === 'string' && USER_ID.test(body.userId) && await store.bindUserId(body.userId, tag) ? body.userId : null;
      const token = randomBytes(16).toString('hex');
      /** @type {Omit<Game, 'proof'> & { proof?: string }} */
      const game = {
        id: newGameId(), small: body.small, big: body.big, guess: /** @type {string} */ (body.guess), alive: run.alive, right: (body.guess === 'lives') === run.alive,
        generations: run.gen, levels: mosaic(run), ageGroup: oneOf(AGE_GROUPS, answers.ageGroup), wallet, deleteHash: sha(token), createdAt: now().toISOString(),
        tag, value: oneOf(VALUES, answers.value), crypto: !!wallet, isPublic: !!publicName, publicName,
        parentId: parent ? parent.id : null, level, size, team, userId, end: endState(run),
      };
      game.proof = gameProof(game);
      try { await store.saveGame(/** @type {Game} */ (game)); } catch { return send(res, 503, { error: 'The game could not be saved right now. It is kept on your device.' }); }
      // Pip's words are optional: if the AI service is off, slow or failing, the browser uses Pip's built-in lines.
      let pip = null;
      if (pipWriter && pipAllowed()) {
        try {
          pip = await pipWriter({
            guess: game.guess, right: game.right, generations: run.gen, ending: run.ending,
            startPopulation: run.startPopulation, population: run.population,
            ageGroup: game.ageGroup, language: typeof body.language === 'string' && Object.hasOwn(LANGUAGES, body.language) ? body.language : 'en',
          });
        } catch { pip = null; }
      }
      // The world's own facts (how long, how crowded, what was left): measured from the run, never about the player.
      return send(res, 201, { ...publicRow(/** @type {Game} */ (game)), deleteToken: token, pip, facts: worldFacts(run, start) });
    }

    // The gallery, newest first. ?kinds=crypto,public shows only games from wallet players, public profiles, or either.
    if (parts[1] === 'mosaics' && parts.length === 2 && req.method === 'GET') {
      const before = url.searchParams.get('before') || '9999';
      const kinds = String(url.searchParams.get('kinds') || '').split(',').filter((k) => k === 'crypto' || k === 'public');
      const games = await store.listGames({ before, limit: 24, kinds });
      return send(res, 200, { mosaics: games.map(listed), next: games.length === 24 ? games[23].createdAt : null });
    }

    if (parts[1] === 'mosaics' && parts.length === 3) {
      const game = GAME_ID.test(parts[2]) ? await store.getGame(parts[2]) : null;
      if (!game) return send(res, 404, { error: 'No such game.' });
      if (req.method === 'GET') return send(res, 200, full(game));
      if (req.method === 'DELETE') {
        if (sha(String(req.headers['x-delete-token'] || '')) !== game.deleteHash) return send(res, 403, { error: 'Only the player who made this game can erase it.' });
        await store.deleteGame(game.id);
        return send(res, 204);
      }
    }

    // Erase everything one player ever sent. The player's random tag is known only to their device, so it is the key.
    // The tag comes in a header, so it does not end up in address logs.
    if (parts[1] === 'players' && parts.length === 2 && req.method === 'DELETE') {
      if (tooMany(req)) return send(res, 429, { error: 'Too many requests. Try again in a minute.' });
      // Where only registered players' games are kept, only the signed-in player erases them: a tag alone opens nothing.
      if (requireAccount) {
        const signedIn = await accounts.fromRequest(req);
        if (!signedIn) return send(res, 401, { error: 'Sign in to erase the games you shared.' });
        return send(res, 200, { erased: await store.erasePlayer(signedIn.account.tag) });
      }
      const tag = String(req.headers['x-player-tag'] || '');
      if (!TAG.test(tag)) return send(res, 400, { error: 'Not a player tag.' });
      return send(res, 200, { erased: await store.erasePlayer(tag) });
    }

    // A player number, handed out before the player is made: 0_123456. Never the same twice.
    if (parts[1] === 'player-ids' && parts.length === 2 && req.method === 'POST') {
      if (tooMany(req)) return send(res, 429, { error: 'Too many requests. Try again in a minute.' });
      if (requireAccount) return send(res, 410, { error: 'Player numbers now come with an account.' });
      return send(res, 201, { id: await store.reserveUserId(now().toISOString()) });
    }

    // Pip the Bot's chat. The conversation lives on the player's device; it passes through here to ChatGPT and is not kept.
    // Answers: { reply } from ChatGPT, { moderated: 'unkind' | 'care' } when the message is stopped, or { reply: null } when
    // the chat AI is off, busy or out of its daily allowance: then the browser answers with Pip's built-in words.
    if (parts[1] === 'pip' && parts[2] === 'chat' && parts.length === 3 && req.method === 'POST') {
      if (tooMany(req)) return send(res, 429, { error: 'Too many messages at once. Try again in a minute.' });
      const body = await bodyOf(req, res);
      if (!body) return;
      /** @type {({ from?: unknown, text?: unknown } | null)[]} */
      const raw = Array.isArray(body.messages) ? body.messages.slice(-CHAT_TURNS) : [];
      // Only messages from Pip or the player, with some text, are kept.
      const messages = /** @type {ChatMessage[]} */ (raw.filter((m) => m && (m.from === 'pip' || m.from === 'you') && typeof m.text === 'string' && m.text.trim()))
        .map((m) => ({ from: m.from, text: m.text.replace(/\p{C}/gu, ' ').trim().slice(0, CHAT_TEXT_MAX) }));
      const last = messages.at(-1);
      if (!last || last.from !== 'you') return send(res, 400, { error: 'A chat needs a message from you.' });
      if (needsCare(last.text)) return send(res, 200, { moderated: 'care' });
      if (rudeText(last.text)) return send(res, 200, { moderated: 'unkind' });
      if (!pipChat || !chatVisitorAllowed(visitor(req)) || !chatAllowed()) return send(res, 200, { reply: null });
      const language = typeof body.language === 'string' && Object.hasOwn(LANGUAGES, body.language) ? body.language : 'en';
      const pipName = typeof body.pipName === 'string' && /^Pip #[0-9A-Z]{4}$/.test(body.pipName) ? body.pipName : 'Pip';
      try { return send(res, 200, await pipChat({ messages, language, pipName })); } catch { return send(res, 200, { reply: null }); }
    }

    // ---------- registration: the bot check, Google sign-in, sessions ----------
    // What the browser needs to show the bot check and the sign-in button. Public values only.
    if (parts[1] === 'config' && parts.length === 2 && req.method === 'GET') {
      return send(res, 200, { turnstileSiteKey: turnstile ? turnstile.siteKey : null, googleClientId: google ? google.clientId : null, accountsRequired: requireAccount });
    }
    // The bot check: { token } from Turnstile, or { ai: true } from "See me as an AI instead". Nothing is stored:
    // the verdict comes back signed, and the browser hands it in at registration.
    if (parts[1] === 'human' && parts[2] === 'check' && parts.length === 3 && req.method === 'POST') {
      if (tooMany(req)) return send(res, 429, { error: 'Too many requests. Try again in a minute.' });
      const body = await bodyOf(req, res);
      if (!body) return;
      const verdict = body.ai === true ? 'ai' : !turnstile ? 'unchecked' : (await turnstile.passes(body.token)) ? 'possibly-human' : 'unverified';
      return send(res, 200, { verdict, proof: verdicts.seal(verdict, now().getTime()) });
    }
    // Registration and sign-in with Google. The first time, the account is made: a keyed hash of Google's account number,
    // the player's random tag, a new player number, and the bot-check verdict with its time. Then a 30-day session.
    if (parts[1] === 'account' && parts[2] === 'google' && parts.length === 3 && req.method === 'POST') {
      if (tooMany(req)) return send(res, 429, { error: 'Too many requests. Try again in a minute.' });
      if (!google) return send(res, 503, { error: 'Sign-in is not switched on yet.' });
      const body = await bodyOf(req, res);
      if (!body) return;
      const claims = await google.verify(body.credential);
      if (!claims) return send(res, 401, { error: 'Google could not confirm this sign-in. Try again.' });
      // A bot-check verdict counts for one registration: handed in again, it counts for nothing.
      let human = verdicts.open(body.human, now().getTime());
      if (human) {
        const key = sha(String(body.human));
        if (usedVerdicts.has(key) || usedVerdicts.size >= 500_000) human = null;
        else usedVerdicts.set(key, now().getTime() + 25 * 60 * 60_000);
      }
      const at = now().toISOString(), subHash = accounts.subHash(claims.sub);
      let account = await store.accountBySub(subHash), created = false;
      if (account) {
        account = { ...account, lastAt: at, ...(human ? { human: human.verdict, humanAt: human.at } : {}) };
      } else {
        // The tag is made here, never taken from the browser: nobody can register with a tag that belongs to someone else.
        const tag = randomBytes(8).toString('hex');
        const userId = await store.reserveUserId(at);
        await store.bindUserId(userId, tag);
        account = { id: randomBytes(12).toString('hex'), subHash, tag, userId, human: human ? human.verdict : 'unverified', humanAt: human ? human.at : null, mfa: 'google', createdAt: at, lastAt: at };
        created = true;
      }
      try { await store.saveAccount(account); } catch { return send(res, 409, { error: 'This player is already linked to another account. Make a new player for it.' }); }
      const session = await accounts.startSession(account.id);
      return send(res, created ? 201 : 200, { session: session.token, expiresAt: session.expiresAt, tag: account.tag, userId: account.userId, human: account.human, created });
    }
    // The signed-in account's own record: what is kept about it, nothing more.
    if (parts[1] === 'account' && parts.length === 2) {
      const signedIn = await accounts.fromRequest(req);
      if (!signedIn) return send(res, 401, { error: 'Not signed in.' });
      const a = signedIn.account;
      if (req.method === 'GET') return send(res, 200, { userId: a.userId, human: a.human, humanAt: a.humanAt, mfa: a.mfa, createdAt: a.createdAt, lastAt: a.lastAt });
      // Erasing the account: every game it shared, its player number, its sessions and the account itself.
      if (req.method === 'DELETE') { const erased = await store.erasePlayer(a.tag); await store.deleteAccount(a.id); return send(res, 200, { erased }); }
    }
    if (parts[1] === 'session' && parts.length === 2 && req.method === 'DELETE') {
      const signedIn = await accounts.fromRequest(req);
      if (signedIn) await store.deleteSession(signedIn.sessionHash);
      return send(res, 204);
    }

    // Is this nickname friendly? The rules first, then ChatGPT when it is switched on. Nothing is stored.
    if (parts[1] === 'nickname' && parts[2] === 'check' && parts.length === 3 && req.method === 'POST') {
      if (tooMany(req)) return send(res, 429, { error: 'Too many requests. Try again in a minute.' });
      const body = await bodyOf(req, res);
      if (!body) return;
      return send(res, 200, await nicknames.check(body.name));
    }

    // The world's best guessers: most wins first, then fewest games. Players appear as name_number: their nickname if their
    // latest game came from a public profile, otherwise a made-up name, and their player number.
    if (parts[1] === 'leaderboard' && req.method === 'GET') {
      const rows = await store.leaderboard(20);
      return send(res, 200, { players: rows.map((r) => {
        const name = r.publicName || handleFor(r.tag);
        return { handle: r.userId ? `${name.replace(/\s+\d+$/, '').replace(/\s+/g, '')}_${r.userId}` : name, named: !!r.publicName, wins: r.wins, games: r.games };
      }) });
    }

    // The game's own scoreboard: every game, the world on one side and Pip on the other, the red, green and blue teams,
    // and what players said matters most (one answer per player, their latest). An answer is shown only once enough
    // players chose it, so nobody can be picked out.
    if (parts[1] === 'world' && req.method === 'GET') {
      const w = await store.world();
      /** @param {string} playerGuess */
      const side = (playerGuess) => ({ games: w.sides[playerGuess].games, wins: w.sides[playerGuess].games - w.sides[playerGuess].lost });
      const values = w.values.filter((v) => v.players >= minGroup).sort(byCount('players'));
      return send(res, 200, { games: w.games, worldWins: w.wins, pipWins: w.games - w.wins, pip: { betContinues: side('dies'), betDiesOut: side('lives') }, values, teams: w.teams });
    }

    // Totals for the site owner: who plays, in groups, never per person.
    if (parts[1] === 'stats' && req.method === 'GET') {
      if (!adminToken || !sameSecret(req.headers['x-admin-token'] || '', adminToken)) return send(res, 403, { error: 'Not allowed.' });
      const s = await store.stats();
      return send(res, 200, { games: s.games, ageGroup: s.ageGroup.filter((g) => g.games > 0).sort(byCount('games')), value: s.value.filter((g) => g.games > 0).sort(byCount('games')) });
    }

    // ---------- the ledger: proof that every game was played fairly ----------
    // GET /api/ledger/2026-12-13 → the day's Merkle root (and where it was written on a chain, once it was).
    // GET /api/ledger/proof/L-ABC234 → the path from one game to its day's root.
    if (parts[1] === 'ledger' && req.method === 'GET') {
      if (parts.length === 3 && DAY.test(parts[2]) && !Number.isNaN(Date.parse(parts[2]))) {
        const { entries, ...day } = await ledgerFor(parts[2]);
        return send(res, 200, { ...day, algorithm: 'violent-night/merkle/v1', anchor: await anchorOf(parts[2]) });
      }
      if (parts.length === 4 && parts[2] === 'proof') {
        const entry = GAME_ID.test(parts[3]) ? await store.ledgerEntry(parts[3]) : null;
        if (!entry) return send(res, 404, { error: 'No such game in the ledger.' });
        const day = await ledgerFor(entry.day);
        const index = day.entries.findIndex((e) => e.id === entry.id);
        return send(res, 200, { id: entry.id, day: entry.day, proof: entry.proof, root: day.root, closed: day.closed,
          path: merklePath(day.entries.map((e) => e.proof), index), anchor: await anchorOf(entry.day) });
      }
      return send(res, 404, { error: 'Not found.' });
    }

    // Where the game stands with the chain: the milestone, and, when connected, the network, operator and last anchor.
    if (parts[1] === 'chain' && parts.length === 2 && req.method === 'GET') {
      return send(res, 200, { milestone: MILESTONE, ...(chain ? chain.status() : { enabled: false }) });
    }

    // ---------- the DAO: opt-in public profiles for wallet players ----------
    if (parts[1] === 'dao') {
      if (tooMany(req)) return send(res, 429, { error: 'Too many requests. Try again in a minute.' });
      // 1. The browser asks for the exact words its wallet will sign. A name is included only with its nickname approval.
      if (parts[2] === 'challenge' && parts.length === 3 && req.method === 'GET') {
        const address = url.searchParams.get('address'), action = url.searchParams.get('action');
        if (!account(address) || !['join', 'leave'].includes(/** @type {string} */ (action))) return send(res, 400, { error: 'A challenge needs a wallet address and join or leave.' });
        if (challenges.size >= 5000) challenges.delete(/** @type {string} */ (challenges.keys().next().value));
        const nonce = randomBytes(16).toString('hex');
        const name = action === 'join' ? nicknames.approved(url.searchParams.get('name') || '', url.searchParams.get('nameToken') || '') : null;
        // The address and the action were both checked just above.
        const challenge = /** @type {Challenge} */ ({ address, action, name, nonce, expires: now().getTime() + CHALLENGE_MS });
        challenges.set(nonce, challenge);
        return send(res, 200, { nonce, message: daoMessage(challenge), expiresAt: new Date(challenge.expires).toISOString() });
      }
      // 2. The browser sends back the wallet's signature. The challenge is used up either way.
      /** @type {(address: string, action: string) => Promise<{ challenge: Challenge, publicKey: string } | null>} */
      const signed = async (address, action) => {
        const body = await bodyOf(req, res);
        if (!body) return null;
        const challenge = challenges.get(String(body.nonce || ''));
        challenges.delete(String(body.nonce || ''));
        if (!challenge || challenge.expires < now().getTime() || challenge.address !== address || challenge.action !== action
          || typeof body.publicKey !== 'string' || typeof body.signature !== 'string' || body.publicKey.length > 200 || body.signature.length > 200
          || !verifyWalletSignature({ address, message: daoMessage(challenge), publicKey: body.publicKey, signature: body.signature })) {
          send(res, 403, { error: 'The wallet signature did not match. Ask for a new challenge and sign again.' });
          return null;
        }
        return { challenge, publicKey: /** @type {string} */ (body.publicKey) };
      };
      /** @param {import('./types.js').Profile} p */
      const shown = (p) => ({ address: p.address, handle: p.handle, name: p.name, joinedAt: p.joinedAt });
      // Join (PUT) or leave (DELETE). The address in the path must be the one the signed challenge was made for.
      if (parts[2] === 'profiles' && parts.length === 4) {
        const address = parts[3], canonical = account(address);
        if (!canonical) return send(res, 400, { error: 'Not a wallet address this game accepts.' });
        if (req.method === 'GET') { const p = await store.getProfile(canonical); return p ? send(res, 200, shown(p)) : send(res, 404, { error: 'This wallet is not in the DAO.' }); }
        if (req.method === 'PUT') {
          const member = await accounts.fromRequest(req);
          if (requireAccount && !member) return send(res, 401, { error: 'Sign in before joining the DAO.' });
          // One wallet per registered player, so one person cannot fill the DAO (and the chain's member list) with wallets.
          if (member && member.account.wallet && member.account.wallet !== canonical && await store.getProfile(member.account.wallet)) {
            return send(res, 409, { error: 'One wallet per player. Leave the DAO with your other wallet first.' });
          }
          const ok = await signed(address, 'join');
          if (!ok) return;
          const before = await store.getProfile(canonical);
          const profile = { address: canonical, handle: handleFor(sha(canonical).slice(0, 16)), name: ok.challenge.name, publicKey: ok.publicKey, joinedAt: before ? before.joinedAt : now().toISOString() };
          await store.saveProfile(profile);
          if (member) { member.account.wallet = canonical; await store.saveAccount(member.account); } // proven by the signature just checked
          if (chain) chain.nudge();
          return send(res, before ? 200 : 201, shown(profile));
        }
        if (req.method === 'DELETE') {
          const ok = await signed(address, 'leave');
          if (!ok) return;
          await store.deleteProfile(canonical, { at: now().toISOString(), remember: !!(chain && chain.syncsMembers) });
          const leaver = await accounts.fromRequest(req);
          if (leaver && leaver.account.wallet === canonical) { leaver.account.wallet = null; await store.saveAccount(leaver.account); }
          if (chain) chain.nudge();
          return send(res, 204);
        }
      }
      // Everything a DAO chain needs to take the members over: public facts only.
      // ?format=cw4&prefix=yourchain&admin=yourchain1… gives the InstantiateMsg of a cw4-group contract, ready to relaunch on any chain.
      if (parts[2] === 'export' && parts.length === 3 && req.method === 'GET') {
        const profiles = await store.listProfiles();
        if (url.searchParams.get('format') === 'cw4') {
          const prefix = url.searchParams.get('prefix') || 'cosmos';
          if (!/^[a-z]{1,30}$/.test(prefix)) return send(res, 400, { error: 'Not a chain prefix.' });
          const admin = url.searchParams.get('admin');
          return send(res, 200, { admin: admin && addressBytes(admin) ? admin : null, members: profiles.map((p) => ({ addr: withPrefix(p.address, prefix), weight: 1 })) });
        }
        return send(res, 200, { format: 'violent-night-dao/v1', exportedAt: now().toISOString(), profiles: profiles.map((p) => ({ ...shown(p), publicKey: p.publicKey })) });
      }
      return send(res, 404, { error: 'Not found.' });
    }

    return send(res, 404, { error: 'Not found.' });
  };

  /** @param {ServerRequest} req @param {ServerReply} res @param {URL} url */
  async function files(req, res, url) {
    let file;
    try { file = path.normalize(decodeURIComponent(url.pathname)); } catch { res.writeHead(400, { 'content-type': 'text/plain' }); return res.end('Bad request'); }
    if (file.endsWith(path.sep)) file += 'index.html';
    const full_ = path.join(PUBLIC, file);
    if (!full_.startsWith(PUBLIC + path.sep)) { res.writeHead(403); return res.end(); }
    let data;
    try { data = await readFile(full_); } catch { res.writeHead(404, { 'content-type': 'text/plain', 'cache-control': 'no-cache' }); return res.end('Not found'); }
    // The page itself is checked with the server on every visit; its other files may be reused for a few minutes.
    // Either way an unchanged file is answered with 304 and no body.
    const etag = `"${createHash('sha256').update(data).digest('base64url').slice(0, 27)}"`;
    const headers = { etag, 'cache-control': NO_CACHE.has(path.extname(full_)) || path.basename(full_) === 'sw.js' ? 'no-cache' : `public, max-age=${STATIC_MAX_AGE}` };
    if (String(req.headers['if-none-match'] || '').split(',').some((tag) => tag.trim().replace(/^W\//, '') === etag)) { res.writeHead(304, headers); return res.end(); }
    res.writeHead(200, { ...headers, 'content-type': TYPES[path.extname(full_)] || 'application/octet-stream' });
    res.end(req.method === 'HEAD' ? undefined : data);
  }

  const server = http.createServer((req, res) => {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value);
    let url;
    try { url = new URL(/** @type {string} */ (req.url), 'http://localhost'); } catch { res.writeHead(400, { 'content-type': 'text/plain' }); return res.end('Bad request'); }
    const handler = url.pathname.startsWith('/api/') ? api : files;
    handler(req, res, url).catch(() => { if (!res.headersSent) send(res, 500, { error: 'Something went wrong.' }); });
  });
  // Slow senders cannot hold connections open: headers within 15 seconds, the whole request within 30.
  server.headersTimeout = 15_000;
  server.requestTimeout = 30_000;
  server.keepAliveTimeout = 5_000;
  server.on('close', () => { if (chain) chain.stop(); store.close().catch(() => {}); });
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 8080;
  const { openStore } = await import('./storage/index.js');
  const { createChainFromEnv } = await import('./chain.js');
  const store = await openStore(process.env, { dbPath: path.join(ROOT, 'data', 'life.db'), log: (m) => console.warn(m) });
  const chain = createChainFromEnv(process.env, { store });
  // Only this machine can reach the server directly: the web server in front of it (see deploy/Caddyfile) is the way in.
  // A short admin token could be guessed, so the totals endpoint stays off until it is long enough.
  const adminToken = (process.env.ADMIN_TOKEN || '').length >= 24 ? process.env.ADMIN_TOKEN : '';
  if (process.env.ADMIN_TOKEN && !adminToken) console.warn('ADMIN_TOKEN is shorter than 24 characters, so /api/stats stays off. Use: openssl rand -hex 32');
  // Registered-only (the default): games and DAO members are kept only for signed-in players. ALLOW_ANONYMOUS_GAMES=1 turns that off.
  // ACCOUNT_SECRET keys the hash of Google account numbers and signs bot-check verdicts: without it accounts would be lost at restart.
  if (process.env.GOOGLE_CLIENT_ID && (process.env.ACCOUNT_SECRET || '').length < 32) throw new Error('GOOGLE_CLIENT_ID needs ACCOUNT_SECRET of at least 32 characters (openssl rand -hex 32).');
  createServer({ store, chain, adminToken, requireAccount: process.env.ALLOW_ANONYMOUS_GAMES !== '1' }).listen(port, '127.0.0.1', () => {
    console.log(`Violent Night is running on http://localhost:${port} (storage: ${store.kind}${chain ? `, chain: ${chain.status().chainId}` : ''})`);
    if (chain) chain.start();
  });
}
