// Always paint the destination synchronously. A transition belongs to the new
// page only, so the browser never needs a picture of the previous player's screen.
const questions = new Set(['new', 'human', 'pin', 'matters', 'wallet', 'you']);
const boards = new Set(['play', 'practice']);
const stories = new Set(['credits', 'finale', 'friends']);

/** @typedef {'back'|'forward'|'jump'} Heading */

/** `across` is the width of a phone's screen: there the next page comes in from the edge, over the whole width. On a
 * larger screen it is 0 and a page settles in place.
 * @param {string} from @param {string} to @param {Heading} direction @param {boolean} rtl @param {number} [across] */
export function pageMotion(from, to, direction, rtl, across = 0) {
  // Lock, age redirection and the safety of a shared screen come first.
  if (!from || !to || to === 'pip' || from === 'pip' || to === 'pin' || to === 'who') return null;
  const sign = (direction === 'back') !== rtl ? -1 : 1;
  // A result takes the place of its own board, and the menu names a page rather than a side: those fade.
  const another = from !== to || to === 'manual' || questions.has(to); // the next page of the book, the next question
  if (across && another && direction !== 'jump' && !(boards.has(from) && boards.has(to))) {
    return { x: across * sign, y: 0, duration: 235 };
  }
  if (to === 'home') return { x: 0, y: 0, duration: 135 };
  if (stories.has(to)) return { x: 0, y: 7 * (direction === 'back' ? -1 : 1), duration: 215 };
  if (direction === 'jump') return { x: 0, y: 0, duration: 135 };
  if (to === 'manual') return { x: 18 * sign, y: 0, duration: 190 };
  if (questions.has(to)) return { x: 10 * sign, y: 0, duration: 165 };
  // Keep the board under the pointer when the prediction becomes a result.
  if (boards.has(to)) return { x: 0, y: 0, duration: 125 };
  return { x: 0, y: direction === 'back' ? -5 : 5, duration: 165 };
}

/**
 * The bar, menus and history supply a one-use direction. Redrawing a board or
 * typing into a field never calls this function. A nested draw is part of the
 * same screen. Animations never delay the next navigation or own focus.
 * @param {HTMLElement} view
 * @param {() => string} route
 * @param {() => boolean} allowed
 */
export function pageTurns(view, route, allowed) {
  /** @type {{dir: Heading, at: number}|null} */
  let hint = null;
  /** @type {Animation|null} */
  let active = null;
  let drawing = false;

  /** @param {Heading} dir */
  function head(dir) { hint = { dir, at: performance.now() }; }
  function stop() { active?.cancel(); active = null; }
  /** @param {() => void} draw */
  function turn(draw) {
    if (drawing) return draw();
    stop();
    const dir = hint && performance.now() - hint.at < 800 ? hint.dir : 'forward';
    const from = route();
    hint = null;
    drawing = true;
    try { draw(); } finally { drawing = false; }
    const page = view.firstElementChild;
    if (!page?.animate || !allowed() || view.inert || view.closest('[inert]')) return;
    const across = view.clientWidth <= 720 ? view.clientWidth : 0;
    const motion = pageMotion(from, route(), dir, view.ownerDocument.dir === 'rtl', across);
    if (!motion) return;
    // Opacity alone for a returned scroll position, a form field or a floating control.
    const stationary = view.scrollTop > 0 || page.querySelector('input:focus, textarea:focus, dialog[open]') ||
      (!motion.x && !motion.y);
    const start = stationary ? { opacity: .5 } : Math.abs(motion.x) === across ? { opacity: 1, transform: `translate(${motion.x}px,0)` } :
      { opacity: .38, transform: `translate(${motion.x * 1.6}px,${motion.y * 1.6}px) scale(.995)` };
    const end = stationary ? { opacity: 1 } : { opacity: 1, transform: 'none' };
    const animation = page.animate([start, end], {
      duration: motion.duration, easing: 'cubic-bezier(.2,.72,.24,1)', id: 'pip-arrival',
    });
    active = animation;
    animation.onfinish = animation.oncancel = () => { if (active === animation) active = null; };
  }
  return { head, turn, stop };
}
