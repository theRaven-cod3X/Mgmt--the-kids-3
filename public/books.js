// The books' home on gameoflife.digital: one card per book in the catalogue (BOOKS in config.js), each with its own
// address (books.html#gaia), and the print qualities with the prices they set. Nothing is sent anywhere.
import { BOOKS } from './config.js';
import { PRINT_LEVELS, SIGNED_EDITION, priceText } from './tags.js';
import { mountHelp } from './pip-help.js';
import { availableWallets, connectWallet, signMessage } from './wallet.js';

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
/** @param {string} tag @param {Record<string, string>} [attrs] @param {(Node | string)[]} [children] */
const el = (tag, attrs = {}, children = []) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); n.append(...children); return n; };

// The little book of the game, inside the game itself: every page, to read now.
$('book-list').append(el('section', { class: 'card book', id: 'little' }, [
  el('h2', {}, ['Violent Night: the little book']),
  el('p', { class: 'soft' }, ['The whole game and the idea behind it, one short page at a time, with the handbook of every button.']),
  el('p', { class: 'actions' }, [el('a', { class: 'btn primary', href: './#manual' }, ['Read it'])]),
]));
for (const b of BOOKS) {
  if (b.key === 'dao') { $('book-list').append(daoCard()); continue; }
  $('book-list').append(el('section', { class: 'card book', id: b.key }, [
    el('h2', {}, [b.title]),
    b.read ? el('p', { class: 'actions' }, [el('a', { class: 'btn primary', href: b.read }, ['Read it'])])
      : el('p', { class: 'soft' }, ['The book itself comes here soon: to read online, and to print.']),
    el('p', { class: 'actions' }, [el('a', { class: 'btn', href: `codes.html` }, ['Make a code for a printed copy'])]),
  ]));
}

// ---------- the DAO book: a quick download for everyone, and an NFT for a connected wallet ----------
/** @typedef {{ edition: string, date: string, file: string, sha256: string, pages: number, changes?: string, nfts?: number }} Edition */
/** @param {string} method @param {string} path @param {unknown} [body] @returns {Promise<Record<string, unknown>>} */
async function call(method, path, body) {
  const r = await fetch(`/api${path}`, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  const data = /** @type {Record<string, unknown>} */ (text ? JSON.parse(text) : {});
  if (!r.ok) throw new Error(String(data.error || `The server answered ${r.status}.`));
  return data;
}
function daoCard() {
  const note = el('p', { class: 'soft', role: 'status' }), editions = el('ul', { class: 'editions' }), download = el('p', { class: 'actions' });
  const mm = el('button', { class: 'btn', type: 'button' }, ['Get the NFT with MetaMask']), cosmos = el('button', { class: 'btn', type: 'button' }, ['Get the NFT with Keplr or Leap']);
  let latest = '';
  /** @param {string} text @param {boolean} [bad] */
  const say = (text, bad = false) => { note.textContent = text; note.classList.toggle('bad', bad); };
  // The editions come from the same list the game reads; the PDF works without any wallet.
  fetch('dao/editions.json').then((r) => r.json()).then((/** @type {{ latest: string, editions: Edition[] }} */ list) => {
    latest = list.latest;
    const now = list.editions.find((e) => e.edition === list.latest) || list.editions[0];
    download.replaceChildren(el('a', { class: 'btn primary', href: `dao/${now.file}`, download: `the-dao-book-${now.edition}.pdf` }, [`Download the PDF (${now.pages} pages)`]),
      el('a', { class: 'btn', href: `dao/${now.file}`, target: '_blank', rel: 'noopener' }, ['Read it here']));
    editions.replaceChildren(...list.editions.map((e) => el('li', {}, [el('a', { href: `dao/${e.file}`, download: `the-dao-book-${e.edition}.pdf` }, [`Edition ${e.edition}`]), ` · ${e.date} · ${e.pages} pages`, ...(e.changes ? [el('br'), el('small', { class: 'soft' }, [e.changes])] : [])])));
  }).catch(() => say('The editions could not be loaded. Try again later.', true));
  /** @param {Record<string, unknown>} m */
  const done = (m) => say(`Your NFT of edition ${m.edition} is reserved for ${String(m.address).slice(0, 10)}…: ${m.status === 'minted' ? `minted (${m.tx}).` : 'it is minted to this wallet when the DAO’s chain runs. Nothing more to do.'}`);
  mm.addEventListener('click', async () => {
    const eth = /** @type {{ request: (a: { method: string, params?: unknown[] }) => Promise<unknown> } | undefined} */ (/** @type {Record<string, unknown>} */ (/** @type {unknown} */ (window)).ethereum);
    if (!eth) return say('Connect a crypto wallet first: MetaMask was not found in this browser.', true);
    try {
      say('MetaMask is asking which account to use…');
      const [address] = /** @type {string[]} */ (await eth.request({ method: 'eth_requestAccounts' }));
      const c = await call('POST', '/dao/book/challenge', { address, edition: latest });
      say('Read the words in MetaMask, then sign. Nothing is paid and nothing moves.');
      const hex = '0x' + [...new TextEncoder().encode(String(c.message))].map((b) => b.toString(16).padStart(2, '0')).join('');
      const signature = /** @type {string} */ (await eth.request({ method: 'personal_sign', params: [hex, address] }));
      done(await call('POST', '/dao/book/mint', { nonce: c.nonce, signature }));
    } catch (error) { say(error instanceof Error ? error.message : 'That did not work. Try again.', true); }
  });
  cosmos.addEventListener('click', async () => {
    const wallet = availableWallets()[0];
    if (!wallet) return say('Connect a crypto wallet first: neither Keplr nor Leap was found in this browser.', true);
    try {
      const address = await connectWallet(wallet.id);
      const c = await call('POST', '/dao/book/challenge', { address, edition: latest });
      say(`Read the words in ${wallet.name}, then sign. Nothing is paid and nothing moves.`);
      done(await call('POST', '/dao/book/mint', { nonce: c.nonce, ...(await signMessage(wallet.id, address, String(c.message))) }));
    } catch (error) { say(error instanceof Error ? error.message : 'That did not work. Try again.', true); }
  });
  return el('section', { class: 'card book', id: 'dao' }, [
    el('h2', {}, ['The book of the Game of Life DAO']),
    el('p', { class: 'soft' }, ['The Charter, the dukát and the chain in one book. Free for everyone, without an account. Once every seat of the Senate is filled, the Assembly votes on each new edition.']),
    download, el('details', {}, [el('summary', {}, ['Every edition']), editions]),
    el('h3', {}, ['Your copy as an NFT']),
    el('p', { class: 'soft' }, ['Only with a crypto wallet connected: you sign one message with it, so the NFT can only go to a wallet that is really yours. Signing costs nothing and moves no funds. One NFT per wallet and edition.']),
    el('p', { class: 'actions' }, [mm, cosmos]), note,
    el('p', { class: 'soft small' }, ['Your crypto wallet, your funds, your fun. Don’t use crypto if you are a newbie or a kid.']),
  ]);
}
for (const l of PRINT_LEVELS) $('level-list').append(el('li', {}, [el('b', {}, [l.name]), ` ${priceText(l)}`]));
$('signed-line').textContent = `Each quality costs ten times the one before. There are also ${SIGNED_EDITION.size} signed copies, numbered and signed by the maker, at ${priceText(SIGNED_EDITION)} each.`;
// Opened at a book's address: bring that book into view.
const at = location.hash.slice(1);
if (at && BOOKS.some((b) => b.key === at)) document.getElementById(at)?.scrollIntoView();
// Pip, nearly on Earth, asks for help here too: the adults' list, with the game on this very site.
mountHelp({ audience: 'adults', links: { life: './' } });
