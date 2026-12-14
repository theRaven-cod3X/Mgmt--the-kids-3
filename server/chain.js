// The game's link to a public Cosmos chain (Beta: a Cosmos testnet; Gamma and Omega: the Cosmos Hub or another public chain).
// Off unless CHAIN_ENABLED=1. It does two jobs, with one operator account whose key file lives outside the repository:
//
// 1. Anchoring. After each UTC day closes, the day's ledger root is written into the memo of a tiny transaction
//    (one micro-token from the operator to itself). Anyone can then find the root on a block explorer, so even we
//    could not change a past day without everyone seeing.
// 2. DAO members. When a cw4-group contract is set (DAO_CW4_CONTRACT), DAO members are kept in it: players who join
//    are added, players who leave are removed. Members added by the DAO itself, on the chain, are never touched.
//    The operator must be the contract's admin; when the DAO takes the admin role over, the game stops writing.
import { readFileSync } from 'node:fs';
import { withPrefix } from '../public/bech32.js';
import { anchorMemo, dayLedger } from './dao.js';
import { createChainClient, createSigner } from './cosmos/client.js';
import { msgExecuteContract, msgSend } from './cosmos/tx.js';
import { privateKeyFromSecret } from './cosmos/keys.js';

const DAY_MS = 86_400_000;
const BATCH = 50; // member changes per transaction

export function createChainWorker({ store, client, signer, config, now = () => new Date(), log = () => {} }) {
  const { chainId, prefix = 'cosmos', denom, contract = null, network = 'testnet', explorerTx = null, anchorDays = 7, syncSeconds = 300, anchor = true } = config;
  const state = { lastAnchor: null, lastSync: null, members: null, admin: null, error: null, busy: false };
  let timer = null, soon = null;
  const explorer = (hash) => (explorerTx && hash ? explorerTx.replace('{hash}', hash) : null);

  async function anchorClosedDays() {
    const today = now().toISOString().slice(0, 10);
    for (let back = anchorDays; back >= 1; back--) {
      const day = new Date(Date.parse(today) - back * DAY_MS).toISOString().slice(0, 10);
      if (await store.getAnchor(day)) continue;
      const { entries, root } = dayLedger(await store.ledgerDay(day));
      if (!entries.length) continue;
      const sent = await signer.send([msgSend({ from: signer.address, to: signer.address, amount: [{ denom, amount: '1' }] })], anchorMemo(day, root, entries.length));
      const record = { day, root, games: entries.length, chainId, txHash: sent.txHash, height: sent.height, at: now().toISOString() };
      await store.saveAnchor(record);
      state.lastAnchor = record;
      log(`anchored ${day} in ${sent.txHash}`);
    }
  }

  async function membersOnChain() {
    const members = new Map();
    for (let after; ;) {
      const page = await client.smart(contract, { list_members: { start_after: after ?? null, limit: 30 } });
      for (const m of page.members) members.set(m.addr, m.weight);
      if (page.members.length < 30) return members;
      after = page.members.at(-1).addr;
    }
  }

  async function syncMembers() {
    if (!contract) return;
    const { admin } = await client.smart(contract, { admin: {} });
    state.admin = admin;
    if (admin !== signer.address) { state.error = `The operator is not the admin of ${contract}, so members are not written.`; return; }
    const onChain = await membersOnChain();
    const wanted = new Set((await store.listProfiles()).map((p) => withPrefix(p.address, prefix)).filter(Boolean));
    const leavers = await store.listLeavers();
    const add = [...wanted].filter((a) => !onChain.has(a));
    const remove = leavers.map((l) => withPrefix(l.address, prefix)).filter((a) => a && onChain.has(a) && !wanted.has(a));
    for (let i = 0; i < Math.max(add.length, remove.length); i += BATCH) {
      const msg = { update_members: { remove: remove.slice(i, i + BATCH), add: add.slice(i, i + BATCH).map((addr) => ({ addr, weight: 1 })) } };
      await signer.send([msgExecuteContract({ sender: signer.address, contract, msg })], 'violent-night/dao/v1 members');
    }
    // Leavers are forgotten once the chain no longer lists them.
    for (const l of leavers) if (!wanted.has(withPrefix(l.address, prefix))) await store.clearLeaver(l.address);
    state.members = onChain.size + add.length - remove.length;
    state.lastSync = now().toISOString();
  }

  async function tick() {
    if (state.busy) return;
    state.busy = true;
    try {
      state.error = null;
      if (anchor) await anchorClosedDays();
      await syncMembers();
    } catch (error) { state.error = error.message; log(`chain: ${error.message}`); }
    finally { state.busy = false; }
  }

  return {
    syncsMembers: !!contract,
    tick,
    start() { timer = setInterval(tick, syncSeconds * 1000); timer.unref(); soon = setTimeout(tick, 5000); soon.unref(); },
    stop() { clearInterval(timer); clearTimeout(soon); },
    // After a join or leave: write the change soon, not at the next round.
    nudge() { clearTimeout(soon); soon = setTimeout(tick, 10_000); soon.unref(); },
    explorer,
    status() {
      return { enabled: true, network, chainId, prefix, operator: signer.address, contract, admin: state.admin, members: state.members,
        lastAnchor: state.lastAnchor && { ...state.lastAnchor, url: explorer(state.lastAnchor.txHash) }, lastSync: state.lastSync, error: state.error };
    },
  };
}

// Builds the worker from the environment (see deploy/game.env.example), or returns null when the chain is off.
export function createChainFromEnv(env, { store, fetch = globalThis.fetch, log = (m) => console.log(m) }) {
  if (env.CHAIN_ENABLED !== '1') return null;
  for (const name of ['CHAIN_ID', 'CHAIN_REST_URL', 'CHAIN_DENOM', 'CHAIN_OPERATOR_KEY_FILE']) if (!env[name]) throw new Error(`CHAIN_ENABLED=1 needs ${name}.`);
  const prefix = env.CHAIN_PREFIX || 'cosmos';
  const client = createChainClient({ restUrl: env.CHAIN_REST_URL, chainId: env.CHAIN_ID, fetch });
  const signer = createSigner({ client, privateKey: privateKeyFromSecret(readFileSync(env.CHAIN_OPERATOR_KEY_FILE, 'utf8')), prefix, denom: env.CHAIN_DENOM, gasPrice: Number(env.CHAIN_GAS_PRICE || '0.005') });
  if (env.CHAIN_OPERATOR_ADDRESS && env.CHAIN_OPERATOR_ADDRESS !== signer.address) {
    throw new Error(`The operator key gives ${signer.address}, not CHAIN_OPERATOR_ADDRESS ${env.CHAIN_OPERATOR_ADDRESS}. Check the key file.`);
  }
  return createChainWorker({ store, client, signer, log, config: {
    chainId: env.CHAIN_ID, prefix, denom: env.CHAIN_DENOM, contract: env.DAO_CW4_CONTRACT || null, network: env.CHAIN_NETWORK || 'testnet',
    explorerTx: env.CHAIN_EXPLORER_TX || null, anchor: env.CHAIN_ANCHOR !== '0', syncSeconds: Number(env.CHAIN_SYNC_SECONDS || 300),
  } });
}
