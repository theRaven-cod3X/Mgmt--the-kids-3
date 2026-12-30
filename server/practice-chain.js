// The practice chain (tools/dukat-chain) as the back office sees it: read-only. It asks a dukatd node on this same
// computer, over the node's local RPC, and every answer comes from one block. The server holds no key for the chain
// and sends nothing to it. The coins are test coins.
//
//   DUKAT_RPC_URL  the node's RPC on this computer, for example http://127.0.0.1:26657. Unset: nothing is asked.
//
// worlds() lists the chain's worlds for the community page (server/community.js).
import { all, one, readFields, Writer } from './cosmos/proto.js';

/** @typedef {import('./cosmos/proto.js').ProtoField} ProtoField */
/** @typedef {Record<string, unknown>} Row */

// The three contracts of the first block. Their addresses follow from the order they are made in
// (tools/dukat-chain/app/contracts.go), so they are the same on every workshop.
export const MEMBERS = 'dukat14hj2tavq8fpesdwxxcu44rty3hh90vhujrvcmstl4zr3txmfvw9sr9mr69';
export const ASSEMBLY = 'dukat1nc5tatafv6eyq7llkr2gv50ff9e22mnf70qgjlv737ktmt4eswrq0s7pcr';
export const TIMELOCK = 'dukat17p9rzwnnfxcjp32un9ug7yhhzgtkhvl9jfksztgw5uh69wac2pgshtqy38';
const DENOM = 'udukat';
const WORKSHOP = /^dukat-workshop-[A-Za-z0-9-]{1,40}$/;
const NETWORK = 4; // validators; public/consensus.js, KEEPING.minValidators
const QUIET_SECONDS = 60; // a block comes about every five seconds
const PAGE = 30, PAGES = 5;
const WORLD_PAGE = 100; // as many as the chain gives at once
const BONDED = 3n;
const EMPTY = Buffer.alloc(0);

/** Only a node on this computer: its RPC has no password. @param {string} address */
function localRpc(address) {
  const url = URL.canParse(address) ? new URL(address) : null;
  if (!url || url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
      url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('DUKAT_RPC_URL must be a node on this computer, such as http://127.0.0.1:26657.');
  }
  return url.origin;
}

/** @param {unknown} v @returns {Row} */
function row(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('Missing record.');
  return /** @type {Row} */ (v);
}
/** @param {unknown} v */
const count = (v) => (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : null);
/** @param {unknown} v @param {number} max */
const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : null);
/** "queued", or "voting" from { "voting": { "round": 1 } }. @param {unknown} v */
const tagOf = (v) => (typeof v === 'string' ? v : v && typeof v === 'object' ? Object.keys(v)[0] ?? null : null);

/** @param {ProtoField[]} fields @param {number} n @returns {Buffer} */
const bytes = (fields, n) => { const v = one(fields, n); return Buffer.isBuffer(v) ? v : EMPTY; };
/** @param {ProtoField[]} fields @param {number} n */
const string = (fields, n) => bytes(fields, n).toString('utf8');
/** An amount in micro-dukáty. The encoding leaves an empty one out. @param {ProtoField[]} fields @param {number} n */
function amount(fields, n) {
  const v = string(fields, n) || '0';
  if (!/^\d{1,40}$/.test(v)) throw new Error('Missing amount.');
  return v;
}
/** @param {ProtoField[]} fields @param {number} n */
const seconds = (fields, n) => { const v = one(fields, n); return typeof v === 'bigint' ? Number(v) : 0; };
/** @param {Buffer} buf @param {number} n */
const messages = (buf, n) => all(readFields(buf), n).filter(Buffer.isBuffer).map((b) => readFields(b));

/**
 * One world on the chain (tools/dukat-chain/proto/pip/mining/v1/mining.proto, message World).
 * @typedef {{ id: string, owner: string, side: number, generations: number, players: number, growing: boolean,
 *   lanterns: { world: number, won: number, rounds: number, land: number, stars: number } | null }} ChainWorld
 */
/** @param {ProtoField[]} w @returns {ChainWorld} */
function worldOf(w) {
  const game = one(w, 17), g = Buffer.isBuffer(game) ? readFields(game) : null, rounds = g ? all(g, 5).filter(Buffer.isBuffer) : [];
  return { id: string(w, 1), owner: string(w, 2), side: seconds(w, 16) || 32 << Math.min(4, seconds(w, 3)), generations: seconds(w, 4), players: seconds(w, 6),
    growing: one(w, 7) !== undefined,
    lanterns: g && { world: seconds(g, 2), won: rounds.filter((r) => one(readFields(r), 4) === 1n).length, rounds: rounds.length, land: seconds(g, 6), stars: seconds(g, 7) } };
}

/**
 * @param {{ rpcUrl: string, fetch?: typeof globalThis.fetch, now?: () => number, cacheMs?: number, timeoutMs?: number }} o
 */
export function createPracticeChain({ rpcUrl, fetch = globalThis.fetch, now = Date.now, cacheMs = 5_000, timeoutMs = 5_000 }) {
  const base = localRpc(rpcUrl);
  /** @param {string} method @param {Row} [params] */
  async function rpc(method, params = {}) {
    const res = await fetch(base + '/', { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(timeoutMs),
      headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
    if (!res.ok) throw new Error(`The node answered ${res.status}.`);
    return row(row(await res.json()).result);
  }

  /** Questions about one block. @param {number} height @returns {(path: string, data?: Uint8Array) => Promise<Buffer>} */
  const askAt = (height) => async (path, data = EMPTY) => {
    const r = row((await rpc('abci_query', { path, data: Buffer.from(data).toString('hex'), height: String(height), prove: false })).response);
    if (r.code || String(r.height) !== String(height)) throw new Error('The node could not answer.');
    return Buffer.from(typeof r.value === 'string' ? r.value : '', 'base64');
  };

  async function head() {
    const status = await rpc('status');
    const sync = row(status.sync_info), chainId = row(status.node_info).network;
    const latest = Number(sync.latest_block_height), at = Date.parse(String(sync.latest_block_time));
    if (typeof chainId !== 'string' || !WORKSHOP.test(chainId)) throw new Error('This node does not run a workshop.');
    if (!Number.isSafeInteger(latest) || latest < 0 || !Number.isFinite(at)) throw new Error('Invalid status.');
    // The newest block may still be on its way into the state, so the block before it answers.
    return { chainId, sync, at, height: latest - 1 };
  }

  /** Every world, up to the first 500, with its owner. @returns {Promise<{ worlds: ChainWorld[], more: boolean }>} */
  async function readWorlds() {
    const { height } = await head();
    if (height < 1) return { worlds: [], more: false };
    const ask = askAt(height);
    /** @type {ChainWorld[]} */
    const worlds = [];
    for (let i = 0; i < PAGES; i++) {
      const page = messages(await ask('/pip.mining.v1.Query/Worlds', new Writer().string(1, worlds.at(-1)?.id ?? null).finish()), 1);
      worlds.push(...page.map(worldOf));
      if (page.length < WORLD_PAGE) return { worlds, more: false };
    }
    return { worlds, more: true };
  }

  async function read() {
    const { chainId, sync, at, height } = await head();
    if (height < 1) return { chainId, started: false };
    const ask = askAt(height);
    /** @param {string} name */
    const rule = async (name) => readFields(await ask('/pip.dukat.v1.Query/' + name));
    /** @param {string} contract @param {unknown} question */
    const smart = async (contract, question) => JSON.parse(string(readFields(await ask('/cosmwasm.wasm.v1.Query/SmartContractState',
      new Writer().string(1, contract).bytes(2, Buffer.from(JSON.stringify(question))).finish())), 1));
    /** The last ten of a contract's list. @param {string} contract @param {string} name */
    const lastTen = async (contract, name) => {
      /** @type {Row[]} */
      let rows = [];
      let after = null;
      for (let i = 0; i < PAGES; i++) {
        const got = await smart(contract, { [name]: { start_after: after, limit: PAGE } });
        if (!Array.isArray(got)) throw new Error('Expected a list.');
        rows = rows.concat(got.map(row)).slice(-10);
        if (got.length < PAGE) return { rows, more: false };
        after = count(row(got[got.length - 1]).id);
        if (after === null) throw new Error('A list row has no id.');
      }
      return { rows, more: true };
    };

    const [net, supply, treasury, reserve, fee, stake, training, licenceBytes, validatorBytes, members, assembly, year, proposals, waiting] = await Promise.all([
      rpc('net_info'),
      ask('/cosmos.bank.v1beta1.Query/SupplyOf', new Writer().string(1, DENOM).finish()),
      ask('/cosmos.bank.v1beta1.Query/Balance', new Writer().string(1, TIMELOCK).string(2, DENOM).finish()),
      rule('Reserve'), rule('Fee'), rule('TreasuryStake'), rule('Training'),
      ask('/pip.dukat.v1.Query/Licences'),
      ask('/cosmos.staking.v1beta1.Query/Validators', new Writer().message(2, new Writer().uint64(3, 99).finish()).finish()),
      smart(MEMBERS, { total_weight: {} }), smart(ASSEMBLY, { config: {} }), smart(TIMELOCK, { year: { denom: DENOM } }),
      lastTen(ASSEMBLY, 'proposals'), lastTen(TIMELOCK, 'list'),
    ]);

    const licences = new Map(messages(licenceBytes, 1).map((l) => [string(l, 1), { until: seconds(l, 2), revoked: one(l, 3) === 1n }]));
    const recalls = all(readFields(licenceBytes), 2).map(String);
    const validators = messages(validatorBytes, 1).map((v) => {
      const operator = string(v, 1), licence = licences.get(operator);
      return { name: string(readFields(bytes(v, 7)), 1).slice(0, 70), operator, stake: amount(v, 5),
        working: one(v, 4) === BONDED && one(v, 3) !== 1n, jailed: one(v, 3) === 1n,
        licensedUntil: licence && !licence.revoked ? licence.until : null };
    });
    const working = validators.filter((v) => v.working).length;
    const age = Math.max(0, Math.round((now() - at) / 1000));

    /** @type {string[]} */
    const warnings = [];
    if (sync.catching_up === true) warnings.push('The node is still catching up, so these numbers are old.');
    else if (age > QUIET_SECONDS) warnings.push('No new block for more than a minute. The chain may have stopped, or the computer slept.');
    for (const v of validators) {
      if (v.jailed) warnings.push(`${v.name} is jailed and signs no blocks.`);
      if (v.licensedUntil === null || v.licensedUntil * 1000 <= at) warnings.push(`${v.name} has no valid licence.`);
    }
    if (recalls.length) warnings.push('A validator was jailed three times in a year. The Assembly votes on its recall.');
    if (amount(reserve, 1) === '0') warnings.push('The validators’ reserve is empty.');

    return {
      chainId, started: true, height: String(height), at: new Date(at).toISOString(), blockAge: age, warnings,
      network: { working, isNetwork: working >= NETWORK, peers: Number(net.n_peers) || 0 },
      supply: amount(readFields(bytes(readFields(supply), 1)), 2),
      treasury: { balance: amount(readFields(bytes(readFields(treasury), 1)), 2), staked: amount(stake, 2), spent: text(year.spent, 40), ceiling: text(year.ceiling, 40) },
      reserve: { balance: amount(reserve, 1), owed: amount(reserve, 2) },
      training: { balance: amount(training, 1), promised: amount(training, 2) },
      gasPrice: amount(fee, 1),
      validators,
      assembly: { members: count(members.weight), quickDays: assembly.day_secs === 60, more: proposals.more,
        proposals: proposals.rows.map((p) => {
          const rounds = Array.isArray(p.rounds) ? p.rounds.map(row) : [], last = rounds[rounds.length - 1];
          return { id: count(p.id), title: text(p.title, 120), kind: tagOf(p.kind), status: tagOf(p.status),
            yes: last ? count(last.yes) : null, no: last ? count(last.no) : null, abstain: last ? count(last.abstain) : null,
            opens: last ? count(last.opens) : null, closes: last ? count(last.closes) : null };
        }) },
      timelock: { more: waiting.more, waiting: waiting.rows.filter((q) => q.done !== true).map((q) => ({ proposalId: count(q.proposal_id), readyAt: count(q.ready_at) })) },
    };
  }

  /** An answer at most `cacheMs` old; a failed read is not kept. @template T @param {() => Promise<T>} ask @returns {() => Promise<T>} */
  function kept(ask) {
    /** @type {{ at: number, value: Promise<T> } | null} */
    let cache = null;
    return () => {
      const t = now();
      if (cache && t - cache.at < cacheMs) return cache.value;
      const value = ask();
      cache = { at: t, value };
      value.catch(() => { if (cache && cache.value === value) cache = null; });
      return value;
    };
  }
  return { snapshot: kept(/** @type {() => Promise<Row>} */ (read)), worlds: kept(readWorlds) };
}

/** From the environment, or null when no node is named. @param {Record<string, string | undefined>} env */
export const createPracticeChainFromEnv = (env) => (env.DUKAT_RPC_URL ? createPracticeChain({ rpcUrl: env.DUKAT_RPC_URL }) : null);
