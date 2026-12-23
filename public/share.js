// A result is private until this player reviews it and presses Share. Keep both the
// consent and the in-flight request out of the stored game and out of the next round.
import { leave } from './screens.js';
import { ageBand, reusableSession } from './gate.js';
import { handleFor } from './handle.js';
import { VALUES } from './config.js';
import { t } from './speak.js';
import { sizes } from './life.js';

/** @typedef {import('./store.js').Player} Player */
/** @typedef {import('./store.js').GameRecord} GameRecord */
/** @typedef {Pick<typeof import('./api.js').api,'checkNickname'|'saveGame'|'deleteGame'>} Publisher */

/** @param {Player} player */
export function publicIdentity(player) {
  const kinds = player.profileTypes == null ? [player.profileType] : Array.isArray(player.profileTypes) ? player.profileTypes : [];
  // Anonymous wins: a player who picks both kinds is shown without the nickname.
  const nickname = kinds.includes('public') && !kinds.includes('anonymous') && typeof player.name === 'string' ? player.name : null;
  const base = nickname || handleFor(player.tag);
  const handle = player.userId ? base.replace(/\s+\d+$/, '').replace(/\s+/g, '') + '_' + player.userId : base;
  return { nickname, handle };
}

/** The preview and POST use the same allowlist. No local id, PIN, arbitrary profile fields
 * or typed wallet address travels with a drawing. The server independently checks DAO proof.
 * @param {Player} player @param {GameRecord} game @param {string} language */
export function review(player, game, language) {
  const { nickname, handle } = publicIdentity(player);
  const answers = player.shareValue === true && player.value && VALUES.includes(player.value) ? { value: player.value, ageGroup: ageBand(player.ageGroup) } : undefined;
  const wallet = player.dao?.address && player.dao.address === player.wallet ? player.dao.address : undefined;
  const body = {
    small: game.small, big: game.big, guess: game.guess, language,
    ...(game.team ? { team: game.team } : {}),
    ...(game.parent ? { parent: game.parent } : {}),
    ...(answers ? { answers } : {}),
    ...(wallet ? { wallet } : {}),
    ...(nickname ? { public: true, name: nickname } : {}),
  };
  return { handle, body };
}

/** @param {Player} player @param {GameRecord} game */
export function eligible(player, game) {
  return player.share === true && reusableSession(player) && !game.shared && !game.versus &&
    game.generations <= sizes(game.level).cap &&
    (!game.parent || game.parentPublic === true) && player.games.includes(game) && (game.small + game.big).split('1').length > 3;
}

/** One confirmation, bound to this exact player, session, saved record and disclosure.
 * No background retries. A lost response could mean the server already published the game.
 * @param {Player} player @param {GameRecord} game @param {string} language
 * @param {() => boolean} stillHere @param {Publisher} api */
export function publication(player, game, language, stillHere, api) {
  const session = player.session, preview = review(player, game, language);
  const valid = () => stillHere() && player.session === session && eligible(player, game) &&
    JSON.stringify(review(player, game, language)) === JSON.stringify(preview);
  let used = false;
  async function confirm() {
    if (used || !session || !valid()) return { state: 'cancelled' };
    used = true;
    const body = preview.body;
    let sent = false;
    try {
      // Refresh approval at the point of consent, never substitute a different nickname.
      let nameToken;
      if (body.name) {
        const approval = await api.checkNickname(body.name);
        if (!approval.ok || !approval.token || approval.name !== body.name) return { state: 'name' };
        nameToken = approval.token;
      }
      if (!valid()) return { state: 'cancelled' };
      sent = true;
      const saved = await api.saveGame({ ...body, ...(nameToken ? { nameToken } : {}) }, session);
      if (saved.right !== game.right || saved.generations !== game.generations || saved.guess !== body.guess) {
        try { await api.deleteGame(saved.id, saved.deleteToken); }
        catch { return { state: 'unknown' }; }
        return { state: 'failed' };
      }
      return { state: 'shared', saved };
    } catch (error) {
      const status = /** @type {import('./api.js').ApiError} */ (error).status || 0;
      if (status === 401) return { state: 'expired' };
      return { state: sent && !(status >= 400 && status < 500) ? 'unknown' : 'failed' };
    }
  }
  return { preview, confirm };
}

/** @param {string} state */
export function shareMessage(state) {
  if (state === 'expired') return t('Your session ended. Sign in again to share.');
  if (state === 'name') return t('Please choose a kinder nickname.');
  if (state === 'unknown') return t('We could not confirm publication. Check the gallery before trying again.');
  if (state === 'shared') return t('Mosaic saved to the gallery');
  if (state === 'pending') return t('Sharing…');
  return t('Could not share. Your local result is unchanged.');
}

/** @param {ReturnType<typeof review>} preview @param {string} answer @param {() => void} send */
export function reviewDialog({ handle, body }, answer, send) {
  const dialog = document.createElement('dialog');
  dialog.className = 'share-review';
  dialog.setAttribute('aria-labelledby', 'share-title');
  /** @param {string} tag @param {string} text */
  const line = (tag, text) => {
    const node = document.createElement(tag); node.textContent = text; dialog.append(node); return node;
  };
  line('h2', t('Share this result?')).id = 'share-title';
  line('p', t('Anyone can see your drawings, prediction, mosaic and team.'));
  line('p', t('The gallery shows your public nickname. With a private profile the leaderboard uses a generated name.'));
  line('strong', t('Shown as {name}', { name: '\u2068' + handle + '\u2069' }));
  if (body.wallet) line('p', t('Crypto profile'));
  if (body.name) line('p', t('Public profile') + ' · ' + body.name);
  if (body.parent) line('p', t('World') + ' · ' + body.parent);
  line('h3', t('Also sent privately'));
  line('p', t('Language') + ' · ' + body.language);
  if (body.answers) line('p', t('Your answer and age group') + ' · ' + answer + ' · ' + body.answers.ageGroup);
  if (body.wallet) line('p', t('Verified wallet address') + ' · ' + body.wallet);
  line('p', t('Our server checks the game. Pip may use AI to comment on the result.'));
  const actions = document.createElement('div'); actions.className = 'share-actions';
  /** @param {string} label @param {string} cls */
  const button = (label, cls) => {
    const node = document.createElement('button');
    node.type = 'button'; node.className = cls; node.dataset.tip = node.textContent = label;
    actions.append(node); return node;
  };
  const cancel = button(t('Keep private'), 'btn');
  cancel.autofocus = true;
  cancel.onclick = () => dialog.close();
  const confirm = button(t('Share'), 'btn primary');
  confirm.onclick = () => { confirm.disabled = true; dialog.close(); send(); };
  dialog.addEventListener('close', () => leave(dialog), { once: true });
  dialog.append(actions);
  return dialog;
}
