// The ticket, QR and clipboard always point to exactly the same invitation.
// A private board stays off the screen a friend is being asked to scan.
import { el } from './elements.js';
import { SITE_URL, AI_NAME } from './config.js';
import { qrSvg } from './qr.js';
import { t } from './i18n.js';
import { pipFace } from './scenes.js';
import { icon } from './stage.js';

/** @param {Pick<import('./store.js').GameRecord,'id'|'shared'|'versus'> | undefined} game */
export function invitationFor(game) {
  const shared = game?.shared === true && !game.versus && /^L-[A-Z2-9]{6}$/.test(game.id);
  return { shared, url: SITE_URL + '/' + (shared ? '?invite=' + game.id : '') };
}

/**
 * @param {{url: string, mosaic: HTMLElement | null, score: { wins: number, games: number } | null}} options
 */
export function invitation({ url, mosaic, score }) {
  const field = document.createElement('input');
  field.id = 'invite-link'; field.readOnly = true; field.value = url; field.dir = 'ltr';
  field.addEventListener('focus', () => field.select());
  const done = el('p', { class: 'soft', role: 'status' });
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); done.textContent = t('Link copied.'); }
    catch {
      if (!field.isConnected) return;
      field.focus(); field.select(); done.textContent = t('Select the link and copy it.');
    }
  };

  /** @param {string} text @param {string} label */
  function share(text, label) {
    if (typeof navigator.share !== 'function') return null;
    return el('button', { type: 'button', class: 'btn', text: label, onclick: () =>
      navigator.share({ title: t('PIP the Bot LLM'), text, url }).catch(() => {}) });
  }
  // Score stays folded away until requested, with a separate native Share action.
  const words = score?.games ? t('My score against {ai} in PIP the Bot LLM: {w} wins in {n} games. Can you beat it?',
    { ai: AI_NAME, w: score.wins, n: score.games }) : '';
  const label = t('Invite link');
  return el('section', { class: 'ticket', 'aria-labelledby': 'invite-title' }, [
    el('div', { class: 'ticket-message tw:grid tw:gap-4' }, [
      el('p', { class: 'kicker' }, [el('span', { html: icon('letter'), 'aria-hidden': 'true' }), t('Invite')]),
      el('h1', { id: 'invite-title', text: t('Bring a friend to play {ai}', { ai: AI_NAME }) }),
      el('p', { text: t('Send this link. Your friend gets their own player on their own device.') }),
      el('div', { class: 'ticket-link tw:grid tw:gap-2' }, [el('label', { for: 'invite-link', text: label }), field]),
      el('div', { class: 'ticket-actions tw:flex tw:flex-wrap tw:gap-2' }, [
        el('button', { type: 'button', class: 'btn', text: t('Copy link'), onclick: copy }),
        share(t('Can you beat {ai}?', { ai: AI_NAME }), t('Share…')),
      ]),
      done,
    ]),
    el('figure', { class: 'ticket-scan' }, [
      el('div', { class: 'ticket-pip', html: pipFace('', '#fffaf1'), 'aria-hidden': 'true' }),
      el('div', { class: 'invite-qr', html: qrSvg(url, { label: label + ' (QR)' }) }),
      el('figcaption', { text: t('PIP the Bot LLM') }),
    ]),
    words ? el('details', { class: 'ticket-score' }, [
      el('summary', { text: t('The score') }), el('p', { text: words }),
      share(words, t('Share this result?')),
    ]) : null,
    mosaic ? el('details', { class: 'ticket-mosaic' }, [
      el('summary', { text: t('Your latest mosaic') }), mosaic,
    ]) : null,
  ]);
}
