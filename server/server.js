// One small server for the whole game: it serves the site in public/ and the API under /api.
// No dependencies. Needs Node 22.13 or newer (for the built-in SQLite).
// Storage is SQLite on this machine by default, or Firebase Firestore with STORAGE=firestore (see server/storage/).
// The link to a Cosmos chain (anchoring and DAO members) is off unless CHAIN_ENABLED=1 (see server/chain.js).
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { N, replayCap, createWorld, mosaic, newGameId, place, placeContinued, sizes, MAX_LEVEL, TEAMS, colorOf, endState, fromDigits, shrinkLevels } from '../public/life.js';
import { createInviteApi, exportInvite } from './invite-api.js';
import { createVisitorsBoard, exportVisitorCard } from './visitors-board.js';
import { BOARD_OPEN } from '../crossroads/passport-core.js';
import { gamingProfile } from './gaming-profile.js';
import { membershipProgress } from './dao-membership.js';
import { createBallots } from './ballot-api.js';
import { openBallotJournal } from './ballot-journal.js';
import { pilotOverview } from './pilot-overview.js';
import { accountWorlds, accountNftProfile, downloadAccount } from './account-export.js';
import { readDeviceSummary } from './device-summary.js';
import { readPlanet, readPlanets, withPlanet } from '../public/saved-planets.js';
import { galleryPage } from './game-pages.js';
import { galleryCursor } from './gallery-cursor.js';
import { worldFacts } from '../public/traits.js';
import { firebaseAccess } from './firebase-access.js';
import { createFiles } from './static-files.js';
import { APP_ORIGINS, adultOrigin, adultSurface, separatePipSite } from './adult-origin.js';
import { accountMethodAllowed, refusedDeclaration } from './adult-access.js';
import { AGE_GROUPS, VALUES, LANGUAGES, MILESTONE, PRIVACY_CONTACT } from '../public/config.js';
import { ageBand } from '../public/gate.js';
import { createPipWriter, createPipChat } from './pip.js';
import { createPipChart, CHART_CHECK_MODEL, CHART_MODEL, readPillars, SUBJECTS } from './pip-chart.js';
import { createPipChild, CHILD_CHECK_MODEL, CHILD_MODEL, CHILD_QUESTION_MAX } from './pip-child.js';
import { createSharedQuestions, shareTickets } from './shared-questions.js';
import { CHILD_RESTING, localChildAnswer } from '../public/pip-kids-local.js';
import { openPipLibrary } from './pip-library.js';
import { createPipAccess } from './pip-access.js';
import { dailyAnswers } from './pip-credits.js';
import { lovePool } from './love-pool.js';
import { projectTransfer } from './project-transfer.js';
import { createPipGrant } from './pip-grant.js';
import { createOffice, DEFAULT_CAPS } from './office.js';
import { createOfficeApi } from './office-api.js';
import { createReportDesk } from './report-desk.js';
import { createBookNftApi, loadBookPasses } from './book-nfts.js';
import { createAdultBooks } from './adult-books.js';
import { createSignIn } from './sign-in.js';
import { createOidc } from './oidc.js';
import { createForumEraser, retryForumErasures } from './forum-erase.js';
import { createAppLink } from './app-link.js';
import { createOtherVoice } from './other-voice.js';
import { suggestNickname } from '../public/nickname.js';
import { REPORT_KINDS, REPORT_REASONS, REPORT_REF, REPORT_STATUSES, REPORTS_TO_HIDE, REPORT_KEEP_DAYS, cleanWords, nameKey } from '../public/reports.js';
import { handleFor, TAG } from '../public/handle.js';
import { isScoreGame, scoreFromEntry, validScore } from '../public/game-scores.js';
import { addressBytes, withPrefix } from '../public/bech32.js';
import { createSqliteStore } from './storage/sqlite.js';
import { createNicknameAi, createNicknameGate } from './nickname.js';
import { createAccounts, createGoogleVerifier, createTurnstile, verdictSigner } from './auth.js';
import { keyRing, readSecret } from './keys.js';
import { DAO_CHALLENGE_MS } from '../public/dao-words.js';
import { daoMessage, dayLedger, dayProof, gameProof, merklePath, verifyMerklePath, verifyWalletSignature, safePublicKey } from './dao.js';

/** @typedef {import('node:http').IncomingMessage} ServerRequest */
/** @typedef {import('node:http').ServerResponse} ServerReply */
/** @typedef {import('./types.js').Game} Game */
/** @typedef {import('./types.js').Store} Store */
/** @typedef {import('./types.js').LedgerEntry} LedgerEntry */
/** @typedef {import('./types.js').Report} Report */
/** @typedef {import('./types.js').Moderation} Moderation */
// Reported items that are not shown now, by kind: worlds by ID, nicknames by nameKey(). The value says why.
/** @typedef {{ worlds: Map<string, Moderation['state']>, names: Map<string, Moderation['state']>, all: Map<string, Moderation> }} Hidden */
// A request body: a JSON object, nothing in it checked yet.
/** @typedef {Record<string, unknown>} Body */
// A DAO sign-in challenge, kept in memory until it is used or runs out.
/** @typedef {{ address: string, action: string, name: string | null, nonce: string, expires: number, accountId: string | null, uri: string, issuedAt: string, expiresAt: string }} Challenge */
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
 * @property {ReturnType<typeof firebaseAccess>} [firebase]
 * @property {string} [notFoundPage] the page for an address with nothing behind it (default public/not-found.html)
 * @property {boolean} [visitorsOpen] the visitors' board. Only the tests set it: the server follows BOARD_OPEN
 * @property {string} [accountSecret]
 * @property {string[]} [accountSecretsBefore] secrets that ACCOUNT_SECRET replaced, newest first (ACCOUNT_SECRET_OLD, with commas)
 * @property {string} [forumIdSecret] a lasting key for the numbers the forum and the wiki know players by (FORUM_ID_SECRET)
 * @property {string} [chamberSecret] a lasting key for the members' chamber (CHAMBER_SECRET)
 * @property {boolean} [requireAccount]
 * @property {import('./ballot-journal.js').Journal | null} [ballotJournal] explicitly opened advisory pilot only
 * @property {Awaited<ReturnType<typeof openPipLibrary>>} [pipLibrary]
 * @property {ReturnType<typeof createPipChat>} [pipChat]
 * @property {ReturnType<typeof createPipChild>} [pipChild] Pip for a child with a grown-up beside them
 * @property {ReturnType<typeof createPipChart>} [pipChart] explains a grown-up's birth chart, paid from a purse of its own
 * @property {boolean} [pipCross] the cross is passed: Pip may answer a child's new question (PIP_CROSS=passed). Closed by default
 * @property {number} [childDailyCap] new answers the whole server writes for that in a UTC day (PIP_CHILD_DAILY_ANSWERS, off at 0)
 * @property {ReturnType<typeof createSharedQuestions> | null} [sharedQuestions] questions grown-ups chose to share
 * @property {ReturnType<typeof createPipGrant>} [pipGrant]
 * @property {ReturnType<typeof dailyAnswers>} [pipAllowance]
 * @property {ReturnType<typeof projectTransfer>} [transfer]
 * @property {number} [chatDailyCap]
 * @property {string[]} [prefixes] the wallet address prefixes accepted for the DAO
 * @property {number} [trackedAddresses] how many visitors' request counts are kept at once
 * @property {number} [gamesDailyCap] shared games one account may add in a UTC day
 * @property {number} [chatVisitorCap] chat messages one visitor may send to the AI in a UTC day
 * @property {number} [reportVisitorCap] reports one visitor may send in a UTC day
 * @property {number} [reportDailyCap] reports the whole server takes in a UTC day
 * @property {import('./office.js').Office} [office] the back office's database: ChatGPT's money and usage, wallets and tags, postcards
 * @property {import('./guardian.js').Guardian | null} [guardian] checks kids' postcards before anything is kept
 * @property {string[]} [owners] wallets that open the whole back office (OFFICE_OWNER_WALLETS)
 * @property {string[]} [viewers] wallets that read the back office's analytics only (OFFICE_VIEWER_WALLETS)
 * @property {number} [mintsDailyCap] new book NFTs a UTC day (MINTS_DAILY_CAP, 500)
 * @property {Map<string, import('./book-nfts.js').Pass> | null} [bookPasses] the book NFTs' access codes, as SHA-256 (BOOK_PASSES_FILE)
 * @property {string | null} [booksDir] the books' private files, <key>.pdf (BOOKS_DIR, /var/lib/game/books)
 * @property {string | null} [bookNftContract] the book NFTs' contract once it exists (BOOK_NFT_CONTRACT)
 * @property {{ snapshot(): Promise<Record<string, unknown>> } | null} [daoContracts] the DAO's contracts on the chain, read-only (DAO_ADDRESSES_FILE)
 * @property {{ snapshot(): Promise<Record<string, unknown>> } | null} [practiceChain] the practice chain on this computer, read-only (DUKAT_RPC_URL)
 * @property {import('./book-chain.js').MintCheck | null} [mintCheck] checks a mint against the chain before the back office records it (BOOK_NFT_CONTRACT)
 * @property {string} [officeDomain] the site's host name, for Sign-In with Ethereum (OFFICE_DOMAIN)
 * @property {number} [chamberGenesis] Test clock origin. Production follows Part XIV.
 * @property {boolean} [chamberRehearsal] Non-binding, off-chain practices only.
 * @property {string} [chamberAuthor] Private binding to one verified sign-in.
 * @property {string} [postcardDir] where kept postcards live
 * @property {boolean} [postcardsOpen] isolated guardian tests only
 * @property {number} [postcardVisitorCap] postcards one visitor may send in a UTC day
 * @property {ReturnType<typeof import('./wallets.js').loadWallets>} [wallets] the DAO's public wallets (WALLETS_FILE)
 * @property {{ issuer: string, clients: import('./oidc.js').OidcClient[], privateKeyPem: string } | null} [oidc] the game as the forum's and the wiki's sign-in
 * @property {{ hookSecret: string, forumUrl: string, forumKey: string, categories?: number[], apiKey?: string, model?: string, reviewModel?: string, fetchImpl?: typeof fetch } | null} [forumVoice] Pip as the forum's other voice
 * @property {{ forumUrl: string, key: string, fetchImpl?: typeof fetch } | null} [forumErase] erasing a game account anonymises its forum account (FORUM_ERASE_API_KEY)
 */

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PUBLIC = path.join(ROOT, 'public');
// The DAO book's editions (public/dao/editions.json, written by scripts/dao-book.mjs), or null without one.
/** @returns {{ latest: string, editions: import('./office-api.js').BookEdition[] } | null} */
function readBookEditions() {
  try {
    const e = JSON.parse(readFileSync(path.join(PUBLIC, 'dao', 'editions.json'), 'utf8'));
    return e && typeof e.latest === 'string' && Array.isArray(e.editions) && e.editions.length ? e : null;
  } catch { return null; }
}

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
/** @param {string} day */
const calendarDay = day => typeof day === 'string' && DAY.test(day) && Number.isFinite(Date.parse(day)) &&
  new Date(day).toISOString().slice(0, 10) === day;
const USER_ID = /^\d{1,6}_\d{6}$/; // a player number: series, underscore, six digits
const GAME_ID = /^L-[A-Z2-9]{6}$/; // a game's ID as newGameId() makes it. Anything else never reaches the storage.
const MIN_CELLS = 3; // a shared game needs this many living squares: an empty board "dies" every time, which is no prophecy
const REF_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // a report's receipt number: no I, O, 0 or 1, so it reads out safely
/** A new receipt number for a report: R- and eight characters (40 random bits). */
const newRef = () => 'R-' + [...randomBytes(8)].map((b) => REF_LETTERS[b % REF_LETTERS.length]).join('');

// Sent with every response. The game loads only its own files: scripts and stylesheets from this server,
// style attributes set by its own code, and data: addresses for the icon. Nothing may frame it.
const SECURITY_HEADERS = {
  // Two outside services, loaded only on the screens that need them: Cloudflare Turnstile (the bot check) and Google sign-in.
  'content-security-policy': "default-src 'self'; script-src 'self' https://challenges.cloudflare.com https://accounts.google.com/gsi/client; style-src 'self' https://accounts.google.com/gsi/style; style-src-attr 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self' https://accounts.google.com/gsi/; frame-src https://challenges.cloudflare.com https://accounts.google.com/gsi/; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY',
  'cross-origin-opener-policy': 'same-origin-allow-popups', // Google sign-in opens a popup that must be able to answer
  'cross-origin-resource-policy': 'same-origin',
  'permissions-policy': 'accelerometer=(), camera=(), display-capture=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), midi=(), payment=(), usb=()',
};
const MAX_BODY = 64_000; // bytes; a classic game is under 1,000, the biggest continued world about 22,000
const WRITES_PER_MINUTE = 30; // per address: games, player numbers, nickname checks, DAO and erasing
const CHART_VISITOR_CAP = 6; // explanations of a birth chart for one visitor in a UTC day
const CHILD_VISITOR_CAP = 20; // new answers for a child, or shared questions, from one visitor in a UTC day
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
export const endOf = (g) => g.end || (g.level ? null : endState(createWorld(place(fromDigits(g.small), fromDigits(g.big), colorOf(g.team)), N, replayCap(0, g.generations)).finish()));

/** @param {ServerOptions} [options] */
export function createServer({ store, dbPath = path.join(ROOT, 'data', 'life.db'), now = () => new Date(),
  // The office comes first: every call to OpenAI below is paid from its purses. Tests get one in memory; the server's
  // start (at the end of this file) opens data/office.db, so the month's spending survives a restart.
  office = createOffice({ dbPath: ':memory:', now }),
  chamberGenesis = Date.UTC(2027, 3, 25), chamberRehearsal = false, chamberAuthor = '',
  adminToken = process.env.ADMIN_TOKEN || '', pipWriter = createPipWriter({ purse: office.purse }),
  trustProxy = process.env.TRUST_PROXY === '1', minGroup = 5, pipDailyCap = capFrom(process.env.PIP_DAILY_CAP),
  nicknames = createNicknameGate({ ai: createNicknameAi({ purse: office.purse }) }), chain = null,
  turnstile = createTurnstile(), google = createGoogleVerifier(), firebase = null, visitorsOpen = BOARD_OPEN, notFoundPage, accountSecret: givenSecret = process.env.ACCOUNT_SECRET || '', accountSecretsBefore = (process.env.ACCOUNT_SECRET_OLD || '').split(',').filter(Boolean), forumIdSecret = process.env.FORUM_ID_SECRET || '', chamberSecret = process.env.CHAMBER_SECRET || '', requireAccount = false, pipLibrary = null, pipGrant = null, pipAllowance = dailyAnswers(), transfer = null, pipChat = createPipChat({ purse: office.purse }), pipChild = createPipChild({ purse: office.purse }), pipChart = createPipChart({ purse: office.purse, now }), childDailyCap = capFrom(process.env.PIP_CHILD_DAILY_ANSWERS ?? '0'), pipCross = false, sharedQuestions = null, chatDailyCap = capFrom(process.env.PIP_CHAT_DAILY_CAP ?? '1000'),
  prefixes = (process.env.DAO_PREFIXES || 'cosmos').split(',').map((p) => p.trim()).filter(Boolean),
  trackedAddresses = TRACKED_ADDRESSES, gamesDailyCap = capFrom(process.env.GAMES_DAILY_CAP ?? '200'), chatVisitorCap = capFrom(process.env.PIP_CHAT_VISITOR_CAP ?? '100'),
  reportVisitorCap = 20, reportDailyCap = 5000, guardian = null, owners = [], viewers = [], officeDomain = process.env.OFFICE_DOMAIN || 'gameoflife.digital', mintsDailyCap = Number(process.env.MINTS_DAILY_CAP) || 500, bookPasses = null, bookNftContract = process.env.BOOK_NFT_CONTRACT || null, booksDir = process.env.BOOKS_DIR || null,
  postcardDir = path.join(ROOT, 'data', 'postcards'), postcardsOpen = false, postcardVisitorCap = 5, oidc = null, forumVoice = null, forumErase = null, wallets = null, mintCheck = null, daoContracts = null, practiceChain = null, ballotJournal = null } = {}) {
  store = store || createSqliteStore({ dbPath });
  const theStore = store;
  // One Node process owns the game. Reserve a signed identity before the online lookup until
  // its account update or deletion completes. Do not retain the UID or block unrelated players.
  const changing = new Set(/** @type {string[]} */ ([]));
  // A wallet address from any accepted chain is kept in its cosmos1… form: the same account everywhere.
  const accepted = new Set([...prefixes, ...(chain ? [chain.status().prefix] : [])]);
  /** @type {(text: unknown) => string | null} */
  const account = (text) => { const a = addressBytes(text); return a && accepted.has(a.prefix) ? withPrefix(text, 'cosmos') : null; };

  // Registered players: a signed bot-check verdict, Google sign-in, sessions. With requireAccount (production), only their games are kept.
  // ACCOUNT_SECRET keys every account's hash. Without a lasting one (32+ characters) a random one stands in, which
  // changes at every restart: fine for a game on the device, but an account made with it could never be found again.
  // So without it the name-and-password and MetaMask sign-ins stay off (Google refuses to start without it).
  const lastingSecret = !!readSecret(givenSecret);
  if (pipGrant && !lastingSecret) throw new Error('Testnet chat grants require a lasting ACCOUNT_SECRET.');
  if (firebase && !lastingSecret) throw new Error('Firebase Auth requires a lasting ACCOUNT_SECRET.');
  // One key for each purpose, and the keys of secrets that were replaced (server/keys.js).
  const keys = lastingSecret ? keyRing({ current: givenSecret, earlier: accountSecretsBefore, forum: forumIdSecret, chamber: chamberSecret })
    : keyRing({ current: randomBytes(32).toString('hex') });
  const cursor = galleryCursor(keys.key('gallery'), Date.now, keys.earlier('gallery'));
  const verdicts = verdictSigner(keys.key('verdicts'), keys.earlier('verdicts'));
  const accounts = createAccounts({ store, secret: keys.key('accounts'), earlier: keys.earlier('accounts'), now });
  // This can never confer an office administrator session or access the deploy signing keys.
  const chamber = lastingSecret ? office.openChamber({ secret: keys.key('chamber'), genesis: chamberGenesis,
    rehearsal: chamberRehearsal, author: chamberAuthor }) : null;
  // A signed leave and an account erasure both detach historic shares. Serialize each wallet's
  // join and leave, and clear office visibility before the links we would need to retry.
  const changingWallet = new Set(/** @type {string[]} */ ([]));
  /** @param {string} address */
  const removeMembership = async address => {
    office.wallets.forget(address);
    chamber?.forgetWallet(address, now().getTime());
    const removed = await store.deleteProfile(address, { at: now().toISOString(), remember: !!(chain && chain.syncsMembers) });
    await store.forgetWallet(address); // every account and shared game that named it lets go of it
    chain?.nudge();
    return removed;
  };
  if (ballotJournal && (!requireAccount || !lastingSecret)) throw new Error('The pilot requires registered accounts and a lasting ACCOUNT_SECRET.');
  const ballots = ballotJournal ? createBallots({ store, journal: ballotJournal, now, changing, fromRequest: accounts.fromRequest }) : null;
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
  let pruned = ''; // the UTC day old reports were last erased
  const sweep = setInterval(() => {
    const at = Date.now();
    for (const map of [writes.counts, reads.counts]) for (const [k, v] of map) if (v.reset < at) map.delete(k);
    for (const [k, v] of challenges) if (v.expires < now().getTime()) challenges.delete(k);
    for (const [k, until] of usedVerdicts) if (until < now().getTime()) usedVerdicts.delete(k);
    // Once a day, reports decided more than REPORT_KEEP_DAYS ago are erased: the decision itself stays (moderation).
    const day = now().toISOString().slice(0, 10);
    if (pruned !== day) {
      pruned = day;
      store.pruneReports(new Date(now().getTime() - REPORT_KEEP_DAYS * 86_400_000).toISOString()).catch(() => { pruned = ''; });
      // Sign-in sessions last 30 days (the privacy notice says so): one that ran out goes, even if its device never comes back.
      store.pruneSessions(now().toISOString()).catch(() => { pruned = ''; });
      store.pruneInvites(now().toISOString()).catch(() => { pruned = ''; });
    }
    officeApi.sweep().catch(() => {});
    signIns.sweep();
    pip.sweep();
    try { sharedQuestions?.sweep(); } catch { /* tried again next minute */ }
    appLink.sweep();
    if (oidcApi) oidcApi.sweep();
    try { ballots?.sweep(); } catch { console.warn('Private ballot review required.'); }
    if (eraseOnForum && now().getTime() >= forumRetryAt) { forumRetryAt = now().getTime() + 3_600_000; retryErasures().catch(() => {}); }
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
  /** @type {typeof bodyOf} */
  const adultBody = async (req, res) => {
    const body = await bodyOf(req, res);
    if (!body) return null;
    const reason = refusedDeclaration(body);
    if (!reason) return body;
    send(res, 403, { reason, error: reason === 'ask-parent'
      ? 'Ask a parent or guardian before sharing anything online. This feature is for adults only.'
      : 'For adults only. Keep personal details private.' });
    return null;
  };
  // One count per key for the current UTC day, forgotten at midnight. Memory only. A key (often a visitor's network
  // address) is never kept as itself: only a code made from it with a random key that is replaced at midnight, so the
  // day's counts cannot be turned back into addresses, and two days' codes do not match.
  /** @param {number} cap @param {number} most how many keys are kept: past that, new keys are refused until midnight */
  const daily = (cap, most = 200_000) => {
    /** @type {Map<string, number>} */
    const used = new Map();
    let day = '', secret = randomBytes(32);
    /** @param {string} key */
    return (key) => {
      const today = now().toISOString().slice(0, 10);
      if (day !== today) { day = today; used.clear(); secret = randomBytes(32); }
      const code = createHmac('sha256', secret).update(key).digest('base64url');
      const n = used.get(code) || 0;
      if (n >= cap || (!used.has(code) && used.size >= most)) return false;
      used.set(code, n + 1);
      return true;
    };
  };
  // A registered player may share only so many games a day, so one account cannot flood the gallery or the leaderboard.
  const gamesAllowed = daily(gamesDailyCap);
  const invites = createInviteApi({ store, accounts, now, changing, tooMany, issue: daily(20), accept: daily(60), adultBody, send });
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
  // Pip with a child and a grown-up: off at 0, and one visitor may not use up everybody's answers.
  const childOn = pipCross && !!pipChild && childDailyCap > 0;
  const childAllowed = daily(childDailyCap, 1), childVisitorAllowed = daily(CHILD_VISITOR_CAP), shareAllowed = daily(CHILD_VISITOR_CAP);
  // A birth chart explained: open while there is an AI and its purse has any money at all (PIP_CHART_MONTHLY_USD=0 closes it).
  const chartOn = !!pipChart && office.purse.status('chart').cap > 0, chartVisitorAllowed = daily(CHART_VISITOR_CAP);
  const tickets = shareTickets(keys.key('tickets'), keys.earlier('tickets'));
  // The public gauge and the private wallet offer must agree. Neither a
  // balance check nor a status request reserves a live answer or a call.
  const currentPool = () => {
    const voice = office.purse.status('voice');
    const todayOpen = chatCalls.day !== voice.day || chatCalls.count < chatDailyCap;
    return lovePool(voice, !!pipChat && chatDailyCap > 0 && chatVisitorCap > 0, todayOpen);
  };
  const pip = createPipAccess({ accounts, credits: office.pipCredits, grant: pipGrant, chat: pipChat, library: pipLibrary, allowance: pipAllowance,
    available: () => currentPool().state === 'open', now, budget: chatAllowed, allow: req => chatVisitorAllowed(visitor(req)), send });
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
  // ---------- reports: notice and action (the DSA, Art. 16) ----------
  // What is hidden now, read once from storage and then kept up to date here: every request that shows a world or a
  // nickname asks it. A world or a nickname is hidden by reports from REPORTS_TO_HIDE different people, or removed by
  // the owner's decision; a decision to keep it shows it again.
  /** @type {Promise<Hidden> | null} */
  let hiddenLoad = null;
  /** @type {() => Promise<Hidden>} */
  const hiddenNow = () => hiddenLoad || (hiddenLoad = store.listModeration().then((items) => {
    /** @type {Hidden} */
    const h = { worlds: new Map(), names: new Map(), all: new Map() };
    for (const m of items) remember(h, m);
    return h;
  }, (error) => { hiddenLoad = null; throw error; }));
  /** @param {Hidden} h @param {Moderation} m */
  const remember = (h, m) => {
    h.all.set(`${m.kind}:${m.target}`, m);
    const map = m.kind === 'world' ? h.worlds : h.names, key = m.kind === 'world' ? m.target : nameKey(m.target);
    if (m.state === 'kept') map.delete(key); else map.set(key, m.state);
  };
  /** @param {Moderation} m */
  const moderate = async (m) => { await store.saveModeration(m); remember(await hiddenNow(), m); };
  const visitors = createVisitorsBoard({ open: visitorsOpen, store, accounts, nicknames, hiddenNow, now, changing, tooMany, publish: daily(20), methodAllowed: accountMethodAllowed, adultBody, send });
  const reportDesk = createReportDesk({ store: theStore, hiddenNow, moderate, now });
  // Two reports of the same thing on the same day are told apart by a one-way code of the sender's network address and
  // the item, made with a key that lives in memory and is replaced at midnight UTC. The address itself is never kept, the
  // code cannot be turned back into it once the key is gone, and codes of one sender on two items do not match.
  const reporterKey = { day: '', key: Buffer.alloc(0) };
  /** @type {(req: ServerRequest, kind: string, target: string) => string} */
  const reporterCode = (req, kind, target) => {
    const day = now().toISOString().slice(0, 10);
    if (reporterKey.day !== day) { reporterKey.day = day; reporterKey.key = randomBytes(32); }
    return createHmac('sha256', reporterKey.key).update(`${visitor(req)}\n${kind}\n${target}`).digest('hex');
  };
  // Reports, like chat messages, have a daily allowance per visitor (in memory) and one for the whole server.
  const reportsAllowed = daily(reportVisitorCap), reportsToday = daily(reportDailyCap, 1);
  /** @type {(req: ServerRequest) => boolean} */
  const isOwner = (req) => !!adminToken && sameSecret(req.headers['x-admin-token'] || '', adminToken);
  // The back office (wallet sign-in, money, usage, tags), the kids' postcards and the DAO's open numbers: server/office-api.js.
  // "Ask Pip together" (public/with-pip.html). No account: the grown-up says they are 18 or over and sitting with the
  // child. Nothing about them is read or kept, and the question is forgotten unless they tap Share.
  /** @param {string} action @param {ServerRequest} req @param {ServerReply} res @param {Body} body */
  async function withChild(action, req, res, body) {
    const fields = action === 'child' ? ['question', 'language', 'human'] : ['question', 'answer', 'language', 'category', 'sub', 'tags', 'ticket'];
    if (body.adult !== true || body.together !== true) return send(res, 403, { error: 'A grown-up asks together with the child.' });
    if (Object.keys(body).some(key => key !== 'adult' && key !== 'together' && !fields.includes(key))) return send(res, 400, { error: 'Unexpected fields.' });
    const question = typeof body.question === 'string' ? body.question.replace(/\p{C}/gu, ' ').replace(/\s+/g, ' ').trim() : '';
    if (!question || question.length > CHILD_QUESTION_MAX) return send(res, 400, { error: 'Ask one short question.' });
    const language = typeof body.language === 'string' && Object.hasOwn(LANGUAGES, body.language) ? body.language : 'en';
    if (action === 'share') {
      const { answer, category, sub, tags, ticket } = body;
      if (!sharedQuestions || typeof answer !== 'string' || typeof category !== 'string' || typeof sub !== 'string' ||
          !Array.isArray(tags) || tags.some(tag => typeof tag !== 'string')) return send(res, 400, { error: 'Nothing to share.' });
      const shared = { question, answer, language, category, sub, tags };
      if (!tickets.opens(shared, ticket, now().getTime())) return send(res, 403, { error: 'Ask again before sharing.' });
      if (!shareAllowed(visitor(req))) return send(res, 429, { error: 'That is enough sharing for today.' });
      return send(res, 200, { shared: sharedQuestions.add(shared) !== 'full' });
    }
    // Prepared answers, care and personal details need no bot check, no money and no model.
    const local = localChildAnswer(question);
    if (local) return send(res, 200, local);
    if (!childOn || !pipChild) return send(res, 200, { kind: 'resting', reply: CHILD_RESTING });
    if (turnstile && verdicts.open(body.human, now().getTime())?.verdict !== 'possibly-human') return send(res, 403, { reason: 'human', error: 'Do the bot check first.' });
    if (!childVisitorAllowed(visitor(req)) || !childAllowed('all')) return send(res, 200, { kind: 'resting', reply: CHILD_RESTING });
    const turn = new AbortController(), stop = () => turn.abort();
    res.once('close', stop);
    try {
      const { share, ...answer } = await pipChild(question, language, turn.signal);
      if (res.destroyed) return;
      if (!share || !sharedQuestions) return send(res, 200, answer);
      const offer = { ...share, language };
      return send(res, 200, { ...answer, share: { ...offer, ticket: tickets.seal({ question, answer: answer.reply, ...offer }, now().getTime()) } });
    } catch (error) {
      if (!turn.signal.aborted) throw error;
    } finally { res.off('close', stop); }
  }
  // "Ask AI about your chart" (public/ask-chart.html). No account. The pillars can reveal a birth date, so a request
  // without the person's own yes is refused, and so is anything besides the four fields it needs. Nothing is kept.
  /** @param {ServerRequest} req @param {ServerReply} res @param {Body} body */
  async function aboutChart(req, res, body) {
    if (body.adult !== true || body.agreed !== true) return send(res, 403, { error: 'A grown-up agrees first.' });
    if (Object.keys(body).some((key) => !['adult', 'agreed', 'pillars', 'subject', 'language', 'human'].includes(key))) return send(res, 400, { error: 'Unexpected fields.' });
    const pillars = readPillars(body.pillars), { subject } = body;
    if (!pillars || typeof subject !== 'string' || !Object.hasOwn(SUBJECTS, subject)) return send(res, 400, { error: 'Send three or four pillars and a subject.' });
    const language = typeof body.language === 'string' && Object.hasOwn(LANGUAGES, body.language) ? body.language : 'en';
    if (!chartOn || !pipChart) return send(res, 200, { kind: 'resting' });
    if (turnstile && verdicts.open(body.human, now().getTime())?.verdict !== 'possibly-human') return send(res, 403, { reason: 'human', error: 'Do the bot check first.' });
    if (!chartVisitorAllowed(visitor(req))) return send(res, 200, { kind: 'resting' });
    const turn = new AbortController(), stop = () => turn.abort();
    res.once('close', stop);
    try {
      const answer = await pipChart(pillars, subject, language, turn.signal);
      if (!res.destroyed) return send(res, 200, answer);
    } catch (error) {
      if (!turn.signal.aborted) throw error;
    } finally { res.off('close', stop); }
  }
  const officeApi = createOfficeApi({ office, store: theStore, guardian, send, bodyOf: adultBody, tooMany, postcardsFromVisitor: daily(postcardVisitorCap), visitor,
    owners: owners.map((o) => o.toLowerCase().startsWith('0x') ? o.toLowerCase() : account(o) || '').filter(Boolean),
    viewers: viewers.map((o) => o.toLowerCase().startsWith('0x') ? o.toLowerCase() : account(o) || '').filter(Boolean), chain, domain: officeDomain, minGroup, now,
    cosmosAccount: account, postcardDir, postcardsOpen, wallets, bookEditions: readBookEditions(), site: officeDomain ? `https://${officeDomain}` : '', mintCheck, contracts: daoContracts, practice: practiceChain, reports: reportDesk });
  // Pip's books for readers of 18 and over, for a signed-in adult only: server/adult-books.js.
  const adultBooks = createAdultBooks({ dir: booksDir ? path.join(booksDir, 'adult') : null, accounts, send, bodyOf: adultBody, tooMany, adultSite: (host) => !!adultOrigin(host) });
  // The books as NFTs, for grown-ups with a pass code and MetaMask, one per wallet: server/book-nfts.js.
  const bookNfts = createBookNftApi({ office, send, bodyOf: adultBody, tooMany, domain: officeDomain, site: officeDomain ? `https://${officeDomain}` : '', now,
    passes: bookPasses, daoEditions: readBookEditions(), contract: bookNftContract, dailyCap: mintsDailyCap, booksDir });
  // Finding or making the account behind a sign-in (Google, MetaMask or a name). The first time: the player's tag
  // (made here, never taken from the browser), a new player number, and the bot-check verdict with its time.
  // A bot-check verdict counts for one registration: handed in again, it counts for nothing.
  /** @param {string} subHash @param {unknown} humanProof @param {string} mfa @param {string[]} [earlier] the same hash as replaced secrets made it
   * @returns {Promise<{ account: import('./types.js').Account, created: boolean }>} */
  const enterAccount = async (subHash, humanProof, mfa, earlier = []) => {
    let account = await theStore.accountBySub(subHash), created = false;
    // An account still kept under a replaced secret is found there, and written again under today's. A player who
    // is asked for a new account never loses the old one this way.
    for (const old of account ? [] : earlier) {
      const found = await theStore.accountBySub(old);
      if (!found) continue;
      if (!accountMethodAllowed(mfa, found.mfa)) throw new Error('Sign-in method does not match.');
      if (!(await theStore.rekeyAccount(found.id, old, subHash))) throw new Error('Please try again.');
      account = { ...found, subHash };
      break;
    }
    if (!accountMethodAllowed(mfa, account?.mfa)) throw new Error('Sign-in method does not match.');
    let human = verdicts.open(humanProof, now().getTime());
    if (human) {
      const key = sha(String(humanProof));
      if (usedVerdicts.has(key) || usedVerdicts.size >= 500_000) human = null;
      else usedVerdicts.set(key, now().getTime() + 25 * 60 * 60_000);
    }
    const at = now().toISOString();
    if (account) {
      account = { ...account, lastAt: at, ...(human ? { human: human.verdict, humanAt: human.at } : {}) };
    } else {
      const tag = randomBytes(8).toString('hex');
      const userId = await theStore.reserveUserId(at);
      await theStore.bindUserId(userId, tag);
      account = { id: randomBytes(12).toString('hex'), subHash, tag, userId, human: human ? human.verdict : 'unverified', humanAt: human ? human.at : null, mfa, createdAt: at, lastAt: at };
      created = true;
    }
    await theStore.saveAccount(account, created ? undefined : 'login');
    return { account, created };
  };
  // The forum's and the wiki's sign-in through the game: server/oidc.js.
  const oidcApi = oidc ? createOidc({ ...oidc, secret: keys.key('forum'), fromRequest: accounts.fromRequest, getAccount: (id) => theStore.getAccount(id),
    isDaoMember: async (a) => !!a.wallet && (await theStore.getProfile(a.wallet))?.address === a.wallet, send, bodyOf: adultBody, now }) : null;
  // Pip as the forum's other voice, paid from his voice purse: server/other-voice.js.
  // Erasing a game account anonymises its forum account: server/forum-erase.js. Only with the forum signing in through the game.
  const eraseOnForum = forumErase && oidcApi && oidc && oidc.clients.some((c) => c.id === 'forum') ? createForumEraser(forumErase) : null;
  // A forum that did not answer is asked again every hour, for FORUM_ERASE_DAYS; then the number is dropped.
  let forumRetryAt = 0;
  const retryErasures = () => (eraseOnForum ? retryForumErasures({ queue: office.forumErasures, erase: eraseOnForum, now }) : Promise.resolve());
  const otherVoice = forumVoice ? createOtherVoice({ ...forumVoice, purse: office.purse, send, now }) : null;
  // MetaMask and name-and-password sign-in: server/sign-in.js.
  const signIns = createSignIn({ office, subHash: accounts.subHash, earlierSubHashes: accounts.earlierSubHashes, enter: enterAccount, startSession: accounts.startSession, fromRequest: accounts.fromRequest,
    endSessions: (accountId, keep) => theStore.deleteSessionsOf(accountId, keep), send, bodyOf: adultBody, tooMany, domain: officeDomain, now });
  // The Android app's sign-in through the phone's browser, and the files that let its links open it: server/app-link.js.
  const appLink = createAppLink({ fromRequest: accounts.fromRequest, getAccount: (id) => theStore.getAccount(id), startSession: accounts.startSession, send, bodyOf: adultBody, tooMany, now, host: officeDomain });
  /** What the reporter is told: the receipt number, when it came, and where it stands. @param {Report} r */
  const receipt = (r) => ({ ref: r.id, status: r.status, receivedAt: r.createdAt, decidedAt: r.decidedAt });

  // What anyone may see about a game. The wallet, the age group, the answer and the player tag never leave the server;
  // the player number only for a public profile. A nickname that reports have hidden is not shown.
  /** @param {string | null | undefined} name @param {Hidden} h @returns {string | null} */
  const shownName = (name, h) => (name && !h.names.has(nameKey(name)) ? name : null);
  /** @param {Game} g @param {Hidden} h */
  const publicRow = (g, h) => ({ id: g.id, guess: g.guess, alive: g.alive, right: g.right, generations: g.generations, levels: g.levels, createdAt: g.createdAt.slice(0, 10),
    ...(g.createdAt.length > 10 && g.proof === gameProof(g) ? { legacyProof: true } : {}),
    proof: g.proof, crypto: g.crypto, name: g.isPublic ? shownName(g.publicName, h) : null, userId: g.isPublic ? g.userId : null,
    level: g.level, size: g.size, parent: g.parentId, team: g.team });
  // The gallery: big worlds come shrunk to 32 x 32 and without their drawings; one game in full comes with both, and how it ended.
  /** @param {Game} g @param {Hidden} h */
  const listed = (g, h) => (g.size > 32 ? { ...publicRow(g, h), levels: shrinkLevels(g.levels, g.size), preview: true } : { ...publicRow(g, h), small: g.small, big: g.big });
  /** @param {Game} g @param {Hidden} h */
  const full = (g, h) => ({ ...publicRow(g, h), small: g.small, big: g.big, end: endOf(g) });
  // How a player appears on the leaderboard: name_number, with their public nickname or a made-up name.
  /** @param {import('./types.js').LeaderRow} r @param {Hidden} h */
  const boardRow = (r, h) => {
    const nickname = shownName(r.publicName, h), name = nickname || handleFor(r.tag);
    return { handle: r.userId ? `${name.replace(/\s+\d+$/, '').replace(/\s+/g, '')}_${r.userId}` : name, named: !!nickname, wins: r.wins, games: r.games, nickname };
  };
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
  /** Only attach a matching closed-day record. Do not send a visitor to
   * another chain's explorer after a network change. @param {DayLedger} day */
  const anchorOf = async (day) => {
    const a = await store.getAnchor(day.day);
    // A record still waiting for its block is not shown: the day is written only once a block holds it.
    if (!a || a.height === null) return null;
    if (!day.closed || !day.root || a.day !== day.day || a.root !== day.root || a.games !== day.games ||
        typeof a.txHash !== 'string' || !/^[0-9a-f]{64}$/i.test(a.txHash) ||
        typeof a.chainId !== 'string' || !/^[a-zA-Z0-9_.-]{1,64}$/.test(a.chainId) ||
        (a.height !== null && (!Number.isSafeInteger(a.height) || a.height <= 0))) {
      closedDays.delete(day.day);
      throw new Error('Ledger and anchor disagree.');
    }
    const url = chain && chain.status().chainId === a.chainId ? chain.explorer(a.txHash) : null;
    return { chainId: a.chainId, txHash: a.txHash, height: a.height, url };
  };

  // A function expression, not a declaration, so the store chosen above is known to be set inside it.
  /** @param {ServerRequest} req @param {ServerReply} res @param {URL} url */
  const api = async function api(req, res, url) {
    const parts = url.pathname.split('/').filter(Boolean); // ['api', 'mosaics', id?]
    // Only the app's own origins may call the API from elsewhere. No cookies are used, so none are allowed.
    const origin = String(req.headers.origin || '');
    if (!adultSurface(req, parts)) return send(res, 403, { error: 'Use the adult game to sign in.' });
    if (APP_ORIGINS.has(origin)) {
      res.setHeader('access-control-allow-origin', origin);
      res.setHeader('vary', 'Origin');
      if (req.method === 'OPTIONS') {
        res.writeHead(204, { 'access-control-allow-methods': 'GET, POST, PUT, DELETE', 'access-control-allow-headers': 'content-type, authorization, x-player-tag, x-delete-token', 'access-control-max-age': '600' });
        return res.end();
      }
    }
    if (reads.over(req)) return send(res, 429, { error: 'Too many requests. Try again in a minute.' });
    if (parts[1] === 'chamber') {
      if (url.pathname !== '/api/chamber' || url.search) return send(res, 404, { error: 'Not found.' });
      if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed.' });
      if (!origin || origin !== adultOrigin(req.headers.host)) return send(res, 403, { error: 'Adult site required.' });
      if (!chamber) return send(res, 503, { error: 'Desk unavailable.' });
      if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) return send(res, 415, { error: 'Expected JSON.' });
      const body = await adultBody(req, res);
      if (!body) return;
      const { adult, ...action } = body;
      if (adult !== true || typeof action.type !== 'string') return send(res, 403, { error: 'Adults only.' });
      if (action.type !== 'view' && tooMany(req)) return send(res, 429, { error: 'Please wait.' });
      const who = await accounts.fromRequest(req);
      if ((!who && (action.type !== 'view' || req.headers.authorization)) ||
          (who && !['firebase', 'metamask'].includes(who.account.mfa))) {
        return send(res, 401, { error: 'Sign in again.' });
      }
      const a = who?.account;
      if (a && changing.has(a.subHash)) return send(res, 423, { error: 'Please wait.' });
      if (a) changing.add(a.subHash);
      try {
        const members = await store.countProfiles();
        const standing = a?.wallet ? await store.memberStanding(a.id, now().getTime()) : null;
        if (who) {
          const current = await accounts.fromRequest(req);
          if (!current || current.sessionHash !== who.sessionHash || current.account.wallet !== who.account.wallet ||
              current.account.id !== who.account.id) return send(res, 401, { error: 'Sign in again.' });
        }
        const result = chamber.run(a ?? null, standing, now().getTime(), members, action);
        return result ? send(res, 200, result) : send(res, 409, { error: 'Check the current round and eligibility.' });
      } finally { if (a) changing.delete(a.subHash); }
    }
    if (parts[1] === 'invites') return invites(req, res, url);
    if (parts[1] === 'visitors') return visitors.handle(req, res, url);
    if (oidcApi && await oidcApi.handle(req, res, url)) return;
    if (otherVoice && await otherVoice.handle(req, res, parts)) return;
    if (parts[1] === 'books' && parts[2] === 'adult') return adultBooks(req, res, parts);
    if (parts[1] === 'books') return bookNfts(req, res, parts);
    if (await officeApi.handle(req, res, url, parts)) return;
    if (!lastingSecret && parts[1] === 'account' && (parts[2] === 'wallet' || parts[2] === 'password')) {
      return send(res, 503, { error: 'Signing in with a wallet or a name is not switched on here yet.', reason: 'off' });
    }
    if (await signIns.handle(req, res, parts)) return;
    if (await appLink.handle(req, res, parts)) return;

    if (parts[1] === 'mosaics' && parts.length === 2 && req.method === 'POST') {
      if (tooMany(req)) return send(res, 429, { error: 'Too many games at once. Try again in a minute.' });
      const body = await adultBody(req, res);
      if (!body) return;
      const answers = /** @type {Body} */ (body.answers && typeof body.answers === 'object' ? body.answers : {});
      const site = adultOrigin(req.headers.host);
      const ageGroup = oneOf(AGE_GROUPS, ageBand(typeof answers.ageGroup === 'string' ? answers.ageGroup : null));
      // Only registered players' games are kept (requireAccount). Their tag, number and team come from the account, not the browser.
      const signedIn = await accounts.fromRequest(req);
      if (requireAccount && !signedIn) return send(res, 401, { error: 'Sign in to share your games. Without an account they stay on your device.' });
      if (!['lives', 'dies'].includes(/** @type {string} */ (body.guess))) return send(res, 400, { error: 'A game needs two drawings and a prophecy.' });
      // A continued world grows from a shared game: twice as wide, with drawings twice as big and twice the generations.
      /** @type {Game | null} */
      let parent = null;
      if (body.parent !== undefined) {
        parent = typeof body.parent === 'string' && GAME_ID.test(body.parent) ? await store.getGame(body.parent) : null;
        if (parent && (await hiddenNow()).worlds.has(parent.id)) parent = null; // a world hidden by reports does not grow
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
      const team = oneOf(TEAMS, signedIn?.account.team || body.team);
      // The outcome is decided here, on the server, from the drawings alone (and, for a continued world, how the earlier one ended).
      const color = colorOf(team);
      // A continued world (level 1 and up) always has its end stored, so endOf gives a board here.
      const start = parent ? placeContinued(fromDigits(/** @type {string} */ (endOf(parent))), fromDigits(body.small), fromDigits(body.big), level, color)
        : place(fromDigits(body.small), fromDigits(body.big), color);
      const run = /** @type {FinishedWorld} */ (createWorld(start, size, cap).finish());
      // A wallet is kept with a registered player's game only when the account proved it with a signature (by joining
      // the DAO). Typing someone else's address proves nothing.
      const claimed = account(body.wallet);
      const wallet = requireAccount && claimed && signedIn?.account.wallet === claimed &&
        (await store.getProfile(claimed))?.address === claimed ? claimed : null;
      const tag = signedIn ? signedIn.account.tag : typeof body.tag === 'string' && TAG.test(body.tag) ? body.tag : null;
      // A nickname is kept only for a public profile, and only with the approval the nickname check gave it.
      const publicName = body.public === true ? nicknames.approved(body.name, body.nameToken) : null;
      const userId = signedIn ? signedIn.account.userId : tag && typeof body.userId === 'string' && USER_ID.test(body.userId) && await store.bindUserId(body.userId, tag) ? body.userId : null;
      const token = randomBytes(16).toString('hex');
      /** @type {Omit<Game, 'proof'> & { proof?: string }} */
      const game = {
        id: newGameId(), small: body.small, big: body.big, guess: /** @type {string} */ (body.guess), alive: run.alive, right: (body.guess === 'lives') === run.alive,
        generations: run.gen, levels: mosaic(run), ageGroup, wallet, deleteHash: sha(token), createdAt: now().toISOString(),
        tag, value: oneOf(VALUES, answers.value), crypto: !!wallet, isPublic: !!publicName, publicName,
        parentId: parent ? parent.id : null, level, size, team, userId, end: endState(run),
      };
      game.proof = dayProof(game);
      // Share is a per-result action in the adult game. An age answer is optional.
      const facts = worldFacts(run, start);
      if (signedIn && site && (origin === site || APP_ORIGINS.has(origin))) {
        game.worldFacts = { schema: 1, ...facts };
        if (requireAccount) game.profileVersion = 1;
      }
      const subject = signedIn?.account.subHash;
      if (subject && changing.has(subject)) return send(res, 423, { error: 'Please wait and try again.' });
      if (subject) changing.add(subject);
      try {
        await store.saveGame(/** @type {Game} */ (game), signedIn?.account.id);
      } catch {
        return send(res, 503, { error: 'The game could not be saved right now. It is kept on your device.' });
      } finally { if (subject) changing.delete(subject); }
      // A wallet's last game is all the back office keeps about play: it tells an active member from a sleeping one.
      if (wallet) office.wallets.seen(wallet);
      // Pip's words are optional: if the AI service is off, slow or failing, the browser uses Pip's built-in lines.
      let pip = null;
      if (pipWriter && pipAllowed()) {
        try {
          pip = await pipWriter({
            guess: game.guess, right: game.right, generations: run.gen, ending: run.ending,
            startPopulation: run.startPopulation, population: run.population,
            ageGroup: null, language: typeof body.language === 'string' && Object.hasOwn(LANGUAGES, body.language) ? body.language : 'en',
          }, pipAllowed); // the second check of Pip's words counts in the same daily allowance
        } catch { pip = null; }
      }
      // The world's own facts (how long, how crowded, what was left): measured from the run, never about the player.
      return send(res, 201, { ...publicRow(/** @type {Game} */ (game), await hiddenNow()), deleteToken: token, pip, facts });
    }

    // The gallery, newest first. ?kinds=crypto,public shows only games from wallet players, public profiles, or either.
    // A precise, user-selected cutoff would let callers narrow down a game's time.
    // Only whole days and authenticated cursors are valid public positions.
    if (parts[1] === 'mosaics' && parts.length === 2 && req.method === 'GET') {
      const before = url.searchParams.get('before');
      const position = !before || before === '9999' ? {} : calendarDay(before) ? { before } : cursor.open(before);
      if (!position) return send(res, 400, { error: 'Invalid gallery position.' });
      const kinds = [...new Set((url.searchParams.get('kinds') || '').split(',').filter(k => k === 'crypto' || k === 'public'))];
      const h = await hiddenNow();
      const { games, next } = await galleryPage(store, { ...position, kinds }, h.worlds, () => res.destroyed);
      return send(res, 200, { mosaics: games.map(g => listed(g, h)), next: cursor.seal(next, url.searchParams.get('paging') !== '2') });
    }

    if (parts[1] === 'mosaics' && parts.length === 3) {
      const game = GAME_ID.test(parts[2]) ? await store.getGame(parts[2]) : null;
      if (!game) return send(res, 404, { error: 'No such game.' });
      const h = await hiddenNow(), hidden = h.worlds.get(game.id);
      // A hidden world is shown to nobody but the owner, who decides about it (with the admin token).
      if (req.method === 'GET' && hidden && !isOwner(req)) {
        return send(res, 451, { error: hidden === 'removed' ? 'This world was removed after reports.' : 'This world is hidden while reports about it are looked at.' });
      }
      if (req.method === 'GET') return send(res, 200, full(game, h));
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
        const { subHash, tag } = signedIn.account;
        if (changing.has(subHash)) return send(res, 423, { error: 'Please wait and try again.' });
        changing.add(subHash);
        try { return send(res, 200, { erased: await store.erasePlayer(tag) }); }
        finally { changing.delete(subHash); }
      }
      const tag = String(req.headers['x-player-tag'] || '');
      if (!TAG.test(tag)) return send(res, 400, { error: 'Not a player tag.' });
      // The legacy tag-only request may erase Life games, never an account's arcade scores.
      return send(res, 200, { erased: await store.erasePlayer(tag, { keepArcade: true }) });
    }

    // A player number, handed out before the player is made: 0_123456. Never the same twice.
    if (parts[1] === 'player-ids' && parts.length === 2 && req.method === 'POST') {
      if (tooMany(req)) return send(res, 429, { error: 'Too many requests. Try again in a minute.' });
      if (requireAccount) return send(res, 410, { error: 'Player numbers now come with an account.' });
      return send(res, 201, { id: await store.reserveUserId(now().toISOString()) });
    }

    // adultSurface already verified the destination and request origin. A plain
    // GET reads only a coarse public view and never reserves a turn or money.
    if (url.pathname === '/api/pip/love-pool' && req.method === 'GET') {
      if (url.search) return send(res, 400, { error: 'Unexpected parameters.' });
      return send(res, 200, currentPool());
    }

    // The local FAQ works without sign-in. Live questions require an adult account. A testnet grant is optional.
    if (parts[1] === 'pip' && ['chat', 'credits', 'challenge', 'grant', 'openbank', 'child', 'share', 'chart'].includes(parts[2]) && parts.length === 3 && req.method === 'POST') {
      // Check the destination as well as the browser. The Android app also uses this adult API.
      const site = adultOrigin(req.headers.host);
      if (!site || (origin !== site && !APP_ORIGINS.has(origin))) {
        return send(res, 403, { error: 'Open the chat in the game.' });
      }
      if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) {
        return send(res, 415, { error: 'Expected JSON.' });
      }
      if (url.search || req.headers['x-player-tag']) {
        return send(res, 400, { error: 'Chat does not need account details.' });
      }
      if (tooMany(req)) return send(res, 429, { error: 'Too many messages at once. Try again in a minute.' });
      const body = await adultBody(req, res);
      if (!body) return;
      if (parts[2] === 'openbank') {
        if (body.adult !== true) return send(res, 403, { error: 'Adults only.' });
        if (typeof body.reveal !== 'boolean' || Object.keys(body).length !== 2 ||
            req.headers.authorization || req.headers.cookie) return send(res, 400, { error: 'Unexpected details.' });
        if (!transfer || !body.reveal) return send(res, 200, { available: !!transfer });
        return send(res, 200, { available: true, recipient: transfer.recipient, account: transfer.account });
      }
      if (parts[2] === 'child' || parts[2] === 'share') return withChild(parts[2], req, res, body);
      if (parts[2] === 'chart') return aboutChart(req, res, body);
      return pip.handle(parts[2], req, res, body);
    }

    // ---------- registration: the bot check, Google sign-in, sessions ----------
    // What the browser needs to show the bot check and the sign-in button. Public values only.
    if (parts[1] === 'config' && parts.length === 2 && req.method === 'GET') {
      return send(res, 200, { turnstileSiteKey: turnstile ? turnstile.siteKey : null, googleClientId: google ? google.clientId : null, accountsRequired: requireAccount, ...(firebase && adultOrigin(req.headers.host) ? { firebaseAuth: true } : {}), ...(childOn && adultOrigin(req.headers.host) ? { pipTogether: true } : {}), ...(chartOn && adultOrigin(req.headers.host) ? { pipChart: true } : {}) });
    }
    // The bot check: { token } from Turnstile, or { ai: true } from "See me as an AI instead". Nothing is stored:
    // the verdict comes back signed, and the browser hands it in at registration.
    if (parts[1] === 'human' && parts[2] === 'check' && parts.length === 3 && req.method === 'POST') {
      if (tooMany(req)) return send(res, 429, { error: 'Too many requests. Try again in a minute.' });
      const body = await adultBody(req, res);
      if (!body) return;
      const verdict = body.ai === true ? 'ai' : !turnstile ? 'unchecked' : (await turnstile.passes(body.token)) ? 'possibly-human' : 'unverified';
      return send(res, 200, { verdict, proof: verdicts.seal(verdict, now().getTime()) });
    }
    // A client cannot supply a UID, game account, e-mail, phone number or provider claim.
    if (url.pathname === '/api/account/firebase' || url.pathname === '/api/account/firebase/config' || url.pathname === '/api/account/firebase/delete') {
      if (!firebase || req.method !== 'POST' || url.search) return send(res, 404, { error: 'Not found.' });
      if (!origin || origin !== adultOrigin(req.headers.host) ||
          (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')) {
        return send(res, 403, { error: 'Use the game website to sign in.' });
      }
      if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) return send(res, 415, { error: 'Expected JSON.' });
      if (tooMany(req)) return send(res, 429, { error: 'Too many requests. Try again in a minute.' });
      const body = await adultBody(req, res);
      if (!body) return;
      if (body.adult !== true) return send(res, 403, { error: 'For adults only.' });
      const settings = url.pathname.endsWith('/config');
      const removing = url.pathname.endsWith('/delete');
      if (Object.keys(body).some(k => k !== 'adult' && (settings || (k !== 'credential' && k !== (removing ? 'confirm' : 'human'))))) {
        return send(res, 400, { error: 'Unexpected fields.' });
      }
      if (settings) return send(res, 200, firebase.config);
      if (removing && body.confirm !== true) return send(res, 400, { error: 'Confirm deletion first.' });
      if (typeof body.credential !== 'string') return send(res, 401, { error: 'Please sign in again.' });
      let subject = '', busy = false, subjectBefore = /** @type {string[]} */ ([]);
      try {
        const uid = await firebase.verify(body.credential, { removing, reserve(id) {
          const key = accounts.subHash('firebase:' + firebase.config.projectId + ':' + id);
          if (changing.has(key)) { busy = true; return false; }
          changing.add(key);
          subject = key;
          subjectBefore = accounts.earlierSubHashes('firebase:' + firebase.config.projectId + ':' + id);
          return true;
        } });
        if (busy) return send(res, 423, { error: 'Please wait and try again.' });
        if (!uid || !subject) return send(res, 401, { error: 'Please sign in again.' });
        if (removing) {
          for (const hash of [subject, ...subjectBefore]) if (await theStore.accountBySub(hash)) return send(res, 409, { deleted: false });
          const deleted = await firebase.remove(body.credential);
          return send(res, deleted ? 200 : 502, { deleted });
        }
        const { account, created } = await enterAccount(subject, body.human, 'firebase', subjectBefore);
        const session = await accounts.startSession(account.id);
        return send(res, created ? 201 : 200, { session: session.token, expiresAt: session.expiresAt, tag: account.tag,
          userId: account.userId, human: account.human, created, method: 'firebase' });
      } finally {
        if (subject) changing.delete(subject);
      }
    }
    // Registration and sign-in with Google. The first time, the account is made: a keyed hash of Google's account number,
    // the player's random tag, a new player number, and the bot-check verdict with its time. Then a 30-day session.
    if (parts[1] === 'account' && parts[2] === 'google' && parts.length === 3 && req.method === 'POST') {
      if (tooMany(req)) return send(res, 429, { error: 'Too many requests. Try again in a minute.' });
      if (!google) return send(res, 503, { error: 'Sign-in is not switched on yet.' });
      const body = await adultBody(req, res);
      if (!body) return;
      const claims = await google.verify(body.credential);
      if (!claims) return send(res, 401, { error: 'Google could not confirm this sign-in. Try again.' });
      let entered;
      try { entered = await enterAccount(accounts.subHash(claims.sub), body.human, 'google', accounts.earlierSubHashes(claims.sub)); } catch { return send(res, 409, { error: 'This player is already linked to another account. Make a new player for it.' }); }
      const { account, created } = entered;
      const session = await accounts.startSession(account.id);
      return send(res, created ? 201 : 200, { session: session.token, expiresAt: session.expiresAt, tag: account.tag, userId: account.userId, human: account.human, created });
    }
    // The signed-in account's own record: what is kept about it, nothing more.
    if (parts[1] === 'account' && parts.length === 2) {
      const signedIn = await accounts.fromRequest(req);
      if (!signedIn) return send(res, 401, { error: 'Not signed in.' });
      const a = signedIn.account;
      if (req.method === 'GET') return send(res, 200, { userId: a.userId, human: a.human, humanAt: a.humanAt, mfa: a.mfa, createdAt: a.createdAt, lastAt: a.lastAt });
      // Erasing the account: every game it shared, its player number, its sessions and the account itself, and the
      // DAO profile of the wallet it proved (with a signature, when it joined): erased players are not left listed.
      if (req.method === 'DELETE') {
        if (tooMany(req)) return send(res, 429, { error: 'Too many requests. Try again in a minute.' });
        if (changing.has(a.subHash)) return send(res, 423, { error: 'Please wait and try again.' });
        changing.add(a.subHash);
        try {
          const erased = await store.erasePlayer(a.tag);
          chamber?.forgetAccount(a.id);
          if (a.wallet) chamber?.forgetWallet(a.wallet, now().getTime());
          let dao = false;
          // Older releases allowed more than one login to prove the same
          // wallet. Erasing one login must never erase the other player's DAO.
          if (a.wallet && !await store.hasOtherWalletOwner(a.id, a.wallet)) {
            dao = await store.deleteProfile(a.wallet, { at: now().toISOString(), remember: !!(chain && chain.syncsMembers) });
            await store.forgetWallet(a.wallet);
            if (chain) chain.nudge();
          }
          await store.deleteAccount(a.id);
          pip.erase(a.id);
          office.credentials.remove(a.subHash);
          if (a.wallet) office.wallets.forget(a.wallet);
          // The forum knows the player only by the forum's own number for them; it anonymises that account.
          // If the forum does not answer, its number for the player is kept and tried again (server/forum-erase.js).
          const subject = eraseOnForum && oidcApi ? oidcApi.subjectFor('forum', a.id) : '';
          const forum = subject && eraseOnForum ? await eraseOnForum(subject) : 'off';
          if (forum === 'failed') office.forumErasures.add(subject);
          // The game account is gone; the sign-in Firebase keeps (an email address or phone number) is not, and only
          // its owner can delete it, with a fresh proof. Say so, with the way there, so the game leads straight on.
          const signIn = a.mfa === 'firebase' && firebase ? { signIn: { kept: 'firebase', deleteAt: '/firebase-access.html#delete' } } : {};
          return send(res, 200, { erased, dao, forum, ...signIn });
        } finally { changing.delete(a.subHash); }
      }
    }
    // A single optional snapshot, independent of published worlds and their
    // authoritative counters. Never accept a player number or merge devices.
    if (parts[1] === 'account' && parts[2] === 'device-summary' && parts.length === 3 &&
        (req.method === 'GET' || req.method === 'PUT' || req.method === 'DELETE')) {
      if (tooMany(req)) return send(res, 429, { error: 'Too many requests. Try again in a minute.' });
      const signedIn = await accounts.fromRequest(req);
      if (!signedIn) return send(res, 401, { error: 'Not signed in.' });
      const a = signedIn.account;
      if (req.method === 'GET') return send(res, 200, { summary: readDeviceSummary(a.deviceSummary) });
      let summary = null;
      if (req.method === 'PUT') {
        const input = await adultBody(req, res);
        if (!input) return;
        summary = readDeviceSummary(input);
        if (!summary) return send(res, 400, { error: 'Expected game totals only.' });
        // The player can sign out while a request body is still arriving.
        if ((await accounts.fromRequest(req))?.account.id !== a.id) return send(res, 401, { error: 'Not signed in.' });
      }
      if (changing.has(a.subHash)) return send(res, 423, { error: 'Please wait and try again.' });
      changing.add(a.subHash);
      try {
        await store.saveDeviceSummary(a.id, a.tag, summary);
        return send(res, 200, { summary });
      } catch {
        return send(res, 503, { error: 'The private summary change could not be confirmed.' });
      } finally { changing.delete(a.subHash); }
    }

    // The planets that a player has named. Private: only this account reads them, and nothing counts them.
    if (parts[1] === 'account' && parts[2] === 'planets' && parts.length === 3 &&
        (req.method === 'GET' || req.method === 'PUT' || req.method === 'DELETE')) {
      if (tooMany(req)) return send(res, 429, { error: 'Too many requests. Try again in a minute.' });
      const signedIn = await accounts.fromRequest(req);
      if (!signedIn) return send(res, 401, { error: 'Not signed in.' });
      const a = signedIn.account;
      if (req.method === 'GET') return send(res, 200, { planets: readPlanets(a.planets) });
      let planet = null;
      if (req.method === 'PUT') {
        const input = await adultBody(req, res);
        if (!input) return;
        planet = readPlanet(input);
        if (!planet) return send(res, 400, { error: 'Expected a planet and its name only.' });
      }
      if (changing.has(a.subHash)) return send(res, 423, { error: 'Please wait and try again.' });
      changing.add(a.subHash);
      try {
        // Read again under the lock: another device may have saved one, or the player signed out meanwhile.
        const again = (await accounts.fromRequest(req))?.account;
        if (again?.id !== a.id) return send(res, 401, { error: 'Not signed in.' });
        const kept = readPlanets(again.planets), gone = url.searchParams.get('seed');
        const planets = planet ? withPlanet(kept, planet) : kept.filter((p) => p.seed !== gone);
        if (!planets) return send(res, 409, { error: 'There is no room for another planet.' });
        await store.savePlanets(a.id, a.tag, planets);
        return send(res, 200, { planets });
      } catch {
        return send(res, 503, { error: 'The change to your planets could not be confirmed.' });
      } finally { changing.delete(a.subHash); }
    }

    // Strip historic optional details without deleting worlds or changing DAO
    // membership. No client-supplied tag, wallet or account can select an owner.
    if (parts[1] === 'account' && parts[2] === 'game-details' && parts.length === 3 && req.method === 'DELETE') {
      if (tooMany(req)) return send(res, 429, { error: 'Too many requests. Try again in a minute.' });
      const signedIn = await accounts.fromRequest(req);
      if (!signedIn) return send(res, 401, { error: 'Not signed in.' });
      const { id, tag, subHash } = signedIn.account;
      if (changing.has(subHash)) return send(res, 423, { error: 'Please wait and try again.' });
      changing.add(subHash);
      try {
        const changed = await store.withdrawGameDetails(id, tag);
        if (signedIn.account.wallet) office.wallets.forgetActivity(signedIn.account.wallet);
        return send(res, 200, { changed });
      } catch {
        // A Firestore batch may already have completed. Repeating is safe.
        return send(res, 503, { error: 'Removal could not be confirmed. Please try again.' });
      } finally { changing.delete(subHash); }
    }

    // A copy of everything kept about the signed-in player (GDPR Art. 15 and 20), as one JSON file: the account, every
    // game it shared with the private fields the gallery never shows, and its DAO profile. No hash of a password or of a
    // sign-in is in it: those prove nothing to anyone but this server.
    if (parts[1] === 'account' && ['export', 'worlds', 'profile', 'nft-profile'].includes(parts[2]) && parts.length === 3 && req.method === 'GET') {
      if (tooMany(req)) return send(res, 429, { error: 'Too many requests. Try again in a minute.' });
      const signedIn = await accounts.fromRequest(req);
      if (!signedIn) return send(res, 401, { error: 'Not signed in.' });
      const a = signedIn.account, profile = a.wallet ? await store.getProfile(a.wallet) : null;
      // A signed DAO link is separate from signing in, a Pip grant or a typed address.
      // Keep this draft inside the player's private export. It cannot initiate a mint.
      const linked = !!(requireAccount && a.wallet && profile?.address === a.wallet);
      const summary = gamingProfile(a.gamingTotals, linked);
      if (parts[2] === 'profile') return send(res, 200, summary);
      const wallet = linked && profile ? profile.address : null;
      // A separate projection: the account export is never sent as an NFT draft, and neither can start a mint.
      if (parts[2] === 'nft-profile') return send(res, 200, await accountNftProfile(store, a.tag, wallet, () => res.destroyed));
      if (parts[2] === 'worlds') {
        const request = url.searchParams.getAll('receipts');
        return send(res, 200, await accountWorlds(store, a.tag, wallet, request.length === 1 && request[0] === '1'));
      }
      const scores = await store.arcadeScoresOf(a.id);
      const arcadeScores = Object.fromEntries(Object.entries(scores).filter(([game, score]) => validScore(game, score)));
      return downloadAccount(res, store, a.tag, wallet, { format: 'violent-night-account/v1', exportedAt: now().toISOString(), pipAllowance: pip.balance(a.id, a.mfa), gamingProfile: summary, arcadeScores, deviceSummary: readDeviceSummary(a.deviceSummary), planets: readPlanets(a.planets), ...await exportInvite(store, a, now()), ...await exportVisitorCard(store, a.id),
        account: { userId: a.userId, human: a.human, humanAt: a.humanAt, signsInWith: a.mfa, team: a.team ?? null, wallet: a.wallet ?? null, createdAt: a.createdAt, lastAt: a.lastAt },
        dao: profile && profile.address === a.wallet ? { address: profile.address, handle: profile.handle, name: profile.name, publicKey: safePublicKey(profile.publicKey, profile.address), joinedAt: profile.joinedAt } : null,
        privacy: PRIVACY_CONTACT });
    }
    if (parts[1] === 'session' && parts.length === 2 && req.method === 'DELETE') {
      if (tooMany(req)) return send(res, 429, { error: 'Too many requests. Try again in a minute.' });
      const signedIn = await accounts.fromRequest(req);
      if (signedIn) await store.deleteSession(signedIn.sessionHash);
      return send(res, 204);
    }

    // Is this nickname friendly? The rules first, then ChatGPT when it is switched on. Nothing is stored.
    if (parts[1] === 'nickname' && parts[2] === 'check' && parts.length === 3 && req.method === 'POST') {
      if (tooMany(req)) return send(res, 429, { error: 'Too many requests. Try again in a minute.' });
      const body = await adultBody(req, res);
      if (!body) return;
      const verdict = await nicknames.check(body.name);
      // A nickname that reports hid, or the owner removed, is not approved again while it stays so.
      if (verdict.ok && verdict.name && (await hiddenNow()).names.has(nameKey(verdict.name))) return send(res, 200, { ok: false, reason: 'reported', suggestion: suggestNickname() });
      return send(res, 200, verdict);
    }

    // Pip's games have separate, opt-in personal bests. Only a generated handle and score leave the server.
    if (parts[1] === 'scores') {
      const game = parts[2];
      if (!isScoreGame(game) || url.pathname !== '/api/scores/' + game) return send(res, 404, { error: 'Not found.' });
      if (url.search || req.headers['x-player-tag'] !== undefined || req.headers['x-delete-token'] !== undefined) {
        return send(res, 400, { error: 'Scores do not need player details.' });
      }
      if (req.method === 'GET') {
        // Stores order by best score first, then by tag so ties remain stable.
        const rows = await store.arcadeLeaders(game, 20);
        const players = rows.filter(r => typeof r.tag === 'string' && TAG.test(r.tag) && validScore(game, r.score))
          .slice(0, 20).map(r => ({ handle: handleFor(r.tag), score: r.score }));
        return send(res, 200, { players });
      }
      if (req.method !== 'POST' && req.method !== 'DELETE') return send(res, 405, { error: 'Method not allowed.' });
      // adultSurface already verified any supplied Origin. Even local tools must send one for these writes.
      if (!origin) return send(res, 403, { error: 'Use the adult game to share scores.' });
      if (tooMany(req)) return send(res, 429, { error: 'Too many requests. Try again in a minute.' });
      if (!req.headers.authorization) return send(res, 401, { error: 'Not signed in.' });
      let body;
      if (req.method === 'POST') {
        if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) return send(res, 415, { error: 'Expected JSON.' });
        body = await adultBody(req, res);
        if (!body) return;
      } else if (req.headers['transfer-encoding'] || (req.headers['content-length'] || '0') !== '0') {
        return send(res, 400, { error: 'Remove a score without sending any data.' });
      }
      // Resolve the session after reading the body so a slow upload cannot outlive sign-out.
      const signedIn = await accounts.fromRequest(req);
      if (!signedIn || !accountMethodAllowed(signedIn.account.mfa)) return send(res, 401, { error: 'Not signed in.' });
      const { id, subHash } = signedIn.account;
      if (changing.has(subHash)) return send(res, 423, { error: 'Please wait and try again.' });
      changing.add(subHash);
      try {
        if (req.method === 'DELETE') {
          await store.removeArcadeScore(id, game);
          return send(res, 204);
        }
        // Flaps are replayed in memory. Persist only the resulting score.
        const score = scoreFromEntry(game, body);
        if (score === null || !validScore(game, score)) return send(res, 400, { error: 'Invalid score.' });
        const improved = await store.saveArcadeScore(id, game, score);
        return send(res, 200, { improved });
      } finally { changing.delete(subHash); }
    }

    // The world's best guessers: most wins first, then fewest games. Players appear as name_number: their nickname if their
    // latest game came from a public profile, otherwise a made-up name, and their player number.
    if (parts[1] === 'leaderboard' && req.method === 'GET') {
      const rows = await store.leaderboard(20), h = await hiddenNow();
      return send(res, 200, { players: rows.map((r) => { const { nickname, ...row } = boardRow(r, h); return row; }) });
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

    // ---------- reports: notice and action ----------
    // POST /api/reports { kind: 'world', id } or { kind: 'name', id } (the nickname shown with that game) or
    //   { kind: 'name', handle } (as the leaderboard shows it) or { kind: 'name', visitor } (as the visitors' board does), with reason, note (optional, at most 300 characters) and
    //   goodFaith: true. Answers with a receipt: its number, and where it stands.
    // GET /api/reports/R-ABCD2345 → where one report stands. Anyone holding the number may ask; it says nothing else.
    // For the owner only (x-admin-token: ADMIN_TOKEN): GET /api/reports[?status=open|kept|removed] lists reports by item,
    //   and POST /api/reports/decisions { kind, target, decision: 'keep' | 'remove', statement } records his decision.
    if (parts[1] === 'reports') {
      if (parts.length === 2 && req.method === 'POST') {
        if (tooMany(req)) return send(res, 429, { error: 'Too many requests. Try again in a minute.' });
        const body = await bodyOf(req, res);
        if (!body) return;
        const kind = oneOf(REPORT_KINDS, body.kind), reason = oneOf(REPORT_REASONS, body.reason), note = cleanWords(body.note);
        if (!kind || !reason || note === null || body.goodFaith !== true) {
          return send(res, 400, { error: 'A report needs what it is about, one of the reasons, at most 300 characters of your own words, and your word that you report in good faith.' });
        }
        // What is reported is looked up here, as the game shows it: a world by its ID, a nickname by the game it is shown
        // with or by its line on the leaderboard. Nothing that is not shown to others can be reported.
        const h = await hiddenNow();
        let target = null;
        if (typeof body.id === 'string' && GAME_ID.test(body.id)) {
          const g = await store.getGame(body.id);
          target = !g ? null : kind === 'world' ? g.id : g.isPublic ? g.publicName : null;
        } else if (kind === 'name' && typeof body.handle === 'string' && body.handle.length <= 80) {
          const row = (await store.leaderboard(20)).map((r) => boardRow(r, h)).find((r) => r.handle === body.handle && r.nickname);
          target = row ? row.nickname : null;
        } else if (kind === 'name' && body.visitor !== undefined) target = await visitors.reported(body.visitor);
        if (!target) return send(res, 404, { error: 'There is nothing like that to report.' });
        if (!reportsAllowed(visitor(req)) || !reportsToday('all')) return send(res, 429, { error: `Many reports came from here today. Try again tomorrow, or write to ${PRIVACY_CONTACT.email}.` });
        const reporter = reporterCode(req, kind, target), open = await store.itemReports(kind, target);
        const again = open.find((r) => r.reporter === reporter);
        if (again) return send(res, 200, receipt(again)); // the same person, the same thing, the same day: one report
        /** @type {Report} */
        const report = { id: newRef(), kind, target, reason, note: note || null, reporter, day: now().toISOString().slice(0, 10), createdAt: now().toISOString(), status: 'open', decidedAt: null };
        try { await store.saveReport(report); } catch { report.id = newRef(); await store.saveReport(report); } // a receipt number already taken: one more try
        // Reports from enough different people hide the item until the owner has looked. One he kept counts again from his decision.
        const reporters = new Set([...open.map((r) => r.reporter), reporter]).size, now_ = h.all.get(`${kind}:${target}`);
        if (reporters >= REPORTS_TO_HIDE && (!now_ || now_.state === 'kept')) await moderate({ kind, target, state: 'hidden', since: report.createdAt, statement: null });
        return send(res, 201, receipt(report));
      }
      if (parts.length === 3 && REPORT_REF.test(parts[2]) && req.method === 'GET') {
        const r = await store.getReport(parts[2]);
        return r ? send(res, 200, receipt(r)) : send(res, 404, { error: 'No report with that number. Decided reports are kept for six months.' });
      }
      const forOwner = (parts.length === 2 && req.method === 'GET') || (parts.length === 3 && parts[2] === 'decisions' && req.method === 'POST');
      if (!forOwner) return send(res, 404, { error: 'Not found.' });
      if (!isOwner(req)) return send(res, 403, { error: 'Not allowed.' });
      // The owner's list: every item with reports of the asked status, the most reported first. The reporters' codes stay here.
      if (parts.length === 2 && req.method === 'GET') {
        const status = oneOf(REPORT_STATUSES, url.searchParams.get('status') || 'open');
        if (!status) return send(res, 400, { error: 'status is open, kept or removed.' });
        return send(res, 200, { status, items: await reportDesk.items(status) });
      }
      // The owner's decision about one item: keep it (shown again) or remove it (hidden for good). Its open reports are
      // closed with the same decision, which their senders see when they ask by number. He may also decide unasked.
      const body = await bodyOf(req, res);
      if (!body) return;
      const decided = await reportDesk.decide(body);
      return decided ? send(res, 200, decided) : send(res, 400, { error: 'A decision needs kind, target, decision (keep or remove) and at most 500 characters of reasons.' });
    }

    // Totals for the site owner: who plays, in groups, never per person.
    if (parts[1] === 'stats' && req.method === 'GET') {
      if (!adminToken || !sameSecret(req.headers['x-admin-token'] || '', adminToken)) return send(res, 403, { error: 'Not allowed.' });
      const s = await store.stats();
      return send(res, 200, { games: s.games, ageGroup: s.ageGroup.filter((g) => g.games > 0).sort(byCount('games')), value: s.value.filter((g) => g.games > 0).sort(byCount('games')) });
    }

    // ---------- the ledger: proof that every game was played fairly ----------
    // GET /api/ledger/questions → one line for each question shared with Pip, approved or erased. Fingerprints, no words.
    if (parts[1] === 'ledger' && parts[2] === 'questions' && parts.length === 3 && req.method === 'GET') {
      return send(res, 200, { algorithm: 'pip-ledger/v1', lines: sharedQuestions?.ledger() ?? [] });
    }
    // GET /api/ledger/2026-12-13 → the day's Merkle root (and where it was written on a chain, once it was).
    // GET /api/ledger/proof/L-ABC234 → the path from one game to its day's root.
    if (parts[1] === 'ledger' && req.method === 'GET') {
      try {
        if (parts.length === 3 && calendarDay(parts[2])) {
          const ledger = await ledgerFor(parts[2]);
          const { entries, ...day } = ledger;
          return send(res, 200, { ...day, algorithm: 'violent-night/merkle/v1', anchor: await anchorOf(ledger) });
        }
        if (parts.length === 4 && parts[2] === 'proof') {
          const entry = GAME_ID.test(parts[3]) ? await store.ledgerEntry(parts[3]) : null;
          if (!entry) return send(res, 404, { error: 'No such game in the ledger.' });
          if (entry.id !== parts[3] || !calendarDay(entry.day)) throw new Error('Invalid ledger entry.');
          const day = await ledgerFor(entry.day);
          const index = day.entries.findIndex(e => e.id === entry.id);
          if (index < 0 || day.entries[index].proof !== entry.proof) {
            closedDays.delete(entry.day);
            throw new Error('Ledger entry changed.');
          }
          const path = merklePath(day.entries.map(e => e.proof), index);
          if (!verifyMerklePath(entry.proof, path, day.root)) throw new Error('Invalid receipt.');
          return send(res, 200, { id: entry.id, day: entry.day, proof: entry.proof, root: day.root,
            closed: day.closed, path, anchor: await anchorOf(day) });
        }
      } catch {
        return send(res, 503, { error: 'The ledger could not be verified.' });
      }
      return send(res, 404, { error: 'Not found.' });
    }

    // Where the game stands with the chain: the milestone, and, when connected, the network, operator and last anchor.
    if (parts[1] === 'chain' && parts.length === 2 && req.method === 'GET') {
      return send(res, 200, { milestone: MILESTONE, ...(chain ? chain.status() : { enabled: false }) });
    }

    // ---------- the DAO: opt-in public profiles for wallet players ----------
    if (parts[1] === 'dao') {
      if (parts[2] === 'v1') {
        if (url.search) return send(res, 400, { error: 'Invalid request.' });
        if (req.method === 'GET' && url.pathname === '/api/dao/v1/overview') return send(res, 200, pilotOverview());
        if (req.method === 'GET' && url.pathname === '/api/dao/v1/ballot/results') {
          const result = ballotJournal?.results();
          return result ? send(res, 200, result) : send(res, 404, { error: 'Not found.' });
        }
        const action = parts[4];
        if (req.method !== 'POST' || !['status','challenge','cast','proof'].includes(action) ||
            url.pathname !== '/api/dao/v1/ballot/' + action) return send(res, 404, { error: 'Not found.' });
        if (tooMany(req)) return send(res, 429, { error: 'Please try later.' });
        const input = await adultBody(req, res);
        if (!input) return;
        if (input.adult !== true) return send(res, 403, { error: 'For adults only.' });
        if (!ballots) return action === 'status' ? send(res, 200, { enabled: false }) : send(res, 503, { error: 'Pilot disabled.' });
        const result = await ballots.request(req, action, input);
        return send(res, result.status, result.body);
      }
      if (tooMany(req)) return send(res, 429, { error: 'Too many requests. Try again in a minute.' });
      // Private read. The drawer address is only a consistency check, never a lookup key.
      if (parts[2] === 'membership') {
        if (parts.length !== 3 || req.method !== 'POST') return send(res, 404, { error: 'Not found.' });
        const body = await adultBody(req, res);
        if (!body) return;
        if (body.adult !== true) return send(res, 403, { error: 'For adults only.' });
        if (url.search || Object.keys(body).length !== 2 || !body.address || account(body.address) !== body.address) {
          return send(res, 400, { error: 'Invalid membership request.' });
        }
        const current = async () => (await accounts.fromRequest(req))?.account;
        const owner = await current();
        if (!owner) return send(res, 401, { error: 'Not signed in.' });
        const progress = requireAccount && owner.wallet === body.address &&
          await membershipProgress(store, owner, now().getTime(), current);
        return progress ? send(res, 200, progress) : send(res, 403, { error: 'Membership unavailable.' });
      }
      // 1. The browser asks for the exact words its wallet will sign. A name is included only with its nickname approval.
      if (parts[2] === 'challenge' && parts.length === 3 && (req.method === 'POST' || req.method === 'GET')) {
        // Old installed clients still have the query route. The new app never
        // puts a nickname approval in a URL or retries a POST as a GET.
        const post = req.method === 'POST';
        const input = post ? await adultBody(req, res) : {
          address: url.searchParams.get('address'), action: url.searchParams.get('action'),
          name: url.searchParams.get('name'), nameToken: url.searchParams.get('nameToken'),
        };
        if (!input) return;
        const { address, action } = input;
        if (typeof address !== 'string' || !account(address) || (action !== 'join' && action !== 'leave')) {
          return send(res, 400, { error: 'A challenge needs a wallet address and join or leave.' });
        }
        const named = Object.hasOwn(input, 'name') || Object.hasOwn(input, 'nameToken');
        if (post && (url.search || Object.keys(input).some(k => !['action', 'address', 'name', 'nameToken'].includes(k)) ||
            (named && (action !== 'join' || typeof input.name !== 'string' || typeof input.nameToken !== 'string')))) {
          return send(res, 400, { error: 'Invalid membership request.' });
        }
        const name = action === 'join' ? nicknames.approved(input.name, input.nameToken) : null;
        if (post && named && (!name || name !== input.name)) return send(res, 400, { error: 'Check the public nickname first.' });
        // The challenge belongs to the account that asked for it: only that account can use the signature, so a signature
        // someone was tricked into giving elsewhere cannot tie their wallet to another person's account.
        const asker = await accounts.fromRequest(req);
        if (post && action === 'join' && !asker && (requireAccount || req.headers.authorization)) {
          return send(res, 401, { error: 'Sign in before joining the DAO.' });
        }
        if (challenges.size >= 5000) challenges.delete(/** @type {string} */ (challenges.keys().next().value));
        const nonce = randomBytes(16).toString('hex');
        // The address and the action were both checked just above.
        const issued = now(), expires = issued.getTime() + DAO_CHALLENGE_MS;
        const challenge = /** @type {Challenge} */ ({ address, action, name, nonce, expires, accountId: asker ? asker.account.id : null,
          uri: `https://${officeDomain}/`, issuedAt: issued.toISOString(), expiresAt: new Date(expires).toISOString() });
        challenges.set(nonce, challenge);
        return send(res, 200, { nonce, message: daoMessage(challenge), expiresAt: new Date(challenge.expires).toISOString() });
      }
      // 2. The browser sends back the wallet's signature. The challenge is used up either way.
      /** @type {(address: string, action: string) => Promise<{ challenge: Challenge, publicKey: string } | null>} */
      const signed = async (address, action) => {
        const body = await adultBody(req, res);
        if (!body) return null;
        const challenge = challenges.get(String(body.nonce || ''));
        challenges.delete(String(body.nonce || ''));
        const caller = action === 'join' ? await accounts.fromRequest(req) : null;
        if (!challenge || challenge.expires < now().getTime() || challenge.address !== address || challenge.action !== action
          || (action === 'join' && challenge.accountId !== (caller ? caller.account.id : null))
          || typeof body.publicKey !== 'string' || typeof body.signature !== 'string' || body.publicKey.length > 200 || body.signature.length > 200
          || !verifyWalletSignature({ address, message: daoMessage(challenge), publicKey: body.publicKey, signature: body.signature })) {
          send(res, 403, { error: 'The wallet signature did not match. Ask for a new challenge and sign again.' });
          return null;
        }
        return { challenge, publicKey: /** @type {string} */ (body.publicKey) };
      };
      const h = await hiddenNow();
      /** @param {import('./types.js').Profile} p */
      const shown = (p) => ({ address: p.address, handle: p.handle, name: shownName(p.name, h), joinedAt: p.joinedAt.slice(0, 10) });
      // Join (PUT) or leave (DELETE). The address in the path must be the one the signed challenge was made for.
      if (parts[2] === 'profiles' && parts.length === 4) {
        const address = parts[3], canonical = account(address);
        if (!canonical) return send(res, 400, { error: 'Not a wallet address this game accepts.' });
        if (req.method === 'GET') { const p = await store.getProfile(canonical); return p ? send(res, 200, shown(p)) : send(res, 404, { error: 'This wallet is not in the DAO.' }); }
        if (req.method === 'PUT') {
          const member = await accounts.fromRequest(req);
          if (requireAccount && !member) return send(res, 401, { error: 'Sign in before joining the DAO.' });
          const ok = await signed(address, 'join');
          if (!ok) return;
          const subject = member?.account.subHash;
          if ((subject && changing.has(subject)) || changingWallet.has(canonical)) return send(res, 423, { error: 'Please wait and try again.' });
          if (subject) changing.add(subject);
          changingWallet.add(canonical);
          try {
            // Wait for forgetWallet to finish before accepting a different wallet. A removed
            // public DAO profile alone does not mean the private game links have been erased.
            const current = member ? await store.getAccount(member.account.id) : null;
            if (member && !current) return send(res, 401, { error: 'Not signed in.' });
            if (current?.wallet && current.wallet !== canonical) {
              return send(res, 409, { error: 'One wallet per player. Leave the DAO with your other wallet first.' });
            }
            const before = await store.getProfile(canonical);
            // A previous signed leave may have stopped between deleting
            // membership and clearing the last batch of wallet links.
            if (!before && current?.wallet === canonical) await removeMembership(canonical);
            const profile = { address: canonical, handle: handleFor(sha(canonical).slice(0, 16)), name: ok.challenge.name, publicKey: ok.publicKey, joinedAt: before ? before.joinedAt : now().toISOString() };
            // One wallet, one account: a second login cannot link a wallet another account proved.
            if (current) {
              if (!await store.saveLinkedProfile(current.id, profile)) {
                return send(res, 409, { error: 'This wallet cannot be linked to this account.' });
              }
            } else await store.saveProfile(profile);
            if (chain) chain.nudge();
            return send(res, before ? 200 : 201, shown(profile));
          } finally {
            if (subject) changing.delete(subject);
            changingWallet.delete(canonical);
          }
        }
        if (req.method === 'DELETE') {
          const ok = await signed(address, 'leave');
          if (!ok) return;
          if (changingWallet.has(canonical)) return send(res, 423, { error: 'Please wait and try again.' });
          changingWallet.add(canonical);
          try {
            await removeMembership(canonical);
            return send(res, 204);
          } finally { changingWallet.delete(canonical); }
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
        return send(res, 200, { format: 'violent-night-dao/v1', exportedAt: now().toISOString().slice(0, 10), profiles: profiles.map((p) => ({ ...shown(p), publicKey: safePublicKey(p.publicKey, p.address) })) });
      }
      return send(res, 404, { error: 'Not found.' });
    }

    return send(res, 404, { error: 'Not found.' });
  };

  const files = createFiles({ root: ROOT, publicDir: PUBLIC, firebase, visitorsOpen, notFoundPage });

  const server = http.createServer((req, res) => {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value);
    let url;
    try { url = new URL(/** @type {string} */ (req.url), 'http://localhost'); } catch { res.writeHead(400, { 'content-type': 'text/plain' }); return res.end('Bad request'); }
    if (separatePipSite(req.headers.host)) {
      return send(res, url.pathname.startsWith('/api/') ? 403 : 404, { error: 'Not found.' });
    }
    if (appLink.page(req, res, url)) return;
    const handler = url.pathname.startsWith('/api/') || url.pathname === '/.well-known/openid-configuration' ? api : files;
    handler(req, res, url).catch(() => { if (!res.headersSent) send(res, 500, { error: 'Something went wrong.' }); });
  });
  // Slow senders cannot hold connections open: headers within 15 seconds, the whole request within 30.
  server.headersTimeout = 15_000;
  server.requestTimeout = 30_000;
  server.keepAliveTimeout = 5_000;
  server.on('close', () => { clearInterval(sweep); if (chain) chain.stop(); store.close().catch(() => {}); office.close(); ballotJournal?.close(); });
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
  if (process.env.ADMIN_TOKEN && !adminToken) console.warn('ADMIN_TOKEN is shorter than 24 characters, so /api/stats and the review of reports stay off. Use: openssl rand -hex 32');
  // Registered-only (the default): games and DAO members are kept only for signed-in players. ALLOW_ANONYMOUS_GAMES=1 turns that off.
  // ACCOUNT_SECRET keys the hash of Google account numbers and signs bot-check verdicts: without it accounts would be lost at restart.
  if (process.env.GOOGLE_CLIENT_ID && (process.env.ACCOUNT_SECRET || '').length < 32) throw new Error('GOOGLE_CLIENT_ID needs ACCOUNT_SECRET of at least 32 characters (openssl rand -hex 32).');
  // The back office's database: the money for ChatGPT is counted here, so it must outlive restarts (see server/office.js).
  const { pricesFrom } = await import('./office.js');
  const dollars = (/** @type {string | undefined} */ text, /** @type {number} */ fallback) => { const n = Number(text); return text === undefined ? fallback : /^\d+(?:\.\d+)?$/.test(text) && Number.isFinite(n) ? n : 0; };
  const prices = pricesFrom(process.env.OPENAI_PRICES);
  const officePath = process.env.OFFICE_DB_PATH || path.join(ROOT, 'data', 'office.db');
  const office = createOffice({ dbPath: officePath, prices,
    caps: { voice: dollars(process.env.PIP_VOICE_MONTHLY_USD, DEFAULT_CAPS.voice), guardian: dollars(process.env.GUARDIAN_MONTHLY_USD, DEFAULT_CAPS.guardian), chart: dollars(process.env.PIP_CHART_MONTHLY_USD, DEFAULT_CAPS.chart) } });
  const owners = (process.env.OFFICE_OWNER_WALLETS || '').split(',').map((w) => w.trim()).filter(Boolean);
  const viewers = (process.env.OFFICE_VIEWER_WALLETS || '').split(',').map((w) => w.trim()).filter(Boolean);
  // Leave the guardian disconnected until files can be erased reliably. The previous flag cannot reopen uploads.
  if (process.env.KIDS_POSTCARDS === '1') console.warn('Postcard uploads are disabled. The old KIDS_POSTCARDS setting is ignored.');
  const { priceOf } = await import('./office.js');
  const chatModels = [process.env.OPENAI_MODEL, process.env.PIP_REVIEW_MODEL, process.env.PIP_MEMORY_MODEL];
  const priced = chatModels.every(model => !model || priceOf(model, prices));
  if (!priced || (process.env.GUARDIAN_MODEL && !priceOf(process.env.GUARDIAN_MODEL, prices))) {
    console.warn('An unpriced model is disabled. Check OPENAI_PRICES before enabling it.');
  }
  const pipChat = priced ? createPipChat({ purse: office.purse }) : null;
  const childPriced = [process.env.PIP_CHILD_MODEL || CHILD_MODEL, process.env.PIP_CHILD_CHECK_MODEL || CHILD_CHECK_MODEL].every(model => priceOf(model, prices));
  const pipChild = childPriced ? createPipChild({ purse: office.purse }) : null;
  const chartPriced = [process.env.PIP_CHART_MODEL || CHART_MODEL, process.env.PIP_CHART_CHECK_MODEL || CHART_CHECK_MODEL].every(model => priceOf(model, prices));
  const pipChart = chartPriced ? createPipChart({ purse: office.purse }) : null;
  const sharedQuestions = createSharedQuestions({ dbPath: officePath });
  // The forum's and the wiki's sign-in through the game (deploy/community-setup.sh writes these two settings).
  const { clientsFrom } = await import('./oidc.js');
  const oidcClients = clientsFrom(process.env.OIDC_CLIENTS);
  let oidc = null;
  if (process.env.OIDC_KEY_FILE && oidcClients.length) {
    if ((process.env.ACCOUNT_SECRET || '').length < 32) throw new Error('OIDC_KEY_FILE needs ACCOUNT_SECRET of at least 32 characters (openssl rand -hex 32).');
    oidc = { issuer: process.env.OIDC_ISSUER || `https://${process.env.OFFICE_DOMAIN || 'gameoflife.digital'}`, clients: oidcClients, privateKeyPem: await readFile(process.env.OIDC_KEY_FILE, 'utf8') };
  }
  // Pip as the forum's other voice: the forum's webhook secret, its address, and an API key for the user pip.
  const hookSecret = process.env.COMMUNITY_HOOK_SECRET || '', forumUrl = process.env.FORUM_URL || '', forumKey = process.env.FORUM_API_KEY || '';
  const forumVoice = hookSecret.length >= 32 && /^https:\/\/[a-z0-9.-]+$/.test(forumUrl) && forumKey ? { hookSecret, forumUrl, forumKey,
    categories: (process.env.FORUM_OTHER_VOICE_CATEGORIES || '').split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0) } : null;
  // The DAO's public wallets, made offline (tools/wallets/wallets.py). A file with anything secret in it stops the start.
  const { loadWallets } = await import('./wallets.js');
  const wallets = loadWallets(process.env.WALLETS_FILE);
  // The book NFTs' pass codes, as SHA-256 only (node scripts/book-pass.mjs). No file: no book NFT can be generated.
  const bookPasses = loadBookPasses(process.env.BOOK_PASSES_FILE || '/etc/game/book_passes');
  // The book NFTs' contract, once it exists: the back office checks every mint against the chain (server/book-chain.js).
  const { createMintCheckFromEnv } = await import('./book-chain.js');
  const mintCheck = createMintCheckFromEnv(process.env);
  const { createDaoContractsFromEnv } = await import('./dao-contracts.js');
  const daoContracts = createDaoContractsFromEnv(process.env);
  const { createPracticeChainFromEnv } = await import('./practice-chain.js');
  const practiceChain = createPracticeChainFromEnv(process.env);
  const forumEraseKey = process.env.FORUM_ERASE_API_KEY || '';
  const forumErase = forumEraseKey && /^https:\/\/[a-z0-9.-]+$/.test(forumUrl) ? { forumUrl, key: forumEraseKey } : null;
  const pipLibrary = await openPipLibrary();
  const ballotJournal = process.env.DAO_PILOT_DB ? openBallotJournal(process.env.DAO_PILOT_DB, () => new Date()) : null;
  createServer({ store, chain, adminToken, pipLibrary, pipChat, pipChild, pipChart, sharedQuestions, transfer: projectTransfer(process.env),
    pipGrant: createPipGrant(process.env), pipAllowance: dailyAnswers(process.env), firebase: firebaseAccess(process.env), requireAccount: process.env.ALLOW_ANONYMOUS_GAMES !== '1', office, owners, viewers, guardian: null, postcardsOpen: false, oidc, forumVoice, forumErase, wallets, bookPasses, mintCheck, daoContracts, practiceChain, booksDir: process.env.BOOKS_DIR || '/var/lib/game/books',
    chamberRehearsal: process.env.DAO_REHEARSAL === '1', chamberAuthor: process.env.DAO_AUTHOR_BINDING || '',
    pipCross: process.env.PIP_CROSS === 'passed', ballotJournal, postcardDir: process.env.POSTCARD_DIR || path.join(ROOT, 'data', 'postcards') }).listen(port, '127.0.0.1', () => {
    console.log(`PIP the Bot LLM is running on http://localhost:${port} (storage: ${store.kind}${chain ? `, chain: ${chain.status().chainId}` : ''})`);
    if (chain) chain.start();
  });
}
