// The game's link to a public Cosmos chain (Beta: a Cosmos testnet; Gamma and Omega: the Cosmos Hub or another public chain).
// Off unless CHAIN_ENABLED=1. It does two jobs, with one operator account whose key file lives outside the repository:
//
// 1. Anchoring. After each UTC day closes, the day's ledger root is written into the memo of a tiny transaction
//    (one micro-token from the operator to itself). A record counts only once a block holds it; days missed while
//    the chain or the server was away are written afterwards, oldest first. Anyone can then find the root on a block explorer, so even we
//    could not change a past day without everyone seeing.
// 2. DAO members. When a cw4-group contract is set (DAO_CW4_CONTRACT), DAO members are kept in it: players who join
//    are added, players who leave are removed. Members added by the DAO itself, on the chain, are never touched.
//    The Charter keeps the admin key off this server: during the founding term the contract's admin is the
//    Founder's own key (DAO_FOUNDER_ADDRESS), and he grants the operator one narrow, revocable permission (an
//    authz grant) to call update_members on this contract only. The game writes through that grant (MsgExec).
//    If the operator itself is the admin, it refuses to write. When the DAO takes the admin role over, the game
//    stops writing.
import { readFileSync } from 'node:fs';
import { withPrefix } from '../public/bech32.js';
import { anchorMemo, dayLedger } from './dao.js';
import { createChainClient, createSigner } from './cosmos/client.js';
import { msgExec, msgExecuteContract, msgSend } from './cosmos/tx.js';
import { privateKeyFromSecret } from './cosmos/keys.js';

/** @typedef {import('./types.js').Store} Store */
/** @typedef {import('./types.js').Anchor} Anchor */
/**
 * @typedef {object} ChainConfig
 * @property {string} chainId
 * @property {string} [prefix]
 * @property {string} denom
 * @property {string | null} [contract] the cw4-group contract that keeps DAO members, if any
 * @property {string | null} [founder] the Founder's address: the contract's admin during the founding term
 * @property {string} [network]
 * @property {string | null} [explorerTx] a block explorer link with {hash} in it
 * @property {number} [anchorDays] how far back a game that has no record yet starts
 * @property {number} [anchorsPerRound] the most records sent in one round; the rest follow in the next rounds
 * @property {number} [resendSeconds] how long a sent record may stay unseen in a block before it is sent again
 * @property {number} [syncSeconds]
 * @property {boolean} [anchor]
 * @property {number} [maxJoinsPerDay] the most new members written to the chain in a UTC day; the rest wait for tomorrow
 */
/**
 * @typedef {object} ChainWorkerOptions
 * @property {Store} store
 * @property {Pick<import('./cosmos/client.js').ChainClient, 'smart' | 'grants' | 'tx'>} client
 * @property {Pick<import('./cosmos/client.js').Signer, 'address' | 'send'>} signer
 * @property {ChainConfig} config
 * @property {() => Date} [now]
 * @property {(message: string) => void} [log]
 */
// A page of a cw4-group contract's member list, and its admin.
/** @typedef {{ members: { addr: string, weight: number }[] }} MemberPage */
/** @typedef {{ admin: string | null }} AdminAnswer */

const DAY_MS = 86_400_000;
const EXECUTE_GRANT = '/cosmwasm.wasm.v1.ContractExecutionAuthorization';
const KEYS_FILTER = '/cosmwasm.wasm.v1.AcceptedMessageKeysFilter';

/**
 * What is wrong with the permissions the Founder gave the operator, or null when they are exactly the narrow one the
 * Charter allows: update_members on this one contract, and nothing else. A wider grant (a GenericAuthorization, another
 * contract, another message) would let a stolen server key act for him far beyond the member list, so the server
 * refuses to write at all until it is narrowed. (Claude's DAO audit, D6.)
 * @param {{ authorization: Record<string, unknown> }[]} grants @param {string} contract @returns {string | null}
 */
export function grantProblem(grants, contract) {
  if (!grants.length) return 'The Founder has given this server no permission (authz grant), so members are not written.';
  for (const { authorization: a } of grants) {
    if (a['@type'] !== EXECUTE_GRANT) return `The Founder's grant to this server includes ${String(a['@type'] || 'an unknown permission')}, which is wider than update_members on ${contract}. Revoke it; members are not written until then.`;
    const inner = /** @type {{ contract?: string, filter?: { '@type'?: string, keys?: string[] } }[]} */ (Array.isArray(a.grants) ? a.grants : []);
    if (!inner.length) return 'The Founder\'s contract grant names no contract, so members are not written.';
    for (const g of inner) {
      const keys = g.filter && g.filter['@type'] === KEYS_FILTER && Array.isArray(g.filter.keys) ? g.filter.keys : null;
      if (g.contract !== contract || !keys || keys.length !== 1 || keys[0] !== 'update_members') {
        return `The Founder's grant to this server allows more than update_members on ${contract}. Narrow it to AcceptedMessageKeysFilter ["update_members"] on this contract only; members are not written until then.`;
      }
    }
  }
  return null;
}
const BATCH = 50; // member changes per transaction
const ANCHOR_HISTORY = 4000; // the most records read to find the oldest one, once after a start

/** @param {ChainWorkerOptions} options */
export function createChainWorker({ store, client, signer, config, now = () => new Date(), log = () => {} }) {
  const { chainId, prefix = 'cosmos', denom, contract = null, founder = null, network = 'testnet', explorerTx = null, anchorDays = 7, anchorsPerRound = 10, resendSeconds = 3600, syncSeconds = 300, anchor = true, maxJoinsPerDay = 200 } = config;
  /**
   * @type {{ lastAnchor: Anchor | null, waitingAnchors: number, lastSync: string | null, members: number | null, admin: string | null, error: string | null, busy: boolean }}
   */
  const state = { lastAnchor: null, waitingAnchors: 0, lastSync: null, members: null, admin: null, error: null, busy: false };
  /** @type {NodeJS.Timeout | null} */
  let timer = null, soon = /** @type {NodeJS.Timeout | null} */ (null);
  /** @type {(hash: string | null | undefined) => string | null} */
  const explorer = (hash) => (explorerTx && hash ? explorerTx.replace('{hash}', hash) : null);
  // Every member written costs the operator a fee, so only so many are added in one day.
  const joins = { day: '', count: 0 };
  // What /api/chain shows of an error: the chain's own words, without any address of a machine in them.
  /** @param {string} text */
  const shownError = (text) => text.replace(/https?:\/\/\S+/g, '[address]').replace(/\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?\b/g, '[address]').slice(0, 300);

  // The newest record a block has confirmed, the days still waiting for one, and the last day up to which every
  // closed day is confirmed or had no games (so a round only looks at the days after it).
  let settled = '';
  /** @param {string} day @param {number} [days] */
  const dayAfter = (day, days = 1) => new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10);

  // Where a round starts. The first round after a start goes back to the oldest record this game ever wrote, so
  // a day missed in a long outage is still written; a game that never wrote one starts anchorDays back.
  /** @param {string} today */
  async function firstOpenDay(today) {
    if (settled) return dayAfter(settled);
    const floor = dayAfter(today, -anchorDays);
    const oldest = (await store.listAnchors(ANCHOR_HISTORY)).at(-1);
    return oldest && oldest.day < floor ? oldest.day : floor;
  }

  // A record counts as written only once its transaction is seen in a block. Until then it is kept as waiting
  // (height null) and looked up again each round; one that failed in its block, or was not seen for resendSeconds,
  // is sent again. Oldest day first, and at most anchorsPerRound transactions a round: each one costs a fee.
  async function anchorClosedDays() {
    const today = now().toISOString().slice(0, 10);
    let sent = 0, waiting = 0, unbroken = true;
    for (let day = await firstOpenDay(today); day < today; day = dayAfter(day)) {
      let done = false;
      const kept = await store.getAnchor(day);
      // A confirmed record stands. One from another chain cannot be checked on this one, and is left as it is.
      if (kept && (kept.height !== null || kept.chainId !== chainId)) done = true;
      else {
        const { entries, root } = dayLedger(await store.ledgerDay(day));
        if (!entries.length) done = true;
        else {
          let send = !kept;
          if (kept) {
            const found = await client.tx(kept.txHash);
            if (found && !found.code) {
              const record = { ...kept, height: found.height };
              await store.saveAnchor(record);
              if (!state.lastAnchor || state.lastAnchor.day < day) state.lastAnchor = record;
              log(`anchored ${day} in ${kept.txHash}`);
              done = true;
            } else if (found) { log(`the record of ${day} failed in block ${found.height} (code ${found.code}); sending it again`); send = true; }
            else send = kept.root !== root || kept.games !== entries.length || now().getTime() - Date.parse(kept.at) >= resendSeconds * 1000;
          }
          if (send) {
            if (sent >= anchorsPerRound) { waiting++; break; }
            sent++;
            const answer = await signer.send([msgSend({ from: signer.address, to: signer.address, amount: [{ denom, amount: '1' }] })], anchorMemo(day, /** @type {string} */ (root), entries.length));
            /** @type {Anchor} */
            const record = { day, root: /** @type {string} */ (root), games: entries.length, chainId, txHash: answer.txHash, height: answer.height, at: now().toISOString() };
            await store.saveAnchor(record);
            if (answer.height === null) log(`the record of ${day} was sent in ${answer.txHash} and waits for a block`);
            else { if (!state.lastAnchor || state.lastAnchor.day < day) state.lastAnchor = record; log(`anchored ${day} in ${answer.txHash}`); done = true; }
          }
        }
      }
      if (done && unbroken) settled = day;
      else if (!done) { unbroken = false; waiting++; }
    }
    state.waitingAnchors = waiting;
  }

  // Called only once syncMembers has found a contract.
  async function membersOnChain() {
    /** @type {Map<string, number>} */
    const members = new Map();
    for (let /** @type {string | undefined} */ after; ;) {
      const page = /** @type {MemberPage} */ (await client.smart(/** @type {string} */ (contract), { list_members: { start_after: after ?? null, limit: 30 } }));
      for (const m of page.members) members.set(m.addr, m.weight);
      if (page.members.length < 30) return members;
      after = /** @type {{ addr: string }} */ (page.members.at(-1)).addr;
    }
  }

  async function syncMembers() {
    if (!contract) return;
    const { admin } = /** @type {AdminAnswer} */ (await client.smart(contract, { admin: {} }));
    state.admin = admin;
    if (admin === signer.address) {
      state.error = `This server's key is the admin of ${contract}. Under the Charter the admin is the Founder's own key: move the admin role to DAO_FOUNDER_ADDRESS and grant this server update_members only. Members are not written until then.`;
      return;
    }
    if (!founder || admin !== founder) { state.error = `The operator is not the admin of ${contract} and holds no grant from it (the DAO holds the admin role), so members are not written.`; return; }
    const problem = grantProblem(await client.grants(founder, signer.address), contract);
    if (problem) { state.error = problem; return; }
    const onChain = await membersOnChain();
    // One member, one vote: every member weighs 1. A different weight means someone wrote the list around the game
    // (or stole its key). The game stops writing and says so, rather than build on a list it cannot trust. (Audit D1.)
    const heavy = [...onChain].filter(([, weight]) => weight !== 1).length;
    if (heavy) { state.error = `${heavy} member(s) of ${contract} have a weight other than 1, against one member one vote. Members are not written until the DAO looks.`; return; }
    const wanted = new Set((await store.listProfiles()).map((p) => withPrefix(p.address, prefix)).filter(Boolean));
    const leavers = await store.listLeavers();
    const today = now().toISOString().slice(0, 10);
    if (joins.day !== today) { joins.day = today; joins.count = 0; }
    const waiting = [...wanted].filter((a) => !onChain.has(/** @type {string} */ (a))); // filter(Boolean) above left no null
    const add = waiting.slice(0, Math.max(0, maxJoinsPerDay - joins.count));
    joins.count += add.length;
    const remove = leavers.map((l) => withPrefix(l.address, prefix)).filter((a) => a && onChain.has(a) && !wanted.has(a));
    for (let i = 0; i < Math.max(add.length, remove.length); i += BATCH) {
      const msg = { update_members: { remove: remove.slice(i, i + BATCH), add: add.slice(i, i + BATCH).map((addr) => ({ addr, weight: 1 })) } };
      // on the Founder's behalf, through his grant: the chain checks it and refuses anything else
      await signer.send([msgExec({ grantee: signer.address, msgs: [msgExecuteContract({ sender: founder, contract, msg })] })], 'violent-night/dao/v1 members');
    }
    // Leavers are forgotten once the chain no longer lists them.
    for (const l of leavers) if (!wanted.has(withPrefix(l.address, prefix))) await store.clearLeaver(l.address);
    state.members = onChain.size + add.length - remove.length;
    state.lastSync = now().toISOString();
  }

  async function tick() {
    if (state.busy) return;
    state.busy = true;
    // The two jobs do not depend on each other: a record that cannot be written must not stop the member list.
    /** @type {string[]} */
    const problems = [];
    /** @param {unknown} error */
    const failed = (error) => { problems.push(shownError(/** @type {Error} */ (error).message)); log(`chain: ${/** @type {Error} */ (error).message}`); };
    try {
      state.error = null;
      if (anchor) await anchorClosedDays().catch(failed);
      await syncMembers().catch(failed);
      if (state.error) problems.push(state.error);
      state.error = problems.length ? problems.join(' ').slice(0, 600) : null;
    }
    finally { state.busy = false; }
  }

  return {
    syncsMembers: !!contract,
    tick,
    start() { timer = setInterval(tick, syncSeconds * 1000); timer.unref(); soon = setTimeout(tick, 5000); soon.unref(); },
    stop() { clearInterval(/** @type {NodeJS.Timeout | undefined} */ (timer)); clearTimeout(/** @type {NodeJS.Timeout | undefined} */ (soon)); },
    // After a join or leave: write the change soon, not at the next round.
    nudge() { clearTimeout(/** @type {NodeJS.Timeout | undefined} */ (soon)); soon = setTimeout(tick, 10_000); soon.unref(); },
    explorer,
    status() {
      return { enabled: true, network, chainId, prefix, operator: signer.address, contract, founder, admin: state.admin, members: state.members,
        lastAnchor: state.lastAnchor && { ...state.lastAnchor, url: explorer(state.lastAnchor.txHash) }, waitingAnchors: state.waitingAnchors, lastSync: state.lastSync, error: state.error };
    },
  };
}

/** @typedef {ReturnType<typeof createChainWorker>} ChainWorker */

// Builds the worker from the environment (see deploy/game.env.example), or returns null when the chain is off.
/**
 * @param {Record<string, string | undefined>} env
 * @param {{ store: Store, fetch?: typeof globalThis.fetch, log?: (message: string) => void }} options
 * @returns {ChainWorker | null}
 */
export function createChainFromEnv(env, { store, fetch = globalThis.fetch, log = (m) => console.log(m) }) {
  if (env.CHAIN_ENABLED !== '1') return null;
  for (const name of ['CHAIN_ID', 'CHAIN_REST_URL', 'CHAIN_DENOM', 'CHAIN_OPERATOR_KEY_FILE']) if (!env[name]) throw new Error(`CHAIN_ENABLED=1 needs ${name}.`);
  const prefix = env.CHAIN_PREFIX || 'cosmos';
  // The four settings were checked just above, so they are strings here.
  const client = createChainClient({ restUrl: /** @type {string} */ (env.CHAIN_REST_URL), chainId: /** @type {string} */ (env.CHAIN_ID), fetch });
  const signer = createSigner({ client, privateKey: privateKeyFromSecret(readFileSync(/** @type {string} */ (env.CHAIN_OPERATOR_KEY_FILE), 'utf8')), prefix, denom: /** @type {string} */ (env.CHAIN_DENOM), gasPrice: Number(env.CHAIN_GAS_PRICE || '0.005') });
  if (env.CHAIN_OPERATOR_ADDRESS && env.CHAIN_OPERATOR_ADDRESS !== signer.address) {
    throw new Error(`The operator key gives ${signer.address}, not CHAIN_OPERATOR_ADDRESS ${env.CHAIN_OPERATOR_ADDRESS}. Check the key file.`);
  }
  return createChainWorker({ store, client, signer, log, config: {
    chainId: /** @type {string} */ (env.CHAIN_ID), prefix, denom: /** @type {string} */ (env.CHAIN_DENOM), contract: env.DAO_CW4_CONTRACT || null, founder: env.DAO_FOUNDER_ADDRESS || null, network: env.CHAIN_NETWORK || 'testnet',
    explorerTx: env.CHAIN_EXPLORER_TX || null, anchor: env.CHAIN_ANCHOR !== '0', syncSeconds: Number(env.CHAIN_SYNC_SECONDS || 300), maxJoinsPerDay: Number(env.DAO_MAX_JOINS_PER_DAY || 200),
  } });
}
