import { el } from './elements.js';
import { plain } from './speak.js';
import { bankTransfer, fundraiserWallets } from './support-data.js';
import { qrSvg } from './qr.js';
import { SUPPORT_WORDS as words } from './support-words.js';

/** Copy public text on request. The fallback stays selectable when clipboard permission is unavailable.
 * @param {string} label @param {string} value @param {string} [context] */
export function copyPublic(label, value, context = '') {
  const notice = el('span', { class: 'cup-copy-note', role: 'status' });
  const button = el('button', { type: 'button', text: label, 'aria-label': context ? label + ' · ' + context : label });
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(value);
      notice.textContent = context ? '✓ ' + context : plain('Link copied.');
    } catch {
      notice.replaceChildren(el('code', { dir: 'ltr', text: value }));
    }
  });
  return el('span', { class: 'cup-copy' }, [button, notice]);
}

/** A second deliberate click is required to fetch any reviewed public bank details.
 * @param {HTMLElement} box @param {AbortSignal} signal */
async function bankCard(box, signal) {
  const unavailable = () => { if (!signal.aborted) box.textContent = plain('Coming soon'); };
  try {
    const status = await bankTransfer(signal);
    if (!status || signal.aborted) return unavailable();
    const button = /** @type {HTMLButtonElement} */ (el('button', { type: 'button', text: plain(words.reveal) }));
    box.replaceChildren(button);
    button.addEventListener('click', async () => {
      button.disabled = true;
      const details = await bankTransfer(signal, true).catch(() => null);
      if (signal.aborted) return;
      if (!details?.account || !details.recipient) return unavailable();
      const close = el('button', { type: 'button', text: plain('Close'), onclick: () => {
        button.disabled = false;
        box.replaceChildren(button);
        button.focus();
      } });
      box.replaceChildren(el('bdi', { text: details.recipient }), el('code', { dir: 'ltr', text: details.account }), close);
      close.focus({ preventScroll: true });
    });
  } catch { unavailable(); }
}

/** @param {HTMLElement} box @param {AbortSignal} signal */
async function walletCard(box, signal) {
  const rows = await fundraiserWallets(signal).catch(() => []);
  if (signal.aborted || !rows.length) return;
  // The QR code and the copy button carry the same reviewed text. A wallet app
  // shows what it read: compare it, character by character, before sending.
  box.replaceChildren(el('p', { class: 'cup-warning', text: plain(words.check) }),
    ...rows.map(({ chain, address }) => el('div', { class: 'cup-address' }, [
      el('b', { text: chain }), el('code', { dir: 'ltr', text: address }),
      el('span', { class: 'cup-qr', html: qrSvg(address, { label: plain(words.qr) + ' · ' + chain }) }),
      copyPublic(plain('Copy address'), address, chain),
    ])));
}

/** Nothing is fetched on opening the page. Clear details on collapse, navigation and bfcache entry.
 * @param {AbortSignal} page */
export function giftOptions(page) {
  const cards = el('div', { class: 'cup-methods' });
  const gifts = /** @type {HTMLDetailsElement} */ (el('details', { class: 'gift-options' }, [
    el('summary', {}, [el('span', { text: 'OpenBank · Crypto' }), el('bdi', { text: '18+' })]),
    el('p', { class: 'cup-warning', text: plain(words.safe) }),
    cards,
  ]));
  /** @type {AbortController | null} */
  let visit = null;
  const clear = () => {
    visit?.abort();
    visit = null;
    cards.replaceChildren();
  };
  page.addEventListener('abort', () => { gifts.open = false; clear(); }, { once: true });
  gifts.addEventListener('toggle', () => {
    clear();
    if (!gifts.open || page.aborted || !gifts.isConnected) return;
    visit = new AbortController();
    const bank = el('div', { role: 'status', text: plain('Coming soon') });
    const crypto = el('div', { role: 'status', text: plain('Coming soon') });
    cards.append(
      el('section', {}, [el('h3', { text: 'OpenBank · SEPA' }), bank]),
      el('section', {}, [el('h3', { text: 'Crypto' }), crypto]),
    );
    void bankCard(bank, visit.signal);
    void walletCard(crypto, visit.signal);
  });
  return gifts;
}
