// One little picture for every place in every menu. The menus drawn in the browser keep their own copies
// (crossroads/shell.js, public/stage.js); test/menu-icons.test.js compares them, so a place looks the same on every site.
import { GAME_PICTURES } from '../crossroads/navigation.js';
import { gamePicture } from '../public/scene-games.js';

/** @type {Record<string, string>} */
export const PLACE_ICONS = {
  Home: '🏠', Game: '🎲', 'Pip’s games': '🎮', Gallery: '🖼️', Leaderboard: '🏆', 'How to play': '🎓',
  Mars: '🪐', Garden: '🌱', Workshop: '🔧', Animals: '🐾', Puzzles: '🧩', Ideas: '🖍️', 'Idea box': '🖍️', Map: '🗺️', Books: '📚',
  Bookshop: '🛍️', 'Book codes': '🎟️', 'Project guides': '📘', Family: '💞', 'Balanced Family': '💞',
  Community: '💬', Talk: '💬', Forum: '🗣️', Wiki: '📖', Heroes: '⭐', 'Unsung Heroes': '⭐', 'The muses': '✨', Support: '☕', 'Ask Pip together': '👻',
  Overview: '🏛️', 'DAO chamber': '🗳️', 'The Senate': '⚖️', 'The patrons': '🖋️', Treasury: '💰', Tokenomics: '🪙', Wallet: '👛', 'Pip’s office': '💼',
  Music: '🎵', 'Heart and Soul': '🎵', Artists: '🎧',
  'Project map': '🌌', Roadmap: '🛤️', 'About the author': '✉️',
};

/** The picture in front of a menu link: a game's own drawing, or the place's. @param {string} name @param {string} [game] */
export function menuIcon(name, game) {
  const picture = game && (GAME_PICTURES[game] ? drawn(GAME_PICTURES[game]) : gamePicture(/** @type {Parameters<typeof gamePicture>[0]} */ (game)))
    || PLACE_ICONS[name] || (name.endsWith(' map') ? PLACE_ICONS['Project map'] : '');
  if (!picture) throw Error('Give the menu link ' + name + ' a picture in scripts/menu-icons.mjs');
  return `<i aria-hidden="true">${picture}</i>`;
}
/** @param {string} marks */
const drawn = marks => `<svg viewBox="0 0 48 48" fill="none" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${marks}</svg>`;
