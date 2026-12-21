// Public metadata shared by the game and the bookshelf. A failed index cannot turn
// a historical download into the current book. The permanent PDF still has its own URL.
/** @typedef {{ edition: string, date: string, file: string, pages: number, changes: string }} Edition */

/** @param {unknown} data @returns {Edition[]} */
export function bookEditions(data) {
  if (!data || typeof data !== 'object' || !('latest' in data) || !('editions' in data) ||
      !Array.isArray(data.editions) || !data.editions.length) return [];
  const seen = new Set();
  /** @type {Edition[]} */
  const rows = [];
  for (const row of data.editions) {
    if (!row || typeof row.edition !== 'string' || !/^[0-9a-f]{12}$/.test(row.edition) ||
        seen.has(row.edition) || row.file !== 'the-dao-book-' + row.edition + '.pdf' ||
        !Number.isSafeInteger(row.pages) || row.pages < 1 ||
        typeof row.changes !== 'string' || !row.changes.trim() ||
        typeof row.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(row.date) ||
        !Number.isFinite(Date.parse(row.date)) || new Date(row.date).toISOString().slice(0, 10) !== row.date ||
        (rows.length && row.date > rows[rows.length - 1].date)) return [];
    seen.add(row.edition);
    rows.push(row);
  }
  return rows[0].edition === data.latest ? rows : [];
}
