// The back office's analytics: one read-only answer with what the owner, or a viewer he named, may want to know about
// the game, the DAO, the dukát and the chain. Served at GET /api/office/analytics (server/office-api.js).
//
// What it never does: store anything, write anything, or call out. It only reads what the game already keeps, and
// counts it. Counts about people (members, tags, age groups, NFT requests, postcards) are shown only from minGroup up:
// a smaller count comes back as null, so nobody can be picked out. Counts about worlds (games, ledger days) are shown
// as they are, as the rules ask: collect about worlds, not about people. No network address, no nickname, no account,
// no player number, and no wallet address of a member who did not choose to show their badges. The DAO's own wallets
// (the treasury and the Founder's pools) are public anyway, at /api/dao/wallets.
import { COIN, GENESIS, MONEY, MONEY_BOUNDS, PLAN, genesisPools, planPools, teamOpened, yearlyIssue } from '../public/economy.js';
import { BOOKS } from '../public/config.js';

export const ANALYTICS_FORMAT = 'violent-night-analytics/v1';
// The Founder's pools vest continuously over the founding term, as tools/wallets/manifest.py writes them into the genesis.
export const FOUNDING_TERM = Object.freeze({ start: '2027-04-25T00:00:00.000Z', end: '2030-04-25T00:00:00.000Z' });
export const MAX_DAYS = 90;

/**
 * A count about people, as the analytics show it: 0, or the count once it reaches minGroup; null in between.
 * @param {number} n @param {number} minGroup @returns {number | null}
 */
export const shown = (n, minGroup) => (n === 0 || n >= minGroup ? n : null);

/** @param {Record<string, unknown>} rules */
const plain = (rules) => Object.fromEntries(Object.entries(rules).map(([k, v]) => [k, typeof v === 'bigint' ? v.toString() : Array.isArray(v) ? v.map((x) => (typeof x === 'bigint' ? x.toString() : x)) : v]));

/**
 * @param {object} o
 * @param {import('./types.js').Store} o.store
 * @param {import('./office.js').Office} o.office
 * @param {{ status(): Record<string, unknown> } | null} [o.chain]
 * @param {{ sha256: string, made: string, wallets: unknown[] } | null} [o.wallets]
 * @param {{ latest: string, editions: { edition: string, date: string }[] } | null} [o.bookEditions]
 * @param {() => Promise<Record<string, number>>} o.tagCounts
 * @param {string[]} o.shownBadges wallets whose holders chose to show their badges
 * @param {number} o.minGroup
 * @param {Date} o.now
 * @param {number} [o.days] how many closed UTC days of the ledger to list, 1 to MAX_DAYS
 */
export async function buildAnalytics({ store, office, chain = null, wallets = null, bookEditions = null, tagCounts, shownBadges, minGroup, now, days = 30 }) {
  const span = Math.min(MAX_DAYS, Math.max(1, Math.floor(days) || 30));
  const count = (/** @type {number} */ n) => shown(n, minGroup);

  // ---------- the game: worlds, not people ----------
  const stats = await store.stats();
  const today = now.toISOString().slice(0, 10);
  const ledger = [];
  for (let back = span; back >= 1; back--) {
    const day = new Date(Date.parse(today) - back * 86_400_000).toISOString().slice(0, 10);
    const games = (await store.ledgerDay(day)).length;
    const anchor = await store.getAnchor(day);
    ledger.push({ day, games, anchored: !!anchor, txHash: anchor ? anchor.txHash : null });
  }

  // ---------- the DAO: counts of members, by month joined ----------
  const profiles = await store.listProfiles();
  /** @type {Record<string, number>} */
  const byMonth = {};
  for (const p of profiles) { const m = String(p.joinedAt || '').slice(0, 7); if (/^\d{4}-\d{2}$/.test(m)) byMonth[m] = (byMonth[m] || 0) + 1; }
  const tags = await tagCounts();

  // ---------- the dukát: the genesis, the team's lock, the money rules ----------
  const pools = genesisPools();
  const { team: share, seed } = planPools();
  const opened = teamOpened(now.getTime());

  // ---------- book NFTs: the DAO book's per edition, and every book's, waiting and minted ----------
  const mints = office.mints.list();
  const bookNfts = BOOKS.map((b) => { const of = mints.filter((m) => m.book === b.key); return { book: b.key, asked: count(of.length), minted: count(of.filter((m) => m.status === 'minted').length), branches: count(of.filter((m) => m.parent).length) }; });
  const books = (bookEditions ? bookEditions.editions : []).map((e) => {
    const of = mints.filter((m) => m.book === 'dao' && m.edition === e.edition);
    return { edition: e.edition, date: e.date, asked: count(of.length), minted: count(of.filter((m) => m.status === 'minted').length) };
  });

  const month = now.toISOString().slice(0, 7);
  return {
    format: ANALYTICS_FORMAT,
    generatedAt: now.toISOString(),
    privacy: {
      minGroup,
      rule: `Counts about people are shown only from ${minGroup} up; null means at least 1 and fewer than ${minGroup}. Counts about worlds are shown as they are.`,
      addresses: 'Only the DAO’s own published wallets, and members who chose to show their badges.',
      stored: 'Nothing. These numbers are counted from what the game already keeps, each time they are asked for.',
    },
    game: {
      games: stats.games,
      ageGroups: stats.ageGroup.filter((g) => g.games > 0).map((g) => ({ value: g.value, games: count(g.games) })),
      values: stats.value.filter((g) => g.games > 0).map((g) => ({ value: g.value, games: count(g.games) })),
      ledger,
      ledgerGames: ledger.reduce((s, d) => s + d.games, 0),
      anchoredDays: ledger.filter((d) => d.anchored).length,
    },
    dao: {
      members: count(profiles.length),
      joinedByMonth: Object.keys(byMonth).sort().map((m) => ({ month: m, members: count(byMonth[m]) })),
      leaversWaiting: count((await store.listLeavers()).length),
      tags: Object.fromEntries(Object.entries(tags).map(([t, n]) => [t, count(n)])),
      badgesShown: shownBadges,
    },
    token: {
      coin: { name: COIN.name, symbol: COIN.symbol, denom: COIN.denom, decimals: COIN.decimals },
      supplyAtGenesis: GENESIS.supply.toString(),
      pools: Object.fromEntries(Object.entries(pools).map(([k, v]) => [k, v.toString()])),
      team: { share: share.toString(), seed: seed.toString(), opened: opened.toString(), locked: (share - opened).toString(),
        opens: new Date(PLAN.opens).toISOString(), turns: new Date(PLAN.turns).toISOString(), ends: new Date(PLAN.ends).toISOString() },
      issuePerYear: yearlyIssue(GENESIS.supply).toString(),
      money: plain(/** @type {Record<string, unknown>} */ ({ ...MONEY })),
      moneyBounds: plain(/** @type {Record<string, unknown>} */ ({ ...MONEY_BOUNDS })),
      onChain: false, // the dukát has no chain yet (docs/CHAIN.md): these are the genesis numbers, not balances
    },
    wallets: wallets ? { sha256: wallets.sha256, made: wallets.made, count: wallets.wallets.length, wallets: wallets.wallets } : null,
    chain: chain ? chain.status() : { enabled: false },
    books,
    bookNfts,
    money: { ...office.usage.summary(month), status: [office.purse.status('voice'), office.purse.status('guardian'), office.purse.status('chart')] },
    postcards: Object.fromEntries(Object.entries(office.postcards.counts().reduce((/** @type {Record<string, number>} */ out, c) => {
      out[c.status] = (out[c.status] || 0) + Number(c.n);
      return out;
    }, {})).map(([status, n]) => [status, count(n)])),
  };
}
