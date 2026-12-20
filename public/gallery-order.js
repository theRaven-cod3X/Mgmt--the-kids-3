// Public player numbers come only from the public gallery. A nickname, team,
// wallet, invite URL or another PIN-locked profile is never a friend match.
/** @typedef {'all'|'mine'|'friends'|'others'} Scope */
/** @typedef {{id:string, at?:string, levels?:string, versus?:boolean, generations?:number, createdAt?:string, name?:string|null, userId?:string|null}} Picture */
/** @param {unknown} value */
export function playerNumber(value) {
  return typeof value === 'string' && /^\d{1,6}_\d{6}$/.test(value) ? value : null;
}

/** @param {Picture} picture */
export function publicNumber(picture) {
  return !picture.at && picture.createdAt && picture.name?.trim() ? playerNumber(picture.userId) : null;
}

/** @param {unknown} numbers */
export function savedFriends(numbers) {
  const clean = new Set(/** @type {string[]} */([]));
  if (Array.isArray(numbers)) for (const value of numbers) {
    const id = playerNumber(value);
    if (id) clean.add(id);
  }
  return clean;
}

/** Only sort the loaded pages. Keep the server’s order for games on the same
 * public day and prefer the local version when a player has shared a game.
 * @template {Picture} T
 * @param {readonly T[]} local Only the active player's own games
 * @param {readonly T[]} online
 * @param {string|null|undefined} owner
 * @param {ReadonlySet<string>} friends
 * @param {string} order */
export function gameGroups(local, online, owner, friends, order) {
  const seen = new Set();
  /** @type {{game:T,scope:Exclude<Scope,'all'>,when:string}[]} */
  const rows = [];
  /** @param {T} game @param {boolean} device */
  function add(game, device) {
    if (!game.levels || (!device && game.versus) || seen.has(game.id)) return;
    seen.add(game.id);
    const id = device ? null : publicNumber(game);
    const scope = device || (id && id === owner) ? 'mine' : id && friends.has(id) ? 'friends' : 'others';
    rows.push({ game, scope, when: game.at || game.createdAt || '' });
  }
  for (const game of local) add(game, true);
  for (const game of online) add(game, false);
  return rows.sort((a, b) => {
    if (order === 'generations') {
      const byCount = (b.game.generations || 0) - (a.game.generations || 0);
      if (byCount) return byCount;
    }
    const byTime = a.when === b.when ? 0 : a.when < b.when ? -1 : 1;
    return order === 'oldest' ? byTime : -byTime;
  });
}
