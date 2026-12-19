// Compare the Node planner with query results from contracts/dao-tests/tests/reader.rs.
// Synthetic addresses and checksums, book-entry balances, zero live services.
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { pathToFileURL } from 'node:url';
import { CONTRACTS, TRIAL_CHAIN, genesisPlan, checkDao } from './dao-deploy.mjs';
import { encode, convertBits } from '../public/bech32.js';

/** @param {number} byte */
export function account(byte) {
  const words = convertBits(Array(20).fill(byte), 8, 5, true);
  if (!words) throw Error();
  return encode('neutron', words);
}

export const trialCodes = Object.fromEntries(CONTRACTS.map((name, i) => [name, {
  code_id: 100 + i, checksum: String(i + 1).repeat(64),
}]));

/** @param {boolean} rehearsal */
export const trialPlan = rehearsal => genesisPlan({
  creator: account(7), chainId: TRIAL_CHAIN, codes: trialCodes, grab: account(1), take: account(2), give: account(3),
  initial: [account(7), account(8)], registrar: account(9), rehearsal,
});

/**
 * @typedef {Record<string, unknown>} Row
 * @typedef {{name:string, address:string, init:Row, reads:{query:Row, answer:Row}[]}} RecordSet
 * @typedef {{chainId:string, founder:string, genesis:number, at:number, height:string, contracts:RecordSet[]}} Fixture
 */

/** @param {boolean} rehearsal */
export function exercise(rehearsal) {
  const plan = trialPlan(rehearsal);
  const a = plan.addresses;
  /** @type {Fixture} */
  const fixture = JSON.parse(readFileSync(new URL('../contracts/dao-tests/fixtures/' +
    (rehearsal ? 'minute' : 'regular') + '.json', import.meta.url), 'utf8'));
  if (fixture.chainId !== a.chainId || fixture.founder !== a.founder || fixture.contracts.length !== CONTRACTS.length ||
      CONTRACTS.some((name, i) => {
        const c = fixture.contracts[i];
        return c.address !== a[name] || c.name !== name || !isDeepStrictEqual(c.init, plan.messages[i].msg);
      })) throw Error('Contract fixtures are out of sync with the plan.');
  const balances = { [a.dao_timelock]: '5950000170000', [a.dukat_vesting]: '5716666830000' };
  /** @type {import('./dao-state.mjs').Reader} */
  const client = {
    network: async () => ({ chainId: fixture.chainId, height: fixture.height, at: fixture.at }),
    contract: async addr => {
      const row = fixture.contracts.find(c => c.address === addr);
      if (!row) throw Error();
      return { creator: fixture.founder, code_id: String(trialCodes[row.name].code_id), admin: a.dao_timelock };
    },
    code: async id => ({ data_hash: trialCodes[CONTRACTS[Number(id) - 100]].checksum }),
    smart: async (addr, q) => {
      const answer = fixture.contracts.find(c => c.address === addr)?.reads.find(r => isDeepStrictEqual(r.query, q))?.answer;
      if (!answer) throw Error('Missing fixture.');
      return structuredClone(answer);
    },
    balance: async (addr, denom) => denom === a.denom ? balances[addr] : '0',
  };
  return { plan, fixture, client };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    for (const minute of [false, true]) {
      const { plan, client } = exercise(minute);
      const issues = await checkDao(client, plan.addresses);
      if (issues.length) { for (const issue of issues) console.error(issue); process.exitCode = 1; }
      else console.log('Offline ' + (minute ? '60' : '86400') + 's clock · five contract responses, two voters and three vesting pools agree.');
    }
    console.log('Synthetic testnet only. No signing, broadcast, approval or live verification.');
  } catch {
    console.error('Rehearsal incomplete. Check the planner and Rust fixtures.');
    process.exitCode = 2;
  }
}
