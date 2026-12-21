// The desk is opened by the adult gate. It owns a fresh game session, never a saved player.
import { api } from './api.js';
import { firebaseCredential } from './security.js';
import { COSMOS_CHAIN_ID, SITE_URL } from './config.js';
import { isCosmosAddress } from './bech32.js';
import { WALLETS } from './wallet.js';

/**
 * @typedef {{isMetaMask?: boolean, selectedAddress?: string | null, request: (args: {method: string, params?: string[]}) => Promise<unknown>,
 *   on: (name: string, listener: (value: unknown) => void) => void,
 *   removeListener: (name: string, listener: (value: unknown) => void) => void}} Ethereum
 */
function metaMask() {
  const root = /** @type {Window & {ethereum?: Ethereum & {providers?: Ethereum[]}}} */ (window).ethereum;
  const wallet = root?.providers?.find(p => p.isMetaMask) ?? root;
  return wallet && wallet.isMetaMask !== false && typeof wallet.request === 'function' &&
    typeof wallet.on === 'function' && typeof wallet.removeListener === 'function' ? wallet : null;
}
export const hasMetaMask = () => !!metaMask();

/** @param {string} id */
function cosmos(id) {
  const wallet = WALLETS.find(w => w.id === id)?.find();
  return wallet && typeof wallet.enable === 'function' && typeof wallet.getKey === 'function' &&
    typeof wallet.signArbitrary === 'function' ? wallet : null;
}
const providers = () => WALLETS.filter(w => cosmos(w.id)).map(w => w.id);

/** @param {unknown} list */
function firstAddress(list) {
  const address = Array.isArray(list) ? list[0] : null;
  return typeof address === 'string' && /^0x[0-9a-f]{40}$/i.test(address) ? address.toLowerCase() : null;
}

// Compare the entire request, including the original spellings in the two signed protocols.
// Both server/sign-in.js and server/server.js issue five-minute challenges for the main domain.
/** @param {import('./api.js').DaoChallenge} challenge @param {string} address @param {'login'|'join'|'leave'} action */
function verifyChallenge({ nonce, message, expiresAt }, address, action) {
  const expiry = Date.parse(expiresAt), now = Date.now();
  if (!Number.isFinite(expiry) || expiry <= now || expiry > now + 330000 || new Date(expiry).toISOString() !== expiresAt) throw new Error();
  const issued = new Date(expiry - 300000).toISOString();
  const end = ['Issued At: ' + issued, 'Expiration Time: ' + expiresAt];
  const uri = 'URI: ' + SITE_URL + '/';
  if (action === 'login') {
    const account = message.split('\n')[1];
    if (!/^[a-f0-9]{24}$/.test(nonce) || account?.toLowerCase() !== address ||
      message !== [new URL(SITE_URL).host + ' wants you to sign in with your Ethereum account:', account, '',
        'Sign in to PIP the Bot LLM. Signing costs nothing and moves no funds.', '', uri,
        'Version: 1', 'Chain ID: 1', 'Nonce: ' + nonce, ...end].join('\n')) throw new Error();
  } else {
    const intent = action === 'join' ? 'I want to join the PIP the Bot LLM DAO with this wallet.'
      : 'I want to leave the PIP the Bot LLM DAO and erase my profile.';
    if (!/^[a-f0-9]{32}$/.test(nonce) || message !== ['PIP the Bot LLM DAO', intent, 'Address: ' + address,
      'Nonce: ' + nonce, uri, ...end, 'Signing this costs nothing and moves no funds.'].join('\n')) throw new Error();
  }
  return expiry;
}

/** @param {string} token */
async function revoke(token) {
  try { await api.signOut(token); } catch { /* The local lock stands even while offline. */ }
}

/** @param {() => void} [onLock] Called when the page, session or connected wallet changes. */
export function createDeskAuth(onLock = () => {}) {
  /** @type {AbortController | null} */
  let visit = null;
  /** @type {string | null} */
  let token = null;
  /** @type {string | null} */
  let pending = null;
  let expires = 0, timer = 0, player = '', signing = false;
  let sameProvider = () => true;
  function close(automatic = false) {
    const old = token || pending, scope = visit;
    visit = token = pending = null;
    expires = 0;
    player = '';
    signing = false;
    sameProvider = () => true;
    window.clearTimeout(timer);
    scope?.abort();
    const done = old ? revoke(old) : Promise.resolve();
    if (automatic && scope) onLock();
    return done;
  }
  function session() {
    if (token && (Date.now() >= expires || !sameProvider())) void close(true);
    return token;
  }

  /** @param {'metamask'|'firebase'} method @param {boolean} slow */
  async function login(method, slow) {
    if (visit) throw new Error('Already signing in or signed in.');
    visit = new AbortController();
    const { signal } = visit;
    const current = () => !signal.aborted;
    const lock = () => { if (current()) void close(true); };
    window.addEventListener('pagehide', lock, { signal });
    /** @type {import('./api.js').SignIn} */
    let result;
    /** @type {(() => Promise<void>) | undefined} */
    let recheck;
    try {
      if (method === 'firebase') {
        const credential = await firebaseCredential(current, slow);
        if (!credential || !current()) throw new Error();
        result = await api.signInWithFirebase(credential, null);
      } else if (method === 'metamask') {
        const wallet = metaMask();
        if (!wallet) throw new Error();
        const address = firstAddress(await wallet.request({ method: 'eth_requestAccounts' }));
        if (!current() || !address || wallet !== metaMask()) throw new Error();
        sameProvider = () => wallet === metaMask() && (wallet.selectedAddress === undefined || wallet.selectedAddress?.toLowerCase() === address);
        const changed = (/** @type {unknown} */ accounts) => { if (firstAddress(accounts) !== address) lock(); };
        signal.addEventListener('abort', () => {
          wallet.removeListener('accountsChanged', changed);
          wallet.removeListener('disconnect', lock);
        }, { once: true });
        wallet.on('accountsChanged', changed);
        wallet.on('disconnect', lock);
        const confirmWallet = async () => {
          if (!current() || !sameProvider()) throw new Error();
          const accounts = await wallet.request({ method: 'eth_accounts' });
          if (!current() || !sameProvider() || firstAddress(accounts) !== address) throw new Error();
        };
        const challenge = await api.walletChallenge(address);
        await confirmWallet();
        const until = verifyChallenge(challenge, address, 'login');
        const hex = '0x' + [...new TextEncoder().encode(challenge.message)].map(b => b.toString(16).padStart(2, '0')).join('');
        const signed = await wallet.request({ method: 'personal_sign', params: [hex, address] });
        await confirmWallet();
        if (Date.now() >= until || typeof signed !== 'string' || !/^0x[0-9a-f]{130}$/i.test(signed)) throw new Error();
        result = await api.signInWithWallet(challenge.nonce, signed, null);
        recheck = confirmWallet;
      } else throw new Error();
      if (!current()) { await revoke(result.session); throw new Error(); }
      // An extension can leave its last account check unresolved. Even then a page
      // exit must revoke the issued token without handing it to the desk first.
      pending = result.session;
      if (recheck) await recheck();
      const end = Date.parse(result.expiresAt);
      if (!current() || !Number.isFinite(end) || new Date(end).toISOString() !== result.expiresAt ||
          end <= Date.now() || (result.method && result.method !== method)) throw new Error();
      player = result.userId;
      token = result.session;
      pending = null;
      expires = end;
      // The game's 30-day lifetime exceeds the maximum delay of a browser timer.
      function arm() {
        if (!current()) return;
        const remaining = expires - Date.now();
        if (remaining <= 0) lock();
        else timer = window.setTimeout(arm, Math.min(remaining, 2147483647));
      }
      arm();
    } catch {
      if (current()) await close();
      throw new Error('Sign-in did not finish.');
    }
  }

  /** @param {'join'|'leave'} action @param {string} id @param {string} [expected] */
  async function change(action, id, expected) {
    const key = session(), scope = visit;
    if (signing || !scope || !key || (action === 'leave' && !isCosmosAddress(expected || ''))) throw new Error('Membership unavailable.');
    signing = true;
    const wallet = cosmos(id);
    const current = () => scope === visit && session() === key;
    const lock = () => { if (current()) void close(true); };
    const event = id + '_keystorechange';
    try {
      if (!wallet?.signArbitrary) throw new Error();
      await wallet.enable(COSMOS_CHAIN_ID);
      if (!current() || cosmos(id) !== wallet) throw new Error();
      window.addEventListener(event, lock, { signal: scope.signal });
      const { bech32Address: address } = await wallet.getKey(COSMOS_CHAIN_ID);
      if (!current() || !isCosmosAddress(address) || (action === 'leave' && expected !== address)) throw new Error();
      // A standalone DAO signature is also accepted by the older endpoint. Verify the desk's
      // game account before asking for a signature and again before submitting it.
      const confirm = async () => {
        if (!current() || cosmos(id) !== wallet) throw new Error();
        const account = await api.account(key);
        if (!current() || account.userId !== player) { lock(); throw new Error(); }
        const selected = await wallet.getKey(COSMOS_CHAIN_ID);
        if (!current() || cosmos(id) !== wallet || selected.bech32Address !== address) { lock(); throw new Error(); }
      };
      const challenge = await api.daoChallenge(address, action, '', '', key);
      await confirm();
      const until = verifyChallenge(challenge, address, action);
      const { pub_key, signature } = await wallet.signArbitrary(COSMOS_CHAIN_ID, address, challenge.message);
      await confirm();
      const publicKey = pub_key.value;
      if (Date.now() >= until || typeof publicKey !== 'string' || !/^[A-Za-z0-9+/]{44}$/.test(publicKey) ||
        ![2, 3].includes(atob(publicKey).charCodeAt(0)) || typeof signature !== 'string' || !/^[A-Za-z0-9+/]{86}==$/.test(signature)) throw new Error();
      const proof = { nonce: challenge.nonce, publicKey, signature };
      if (action === 'join') {
        const profile = await api.daoJoin(address, proof, key);
        if (profile.address !== address) throw new Error();
      } else await api.daoLeave(address, proof, key);
      if (!current()) throw new Error();
    } catch (error) {
      if (/** @type {import('./api.js').ApiError} */ (error)?.status === 401) lock();
      throw new Error('Could not confirm membership.');
    } finally {
      window.removeEventListener(event, lock);
      if (visit === scope) signing = false;
    }
  }

  return { login, logout: () => close(), session, providers,
    join: (/** @type {string} */ id) => change('join', id),
    leave: (/** @type {string} */ id, /** @type {string} */ expectedAddress) => change('leave', id, expectedAddress) };
}
