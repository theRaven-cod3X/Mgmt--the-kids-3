// One way for every screen to leave. On a phone a game, a dedication or a card opens as a whole screen that slides
// in and out (screens.css, shell.css and pip-help.css); on a larger screen it closes at once, as before.
// One file, copied as it is into crossroads/, playground/ and public/ (a test checks).

/**
 * Take a closed dialog off the page once its closing slide has finished. Where nothing moves (a larger screen,
 * reduced motion, Bigger and slower, an older browser) it goes straight away.
 * @param {HTMLElement} screen
 */
export function leave(screen) {
  const moves = screen.isConnected && screen.getAnimations ? screen.getAnimations() : [];
  if (!moves.length) { screen.remove(); return; }
  // On its way out it is only a picture: out of reach, and its names are free for the next screen.
  screen.inert = true;
  for (const node of [screen, ...screen.querySelectorAll('[id]')]) if (node instanceof HTMLElement) node.removeAttribute('id');
  Promise.allSettled(moves.map((move) => move.finished)).then(() => screen.remove());
}
