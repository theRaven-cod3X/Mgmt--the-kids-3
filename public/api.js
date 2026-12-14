import { API_URL } from './config.js';

async function call(path, options = {}) {
  const response = await fetch(API_URL + path, { signal: AbortSignal.timeout(15000), ...options, headers: { 'content-type': 'application/json', ...(options.headers || {}) } });
  if (!response.ok) { const error = new Error(`Server answered ${response.status}`); error.status = response.status; throw error; }
  return response.status === 204 ? null : response.json();
}

const bearer = (session) => (session ? { authorization: `Bearer ${session}` } : {});

// Each function throws when the server cannot be reached; callers fall back to this device.
export const api = {
  // Pip the Bot's chat: the last messages, the language and Pip's name; nothing is kept on the server.
  pipChat: (messages, language, pipName) => call('/pip/chat', { method: 'POST', body: JSON.stringify({ messages, language, pipName }) }),
  saveGame: (game, session) => call('/mosaics', { method: 'POST', headers: bearer(session), body: JSON.stringify(game) }),
  // Registration: the public keys for the bot check and Google sign-in, the bot check itself, and the account.
  config: () => call('/config'),
  humanCheck: (body) => call('/human/check', { method: 'POST', body: JSON.stringify(body) }),
  signInWithGoogle: (credential, human, tag) => call('/account/google', { method: 'POST', body: JSON.stringify({ credential, human, tag }) }),
  account: (session) => call('/account', { headers: bearer(session) }),
  deleteAccount: (session) => call('/account', { method: 'DELETE', headers: bearer(session) }),
  signOut: (session) => call('/session', { method: 'DELETE', headers: bearer(session) }),
  // kinds: 'crypto' and/or 'public' to see only games from wallet players or public profiles.
  listMosaics: (before, kinds = []) => {
    const query = new URLSearchParams({ ...(before ? { before } : {}), ...(kinds.length ? { kinds: kinds.join(',') } : {}) }).toString();
    return call('/mosaics' + (query ? '?' + query : ''));
  },
  ledgerProof: (id) => call('/ledger/proof/' + encodeURIComponent(id)),
  // The DAO: ask for the words to sign, then send the wallet's signature to join (PUT) or leave (DELETE).
  daoChallenge: (address, action, name = '', nameToken = '') => call('/dao/challenge?' + new URLSearchParams({ address, action, ...(name ? { name, nameToken } : {}) })),
  daoJoin: (address, signed, session) => call('/dao/profiles/' + encodeURIComponent(address), { method: 'PUT', headers: bearer(session), body: JSON.stringify(signed) }),
  daoLeave: (address, signed) => call('/dao/profiles/' + encodeURIComponent(address), { method: 'DELETE', body: JSON.stringify(signed) }),
  daoProfile: (address) => call('/dao/profiles/' + encodeURIComponent(address)),
  leaderboard: () => call('/leaderboard'),
  reservePlayerId: () => call('/player-ids', { method: 'POST' }), // a player number, 0_123456, before the player is made
  checkNickname: (name) => call('/nickname/check', { method: 'POST', body: JSON.stringify({ name }) }),
  chainStatus: () => call('/chain'),
  world: () => call('/world'),
  getMosaic: (id) => call('/mosaics/' + encodeURIComponent(id)),
  erasePlayer: (tag) => call('/players', { method: 'DELETE', headers: { 'x-player-tag': tag } }), // in a header, so it stays out of address logs
  deleteGame: (id, token) => call('/mosaics/' + encodeURIComponent(id), { method: 'DELETE', headers: { 'x-delete-token': token } }),
};
