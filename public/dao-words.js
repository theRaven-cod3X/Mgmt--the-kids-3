// The client and server must agree on every byte before a wallet is asked.
export const DAO_CHALLENGE_MS = 5 * 60_000;

// Where and until when a signed message counts, in the words Sign-In with Ethereum uses. Keplr and Leap show the page
// that asks, but nothing in an ADR-036 message says which site it is for: these lines do, so a person can see that a
// message shown on another site is not meant for it, and the server takes it only until it runs out.
/** @param {{ uri?: string, issuedAt?: string, expiresAt?: string }} at @returns {string[]} */
export const whereAndWhen = ({ uri, issuedAt, expiresAt }) => [...(uri ? [`URI: ${uri}`] : []), ...(issuedAt ? [`Issued At: ${issuedAt}`] : []), ...(expiresAt ? [`Expiration Time: ${expiresAt}`] : [])];

// The exact words a wallet is asked to sign. They say what happens, where, until when, and that nothing is paid.
/** @param {{ action: string, address: string, nonce: string, name?: string | null, uri?: string, issuedAt?: string, expiresAt?: string }} challenge @returns {string} */
export function daoMessage({ action, address, nonce, name, uri, issuedAt, expiresAt }) {
  return [
    'PIP the Bot LLM DAO',
    action === 'leave' ? 'I want to leave the PIP the Bot LLM DAO and erase my profile.' : 'I want to join the PIP the Bot LLM DAO with this wallet.',
    `Address: ${address}`,
    ...(action === 'join' && name ? [`Name: ${name}`] : []),
    `Nonce: ${nonce}`,
    ...whereAndWhen({ uri, issuedAt, expiresAt }),
    'Signing this costs nothing and moves no funds.',
  ].join('\n');
}
