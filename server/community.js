// What the community page of gameoflife.digital (apps/web, /community/) may know about the practice chain: how its
// blocks, validators and worlds are doing. Read-only and anonymous. It passes on what practice-chain.js reads from the
// node on this computer, and leaves out everything that belongs to a person: a world is shown without its owner's
// address. Someone who names an address learns which worlds are that address's own, as any node would tell them.
//
//   COMMUNITY_CHAIN=1  shows it to visitors. Unset, the page says that no public node is running yet.
import { isAccountAddress } from '../public/bech32.js';
import { codeOf } from '../public/world-seed.js';

/** @typedef {ReturnType<typeof import('./practice-chain.js').createPracticeChain>} PracticeChain */

/** @param {{ practice: Pick<PracticeChain, 'snapshot' | 'worlds'> | null, open: boolean }} o */
export function createCommunity({ practice, open }) {
  const chain = open ? practice : null;
  return {
    /** How the chain is doing, for everybody. */
    async status() {
      if (!chain) return { state: 'none' };
      try {
        const [s, { worlds, more }] = await Promise.all([/** @type {Promise<any>} */ (chain.snapshot()), chain.worlds()]);
        if (!s.started) return { state: 'silent' };
        const now = Date.parse(s.at);
        return {
          state: 'running', chainId: s.chainId, height: s.height, at: s.at, blockAge: s.blockAge, isNetwork: s.network.isNetwork,
          validators: s.validators.map((/** @type {any} */ v) => ({ name: v.name, stake: v.stake, working: v.working, jailed: v.jailed,
            licensed: v.licensedUntil !== null && v.licensedUntil * 1000 > now })),
          worlds: worlds.map(({ owner: _, lanterns, ...world }) => ({ ...world,
            lanterns: lanterns && { code: codeOf(lanterns.world), won: lanterns.won, rounds: lanterns.rounds, land: lanterns.land, stars: lanterns.stars } })),
          more,
        };
      } catch { return { state: 'silent' }; } // what went wrong stays on the server
    },
    /** The worlds of one public address, or null when it is not one. @param {string | null} address */
    async ownedBy(address) {
      if (!address || !isAccountAddress(address, ['dukat'])) return null;
      const list = chain ? await chain.worlds().catch(() => null) : null;
      return { ids: list ? list.worlds.filter((w) => w.owner === address).map((w) => w.id) : [] };
    },
  };
}
