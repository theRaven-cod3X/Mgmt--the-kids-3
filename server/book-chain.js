// The book NFTs' contract on a Cosmos chain (contracts/book-nft), as the server sees it: read-only. The server holds no
// key for it and never mints: the Founder mints offline with his own key (scripts/book-mint.mjs prepares the
// transactions). What the server does is check, before the back office marks an NFT minted, that the chain agrees:
// the transaction is in a block and succeeded, and the contract knows the token. A mistyped or made-up transaction
// hash then never turns into a "minted" record that the NFT's public page and QR code would show.
import { createChainClient } from './cosmos/client.js';

const CONTRACT = /^cw721:([A-Za-z0-9._-]{1,64}):([a-z0-9]{1,20}1[02-9ac-hj-np-z]{38,90})$/;

/**
 * BOOK_NFT_CONTRACT, `cw721:<chain-id>:<address>`, as its parts, or null when it is not in that shape.
 * @param {string | null | undefined} text @returns {{ chainId: string, address: string } | null}
 */
export function parseBookContract(text) {
  const m = CONTRACT.exec(String(text || ''));
  return m ? { chainId: m[1], address: m[2] } : null;
}

/**
 * @typedef {(token: string, tx: string) => Promise<string | null>} MintCheck
 * Resolves to null when the chain shows the NFT minted by that transaction, or to the reason it does not.
 */

/**
 * @param {{ client: Pick<import('./cosmos/client.js').ChainClient, 'tx' | 'smart'>, contract: string }} options
 * @returns {MintCheck}
 */
export function createMintCheck({ client, contract }) {
  return async (token, tx) => {
    let found;
    try { found = await client.tx(tx); } catch { return 'The chain could not be asked about that transaction. Try again in a minute.'; }
    if (!found) return 'The chain does not know that transaction (yet). Check the hash, or wait for the next block.';
    if (found.code) return `That transaction failed on the chain (code ${found.code}), so nothing was minted.`;
    try {
      await client.smart(contract, { owner_of: { token_id: token, include_expired: false } });
    } catch { return 'The contract does not have this NFT. Was that the right transaction and the right contract?'; }
    return null;
  };
}

/**
 * The check from the environment, or null when there is no contract yet (then the owner's word is taken, as before).
 * BOOK_NFT_REST_URL names the chain's REST address; without it CHAIN_REST_URL is used when CHAIN_ID is the contract's chain.
 * @param {Record<string, string | undefined>} env @param {{ fetch?: typeof globalThis.fetch }} [options]
 * @returns {MintCheck | null}
 */
export function createMintCheckFromEnv(env, { fetch = globalThis.fetch } = {}) {
  if (!env.BOOK_NFT_CONTRACT) return null;
  const parsed = parseBookContract(env.BOOK_NFT_CONTRACT);
  if (!parsed) throw new Error('BOOK_NFT_CONTRACT is cw721:<chain-id>:<contract address>, such as cw721:pion-1:neutron1….');
  const restUrl = env.BOOK_NFT_REST_URL || (env.CHAIN_ID === parsed.chainId ? env.CHAIN_REST_URL : '');
  if (!restUrl) throw new Error(`BOOK_NFT_CONTRACT is on ${parsed.chainId}: set BOOK_NFT_REST_URL to that chain's REST address, so a mint can be checked.`);
  if (!/^https:\/\//.test(restUrl)) throw new Error('BOOK_NFT_REST_URL must start with https://.');
  return createMintCheck({ client: createChainClient({ restUrl, chainId: parsed.chainId, fetch }), contract: parsed.address });
}
