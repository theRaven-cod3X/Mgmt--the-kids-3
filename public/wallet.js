/// <reference path="./types.d.ts" />
import { COSMOS_CHAIN_ID } from './config.js';
import { isAccountAddress } from './bech32.js';
import { pipGrantMessage } from './pip-proof.js';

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

/** Recheck the selected account on both sides of the wallet prompt.
 * @param {string} id @param {string} address @param {string} message @param {() => boolean} current */
export async function signBallot(id, address, message, current) {
  const wallet = WALLETS.find(w => w.id === id);
  const provider = wallet?.find();
  if (!current() || !provider?.signArbitrary) throw new Error('Wallet unavailable');
  const same = async () => current() && (await provider.getKey(COSMOS_CHAIN_ID)).bech32Address === address &&
    wallet?.find() === provider && current();
  if (!await same()) throw new Error('Wallet changed');
  const signed = await provider.signArbitrary(COSMOS_CHAIN_ID, address, message);
  if (!await same()) throw new Error('Wallet changed');
  return { publicKey: signed.pub_key.value, signature: signed.signature };
}

/** @param {string} address */
export const shortAddress = (address) => address.slice(0, 10) + '…' + address.slice(-4);

// A separate, short-lived testnet proof. Never use a saved Cosmos address, request a
// transaction, or ask to sign server-provided words without checking them locally.
/** @param {string} id @param {() => boolean} current */
export async function pipWallet(id, current) {
  const chain = 'pion-1';
  const provider = WALLETS.find(w => w.id === id)?.find();
  if (!current() || !provider?.signArbitrary) throw new Error('Testnet wallet unavailable');
  await provider.enable(chain);
  if (!current()) return null;
  const { bech32Address: address } = await provider.getKey(chain);
  if (!current()) return null;
  if (!isAccountAddress(address, ['neutron'])) throw new Error('Invalid testnet address');

  /** @param {{ nonce: string, message: string, expiresAt: string }} challenge */
  async function prove({ nonce, message, expiresAt }) {
    const expires = Date.parse(expiresAt);
    if (!current() || !provider?.signArbitrary || !/^[0-9a-f]{32}$/.test(nonce) ||
        !Number.isFinite(expires) || expires <= Date.now() || expires > Date.now() + 330000 ||
        message !== pipGrantMessage({ address, nonce, expiresAt })) throw new Error('Invalid testnet proof request');
    const { pub_key, signature } = await provider.signArbitrary(chain, address, message);
    if (!current() || expires <= Date.now()) return null;
    const publicKey = pub_key.value;
    if (typeof publicKey !== 'string' || !/^[A-Za-z0-9+/]{44}$/.test(publicKey) || ![2, 3].includes(atob(publicKey).charCodeAt(0)) ||
        typeof signature !== 'string' || !/^[A-Za-z0-9+/]{86}==$/.test(signature)) throw new Error('Invalid wallet signature');
    return { nonce, publicKey, signature };
  }
  return { address, prove };
}
