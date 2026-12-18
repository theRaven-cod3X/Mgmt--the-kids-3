// The patrons' pages turn like a book, as the heroes and the muses do on Pip's sites: the arrow keys, or a swipe to
// the side, follow the page's own previous and next links (.p-bar). Without this script those links work the same.
// It keeps nothing and sends nothing.
import { setupViews } from './views.js';
setupViews();
const bar = document.querySelector('.p-bar');
if (bar) {
  const go = (/** @type {string} */ which) => { const a = /** @type {HTMLAnchorElement | null} */ (bar.querySelector(which)); if (a) a.click(); };
  addEventListener('keydown', (e) => {
    const t = /** @type {Element} */ (e.target);
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || document.querySelector('.views[open]') ||
        t.closest('input, textarea, select, [contenteditable], details[open]')) return;
    if (e.key === 'ArrowLeft') go(document.dir === 'rtl' ? '.p-next' : '.p-prev'); else if (e.key === 'ArrowRight') go(document.dir === 'rtl' ? '.p-prev' : '.p-next');
  });
  // Keep the current story while zooming, panning or choosing an age.
  const canSwipe = () => !document.querySelector('.views[open]') && (window.visualViewport?.scale ?? 1) <= 1;
  /** @type {Touch | null} */
  let start = null;
  addEventListener('touchstart', (e) => {
    start = e.touches.length === 1 && canSwipe() ? e.touches[0] : null;
  }, { passive: true });
  addEventListener('touchcancel', () => { start = null; });
  addEventListener('touchend', (e) => {
    const from = start;
    start = null;
    if (!from || !canSwipe() || e.defaultPrevented || e.touches.length) return;
    const dx = e.changedTouches[0].clientX - from.clientX, dy = e.changedTouches[0].clientY - from.clientY;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2) go(dx < 0 ? '.p-next' : '.p-prev');
  }, { passive: true });
}
