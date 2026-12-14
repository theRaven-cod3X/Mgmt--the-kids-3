/// <reference path="./types.d.ts" />
import { COSMOS_CHAIN_ID } from './config.js';

// We only ever read the public address. Secret words stay inside the wallet app; this site never sees them.
/** @type {{ id: string, name: string, find: () => CosmosWalletProvider | undefined, site: string }[]} */
export const WALLETS = [
  { id: 'keplr', name: 'Keplr', find: () => window.keplr, site: 'https://www.keplr.app' },
  { id: 'leap', name: 'Leap', find: () => window.leap, site: 'https://www.leapwallet.io' },
];

export const availableWallets = () => WALLETS.filter((w) => w.find());

/** @param {string} id @returns {Promise<string>} the wallet's public address */
export async function connectWallet(id) {
  const wallet = WALLETS.find((w) => w.id === id);
  const provider = wallet && wallet.find();
  if (!provider) throw new Error('Wallet not found');
  await provider.enable(COSMOS_CHAIN_ID);
  const key = await provider.getKey(COSMOS_CHAIN_ID);
  return key.bech32Address;
}

// Asks the wallet app to sign a plain message (ADR-036 signArbitrary, in Keplr and Leap). The wallet shows the words first.
// Nothing is sent to any chain, no fee is paid, and only the public key and the signature come back.
/**
 * @param {string | null | undefined} id
 * @param {string} address
 * @param {string} message
 * @returns {Promise<{ publicKey: string, signature: string }>}
 */
export async function signMessage(id, address, message) {
  const wallet = WALLETS.find((w) => w.id === id);
  const provider = wallet && wallet.find();
  if (!provider || typeof provider.signArbitrary !== 'function') throw new Error('This wallet cannot sign messages');
  const { pub_key: publicKey, signature } = await provider.signArbitrary(COSMOS_CHAIN_ID, address, message);
  return { publicKey: publicKey.value, signature };
}

/** @param {string} address */
export const shortAddress = (address) => address.slice(0, 10) + '…' + address.slice(-4);
