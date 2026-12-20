// The DAO's five contracts on the chain (contracts/), as the back office sees them: read-only. The server holds no key
// for them and sends nothing. It reads one block's state, the same height for every query, and says plainly where the
// chain differs from what the Charter needs: a contract whose admin is not the timelock, a token not issued by the
// timelock, inflation above the Charter's 5%, a treasury spending more than its yearly ceiling, or a mainnet.
//
//   DAO_ADDRESSES_FILE  the addresses.json that `node scripts/dao-deploy.mjs plan` wrote (public addresses only)
//   DAO_REST_URL        an HTTPS REST (LCD) address of that chain, which the operator checked
//
// Without DAO_ADDRESSES_FILE the back office says that no contracts are configured.
import { readFileSync } from 'node:fs';

export const CONTRACT_NAMES = /** @type {const} */ (['dao_timelock', 'dao_members', 'dao_assembly', 'dukat_token', 'dukat_vesting']);
/** The networks the trial may use. Anything else is shown as a warning and never as normal. */
export const TESTNETS = Object.freeze(['pion-1']);
const ADDRESS = /^[a-z0-9]{1,20}1[02-9ac-hj-np-z]{38,90}$/;
const CHAIN = /^[A-Za-z0-9._-]{1,64}$/;
const DENOM = /^factory\/[a-z0-9]{1,20}1[02-9ac-hj-np-z]{38,90}\/udukat$/;
const MAX_INFLATION = 0.05;
const PAGE = 30;
const PAGES = 5;

/**
 * @typedef {{ chainId: string, rehearsal: boolean, denom: string,
 *   dao_timelock: string, dao_members: string, dao_assembly: string, dukat_token: string, dukat_vesting: string, dukat_rewards?: string }} DaoAddresses
 * @typedef {Record<string, unknown>} Row
 */

/** @param {unknown} v @returns {Row} */
function row(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('Missing record.');
  return /** @type {Row} */ (v);
}

/**
 * The addresses file, checked: five distinct contract addresses on one chain and the token's own denom.
 * @param {unknown} json @returns {DaoAddresses}
 */
export function parseDaoAddresses(json) {
  const a = row(json);
  if (typeof a.chainId !== 'string' || !CHAIN.test(a.chainId)) throw new Error('addresses.json has no valid chainId.');
  const out = /** @type {Record<string, unknown>} */ ({ chainId: a.chainId, rehearsal: a.rehearsal === true });
  const prefixes = new Set();
  for (const name of CONTRACT_NAMES) {
    const v = a[name];
    if (typeof v !== 'string' || !ADDRESS.test(v)) throw new Error(`addresses.json: ${name} is not a contract address.`);
    prefixes.add(v.slice(0, v.lastIndexOf('1')));
    out[name] = v;
  }
  if (prefixes.size !== 1 || new Set(CONTRACT_NAMES.map((n) => out[n])).size !== CONTRACT_NAMES.length) {
    throw new Error('addresses.json: the five contracts must be distinct and on one chain.');
  }
  if (typeof a.denom !== 'string' || !DENOM.test(a.denom) || a.denom !== `factory/${a.dukat_token}/udukat`) {
    throw new Error('addresses.json: denom must be the token contract’s factory/<token>/udukat.');
  }
  out.denom = a.denom;
  // The rewards contract is made after the five (docs/NEUTRON.md, "The rewards contract"), so it is optional here.
  if (a.dukat_rewards !== undefined) {
    if (typeof a.dukat_rewards !== 'string' || !ADDRESS.test(a.dukat_rewards) || CONTRACT_NAMES.some((n) => out[n] === a.dukat_rewards) ||
        a.dukat_rewards.slice(0, a.dukat_rewards.lastIndexOf('1')) !== [...prefixes][0]) {
      throw new Error('addresses.json: dukat_rewards is not a sixth contract on the same chain.');
    }
    out.dukat_rewards = a.dukat_rewards;
  }
  return /** @type {DaoAddresses} */ (/** @type {unknown} */ (out));
}

/** @param {string} address */
function restBase(address) {
  if (typeof address !== 'string' || !address.startsWith('https://') || /[?#\\\s]/.test(address)) throw new Error('DAO_REST_URL must be an HTTPS address.');
  const url = new URL(address);
  if (!url.hostname || url.username || url.password) throw new Error('DAO_REST_URL must not carry credentials.');
  return url.href.replace(/\/+$/, '');
}

/**
 * One block's view: every query after the header asks for the same height and refuses an answer from another.
 * @param {string} base @param {typeof globalThis.fetch} fetch @param {number} timeoutMs
 */
function heightReader(base, fetch, timeoutMs) {
  let height = '';
  /** @param {string} path @param {boolean} [pin] */
  async function get(path, pin = true) {
    if (pin && !height) throw new Error('Missing height.');
    const res = await fetch(base + path, { signal: AbortSignal.timeout(timeoutMs), redirect: 'error', headers: pin ? { 'x-cosmos-block-height': height } : {} });
    if (!res.ok) throw Object.assign(new Error(`The chain answered ${res.status}.`), { status: res.status });
    if (pin && res.headers.get('x-cosmos-block-height') !== height) throw new Error('The chain answered from another block.');
    return row(await res.json());
  }
  return {
    async header() {
      height = '';
      const info = row((await get('/cosmos/base/tendermint/v1beta1/node_info', false)).default_node_info);
      const latest = await get('/cosmos/base/tendermint/v1beta1/blocks/latest', false);
      const header = row(row(latest.sdk_block ?? latest.block).header);
      const at = typeof header.time === 'string' && header.time.endsWith('Z') ? Math.floor(Date.parse(header.time) / 1000) : NaN;
      if (typeof info.network !== 'string' || info.network !== header.chain_id || !Number.isSafeInteger(at) ||
          typeof header.height !== 'string' || !/^[1-9]\d{0,19}$/.test(header.height)) throw new Error('Invalid block header.');
      height = header.height;
      return { chainId: info.network, height, at };
    },
    /** @param {string} addr */
    info: async (addr) => row((await get('/cosmwasm/wasm/v1/contract/' + encodeURIComponent(addr))).contract_info),
    /** @param {string} addr @param {unknown} query */
    smart: async (addr, query) => (await get('/cosmwasm/wasm/v1/contract/' + encodeURIComponent(addr) + '/smart/' +
      encodeURIComponent(Buffer.from(JSON.stringify(query)).toString('base64')))).data,
    /** @param {string} addr @param {string} denom */
    balance: async (addr, denom) => {
      const coin = row((await get('/cosmos/bank/v1beta1/balances/' + encodeURIComponent(addr) + '/by_denom?denom=' + encodeURIComponent(denom))).balance);
      if (coin.denom !== denom || typeof coin.amount !== 'string' || !/^\d{1,40}$/.test(coin.amount)) throw new Error('Missing balance.');
      return coin.amount;
    },
  };
}

/** @param {unknown} v */
const amount = (v) => (typeof v === 'string' && /^\d{1,40}$/.test(v) ? v : null);
/** @param {unknown} v */
const count = (v) => (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : null);
/** @param {unknown} v */
const text = (v, max = 200) => (typeof v === 'string' ? v.slice(0, max) : null);
/** A Kind or Status as the contracts serialise it: "ordinary", or { "name": … }. @param {unknown} v */
const tagOf = (v) => (typeof v === 'string' ? v : v && typeof v === 'object' ? Object.keys(v)[0] ?? null : null);

/**
 * Pages through a list query, a few pages at most, and keeps the last `keep` rows.
 * @param {(startAfter: number | null) => Promise<unknown>} page @param {number} keep
 */
async function lastRows(page, keep) {
  /** @type {Row[]} */
  let rows = [];
  let after = null;
  for (let i = 0; i < PAGES; i++) {
    const got = await page(after);
    if (!Array.isArray(got)) throw new Error('Expected a list.');
    rows = rows.concat(got.map(row)).slice(-keep);
    if (got.length < PAGE) return { rows, more: false };
    const id = count(row(got[got.length - 1]).id);
    if (id === null) throw new Error('A list row has no id.');
    after = id;
  }
  return { rows, more: true };
}

/**
 * @param {{ addresses: DaoAddresses, restUrl: string, fetch?: typeof globalThis.fetch, now?: () => number, cacheMs?: number, timeoutMs?: number }} o
 */
export function createDaoContracts({ addresses, restUrl, fetch = globalThis.fetch, now = Date.now, cacheMs = 60_000, timeoutMs = 15_000 }) {
  const a = addresses;
  const base = restBase(restUrl);
  /** @type {{ at: number, value: Promise<Record<string, unknown>> } | null} */
  let cache = null;

  async function read() {
    const chain = heightReader(base, fetch, timeoutMs);
    const head = await chain.header();
    /** @type {string[]} */
    const warnings = [];
    if (head.chainId !== a.chainId) warnings.push(`The REST address serves ${head.chainId}, but the contracts were planned for ${a.chainId}.`);
    if (!TESTNETS.includes(head.chainId)) warnings.push(`${head.chainId} is not the approved testnet. Nothing on it is part of the trial.`);
    if (a.rehearsal) warnings.push('Rehearsal clock: a day lasts one minute.');

    /** @type {Record<string, { admin: string | null, codeId: string | null, label: string | null }>} */
    const contracts = {};
    for (const name of CONTRACT_NAMES) {
      const info = await chain.info(a[name]);
      const admin = text(info.admin) || null;
      contracts[name] = { admin, codeId: text(info.code_id, 20), label: text(info.label, 128) };
      if (admin !== a.dao_timelock) warnings.push(`${name}: its admin is ${admin || 'nobody'}, not the timelock, so only the chain’s rules can upgrade it.`);
    }

    const tk = row(await chain.smart(a.dukat_token, { token: {} }));
    const inflation = Number(tk.inflation);
    if (tk.denom !== a.denom) warnings.push('The token contract reports another denom than planned.');
    if (tk.timelock !== a.dao_timelock) warnings.push('The token answers to someone other than the timelock.');
    if (!(inflation >= 0 && inflation <= MAX_INFLATION)) warnings.push('Inflation is outside the Charter’s 0% to 5%.');
    const token = { symbol: text(tk.symbol, 16), denom: a.denom, supply: amount(tk.supply), inflation: text(tk.inflation, 40),
      issueRecipient: text(tk.issue_recipient) || null, yearsSettled: count(tk.years_settled), nextIssueAt: count(tk.next_issue_at), genesis: count(tk.genesis) };

    const treasury = await chain.balance(a.dao_timelock, a.denom);
    const locked = await chain.balance(a.dukat_vesting, a.denom);
    const tl = row(await chain.smart(a.dao_timelock, { config: {} }));
    const year = row(await chain.smart(a.dao_timelock, { year: { denom: a.denom } }));
    const spent = amount(year.spent), ceiling = amount(year.ceiling);
    if (spent !== null && ceiling !== null && BigInt(spent) > BigInt(ceiling)) warnings.push('The treasury spent more this year than its ceiling.');
    if (tl.assembly !== a.dao_assembly || tl.members !== a.dao_members || tl.token !== a.dukat_token || tl.vesting !== a.dukat_vesting) {
      warnings.push('The timelock is wired to other contracts than planned.');
    }
    const queue = await lastRows((after) => chain.smart(a.dao_timelock, { list: { start_after: after, limit: PAGE } }), 10);
    const queued = queue.rows.map((q) => ({ id: count(q.id), proposalId: count(q.proposal_id), kind: tagOf(q.kind),
      actions: Array.isArray(q.actions) ? q.actions.map(tagOf) : [], queuedAt: count(q.queued_at), readyAt: count(q.ready_at), done: q.done === true,
      ready: q.done !== true && (count(q.ready_at) ?? Infinity) <= head.at }));

    const mb = row(await chain.smart(a.dao_members, { config: {} }));
    const total = row(await chain.smart(a.dao_members, { total_weight: {} }));
    const pausedUntil = count(mb.paused_until);
    if (pausedUntil !== null && pausedUntil > head.at) warnings.push('New members are paused.');
    if (mb.timelock !== a.dao_timelock) warnings.push('The member list answers to someone other than the timelock.');

    const as = row(await chain.smart(a.dao_assembly, { config: {} }));
    if (as.timelock !== a.dao_timelock || as.members !== a.dao_members) warnings.push('The Assembly is wired to other contracts than planned.');
    const props = await lastRows((after) => chain.smart(a.dao_assembly, { proposals: { start_after: after, limit: PAGE } }), 10);
    const proposals = props.rows.map((p) => ({ id: count(p.id), kind: tagOf(p.kind), title: text(p.title, 120), status: tagOf(p.status),
      created: count(p.created), endorsements: count(p.endorsements), endorsementsNeeded: count(p.endorsements_needed) }));

    const vs = row(await chain.smart(a.dukat_vesting, { pools: {} }));
    const pools = (Array.isArray(vs.pools) ? vs.pools : []).map(row).map((p) => ({ name: text(p.name, 16), total: amount(p.total), vested: amount(p.vested), claimed: amount(p.claimed) }));

    /** @type {Record<string, unknown> | null} */
    let rewards = null;
    if (a.dukat_rewards) {
      const info = await chain.info(a.dukat_rewards);
      if ((text(info.admin) || null) !== a.dao_timelock) warnings.push('dukat_rewards: its admin is not the timelock.');
      const rc = row(await chain.smart(a.dukat_rewards, { config: {} }));
      const rs = row(await chain.smart(a.dukat_rewards, { state: {} }));
      const apr = Number(rc.apr);
      if (rc.timelock !== a.dao_timelock || rc.denom !== a.denom) warnings.push('The rewards contract answers to another timelock or coin.');
      if (!(apr >= 0 && apr <= MAX_INFLATION)) warnings.push('The validators’ rate is outside 0% to 5%.');
      const runway = rs.runway_years === null ? null : count(rs.runway_years);
      if (runway !== null && runway < 2) warnings.push('The validators’ reserve lasts less than two years: the Charter lets the Assembly start inflation early, or refill it.');
      rewards = { address: a.dukat_rewards, apr: text(rc.apr, 40), yearlyBudget: amount(rc.yearly_budget), reserve: amount(rs.reserve),
        contributors: amount(rs.contributors), promised: amount(rs.promised), totalBonded: amount(rs.total_bonded),
        activeOperators: count(rs.active_operators), paidThisYear: amount(rs.paid_this_year), yearlyNeed: amount(rs.yearly_need), runwayYears: runway };
    }

    return {
      rewards,
      chainId: head.chainId, height: head.height, at: new Date(head.at * 1000).toISOString(), testnet: TESTNETS.includes(head.chainId),
      addresses: Object.fromEntries(CONTRACT_NAMES.map((n) => [n, a[n]])), contracts, token,
      treasury: { balance: treasury, year: count(year.year), spent, ceiling },
      timelock: { queued, more: queue.more },
      members: { count: count(total.weight), founder: text(mb.founder), registrar: text(mb.registrar) || null, dailyCap: count(mb.daily_cap), pausedUntil },
      assembly: { founding: as.founding === true, foundingUntil: count(as.founding_until), proposals, more: props.more },
      vesting: { locked, start: count(vs.start), end: count(vs.end), pools },
      warnings,
    };
  }

  return {
    addresses: a,
    /** A snapshot at most `cacheMs` old; a failed read is not kept. @returns {Promise<Record<string, unknown>>} */
    snapshot() {
      const t = now();
      if (cache && t - cache.at < cacheMs) return cache.value;
      const value = read();
      cache = { at: t, value };
      value.catch(() => { if (cache && cache.value === value) cache = null; });
      return value;
    },
  };
}

/**
 * From the environment, or null when no contracts are configured.
 * @param {Record<string, string | undefined>} env @param {{ fetch?: typeof globalThis.fetch, readFile?: (p: string) => string }} [o]
 */
export function createDaoContractsFromEnv(env, { fetch = globalThis.fetch, readFile = (p) => readFileSync(p, 'utf8') } = {}) {
  if (!env.DAO_ADDRESSES_FILE) return null;
  if (!env.DAO_REST_URL) throw new Error('DAO_ADDRESSES_FILE is set: set DAO_REST_URL to the HTTPS REST address of that chain too.');
  const addresses = parseDaoAddresses(JSON.parse(readFile(env.DAO_ADDRESSES_FILE)));
  return createDaoContracts({ addresses, restUrl: env.DAO_REST_URL, fetch });
}
