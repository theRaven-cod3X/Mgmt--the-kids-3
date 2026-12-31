// Finds a birthplace among the towns of bazi-towns.js, on the device. The list is one file, loaded whole and only when a
// grown-up is asked for a place, so no request tells which town was looked for. What is typed is kept nowhere.

/** @typedef {{ name: string, also: string, country: string, state: string, zone: string, longitude: number, size: number }} Town also: the name that matched, when it is another one */
/** @typedef {{ keys: string[], names: string[], country: string, state: string, zone: string, longitude: number, size: number }} Entry */

const LETTERS = /** @type {Record<string, string>} */ ({ ß: 'ss', ø: 'o', ł: 'l', đ: 'd', ð: 'd', þ: 'th', æ: 'ae', œ: 'oe', ı: 'i' });
/** A name without accents, spaces and signs, in small letters. @param {string} name */
export const plainName = (name) => name.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[ßøłđðþæœı]/g, (one) => LETTERS[one]).replace(/[^\p{L}\p{N}]/gu, '');

/** @param {string} text the list as bazi-towns.js writes it @returns {Entry[]} */
export function readTowns(text) {
  return text.trim().split('\n').flatMap((line) => {
    const [head, ...towns] = line.split('|'), [place, zone] = head.split(' '), [country, state = ''] = place.split('-');
    return towns.map((town) => {
      const at = town.lastIndexOf('@'), names = town.slice(0, at).split('/');
      return { keys: names.map(plainName), names, country, state, zone, longitude: Number(town.slice(at + 1, -1)) / 10, size: Number(town.slice(-1)) };
    });
  });
}

/** The towns whose name begins with what was typed: the exact name first, then the biggest.
 * @param {readonly Entry[]} towns @param {string} typed @param {number} [most] @returns {Town[]} */
export function findTowns(towns, typed, most = 8) {
  const key = plainName(typed);
  if (key.length < (/^[a-z]+$/.test(key) ? 2 : 1)) return [];
  /** @type {{ town: Entry, at: number, rank: number }[]} */
  const found = [];
  for (const town of towns) {
    const same = town.keys.indexOf(key), at = same >= 0 ? same : town.keys.findIndex((one) => one.startsWith(key));
    if (at >= 0) found.push({ town, at, rank: (same >= 0 ? 10 : 0) + town.size });
  }
  return found.sort((a, b) => b.rank - a.rank).slice(0, most).map(({ town: { names, country, state, zone, longitude, size }, at }) => ({ name: names[0], also: at ? names[at] : '', country, state, zone, longitude, size }));
}

/** @type {Promise<Entry[]> | undefined} */
let list;
// The name is put together here on purpose: the offline copy keeps every file that a script names, and this one is too big
// to give to everybody. Without a connection the short list of cities is still there.
const FILE = './bazi-towns' + '.js';
/** Every town, loaded once. Rejects without a connection. */
export const allTowns = () => list ??= import(FILE).then((file) => readTowns(file.default)).catch((error) => { list = undefined; throw error; });
