// Player profiles live on this device only. Nothing in here is sent anywhere by this file.
// Several people can share one device: nobody is signed in when the page opens.
import { ageBand, isAdult } from './gate.js';
import { checkPin } from './security.js';
import { playerNumber, savedFriends } from './gallery-order.js';
import { addressLanguage } from './flags.js';

const KEY = 'gol.profiles';
const LANG_KEY = 'gol.lang';
const SEEN_KEY = 'gol.credits';
const THEME_KEY = 'gol.theme';
const MUSIC_KEY = 'gol.musicVolume';
const MUSIC_DEFAULT = 50; // percent
const SLOW_KEY = 'gol.slow'; // Bigger and slower
const BOOK_KEY = 'gol.daoBook'; // the newest edition of the DAO's book this device has seen, so a new one is noticed
const REPORTS_KEY = 'gol.reports'; // receipts of the reports sent from this device, so their senders can ask what was decided
const REPORTS_KEPT = 30;
const COLORS = ['#1F5FA8', '#B5462F', '#3E9B5F', '#E39B1C', '#7A4FA3', '#12305C'];

/**
 * A game as this device keeps it, newest first in the player's list.
 * @typedef {object} GameRecord
 * @property {string} id
 * @property {string} small the drawings, one digit per cell
 * @property {string} big
 * @property {'lives' | 'dies'} guess
 * @property {boolean} right
 * @property {number} generations
 * @property {string} levels the mosaic, one digit per cell
 * @property {string} at when it was played
 * @property {boolean} shared
 * @property {string | null} deleteToken
 * @property {number} level
 * @property {number} size
 * @property {string | null} parent
 * @property {boolean} [parentPublic] only true when the source board was already public
 * @property {string | null} team
 * @property {boolean} [versus] against a human or Pip: never sent
 * @property {import('./duel.js').FoeRecord} [foe] Pip's side of a match
 */
/** @typedef {{ salt: string, hash: string, iterations: number }} PinHash */
/** @typedef {{ fails: number, until: number }} PinLock */
/**
 * One player on this device. The fields after `games` are added later, by the screens that need them.
 * @typedef {object} Player
 * @property {string} id
 * @property {string} tag
 * @property {string | null} name
 * @property {string} color
 * @property {string} kind 'human', 'cat', 'dog', 'snake' or 'mouse'
 * @property {string} gate 'ok' or 'young'
 * @property {string | null} wallet
 * @property {boolean} walletSkipped
 * @property {boolean} share
 * @property {string | null} ageGroup
 * @property {string | null} value
 * @property {boolean} valueAsked
 * @property {boolean} shareValue
 * @property {GameRecord[]} games
 * @property {string[]} [friendNumbers] Public player numbers explicitly saved here. Never part of an account or game upload.
 * @property {string | null} [walletApp]
 * @property {boolean} [walletCustom]
 * @property {string | null} [session]
 * @property {string | null} [sessionUntil] when the session runs out (ISO time)
 * @property {'google' | 'metamask' | 'password' | 'firebase' | null} [signedInWith] how this player signs in to the server
 * @property {'google' | 'metamask' | 'password' | 'firebase' | null} [lastKey] the key used last on this device, so the same account is found again. Never sent.
 * @property {import('./api.js').DaoProfile | null} [dao]
 * @property {{ verdict: string, proof: string | null, at: string }} [humanCheck]
 * @property {boolean} [declaredAi]
 * @property {PinHash} [pin]
 * @property {PinLock} [pinLock]
 * @property {string | null} [nameToken]
 * @property {string | null} [nameRejected]
 * @property {string | null} [userId]
 * @property {string | null} [team]
 * @property {string[]} [values]
 * @property {string | null} [profileType]
 * @property {string[]} [profileTypes]
 * @property {{ step: number, stopped: boolean }} [cryptoQuiz]
 * @property {boolean} [cryptoReady]
 * @property {{ name: string, why: string }} [hero]
 * @property {unknown} [dreams]
 * @property {{ value?: string, ageGroup?: string | null }} [answers] from older versions
 * @property {Record<string, string>} [stickers] Pip's twelve stations: station ('01' to '12') → the world that earned it
 * @property {import('./score-book.js').Results} [arcade] Private best runs, bounded to ten scores per game.
 */
/** @typedef {{ ref: string, at: string, kind: 'world' | 'name' }} ReportReceipt a report sent from this device: its number, when, and what it was about */

/** @typedef {'saved' | 'temporary' | 'failed'} Persistence */
/** @type {Persistence} */
let persistence = 'saved';
/** @type {(status: Persistence) => void} */
let onPersistence = () => {};
/** @type {Map<string, Persistence>} */
const problems = new Map();
/** @type {Map<string, unknown>} */
const pendingPreferences = new Map();

// Report one combined state. Saving a small preference cannot clear a failed profile save.
/** @param {string} key @param {Persistence} status */
function report(key, status) {
  if (status === 'saved') problems.delete(key);
  else problems.set(key, status);
  const next = !problems.size ? 'saved' : [...problems.values()].includes('temporary') ? 'temporary' : 'failed';
  if (next !== persistence) { persistence = next; onPersistence(next); }
  return status === 'saved';
}
/** @param {unknown} error @returns {Persistence} */
function problem(error) {
  return error instanceof ReferenceError || (error instanceof Error && error.name === 'SecurityError') ? 'temporary' : 'failed';
}

/**
 * Use the in-memory preference while its write is pending, including the language and calm mode.
 * @template T
 * @param {string} key
 * @param {T} fallback
 * @returns {T}
 */
function read(key, fallback) {
  if (pendingPreferences.has(key)) return /** @type {T} */ (pendingPreferences.get(key));
  try { return JSON.parse(/** @type {string} */ (localStorage.getItem(key))) ?? fallback; } catch { return fallback; }
}
/** @param {string} key @param {unknown} value */
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch (error) {
    pendingPreferences.set(key, value);
    return report(key, problem(error));
  }
  pendingPreferences.delete(key);
  return report(key, 'saved');
}

const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
/** @type {Player[]} */
let profiles = [];
/** @type {Player | null} */
let current = null; // kept in memory only, so every visit starts signed out
let onLock = () => {};
let snapshot = '[]'; // last readable or successfully saved list, never an attempted write

// Other tabs share the same list, never the active player. A storage event can arrive *after*
// the next click. Read again before every write and PIN check, even when no event has arrived.
// The saved list decides membership. Keep the objects held by open screens and local edits to
// fields the other tab did not change. A changed PIN invalidates the old player reference.
function refresh() {
  let latest;
  /** @type {Player[]} */
  let saved;
  try {
    latest = localStorage.getItem(KEY) ?? '[]';
    if (latest === snapshot) return true;
    saved = JSON.parse(latest);
    // Never replace an unreadable list with an empty one, even on an explicit retry.
    if (!Array.isArray(saved) || saved.some(p => !p || typeof p !== 'object' || Array.isArray(p))) return report(KEY, 'failed');
  } catch (error) { return report(KEY, problem(error)); }
  const before = new Map(/** @type {Player[]} */ (JSON.parse(snapshot)).map((p) => [p.id, p]));
  const local = new Map(profiles.map((p) => [p.id, p]));
  // A full device can leave new profiles and removals in memory. Carry those changes
  // forward, but never re-add a previously saved player that another tab has removed.
  const stored = new Set(saved.map(p => p.id));
  const additions = profiles.filter(p => p.id && !before.has(p.id) && !stored.has(p.id));
  const merged = [];
  for (const next of saved) {
    const old = before.get(next.id), player = local.get(next.id);
    if (!next.id || !old || JSON.stringify(old.pin) !== JSON.stringify(next.pin)) {
      merged.push(next);
      continue;
    }
    if (!player) continue; // removal awaiting a successful write
    for (const key of /** @type {(keyof Player)[]} */ (Object.keys({ ...old, ...next }))) {
      if (JSON.stringify(old[key]) === JSON.stringify(next[key])) continue;
      if (Object.hasOwn(next, key)) Object.assign(player, { [key]: next[key] });
      else delete player[key];
    }
    merged.push(player);
  }
  profiles = merged.concat(additions);
  snapshot = latest;
  if (current && !profiles.includes(current)) { current = null; onLock(); }
  return true;
}

function persist() {
  try {
    const next = JSON.stringify(profiles);
    if (next !== snapshot) localStorage.setItem(KEY, next);
    snapshot = next;
  } catch (error) { return report(KEY, problem(error)); }
  return report(KEY, 'saved');
}
function save() {
  const active = current;
  return refresh() && active === current && persist();
}

// Keep the existing adult-only migration. Reading a current list needs no probe write.
if (refresh()) {
  let migrated = false;
  for (const p of profiles) {
    if (p.ageGroup && ageBand(p.ageGroup) !== p.ageGroup) { p.ageGroup = ageBand(p.ageGroup); migrated = true; } // a senior is an adult now
    const ageGroup = p.ageGroup === undefined ? ageBand(p.answers?.ageGroup) : p.ageGroup;
    if (!isAdult({ gate: p.gate, ageGroup }) || (p.tag && p.ageGroup !== undefined)) continue;
    p.ageGroup = ageGroup; p.tag ||= randomId(); migrated = true;
  }
  if (migrated) persist();
}

globalThis.addEventListener?.('storage', (event) => {
  if (event.key === KEY || event.key === null) refresh();
});

export const store = {
  persistence: () => persistence,
  /** @param {(status: Persistence) => void} callback */
  onPersistence(callback) { onPersistence = callback; },
  retrySave() {
    const ok = save();
    for (const [key, value] of pendingPreferences) write(key, value);
    return ok && persistence === 'saved';
  },
  /** @returns {Player[]} */
  list() { refresh(); return profiles; },
  /** @returns {Player | null} */
  current: () => current,
  /** @param {() => void} callback */
  onLock(callback) { onLock = callback; },
  /** @param {string} id @param {Player} [expected] the same profile whose PIN was checked */
  signIn(id, expected) {
    refresh();
    const found = profiles.find((p) => p.id === id);
    current = found && (!expected || found === expected) ? found : null;
    return current;
  },
  signOut() { current = null; },
  /** Save a public player number only on the current adult profile. Check again
   * after reading concurrent changes, including a changed PIN or deleted player.
   * @param {Player} owner @param {string} number @param {boolean} add */
  setFriend(owner, number, add) {
    if (!refresh() || current !== owner || !isAdult(owner) || !owner.pin || !playerNumber(number)) return false;
    const before = owner.friendNumbers;
    const friends = savedFriends(before);
    if (add) {
      if (number === owner.userId || (friends.size >= 256 && !friends.has(number))) return false;
      friends.add(number);
    } else friends.delete(number);
    if (friends.size) owner.friendNumbers = [...friends];
    else delete owner.friendNumbers;
    if (persist()) return true;
    if (before) owner.friendNumbers = before;
    else delete owner.friendNumbers;
    return false;
  },
  // Hash against a copy. Never clear a newer lockout or accept a removed or changed player
  // when a slow check finishes. Where available, queue simultaneous checks across tabs.
  /** @param {Player} player @param {string} digits */
  async checkPin(player, digits) {
    const session = player.session;
    const verify = async () => {
      refresh();
      if (!profiles.includes(player) || !player.pin || player.session !== session) return { ok: false };
      for (let retry = false; ; retry = true) {
        const attempt = { ...player }, lock = player.pinLock;
        const result = await checkPin(attempt, digits);
        const writable = refresh();
        if (!profiles.includes(player) || player.pin !== attempt.pin || player.session !== session) return { ok: false };
        if (player.pinLock !== lock) {
          // A previous tab's write can reach this tab after the browser hands over the Web Lock.
          // Count a rejected attempt against the updated counter. Never retry a successful check.
          if (!retry && !result.ok) continue;
          return { ok: false, lockedFor: Math.max(0, (player.pinLock?.until || 0) - Date.now()) };
        }
        player.pinLock = attempt.pinLock;
        if (writable) persist();
        return result;
      }
    };
    try {
      const locks = globalThis.window?.navigator?.locks;
      if (locks) return await locks.request(KEY, verify);
    } catch (error) {
      // Sandboxed pages can expose Web Locks while blocking access to them.
      if (!(error instanceof DOMException && error.name === 'SecurityError')) throw error;
    }
    return verify();
  },
  /**
   * @param {string} name
   * @param {string} gate
   * @param {string} [kind]
   * @param {string | null} [ageGroup]
   * @returns {Player}
   */
  create(name, gate, kind = 'human', ageGroup = null) {
    if (!isAdult({ gate, ageGroup })) throw new Error('Only adult players may have profiles.');
    const writable = refresh();
    /** @type {Player} */
    const profile = {
      id: randomId(), // random, not derived from the device: this is not a fingerprint
      tag: randomId(), // random too; sent with shared games so the leaderboard can count wins
      name: name.trim().slice(0, 20) || null,
      color: COLORS[profiles.length % COLORS.length],
      kind, // 'human', 'cat', 'dog', 'snake' or 'mouse': family animals play too
      gate, // only older versions ever saved 'young'
      wallet: null, walletSkipped: false,
      share: false, // opt into sharing choices. Publishing still needs a decision for each result
      ageGroup, // a coarse band such as '25-44'; the birth year is never kept
      value: null, valueAsked: false, shareValue: false, // what matters most, and whether to share it
      games: [],
    };
    profiles.push(profile);
    if (writable) persist();
    current = profile;
    return profile;
  },
  save,
  /** @param {string} id */
  remove(id) {
    const writable = refresh();
    profiles = profiles.filter((p) => p.id !== id);
    if (current?.id === id) current = null;
    if (writable) persist();
  },
  musicVolume() { const v = Number(read(MUSIC_KEY, MUSIC_DEFAULT)); return Number.isFinite(v) ? Math.min(100, Math.max(0, Math.round(v))) : MUSIC_DEFAULT; },
  /** @param {number | string} percent */
  setMusicVolume(percent) { write(MUSIC_KEY, Math.min(100, Math.max(0, Math.round(Number(percent)) || 0))); },
  /** @returns {string | null} */
  theme: () => read(THEME_KEY, /** @type {string | null} */ (null)),
  /** @param {string | null} name */
  setTheme(name) { write(THEME_KEY, name); },
  /** @returns {boolean} */
  creditsSeen: () => read(SEEN_KEY, false),
  markCreditsSeen() { write(SEEN_KEY, true); },
  /** @returns {boolean} */
  slow: () => read(SLOW_KEY, /** @type {boolean} */ (false)) === true,
  /** @param {boolean} on */
  setSlow(on) { write(SLOW_KEY, !!on); },
  /** @returns {ReportReceipt[]} newest first */
  /** @returns {string | null} */
  bookEdition: () => { const e = read(BOOK_KEY, null); return typeof e === 'string' && /^[0-9a-f]{12}$/.test(e) ? e : null; },
  /** @param {string} edition */
  setBookEdition(edition) { write(BOOK_KEY, edition); },
  reports: () => { const list = read(REPORTS_KEY, /** @type {ReportReceipt[]} */ ([])); return Array.isArray(list) ? list.filter((r) => r && typeof r.ref === 'string') : []; },
  /** @param {ReportReceipt} receipt */
  addReport(receipt) { write(REPORTS_KEY, [receipt, ...store.reports().filter((r) => r.ref !== receipt.ref)].slice(0, REPORTS_KEPT)); },
  /** The address (/de/#games) speaks first, then the choice kept here. @returns {string | null} */
  language: () => addressLanguage() || read(LANG_KEY, /** @type {string | null} */ (null)),
  /** @param {string} code */
  setLanguage(code) { write(LANG_KEY, code); },
};
