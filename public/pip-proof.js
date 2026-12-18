// The same plain words are checked by the app and by the server before accepting an ADR-036 signature.
/** @param {{ address: string, nonce: string, expiresAt: string }} challenge */
export function pipGrantMessage({ address, nonce, expiresAt }) {
  return [
    'VIOLET NIGHT / PIP-THE-BOT',
    'Link this testnet wallet to my signed-in account for today’s five new handbook answers.',
    'Check my one test dukát grant. This signature sends no funds and does not join the DAO.',
    'Site: https://gameoflife.digital/',
    'Network: Neutron testnet (pion-1)',
    'Address: ' + address,
    'Nonce: ' + nonce,
    'Expires: ' + expiresAt,
  ].join('\n');
}
