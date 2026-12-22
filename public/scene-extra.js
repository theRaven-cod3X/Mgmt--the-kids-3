// Games 13 and 14. Codex wrote Flappy Rocket and the zodiac game on codex/dao-chamber
// (19 Dec 2026). Each opens its own full window, so the game dialog shows a short
// start card. Nothing is saved: the zodiac badge lasts only for this visit.
import { t, baseLanguage } from './speak.js';
import { openFlappy } from './flappy.js';
import { closeZodiac, zodiacCard } from './zodiac-game.js';
import { STATIONS, stationWords } from './stations.js';
import { pipFace } from './scenes.js';

/** @typedef {'flappy'|'zodiac'} ExtraId */
/** @type {ExtraId[]} */
export const EXTRA_IDS = ['flappy', 'zodiac'];
/** @param {string} id @returns {id is ExtraId} */
export const isExtra = id => id === 'flappy' || id === 'zodiac';

export function extraTitles() {
  return { flappy: t('Flappy Rocket'), zodiac: t('Chinese zodiac') };
}
export function extraRules() {
  return { flappy: t('Tap or press Space to fly up.'), zodiac: t('Try any year. Add a month and day for your star sign.') };
}

/** @type {import('./zodiac-game.js').ZodiacBadge | null} */
let visitBadge = null;

/**
 * @param {HTMLElement} stage
 * @param {ExtraId} id
 * @param {(result?: import('./scene-games.js').Result) => void} done
 * @param {AbortSignal} signal
 */
export function mountExtra(stage, id, done, signal) {
  const wrap = document.createElement('div');
  wrap.className = 'extra-stage';
  wrap.dataset.extra = id;
  const rule = Object.assign(document.createElement('p'), { className: 'arcade-rule', textContent: extraRules()[id] });
  wrap.append(rule);
  if (id === 'flappy') {
    let cancel = () => {};
    const play = Object.assign(document.createElement('button'), { type: 'button', className: 'extra-play' });
    play.textContent = play.dataset.tip = t('Play');
    play.setAttribute('aria-haspopup', 'dialog');
    play.addEventListener('click', () => { cancel(); cancel = openFlappy(flaps => done({ flaps })); }, { signal });
    const sky = document.createElement('span');
    sky.className = 'extra-sky';
    sky.setAttribute('aria-hidden', 'true');
    sky.innerHTML = '<img src="flight.svg" alt="" width="42" height="70">';
    wrap.append(sky, play);
    signal.addEventListener('abort', () => cancel(), { once: true });
  } else {
    const animals = STATIONS.map(st => ({ emoji: st.emoji, name: stationWords(st.id).animal }));
    const card = zodiacCard({ animals, pip: pipFace(''), t, locale: baseLanguage(), current: visitBadge, persistent: false,
      wear(badge) { visitBadge = badge; }, onScore(_game, score) { done({ score }); } });
    wrap.append(card);
    signal.addEventListener('abort', () => closeZodiac(), { once: true });
  }
  stage.append(wrap);
}

// The zodiac card for the leaderboard: it plays once and reports its score.
/** @param {(game: string, score: number) => void} onScore */
export function zodiacLauncher(onScore) {
  const animals = STATIONS.map(st => ({ emoji: st.emoji, name: stationWords(st.id).animal }));
  return zodiacCard({ animals, pip: pipFace(''), t, locale: baseLanguage(), current: visitBadge, persistent: false,
    wear(badge) { visitBadge = badge; }, onScore });
}
