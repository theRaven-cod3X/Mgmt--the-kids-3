// What was reported and what the owner decided (the DSA's notice and action, Art. 16), in one place for its two doors:
// the API with ADMIN_TOKEN (/api/reports in server.js) and the back office (/api/office/reports in office-api.js).
import { LANTERN_ID, REPORT_KINDS, REPORT_STATEMENT_MAX, cleanWords } from '../public/reports.js';

/** @typedef {import('./types.js').Report} Report */
/** @typedef {import('./types.js').Moderation} Moderation */
/** @typedef {{ ref: string, reason: string, note: string | null, receivedAt: string, decidedAt: string | null }} Notice one report, without its sender's code */
/** @typedef {{ kind: Moderation['kind'], target: string, state: Moderation['state'] | 'shown', statement: string | null, reporters: number, reports: Notice[] }} ReportedItem */
/** @typedef {{ size: number, right: boolean, levels: string, big: string } | { ground: string, name: string | null }} Picture a reported world, as the gallery draws it, or the finished ground of a lantern world */

const GAME_ID = /^L-[A-Z2-9]{6}$/;
const DESK_ITEMS = 50; // items of each list that the back office is given at once, with their pictures

/**
 * @param {object} o
 * @param {import('./types.js').Store} o.store
 * @param {() => Promise<{ all: Map<string, Moderation> }>} o.hiddenNow what is hidden, kept or removed now
 * @param {(m: Moderation) => Promise<void>} o.moderate writes a decision down and applies it at once
 * @param {() => Date} o.now
 */
export function createReportDesk({ store, hiddenNow, moderate, now }) {
  /** Every item with reports of one status, the most reported first. The reporters' codes stay here.
   * @param {Report['status']} status @returns {Promise<ReportedItem[]>} */
  async function items(status) {
    const { all } = await hiddenNow();
    /** @type {Map<string, { item: ReportedItem, codes: Set<string> }>} */
    const found = new Map();
    for (const r of await store.listReports({ status, limit: 1000 })) {
      const key = `${r.kind}:${r.target}`, m = all.get(key);
      const entry = found.get(key) || { item: { kind: r.kind, target: r.target, state: m ? m.state : 'shown', statement: m ? m.statement : null, reporters: 0, reports: [] }, codes: new Set() };
      found.set(key, entry);
      entry.item.reporters = entry.codes.add(r.reporter).size;
      entry.item.reports.push({ ref: r.id, reason: r.reason, note: r.note, receivedAt: r.createdAt, decidedAt: r.decidedAt });
    }
    return [...found.values()].map(({ item }) => item).sort((a, b) => b.reporters - a.reporters);
  }
  /** The world's picture, or null when its maker has erased it. @param {{ kind: string, target: string }} item @returns {Promise<Picture | null>} */
  async function picture({ kind, target }) {
    if (kind === 'world' && LANTERN_ID.test(target)) { const w = await store.getLantern(target); return w && { ground: w.picture, name: w.name }; }
    const game = kind === 'world' ? await store.getGame(target) : null;
    return game && { size: game.size, right: game.right, levels: game.levels, big: game.big };
  }
  /** @template {{ kind: string, target: string }} T @param {T[]} list */
  const drawn = (list) => Promise.all(list.slice(0, DESK_ITEMS).map(async (item) => ({ ...item, world: await picture(item) })));

  return {
    items,
    /** What the back office shows: the items that wait for the owner, and his decisions, the newest first. */
    async desk() {
      const open = await items('open'), waiting = new Set(open.map((i) => `${i.kind}:${i.target}`));
      const decided = [...(await hiddenNow()).all.values()].filter((m) => m.state !== 'hidden' && !waiting.has(`${m.kind}:${m.target}`)).sort((a, b) => b.since.localeCompare(a.since));
      return { counts: { open: open.length, decided: decided.length }, open: await drawn(open), decided: await drawn(decided) };
    },
    /** Keep an item (shown again) or remove it (hidden for good). A lantern world can also stay flagged as sensitive. Its open reports are closed with the same decision,
     * which their senders see when they ask by number. The owner may also decide unasked. Null for a decision that is
     * not one. @param {Record<string, unknown>} body */
    async decide(body) {
      const kind = REPORT_KINDS.find((k) => k === body.kind), statement = cleanWords(body.statement, REPORT_STATEMENT_MAX);
      const target = typeof body.target === 'string' && (kind === 'world' ? GAME_ID.test(body.target) || LANTERN_ID.test(body.target) : body.target.length >= 1 && body.target.length <= 40) ? body.target : null;
      if (!kind || !target || statement === null || !(body.decision === 'keep' || body.decision === 'remove' || (body.decision === 'flag' && LANTERN_ID.test(target)))) return null;
      const at = now().toISOString(), state = body.decision === 'keep' ? 'kept' : body.decision === 'flag' ? 'flagged' : 'removed';
      const reports = await store.decideReports(kind, target, state === 'removed' ? 'removed' : 'kept', at); // a flagged world stays too
      await moderate({ kind, target, state, since: at, statement: statement || null });
      return { kind, target, state, decidedAt: at, reports };
    },
  };
}
