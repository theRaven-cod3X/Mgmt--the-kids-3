// The ticket, QR and clipboard always point to exactly the same invitation.
// A private board stays off the screen a friend is being asked to scan.
// An invitation to a board carries only the game and, for games 8 to 12, a starting number:
// no move, score, profile or player details (invite-code.js). Brought back from codex/release-navigation.
import { el } from './elements.js';
import { SITE_URL, AI_NAME, IN_APP } from './config.js';
import { qrSvg } from './qr.js';
import { t } from './speak.js';
import { pipFace } from './scenes.js';
import { icon } from './stage.js';
import { allGames, gameBadge } from './scene-games.js';
import { safePlayerNumber } from './handle.js';
import { privateInvitations } from './api.js';
import { saveInviteQr, canScanInvite, scanInvite } from './invite-qr.js';
import { inviteBoard, offlineCode, privateLink, publicLink, readInvitation, seededGame } from './invite-code.js';

/** @typedef {import('./invite-code.js').InviteBoard} Board */
/** @typedef {import('./invite-code.js').Invitation} Invitation */
/** @typedef {'friend'|'public'|'offline'|'private'} Mode */
/**
 * @typedef {{
 *   session: () => string | null, player: string | null,
 *   incoming: Invitation | 'invalid' | null,
 *   play: (board: Board) => void,
 * }} BoardOptions
 */

/** @param {Pick<import('./store.js').GameRecord,'id'|'shared'|'versus'> | undefined} game */
export function invitationFor(game) {
  const shared = game?.shared === true && !game.versus && /^L-[A-Z2-9]{6}$/.test(game.id);
  return { shared, url: SITE_URL + '/' + (shared ? '?invite=' + game.id : '') };
}

// The games a board can point at, numbered as on the shelf. Flappy Rocket and the zodiac are not on the wire yet.
const BOARD_GAMES = ['stars', 'rocket', 'flight', 'ai', 'music', 'family', 'pairs', 'falling', 'beat', 'mail', 'comet', 'seed'];
/** @param {string} id */
function boardTitle(id) {
  if (id === 'life') return t('The Game of Life');
  if (id === 'games') return t('Pip’s games');
  const game = allGames().find(g => g.id === id);
  return game ? game.n + ' · ' + game.title : 'Pip';
}
/** @param {string} id */
function boardPicture(id) {
  if (BOARD_GAMES.includes(id)) return gameBadge(/** @type {any} */ (id));
  return el('span', { class: 'ticket-board-pip', html: pipFace('', '#fffaf1'), 'aria-hidden': 'true' });
}
/** @param {Mode} mode */
const modeTitle = mode => mode === 'public' ? t('Public online') : mode === 'offline' ? t('Private offline') :
  mode === 'private' ? t('Private online') : t('Invite link');
/** @param {Mode} mode */
const modeNote = mode => mode === 'public' ? t('Anyone with the link can play. No profile or score is included.') :
  mode === 'offline' ? t('Play nearby without an account. Anyone with the code can play this board.') :
  mode === 'private' ? t('One signed-in friend. One use. Expires in 24 hours.') :
  t('Send this link. Your friend gets their own player on their own device.');
/** Private invites need a signed-in adult on the website, not the installed app. */
const signInNote = () => IN_APP ? [el('p', { class: 'soft', text: t('For private invites, open gameoflife.digital in your browser.') })] :
  [el('p', { class: 'soft', text: t('Sign in to use private invites.') }), el('a', { class: 'btn', href: '#wallet', text: t('Sign in') })];

/**
 * @param {{url: string, mosaic: HTMLElement | null, score: { wins: number, games: number } | null, boards?: BoardOptions}} options
 */
export function invitation({ url, mosaic, score, boards }) {
  const controller = new AbortController();
  const field = document.createElement('input');
  field.id = 'invite-link'; field.readOnly = true; field.value = url; field.dir = 'ltr';
  field.addEventListener('focus', () => field.select());
  const done = el('p', { class: 'soft', role: 'status' });
  const label = el('label', { for: 'invite-link', text: t('Invite link') });
  const linkBox = el('div', { class: 'ticket-link tw:grid tw:gap-2' }, [label, field]);
  const qr = el('div', { class: 'invite-qr' });
  const caption = el('figcaption', { text: t('PIP the Bot LLM') });
  const scan = el('figure', { class: 'ticket-scan' }, [
    el('div', { class: 'ticket-pip', html: pipFace('', '#fffaf1'), 'aria-hidden': 'true' }), qr, caption]);
  /** @type {Mode} */
  let mode = 'friend';
  let board = inviteBoard('stars');
  /** @type {{code: string, expiresAt: string} | null} */
  let secret = null;
  const api = boards && !IN_APP && boards.player && boards.session() ? privateInvitations(boards.session, controller.signal) : null;

  const copy = async () => {
    try { await navigator.clipboard.writeText(field.value); done.textContent = mode === 'offline' ? t('Done') : t('Link copied.'); }
    catch {
      if (!field.isConnected) return;
      field.focus(); field.select(); done.textContent = t('Select the link and copy it.');
    }
  };
  /** @param {string} text @param {string} name @param {() => string} [link] */
  function share(text, name, link = () => field.value) {
    if (typeof navigator.share !== 'function') return null;
    return el('button', { type: 'button', class: 'btn', text: name, onclick: () =>
      navigator.share({ title: t('PIP the Bot LLM'), text, url: link() }).catch(() => {}) });
  }
  const copyButton = el('button', { type: 'button', class: 'btn', id: 'invite-copy', text: t('Copy link'), onclick: copy });
  const shareButton = share(t('Can you beat {ai}?', { ai: AI_NAME }), t('Share…'));
  const actions = el('div', { class: 'ticket-actions tw:flex tw:flex-wrap tw:gap-2' });
  const saveButton = el('button', { type: 'button', class: 'btn', id: 'invite-save', text: t('Save QR code'),
    onclick: () => void saveInviteQr(field.value).catch(() => { done.textContent = t('That did not work. Try again.'); }) });

  // What the friend gets: the whole game, or one board in one of three ways.
  const note = el('p', { class: 'ticket-mode-note' });
  const art = el('span', { class: 'ticket-board-art', 'aria-hidden': 'true' });
  const select = /** @type {HTMLSelectElement} */ (el('select', { id: 'invite-game' }));
  for (const id of BOARD_GAMES) select.append(el('option', { value: id, text: boardTitle(id) }));
  select.addEventListener('change', () => { board = inviteBoard(select.value); secret = null; draw(); });
  const gameRow = el('div', { class: 'ticket-game' }, [art,
    el('div', { class: 'ticket-game-pick' }, [el('label', { for: 'invite-game', text: t('Choose a game') }), select])]);
  const chips = /** @type {Mode[]} */ (['friend', 'public', 'offline', 'private']).map(key =>
    el('button', { type: 'button', class: 'ticket-mode', 'data-mode': key,
      text: key === 'friend' ? t('Pip’s games') : modeTitle(key), onclick: () => { mode = key; secret = null; draw(); } }));
  const recipient = /** @type {HTMLInputElement} */ (el('input', { id: 'invite-recipient', type: 'text', autocomplete: 'off',
    maxlength: '13', placeholder: '0_000000', dir: 'ltr', spellcheck: 'false' }));
  const privateForm = el('div', { class: 'ticket-private tw:grid tw:gap-2' });
  const expires = el('p', { class: 'soft ticket-expiry' });
  const cancel = el('button', { type: 'button', class: 'btn', id: 'invite-revoke', text: t('Cancel invite'), onclick: () => {
    if (!api || !secret) return;
    void api.revoke(secret.code).then(() => { secret = null; draw(); done.textContent = t('Invite cancelled'); },
      () => { done.textContent = t('That did not work. Try again.'); });
  } });
  const create = () => {
    const number = safePlayerNumber(recipient.value.trim());
    if (!api || !number || number === boards?.player) {
      recipient.setAttribute('aria-invalid', 'true'); recipient.focus(); done.textContent = t('Enter a different player number.'); return;
    }
    recipient.removeAttribute('aria-invalid');
    done.textContent = t('Loading…');
    api.create(board, number).then(value => { secret = value; draw(); },
      () => { if (field.isConnected) done.textContent = t('That did not work. Try again.'); });
  };
  recipient.addEventListener('keydown', e => { if (e.key === 'Enter') create(); });

  function draw() {
    const friend = mode === 'friend', offline = mode === 'offline';
    const value = friend ? url : offline ? offlineCode(board) : mode === 'private' ? (secret ? privateLink(secret.code) : '') : publicLink(board);
    for (const chip of chips) chip.setAttribute('aria-pressed', String(chip.dataset.mode === mode));
    gameRow.hidden = friend;
    art.replaceChildren(boardPicture(board.game));
    note.textContent = modeNote(mode);
    field.value = value;
    label.textContent = offline ? t('Offline code') : t('Invite link');
    copyButton.textContent = offline ? t('Copy code') : t('Copy link');
    linkBox.hidden = !value;
    // Only the actions this invitation has are on the ticket, in this order.
    actions.replaceChildren(...[
      value ? copyButton : null, value && !offline ? shareButton : null, value && !friend ? saveButton : null,
      mode === 'private' && secret ? cancel : null,
    ].filter(button => button !== null));
    qr.innerHTML = value ? qrSvg(value, { level: friend ? 'M' : 'Q', label: label.textContent + ' (QR)' }) : '';
    scan.hidden = !value;
    caption.textContent = friend ? t('PIP the Bot LLM') : boardTitle(board.game);
    expires.hidden = !secret;
    if (secret) expires.textContent = new Date(secret.expiresAt).toLocaleString();
    privateForm.hidden = mode !== 'private' || !!secret;
    privateForm.replaceChildren(...(privateForm.hidden ? [] : api ? [
      el('label', { for: 'invite-recipient', text: t('Enter your friend’s player number.') }), recipient,
      el('p', { class: 'soft', text: t('New invites replace your previous private invite.') }),
      el('button', { type: 'button', class: 'btn', id: 'invite-create', text: t('Create invite'), onclick: create }),
    ] : signInNote()));
    done.textContent = '';
  }

  // Score stays folded away until requested, with a separate native Share action.
  const words = score?.games ? t('My score against {ai} in PIP the Bot LLM: {w} wins in {n} games. Can you beat it?',
    { ai: AI_NAME, w: score.wins, n: score.games }) : '';
  const section = el('section', { class: 'ticket', 'aria-labelledby': 'invite-title' }, [
    el('div', { class: 'ticket-message tw:grid tw:gap-4' }, [
      el('p', { class: 'kicker' }, [el('span', { html: icon('letter'), 'aria-hidden': 'true' }), t('Invite')]),
      el('h1', { id: 'invite-title', text: t('Bring a friend to play {ai}', { ai: AI_NAME }) }),
      ...(boards ? [el('div', { class: 'ticket-modes', role: 'group', 'aria-label': t('Invite') }, chips), gameRow] : []),
      note, privateForm, linkBox, expires,
      actions,
      done,
    ]),
    scan,
    boards ? joinBoard(boards, api) : null,
    words ? el('details', { class: 'ticket-score' }, [
      el('summary', { text: t('The score') }), el('p', { text: words }),
      share(words, t('Share this result?'), () => url),
    ]) : null,
    mosaic ? el('details', { class: 'ticket-mosaic' }, [
      el('summary', { text: t('Your latest mosaic') }), mosaic,
    ]) : null,
  ]);
  // A friend arriving with a board sees it first, above the sender's own ticket.
  if (boards?.incoming) section.classList.add('is-joining');
  draw();
  return { root: section, dispose: () => controller.abort() };
}

/**
 * Join a game: paste a link, type an offline code or pick a QR image. It never navigates to what it reads.
 * @param {BoardOptions} options @param {ReturnType<typeof privateInvitations> | null} api
 */
function joinBoard(options, api) {
  const box = /** @type {HTMLDetailsElement} */ (el('details', { class: 'ticket-join', id: 'invite-join' }));
  const body = el('div', { class: 'ticket-join-body' });
  const status = el('p', { class: 'soft', role: 'status' });
  const input = /** @type {HTMLInputElement} */ (el('input', { id: 'invite-input', type: 'text', autocomplete: 'off', spellcheck: 'false', maxlength: '160', dir: 'ltr' }));
  /** @type {AbortController | null} */
  let reading = null;
  /** @param {Board} board */
  function ready(board) {
    const play = el('button', { type: 'button', class: 'btn go', id: 'invite-play', text: seededGame(board.game) ? t('Play alone') : t('Play'), onclick: () => options.play(board) });
    body.replaceChildren(
      el('div', { class: 'ticket-game' }, [el('span', { class: 'ticket-board-art', 'aria-hidden': 'true' }, [boardPicture(board.game)]),
        el('strong', { text: boardTitle(board.game) })]),
      el('p', { class: 'soft', text: t('No player details are shared.') }),
      el('div', { class: 'tw:flex tw:flex-wrap tw:gap-2' }, [play, el('button', { type: 'button', class: 'btn', text: t('Join a game'), onclick: form })]),
      status);
    status.textContent = '';
    box.open = true;
    play.focus();
  }
  /** @param {Invitation | 'invalid'} found */
  function open(found) {
    box.open = true;
    if (found === 'invalid') { form(); status.textContent = t('Invalid invite'); return; }
    if (found.kind !== 'private') { ready(found.board); return; }
    body.replaceChildren(el('p', { text: t('This invite opens a private game.') }), el('p', { class: 'soft', text: modeNote('private') }));
    if (!api) { body.append(...signInNote(), status); return; }
    body.append(el('button', { type: 'button', class: 'btn go', id: 'invite-accept', text: t('Open invite'), onclick: () => {
      status.textContent = t('Loading…');
      api.accept(found.code).then(ready, (/** @type {{status?: number}} */ error) => {
        status.textContent = error?.status === 404 ? t('This invite expired, was cancelled or is for another player.') : t('That did not work. Try again.');
      });
    } }), status);
  }
  /** @param {string} value */
  const read = value => {
    const found = readInvitation(value);
    if (found) { input.value = ''; open(found); }
    else { input.setAttribute('aria-invalid', 'true'); input.focus(); status.textContent = t('Invalid invite'); }
  };
  input.addEventListener('keydown', e => { if (e.key === 'Enter') read(input.value); });
  function form() {
    input.removeAttribute('aria-invalid');
    const buttons = el('div', { class: 'tw:flex tw:flex-wrap tw:gap-2' }, [
      el('button', { type: 'button', class: 'btn', id: 'invite-open', text: t('Open invite'), onclick: () => read(input.value) }),
    ]);
    if (canScanInvite()) {
      const image = /** @type {HTMLInputElement} */ (el('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', hidden: true }));
      image.addEventListener('change', () => {
        const file = image.files?.[0]; image.value = '';
        if (!file) return;
        reading?.abort(); reading = new AbortController();
        status.textContent = '';
        scanInvite(file, reading.signal, read, () => { status.textContent = t('Enter the code instead.'); });
      });
      buttons.append(image, el('button', { type: 'button', class: 'btn', id: 'invite-scan', text: t('Choose a QR image'), onclick: () => image.click() }));
    }
    body.replaceChildren(el('label', { for: 'invite-input', text: t('Paste a link or enter a code') }), input, buttons,
      el('p', { class: 'soft', text: t('No player details are shared.') }), status);
  }
  form();
  box.append(el('summary', { text: t('Join a game') }), body);
  if (options.incoming) open(options.incoming);
  return box;
}
