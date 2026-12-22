// Read-only, initial-state checks for the five-contract Neutron trial.
import { isDeepStrictEqual } from 'node:util';
import { GENESIS, MONEY, PLAN, planPools } from '../public/economy.js';
import { RULES } from '../public/governance.js';

/**
 * @typedef {Record<string, unknown>} Row
 * @typedef {{ network: () => Promise<{chainId:string, at:number, height:string}>,
 *   contract: (addr:string) => Promise<Row>, code: (id:string) => Promise<Row>,
 *   smart: (addr:string, query:unknown) => Promise<Row>, balance: (addr:string, denom:string) => Promise<string> }} Reader
 */
/** @param {unknown} v @returns {Row} */
function row(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw Error('Missing record.');
  return /** @type {Row} */ (v);
}

/** @param {string} address */
export function endpoint(address) {
  if (typeof address !== 'string' || !address.startsWith('https://') || /[?#\\\s]/.test(address)) throw Error('Expected a public HTTPS address.');
  const url = new URL(address);
  if (!url.hostname || url.username || url.password) throw Error('Use an endpoint without credentials.');
  return url.href.replace(/\/+$/, '');
}

/** Each query after the header must be served from the same block.
 * @param {string} rest @returns {Reader} */
export function restClient(rest) {
  const base = endpoint(rest);
  let height = '';
  /** @param {string} path @param {boolean} [pin] */
  async function get(path, pin = true) {
    if (pin && !height) throw Error('Missing height.');
    const response = await fetch(base + path, { signal: AbortSignal.timeout(15_000), redirect: 'error',
      headers: pin ? { 'x-cosmos-block-height': height } : {} });
    if (!response.ok || (pin && response.headers.get('x-cosmos-block-height') !== height)) throw Error('Unconfirmed height.');
    return row(await response.json());
  }
  return {
    async network() {
      height = '';
      const info = row((await get('/cosmos/base/tendermint/v1beta1/node_info', false)).default_node_info);
      const latest = await get('/cosmos/base/tendermint/v1beta1/blocks/latest', false);
      const header = row(row(latest.sdk_block ?? latest.block).header);
      const at = typeof header.time === 'string' && header.time.endsWith('Z') ? Math.floor(Date.parse(header.time) / 1000) : NaN;
      if (typeof info.network !== 'string' || info.network !== header.chain_id || !Number.isSafeInteger(at) ||
          typeof header.height !== 'string' || !/^[1-9]\d{0,19}$/.test(header.height)) throw Error('Invalid header.');
      height = header.height;
      return { chainId: info.network, at, height };
    },
    contract: async addr => row((await get('/cosmwasm/wasm/v1/contract/' + encodeURIComponent(addr))).contract_info),
    code: async id => row((await get('/cosmwasm/wasm/v1/code/' + encodeURIComponent(id))).code_info),
    smart: async (addr, query) => {
      const suffix = encodeURIComponent(Buffer.from(JSON.stringify(query)).toString('base64'));
      return row((await get('/cosmwasm/wasm/v1/contract/' + encodeURIComponent(addr) + '/smart/' + suffix)).data);
    },
    balance: async (addr, denom) => {
      const coin = row((await get('/cosmos/bank/v1beta1/balances/' + encodeURIComponent(addr) + '/by_denom?denom=' + encodeURIComponent(denom))).balance);
      if (coin.denom !== denom || typeof coin.amount !== 'string') throw Error('Missing requested balance.');
      return coin.amount;
    },
  };
}

const lockRules = {
  delay_ordinary_days: RULES.executionDelayDays.ordinary, delay_charter_days: RULES.executionDelayDays.charter,
  spend_delay_days: MONEY.spendDelayDays, yearly_spend_share: String(MONEY.yearlySpendShare), big_spend_share: String(MONEY.bigSpendShare),
};
// CosmWasm Decimal truncates the ratio to eighteen places.
const twoThirds = '0.666666666666666666';
const voteRules = {
  opinion_days: RULES.opinionDays, voting_days: RULES.votingPeriodDays, charter_gap_days: RULES.charterGapDays,
  quorum: Object.fromEntries(Object.entries(RULES.quorum).map(([k, v]) => [k, String(v)])),
  majority: { ordinary: String(RULES.majority.ordinary), charter: twoThirds, recall: twoThirds },
  initiative_share: String(RULES.initiativeShare), initiative_minimum: RULES.initiativeMinimum,
};

/** @param {Reader} client @param {import('./dao-deploy.mjs').Addresses} a @param {number} at */
export async function checkInitialState(client, a, at) {
  const wrong = [];
  const day = a.rehearsal ? 60 : 86_400;
  const tl = await client.smart(a.dao_timelock, { config: {} });
  const mb = await client.smart(a.dao_members, { config: {} });
  const assembly = await client.smart(a.dao_assembly, { config: {} });
  const tk = await client.smart(a.dukat_token, { token: {} });
  const vs = await client.smart(a.dukat_vesting, { pools: {} });
  const genesis = tk.genesis;
  if (typeof genesis !== 'number' || !Number.isSafeInteger(genesis) || genesis <= 0 || genesis > at || tl.started !== genesis) {
    return ['Invalid or inconsistent genesis time.'];
  }
  if ([tl, mb, assembly, vs].some(config => config.day_secs !== day)) wrong.push('Unexpected rehearsal or normal clock.');
  if (tl.assembly !== a.dao_assembly || tl.members !== a.dao_members || tl.token !== a.dukat_token || tl.vesting !== a.dukat_vesting ||
      !isDeepStrictEqual(tl.rules, lockRules) || !isDeepStrictEqual(tl.approved_code, [])) wrong.push('Timelock wiring, delays, spending policy or migration list differs.');
  if (mb.timelock !== a.dao_timelock || mb.founder !== a.founder || mb.registrar !== a.registrar || mb.paused_until !== null ||
      mb.daily_cap !== a.dailyCap || mb.maturity_days !== RULES.maturityDays || mb.members !== a.initial.length) wrong.push('Member roles, count, maturity or registration settings differ.');
  for (const addr of a.initial) {
    const member = await client.smart(a.dao_members, { member: { addr } });
    const details = await client.smart(a.dao_members, { member_info: { addr } });
    if (member.weight !== 1 || details.by_registrar !== false || details.joined_at !== 0) {
      wrong.push('Initial voter or one-member weighting differs.');
      break;
    }
  }
  if (assembly.timelock !== a.dao_timelock || assembly.members !== a.dao_members || assembly.founder !== a.founder ||
      assembly.founding_until !== a.foundingUntil || assembly.founding !== (at < a.foundingUntil) ||
      !isDeepStrictEqual(assembly.rules, voteRules)) wrong.push('Assembly roles, voting rules or handover differ.');
  if (tk.denom !== a.denom || tk.symbol !== a.symbol || tk.timelock !== a.dao_timelock || tk.vesting !== a.dukat_vesting ||
      tk.supply !== String(GENESIS.supply) || tk.inflation !== String(MONEY.inflation) || tk.years_settled !== 0 ||
      tk.issue_recipient !== null || tk.next_issue_at !== genesis + 365 * day) wrong.push('Token identity, issuer, supply or issuance schedule differs.');
  if (await client.balance(a.dao_timelock, a.denom) !== a.genesis.treasury) wrong.push('Treasury balance differs from 80%.');
  if (await client.balance(a.dukat_vesting, a.denom) !== a.genesis.locked) wrong.push('Vesting balance differs from 20%.');
  const { team: total, seed, later } = planPools();
  // The Charter's calendar in seconds. A rehearsal counts the same days from its own start, a minute each.
  const day0 = (/** @type {number} */ ms) => a.rehearsal ? genesis + (ms - PLAN.opens) / 86_400_000 * day : ms / 1000;
  const [start, turn, end] = [PLAN.opens, PLAN.turns, PLAN.ends].map(day0);
  if (vs.denom !== a.denom || vs.start !== start || vs.turn !== turn || vs.end !== end ||
      !Array.isArray(vs.pools) || vs.pools.length !== 1) {
    wrong.push('Wrong vesting denom, dates or pool count.');
    return wrong;
  }
  const part = (/** @type {number} */ from, /** @type {number} */ to, /** @type {bigint} */ share) =>
    at >= to ? share : at <= from ? 0n : share * BigInt(Math.floor((at - from) / day)) / BigInt((to - from) / day);
  const pool = row(vs.pools[0]);
  if (pool.name !== 'team' || pool.beneficiary !== a.beneficiaries.team || pool.total !== String(total) || pool.seed !== String(seed) ||
      pool.claimed !== '0' || pool.vested !== String(part(start, turn, seed) + part(turn, end, later))) {
    wrong.push('The team’s recipient, amounts or claim state differ.');
  }
  return wrong;
}
