// Always paint the destination synchronously. A transition belongs to the new
// page only, so the browser never needs a picture of the previous player's screen.
const questions = new Set(['new', 'human', 'pin', 'matters', 'wallet', 'you']);
const stories = new Set(['credits', 'finale', 'friends']);

/** @typedef {'back'|'forward'|'jump'} Heading */

/** @param {string} from @param {string} to @param {Heading} direction @param {boolean} rtl */
export function pageMotion(from, to, direction, rtl) {
  // Lock, age redirection and the safety of a shared screen come first.
  if (!from || !to || to === 'pip' || from === 'pip' || to === 'pin' || to === 'who') return null;
  if (to === 'home') return { x: 0, y: 0, duration: 135 };
  const sign = (direction === 'back') !== rtl ? -1 : 1;
  if (stories.has(to)) return { x: 0, y: 7 * (direction === 'back' ? -1 : 1), duration: 215 };
  if (direction === 'jump') return { x: 0, y: 0, duration: 135 };
  if (to === 'manual') return { x: 18 * sign, y: 0, duration: 190 };
  if (questions.has(to)) return { x: 10 * sign, y: 0, duration: 165 };
  // Keep the board under the pointer when the prediction becomes a result.
  if (to === 'play' || to === 'practice') return { x: 0, y: 0, duration: 125 };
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
    const motion = pageMotion(from, route(), dir, view.ownerDocument.dir === 'rtl');
    if (!motion) return;
    // Opacity alone for a returned scroll position, a form field or a floating control.
    const stationary = view.scrollTop > 0 || page.querySelector('input:focus, textarea:focus, dialog[open]') ||
      (!motion.x && !motion.y);
    const start = stationary ? { opacity: .5 } :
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
