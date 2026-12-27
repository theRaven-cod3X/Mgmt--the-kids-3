// The road of a transaction, for every page and shell at this address (docs/WORLD-DOORS.md). dukat-wallet writes it,
// Keplr shows and signs it, dukat-wallet sends it. This file draws nothing, and no key or secret word ever comes here.
// Inside the desktop app's window the app does Keplr's part (in-app.js).

import { askApp, inApp } from './in-app.js';

const toBase64 = (bytes) => btoa(String.fromCharCode(...bytes));
export const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export async function ask(path, body) {
  let res;
  try {
    res = await fetch('/api/' + path, body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw Object.assign(new Error('dukat-wallet no longer answers. Start "dukat-wallet page" again.'), { away: true });
  }
  const out = await res.json();
  if (!res.ok) throw new Error(sentence(out.error));
  return out;
}

export const sentence = (text) => (text ? text[0].toUpperCase() + text.slice(1) + (/[.!?]$/.test(text) ? '' : '.') : 'Something went wrong.');

/** Asks Keplr for the account. Nothing comes back when this browser has no Keplr. */
export async function account() {
  if (inApp) {
    const me = await askApp({ do: 'account' });
    return me && { ...me, chainId: (await ask('chain')).chainId };
  }
  const keplr = window.keplr;
  if (!keplr) return null;
  const chain = await ask('chain');
  await keplr.experimentalSuggestChain(chain);
  await keplr.enable(chain.chainId);
  const key = await keplr.getKey(chain.chainId);
  return { chainId: chain.chainId, address: key.bech32Address, publicKey: toBase64(key.pubKey), name: key.name };
}

/** The same value always gives the same text, whatever order its fields are in. */
const steady = (v) => (Array.isArray(v) ? '[' + v.map(steady).join() + ']'
  : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + steady(v[k])).join() + '}' : JSON.stringify(v));

/** For messages Keplr does not know. It shows them field by field, with a sentence in the memo, where it would show bytes. */
async function signReadable(keplr, me, draft) {
  const doc = JSON.parse(draft.readable);
  const { signed, signature } = await keplr.signAmino(draft.chainId, me.address, doc, { preferNoSetFee: true, preferNoSetMemo: true });
  if (steady(signed) !== steady(JSON.parse(draft.readable))) throw new Error('Keplr changed the fee or the memo. Leave both as they are, then try again.');
  return { signed: { bodyBytes: fromBase64(draft.body), authInfoBytes: fromBase64(draft.authInfo) }, signature };
}

/**
 * Writes, signs, sends, and waits for the block. "me" is what account() gave, and "sent" is called once Keplr has signed.
 * An error named OtherAccount means that Keplr shows another account now: call account() again.
 */
export async function sign(me, intent, sent = () => {}) {
  if (inApp) {
    const { body } = await ask('write', { address: me.address, intent });
    const result = await askApp({ do: 'sign', address: me.address, body }); // comes back with its block
    sent();
    return { result, fee: result.fee, free: result.free };
  }
  const keplr = window.keplr;
  const key = await keplr.getKey(me.chainId);
  if (key.bech32Address !== me.address) throw Object.assign(new Error('Keplr now shows another account. Look at the page again, then repeat this.'), { name: 'OtherAccount' });
  const draft = await ask('prepare', { address: me.address, publicKey: me.publicKey, intent });
  const { signed, signature } = draft.readable ? await signReadable(keplr, me, draft) : await keplr.signDirect(draft.chainId, me.address, {
    bodyBytes: fromBase64(draft.body), authInfoBytes: fromBase64(draft.authInfo), chainId: draft.chainId,
    // Keplr takes anything that can write itself as a number. A plain 0, the first account's, it would leave out.
    accountNumber: { toString: () => draft.accountNumber },
  }, { preferNoSetFee: true, preferNoSetMemo: true });
  sent();
  const { hash } = await ask('send', { body: toBase64(signed.bodyBytes), authInfo: toBase64(signed.authInfoBytes), signature: signature.signature });
  return { result: await landing(hash), fee: draft.fee, free: draft.free };
}

/** Waits for the block that holds a transaction. */
export async function landing(hash) {
  for (let tries = 0; tries <= 60; tries++) {
    const result = await ask('result?hash=' + hash);
    if (result.height) return result;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error('No block has it after a minute. Look at your balance before you send it again.');
}
