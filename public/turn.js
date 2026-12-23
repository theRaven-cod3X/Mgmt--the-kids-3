// The same previous and next links work with or without JavaScript.
// Keep page turns separate from flights and leave history to the browser.
import { setupViews } from './views.js';

const bar = document.querySelector('.p-bar');
const menu = document.querySelector('details.demo-more');
// A page sent without a referrer cannot see where its reader came from, so the bar names the direction in the link's
// fragment. The next page takes it off the address again at once, and nothing is stored.
const arrives = location.hash === '#next' ? 'p-forward' : location.hash === '#previous' ? 'p-back' : null;
if (arrives) history.replaceState(null, '', location.pathname + location.search);
setupViews(!arrives);
if (arrives && !document.hidden) document.body.classList.add(arrives);
addEventListener('pagehide', () => document.body.classList.remove('p-forward', 'p-back'));

if (menu instanceof HTMLDetailsElement) {
  menu.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !menu.open) return;
    menu.open = false;
    menu.querySelector('summary')?.focus();
  });
  document.addEventListener('click', event => {
    if (event.target instanceof Node && !menu.contains(event.target)) menu.open = false;
  });
}

document.addEventListener('click', event => {
  if (event.defaultPrevented || event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const link = event.target instanceof Element ? event.target.closest('.p-bar a:is(.p-next, .p-prev)') : null;
  if (!(link instanceof HTMLAnchorElement) || link.origin !== location.origin) return;
  event.preventDefault();
  const to = new URL(link.href);
  to.hash = link.classList.contains('p-next') ? 'next' : 'previous';
  location.assign(to);
});

if (bar) {
  const list = document.querySelector('.pip-menu');
  let listed = false; // the whole list of places lies over the page: the arrows and swipes are its own
  list?.addEventListener('toggle', event => { listed = /** @type {ToggleEvent} */ (event).newState === 'open'; });
  // Nor does a page turn while the birth-year question lies over it (age-door.js).
  const reading = () => !listed && document.body.hasAttribute('data-year-told') && !document.querySelector('dialog[open], details[open]');
  /** @param {boolean} forward */
  const go = forward => {
    // Changing the Senate language replaces the bar. Follow the links the reader sees now.
    const link = document.querySelector(forward !== (document.dir === 'rtl') ? '.p-bar .p-next' : '.p-bar .p-prev');
    if (link instanceof HTMLAnchorElement) link.click();
  };
  addEventListener('keydown', e => {
    if (e.defaultPrevented || e.repeat || !reading() || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey ||
        !(e.target instanceof Element) || e.target.closest('input, textarea, select, [contenteditable]')) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      go(e.key === 'ArrowRight');
    }
  });
  /** @type {Touch | null} */
  let start = null;
  addEventListener('touchstart', e => {
    start = e.touches.length === 1 && reading() && e.target instanceof Element &&
      !e.target.closest('a,button,summary,input,select,textarea,[contenteditable]') ? e.touches[0] : null;
  }, { passive: true });
  addEventListener('touchcancel', () => { start = null; }, { passive: true });
  addEventListener('touchend', e => {
    const first = start;
    start = null;
    const end = e.changedTouches[0];
    if (!first || !end || first.identifier !== end.identifier || !reading() || e.defaultPrevented ||
        e.touches.length || (window.visualViewport?.scale ?? 1) > 1 || getSelection()?.toString()) return;
    const dx = end.clientX - first.clientX, dy = end.clientY - first.clientY;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2) go(dx < 0);
  }, { passive: true });
}
