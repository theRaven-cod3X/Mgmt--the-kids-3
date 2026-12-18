// SQLite and Firestore both sort by time, then by game ID, newest first.
// A cursor is a position, never a permission. It need not refer to a game that still exists.
import { setImmediate } from 'node:timers/promises';

/** @typedef {import('./types.js').Game} Game */
/** @typedef {import('./types.js').GameCursor} GameCursor */
/** @typedef {import('./types.js').Store} Store */

/** @param {string | null} value */
export function pagePosition(value) {
  if (!value || value === '9999') return {};
  const match = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z)(?:~(L-[A-Z2-9]{6}))?$/.exec(value);
  if (!match) return null;
  const [, createdAt, id] = match;
  const date = new Date(createdAt);
  if (!Number.isFinite(date.getTime()) || date.toISOString() !== createdAt) return null;
  // Older installed clients may already have a timestamp-only gallery link.
  return id ? { after: { createdAt, id } } : { before: createdAt };
}

/** @param {GameCursor} g */
export const cursorFor = g => g.createdAt + '~' + g.id;

/** @param {GameCursor} game @param {GameCursor} position */
export const older = (game, position) => game.createdAt < position.createdAt ||
  (game.createdAt === position.createdAt && game.id < position.id);

/** Read one batch at a time. Stop if the client leaves. Refuse a stalled cursor
 * instead of silently publishing a truncated export or reading the same page forever.
 * @param {(after?: GameCursor) => Promise<Game[]>} read
 * @param {number} size @param {() => boolean} stopped @param {GameCursor} [after] */
export async function* gamePages(read, size, stopped, after) {
  while (!stopped()) {
    const rows = await read(after);
    if (stopped() || !rows.length) return;
    if (rows.length > size) throw new Error('Invalid game page.');
    let previous = after;
    for (const row of rows) {
      if (previous && !older(row, previous)) throw new Error('Invalid game page.');
      previous = row;
    }
    const last = rows[rows.length - 1];
    after = { createdAt: last.createdAt, id: last.id };
    yield rows;
    if (rows.length < size) return;
    // SQLite resolves immediately. Let socket close events and other requests run.
    await setImmediate();
  }
}

/** Collect one extra visible row so the final page never offers an empty next page.
 * Only visible IDs can appear in the cursor, even when a whole batch is hidden.
 * @param {Store} store @param {import('./types.js').GameQuery} query
 * @param {ReadonlyMap<string, string>} hidden @param {() => boolean} stopped */
export async function galleryPage(store, query, hidden, stopped) {
  const size = 24;
  const read = (/** @type {GameCursor | undefined} */ after) => store.listGames({ ...query, after, limit: size + 1 });
  /** @type {Game[]} */
  let games = [];
  for await (const batch of gamePages(read, size + 1, stopped, query.after)) {
    // Moderation may have hidden a previous row while we awaited this read.
    games = games.concat(batch).filter(g => !hidden.has(g.id));
    if (games.length > size) return { games: games.slice(0, size), next: cursorFor(games[size - 1]) };
  }
  // The final read may have been empty.
  return { games: games.filter(g => !hidden.has(g.id)), next: null };
}
