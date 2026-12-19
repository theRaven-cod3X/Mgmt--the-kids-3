// Loaded after the original board, in a separate module. A host still serving
// the older file list keeps its board and menu even if the arcade is absent.
import { createArcade } from './arcade.js';

const menu = document.querySelector('dialog.play-menu');
if (menu instanceof HTMLDialogElement) {
  /** @type {ReturnType<typeof createArcade> | undefined} */
  let arcade;
  const games = document.querySelector('.vn-hud button[aria-haspopup="dialog"]:not(.vn-explore)');
  const music = document.querySelector('.play-sound[aria-label="Music"]');
  const controls = document.createElement('div');
  controls.className = 'play-arcade';
  /** @param {'games'|'scores'} page @param {string} title @param {string} drawing */
  const add = (page, title, drawing) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-haspopup', 'dialog');
    button.dataset.arcade = page;
    button.dataset.tip = title;
    button.innerHTML = '<svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round">' + drawing + '</svg>';
    button.append(title);
    button.addEventListener('click', () => {
      menu.close();
      // The arcade has a separate sound control and opens quietly.
      if (music instanceof HTMLButtonElement && music.getAttribute('aria-pressed') === 'true') music.click();
      if (games instanceof HTMLElement) games.focus({preventScroll: true});
      arcade ??= createArcade({ youth: true });
      arcade.open(page);
    });
    controls.append(button);
  };
  add('games', 'Arcade · 5 games', '<path fill="#fff9df" d="M5 8h22v20H5z"/><path d="M16 8V5M10 19h6m-3-3v6m7-5h.2M23 20h.2"/><circle fill="#ff8568" cx="16" cy="4" r="2.5"/><path d="M5 12h22"/>');
  add('scores', 'Scores', '<path fill="#fff9df" d="M3 15h8v13H3zm9-5h8v18h-8zm9 10h8v8h-8z"/><path d="M16 2v3m-7 0 2 2m12-2-2 2"/>');
  menu.querySelector('header')?.after(controls);
  // A page cached for Back must not hand the scores to the next visitor.
  window.addEventListener('pagehide', () => {
    arcade?.dispose();
    arcade = undefined;
  });
}
