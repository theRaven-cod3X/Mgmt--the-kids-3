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
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || t.closest('input, textarea, select, [contenteditable], details[open]')) return;
    if (e.key === 'ArrowLeft') go(document.dir === 'rtl' ? '.p-next' : '.p-prev'); else if (e.key === 'ArrowRight') go(document.dir === 'rtl' ? '.p-prev' : '.p-next');
  });
  let x0 = 0, y0 = 0;
  addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2) go(dx < 0 ? '.p-next' : '.p-prev');
  }, { passive: true });
}
