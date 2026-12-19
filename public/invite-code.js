// The only portable game state is a versioned activity and, for the five
// seeded boards, a public starting number. No move, score, identity or URL input.
import { SITE_URL } from './config.js';

/** @typedef {{game:string,seed:number}} InviteBoard */
/** @typedef {{kind:'public'|'offline',board:InviteBoard}|{kind:'private',code:string}} Invitation */

// Fixed order on the wire. Never insert or reorder a game in a published version.
export const INVITE_GAMES = Object.freeze(['games','stars','rocket','flight','ai','music','family','pairs',
  'falling','beat','mail','comet','seed','life','pip']);
/** @param {string} game */
export const seededGame = game => {
  const index = INVITE_GAMES.indexOf(game);
  return index >= 8 && index <= 12;
};

/** @param {unknown} game @param {unknown} seed */
export function isInviteBoard(game,seed) {
  return typeof game === 'string' && INVITE_GAMES.includes(game) && typeof seed === 'number' &&
    Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff && (seed === 0 || seededGame(game));
}

/** @param {string} game @param {number} [seed] @returns {InviteBoard} */
export function inviteBoard(game,seed) {
  const start = seed ?? (seededGame(game) ? Math.floor(Math.random()*0x100000000) : 0);
  if (!isInviteBoard(game,start)) throw new RangeError('Unknown board');
  return {game,seed:start};
}

// No ambiguous I, L, O or U. Last character catches accidental transcription errors.
// It is a check digit only. Anyone can make, copy or replay an offline board.
const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
/** @param {string} digits */
function check(digits) {
  let n = 0;
  for (const digit of digits) n = (n * 17 + alphabet.indexOf(digit)) % 32;
  return alphabet[n];
}
/** @param {InviteBoard} board */
export function offlineCode({game,seed}) {
  if (!isInviteBoard(game,seed)) throw new RangeError('Unknown board');
  let digits = '1'+alphabet[INVITE_GAMES.indexOf(game)];
  if (seededGame(game)) for (let i=6; i>=0; i--) digits += alphabet[(seed >>> (5*i)) & 31];
  const body = digits+check(digits);
  return 'PIP-'+body.slice(0,2)+'-'+(body.length>3 ? body.slice(2,6)+'-' : '')+body.slice(body.length>3 ? 6 : 2);
}
/** @param {string} value @returns {InviteBoard|null} */
function decodeBoard(value) {
  if (!/^PIP-1[0-9A-E]-(?:[0-9A-Z]{4}-[0-9A-Z]{4}|[0-9A-Z])$/.test(value)) return null;
  const digits=value.slice(4).replaceAll('-','');
  if (![...digits].every(ch=>alphabet.includes(ch)) || check(digits.slice(0,-1))!==digits.at(-1)) return null;
  const game=INVITE_GAMES[alphabet.indexOf(digits[1])];
  let seed=0;
  for (const ch of digits.slice(2,-1)) seed=seed*32+alphabet.indexOf(ch);
  return isInviteBoard(game,seed) && offlineCode({game,seed})===value ? {game,seed} : null;
}

const prefix = SITE_URL+'/#join-';
/** @param {InviteBoard} board */
export const publicLink = board => prefix+offlineCode(board);
/** @param {unknown} code @returns {code is string} */
export const validInviteId = code => typeof code==='string' && /^[a-f0-9]{32}$/.test(code);
/** @param {string} code */
export function privateLink(code) {
  if (!validInviteId(code)) throw new RangeError('Unknown invitation');
  return prefix+'v1-'+code;
}

/** Never navigate to a scanned string. Only decode one of our three formats.
 * @param {unknown} value @returns {Invitation|null} */
export function readInvitation(value) {
  if (typeof value !== 'string' || value.length>160) return null;
  const raw=value.trim();
  if (!/^[\x21-\x7e]+$/.test(raw)) return null;
  const online=raw.startsWith(prefix), text=online ? raw.slice(prefix.length) : raw;
  if (online && text.startsWith('v1-') && validInviteId(text.slice(3))) return {kind:'private',code:text.slice(3)};
  const board=decodeBoard(online ? text : text.toUpperCase());
  return board ? {kind:online?'public':'offline',board} : null;
}

/** @param {string} hash @returns {Invitation|null} */
export function invitationFromHash(hash) {
  return hash.startsWith('#join-') ? readInvitation(SITE_URL+'/'+hash) : null;
}
