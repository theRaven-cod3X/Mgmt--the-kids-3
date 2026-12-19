// Adult-only adapter. No subject IDs, email, wallet metadata or provider credentials
// go into a round. A player must still be unlocked at the moment of every operation.
import { store } from './store.js';
import { isAdult, reusableSession } from './gate.js';
import { safePlayerNumber } from './handle.js';
import { arcadeAccount, arcadeRankingPublic } from './api.js';
import { t } from './i18n.js';
import { createArcade } from './arcade.js';
import { emptyBook, finish, readBook } from './arcade-progress.js';
import { CLASSICS, isNewGame, verifyRound } from './arcade-rules.js';
import { sceneGames, openSceneGame } from './scene-games.js';

let guest = emptyBook();
const friends = new Set();
/** @type {ReturnType<typeof attach> | null} */
let active = null;
export function resetArcade() {
  active?.dispose(); active = null;
  guest = emptyBook(); friends.clear();
}
export function closeArcade() { active?.dispose(); active = null; }
function unlocked() {
  const player=store.current();
  return player?.pin && isAdult(player) ? player : null;
}
/** @param {string} key */
const translate = key => t(key,{g:'{g}',n:'{n}'});
/** @param {() => void} mainScores @param {(game:string,duet:boolean)=>void} [handoff]
 * @param {(game:string,seed?:number)=>void} [invite] */
function attach(mainScores,handoff,invite) {
  const me=unlocked(), book=me ? readBook(me.arcade) : guest;
  const abort = new AbortController();
  const valid = () => !abort.signal.aborted && me===unlocked();
  const userId = safePlayerNumber(me?.userId);
  const session = () => valid() && me && me.userId===userId && reusableSession(me) ? me.session || null : null;
  const account = userId && session() ? arcadeAccount(session,userId,abort.signal) : undefined;
  let endScene = () => {};
  const arcade = createArcade({
    t:translate, book, friends, mainScores, account, invite,
    classic: id => {
      const scene = sceneGames().find(item => item.id === id);
      if (scene && valid()) endScene = openSceneGame(scene);
    },
    handoff: store.current() ? handoff : undefined,
    publicBoard:me ? (game,period)=>arcadeRankingPublic(game,period,abort.signal) : undefined,
    persist: me ? () => {
      if (!valid()) return false;
      me.arcade=book;
      return store.save() && valid();
    } : undefined,
  });
  return {open:arcade.open, dispose:()=>{abort.abort();endScene();arcade.dispose();}};
}
/** @param {import('./arcade-types.js').ArcadeView} view @param {() => void} mainScores
 * @param {(game:string,duet:boolean)=>void} [handoff] @param {{game:string,duet:boolean}} [group]
 * @param {(game:string,seed?:number)=>void} [invite] */
export function launchArcade(view,mainScores,handoff,group,invite) {
  closeArcade();
  if (group && store.current()) return;
  active=attach(mainScores,handoff,invite);
  active.open(view,group);
}

/** An invitation has its own disposable round, separate even from ordinary guest play.
 * The application must first remove the unlocked player's view.
 * @param {string} game @param {number} seed @param {boolean} pass */
export function launchInvitedRound(game,seed,pass) {
  if (typeof game !== 'string' || !isNewGame(game) || !Number.isInteger(seed) || seed < 0 ||
      seed > 0xffffffff || typeof pass !== 'boolean' || store.current()) return false;
  closeArcade();
  active = createArcade({t:translate, invited:{game,seed,pass}});
  active.open();
  return true;
}

window.addEventListener('pip-arcade-finish',e=>{
  if (!(e instanceof CustomEvent)) return;
  const r=verifyRound(e.detail);
  if (!r?.done || !CLASSICS.includes(r.game)) return;
  const me=unlocked();
  const book=me ? readBook(me.arcade) : guest;
  finish(book,r,'solo',0);
  if (me) { me.arcade=book; store.save(); }
});
