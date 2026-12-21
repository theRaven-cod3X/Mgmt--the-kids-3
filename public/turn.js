// The same previous and next links work with or without JavaScript.
// Keep page turns separate from flights and leave history to the browser.
import { setupViews } from './views.js';

const bar = document.querySelector('.p-bar');
const menu = document.querySelector('details.demo-more');
const activation = window.navigation?.activation;
const previous = activation?.navigationType === 'push' && activation.from?.url;
const from = previous ? new URL(previous) : null;

/** @param {string} selector */
function adjacent(selector) {
  const link = bar?.querySelector(selector);
  return link instanceof HTMLAnchorElement && from?.origin === location.origin && from.pathname === link.pathname;
}

const arrives = adjacent('.p-prev') ? 'p-forward' : adjacent('.p-next') ? 'p-back' : null;
setupViews(!arrives);
if (arrives && !document.hidden && !location.hash) document.body.classList.add(arrives);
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

if (bar) {
  const reading = () => !document.querySelector('dialog[open], details[open]');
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
