// Pop-ups: every small window the game opens over a page is made here, with no outside library.
//
//   installTips()       a short line next to a button. It shows when the mouse rests on the button, when the
//                       keyboard reaches it, or when a finger holds it down. A held press never presses the
//                       button, so holding is always a safe way to ask "what does this do?".
//   startTour(steps)    a guided walk. The page dims, one thing is lit, and a card with a little arrow explains it.
//                       With `screen`, the walk opens as whole screens on a phone (screens.css), each with a picture
//                       of the thing it explains, because the page is behind it.
//   say(text)           a short word above the bottom bar that leaves by itself.
//   setAside(...keep)   puts the rest of the page out of reach while something covers it.
//
// A tip is any element with a data-tip attribute. A tour step is { element, popover: { title, description } }
// (the shape Driver.js uses); a step may add link: { label, href } to its popover for "read more". Where a pop-up goes is decided by one function, placeNear(): plain arithmetic,
// tested on its own in test/popups.test.js.

import { pipFace } from './scenes.js';
import { leave } from './screens.js';

// Where to put a pop-up of `size` next to `anchor` on a `screen`. All three are plain boxes in pixels.
// It goes on the preferred side when it fits there, otherwise on the other side, otherwise where there is more
// room. It never leaves the screen. `arrow` is how far from the pop-up's left edge its little arrow sits, so the
// arrow points at the middle of the anchor.
/** @typedef {{ left: number, top: number, width: number, height: number }} Box */
/** @typedef {{ width: number, height: number }} Size */
/** @typedef {{ gap?: number, margin?: number, prefer?: 'above' | 'below' }} PlaceOptions */
/**
 * A tour step, in the shape Driver.js uses. Without an element the card sits in the middle of the screen.
 * @typedef {{ element?: string, popover: { title: string, description: string, link?: { label: string, href: string } } }} TourStep
 */
/**
 * @param {{ left: number, top: number, width: number, height: number }} anchor
 * @param {Size} size
 * @param {Size} screen
 * @param {PlaceOptions} [options]
 * @returns {{ side: 'above' | 'below', left: number, top: number, arrow: number }}
 */
export function placeNear(anchor, size, screen, { gap = 10, margin = 8, prefer = 'above' } = {}) {
  const roomAbove = anchor.top - gap - margin, roomBelow = screen.height - (anchor.top + anchor.height) - gap - margin;
  const fits = { above: size.height <= roomAbove, below: size.height <= roomBelow };
  const other = prefer === 'above' ? 'below' : 'above';
  /** @type {'above' | 'below'} */
  const side = fits[prefer] ? prefer : fits[other] ? other : roomAbove >= roomBelow ? 'above' : 'below';
  const wanted = side === 'above' ? anchor.top - gap - size.height : anchor.top + anchor.height + gap;
  const top = Math.max(margin, Math.min(wanted, screen.height - margin - size.height));
  const centre = anchor.left + anchor.width / 2;
  const left = Math.max(margin, Math.min(centre - size.width / 2, screen.width - margin - size.width));
  const arrow = Math.max(16, Math.min(centre - left, size.width - 16));
  return { side, left: Math.round(left), top: Math.round(top), arrow: Math.round(arrow) };
}

/** @returns {Size} */
const screenBox = () => ({ width: document.documentElement.clientWidth, height: innerHeight });
// Moves a pop-up next to a box on the page and aims its arrow (the .pop styles draw it from data-side and --arrow).
/** @param {HTMLElement} node @param {Box} box @param {PlaceOptions} [options] */
function put(node, box, options) {
  const at = placeNear(box, { width: node.offsetWidth, height: node.offsetHeight }, screenBox(), options);
  node.style.left = `${at.left}px`; node.style.top = `${at.top}px`;
  node.dataset.side = at.side; node.style.setProperty('--arrow', `${at.arrow}px`);
  return at;
}

// Everything on the page except `keep` goes out of reach: no clicks, no Tab key, not read aloud.
// Returns the function that brings it back. Only what this call put aside is brought back.
/** @param {...(Element | null | undefined)} keep @returns {() => void} */
export function setAside(...keep) {
  const hushed = /** @type {HTMLElement[]} */ ([...document.body.children]).filter((n) => !keep.includes(n) && n.tagName !== 'SCRIPT' && !n.inert);
  for (const n of hushed) n.inert = true;
  return () => { for (const n of hushed) n.inert = false; };
}

// ---------- tips ----------
let tipsInstalled = false;
/** @param {{ holdMs?: number, lingerMs?: number }} [options] */
export function installTips({ holdMs = 450, lingerMs = 2600 } = {}) {
  if (tipsInstalled) return;
  tipsInstalled = true;
  const tip = document.createElement('div');
  tip.className = 'tip pop'; tip.id = 'tip'; tip.setAttribute('role', 'tooltip'); tip.hidden = true;
  document.body.append(tip);
  /** @type {Element | null} */
  let owner = null;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let hideTimer;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let holdTimer = null; // clearTimeout(null) does nothing, as it should
  /** @type {Element | null} */
  let held = null;
  /** @type {number[]} */
  let from = [];
  let byHold = false;
  /** @param {Element} target @param {boolean} visible */
  const describe = (target, visible) => {
    const ids = (target.getAttribute('aria-describedby') || '').split(/\s+/).filter(id => id && id !== tip.id);
    if (visible) ids.push(tip.id);
    if (ids.length) target.setAttribute('aria-describedby', ids.join(' '));
    else target.removeAttribute('aria-describedby');
  };
  /** @param {Element} target */
  const show = (target) => {
    const text = target.getAttribute('data-tip');
    if (!text || touring() || !target.isConnected || target.closest('[inert]')) return;
    // A native dialog sits in the browser's top layer. Its hints need to live there too.
    const host = target.closest('dialog[open]') || document.body;
    if (tip.parentNode !== host) host.append(tip);
    clearTimeout(hideTimer);
    if (owner && owner !== target) describe(owner, false);
    owner = target; tip.textContent = text; tip.hidden = false;
    describe(target, true);
    tip.style.maxWidth = `${Math.min(280, screenBox().width - 16)}px`;
    put(tip, target.getBoundingClientRect(), { gap: 12 });
  };
  const hide = () => { clearTimeout(hideTimer); if (owner) describe(owner, false); owner = null; byHold = false; tip.hidden = true; };
  /** @param {EventTarget | null} node @param {string} [selector] @returns {Element | null} */
  const tipped = (node, selector = '[data-tip]') => (node && /** @type {Element} */ (node).closest ? /** @type {Element} */ (node).closest(selector) : null);

  // Let the pointer cross the controls (or the guide close under it) without a trail of tips.
  let hover = 0;
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    clearTimeout(hover);
    const t = tipped(e.target);
    if (!t || t !== owner) hide();
    if (t && t !== owner && t.textContent?.trim() !== t.getAttribute('data-tip')) {
      hover = window.setTimeout(() => { if (t.matches(':hover')) show(t); }, 450);
    }
  });
  // The keyboard reaches it. (A tap also gives focus, but then the button is being used, not asked about.)
  document.addEventListener('focusin', (e) => { const t = tipped(e.target); if (t && /** @type {Element} */ (e.target).matches(':focus-visible')) show(t); });
  document.addEventListener('focusout', () => { if (!byHold) hide(); }); // a held tip stays a moment after the finger lifts
  // Dismiss help without moving focus or taking Escape away from an open menu or dialog.
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    clearTimeout(hover);
    hide();
  });
  document.addEventListener('scroll', hide, true);
  // A finger holds it down. Links are left alone: holding a link belongs to the browser's own menu.
  const letGo = () => { clearTimeout(/** @type {ReturnType<typeof setTimeout>} */ (holdTimer)); holdTimer = null; if (held) { clearTimeout(hideTimer); hideTimer = setTimeout(hide, lingerMs); } };
  document.addEventListener('pointerdown', (e) => {
    clearTimeout(/** @type {ReturnType<typeof setTimeout>} */ (holdTimer)); held = null;
    if (e.pointerType === 'mouse') return;
    hide();
    const target = tipped(e.target, 'button[data-tip]');
    if (!target) return;
    from = [e.clientX, e.clientY];
    holdTimer = setTimeout(() => { holdTimer = null; held = target; show(target); byHold = true; }, holdMs);
  }, true);
  document.addEventListener('pointermove', (e) => { if (holdTimer && Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 10) { clearTimeout(/** @type {ReturnType<typeof setTimeout>} */ (holdTimer)); holdTimer = null; } }, true);
  document.addEventListener('pointerup', letGo, true);
  document.addEventListener('pointercancel', letGo, true);
  // The press that asked the question does not also press the button.
  document.addEventListener('click', (e) => { if (held && held.contains(/** @type {Node | null} */ (e.target))) { e.preventDefault(); e.stopPropagation(); } held = null; }, true);
  document.addEventListener('contextmenu', (e) => { if (held || (holdTimer && tipped(e.target, 'button[data-tip]'))) e.preventDefault(); });
}

// ---------- the tour ----------
/** @type {{ remove: () => void } | null} */
let active = null;
/**
 * @param {TourStep[]} steps
 * @param {{ done?: string, next?: string, back?: string, close?: string, screen?: boolean, onEnd?: () => void }} [words]
 */
export function startTour(steps, { done = 'Done', next = 'Next', back = 'Back', close = 'Close', screen = false, onEnd = () => {} } = {}) {
  endTour();
  const shown = steps.filter((s) => !s.element || document.querySelector(s.element)?.getClientRects().length);
  if (!shown.length) return;
  /** @param {string} cls */
  const make = (cls) => { const n = document.createElement('div'); n.className = cls; return n; };
  const veil = make('tour-veil'), ring = make('tour-ring'), card = make('tour-card pop' + (screen ? ' tour-screen' : ''));
  const phone = matchMedia('(max-width: 720px), (max-height: 480px)');
  const whole = () => screen && phone.matches;
  card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-labelledby', 'tour-title');
  const panel = make('tour-panel');
  card.append(panel);
  const before = document.activeElement;
  const view = document.getElementById('view'), startTop = view?.scrollTop;
  document.body.append(veil, ring, card);
  const release = setAside(veil, ring, card);
  let index = 0;
  /** @returns {Element | null} */
  const target = () => { const s = shown[index]; return s.element ? document.querySelector(s.element) : null; };

  // Keep the spotlight within the scrolling pane. The app header and player controls
  // lie outside it and must never be covered by the cut-out for a board underneath.
  const position = () => {
    if (whole()) { card.removeAttribute('data-side'); card.style.left = card.style.top = ''; return; }
    const t = target(), s = screenBox();
    const r = t?.getBoundingClientRect(), bounds = view?.contains(t) ? view.getBoundingClientRect() : null;
    const top = Math.max(2, bounds?.top ?? 0, (r?.top ?? 0) - 6);
    const bottom = Math.min(s.height - 2, bounds?.bottom ?? s.height, (r?.bottom ?? 0) + 6);
    const lit = !!r && r.width > 0 && bottom > top;
    veil.classList.toggle('lit', lit);
    ring.hidden = !lit;
    if (!r || !lit) {
      card.removeAttribute('data-side');
      panel.style.removeProperty('--room');
      card.style.left = `${Math.round((s.width - card.offsetWidth) / 2)}px`;
      card.style.top = `${Math.round((s.height - card.offsetHeight) / 2)}px`;
      return;
    }
    const left = Math.max(2, r.left - 6), width = Math.min(s.width - 2, r.right + 6) - left;
    const box = { left, top, width, height: bottom - top };
    Object.assign(ring.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${box.height}px` });
    // If even the larger side is too short, keep the controls reachable by scrolling
    // inside the card. Leave at least a few lines for a full-screen drawing board.
    panel.style.setProperty('--room', `${Math.max(156, top - 26, s.height - bottom - 26)}px`);
    put(card, box, { prefer: 'below', gap: 14 });
  };
  const reveal = () => {
    const t = target();
    if (!whole() && t && view?.contains(t)) {
      const area = view.getBoundingClientRect(), rect = t.getBoundingClientRect();
      if (rect.top < area.top || rect.bottom > area.bottom) t.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
      // In landscape a target in the centre can leave too little room on either side.
      // Move it just enough for the card to clear it, without scrolling the whole page.
      const r = t.getBoundingClientRect(), need = panel.scrollHeight + 32;
      const above = r.top, below = screenBox().height - r.bottom;
      if (Math.max(above, below) < need) {
        const up = Math.min(view.scrollTop, area.bottom - r.bottom);
        const down = Math.min(view.scrollHeight - view.clientHeight - view.scrollTop, r.top - area.top);
        view.scrollTop += above + up > below + down ? -Math.min(up, need - above) : Math.min(down, need - below);
      }
    }
    position();
  };
  const draw = () => {
    const step = shown[index], last = index === shown.length - 1;
    /**
     * @template {keyof HTMLElementTagNameMap} K
     * @param {K} tag @param {string} text @param {Partial<HTMLElementTagNameMap[K]> | Record<string, unknown>} [attrs]
     * @returns {HTMLElementTagNameMap[K]}
     */
    const node = (tag, text, attrs = {}) => { const n = document.createElement(tag); n.textContent = text; Object.assign(n, attrs); return n; };
    /** @param {string} label @param {string} cls @param {() => void} fn */
    const button = (label, cls, fn) => node('button', label, { type: 'button', className: 'btn ' + cls, onclick: fn });
    const row = make('tour-row');
    row.append(button(close, 'quiet clay', endTour), ...(index ? [button(back, '', () => { index--; draw(); })] : []),
      button(last ? done : next, 'primary', () => { if (last) endTour(); else { index++; draw(); } }));
    const more = step.popover.link ? node('a', step.popover.link.label, { href: step.popover.link.href, className: 'tour-link', onclick: endTour }) : '';
    const head = make('tour-head'), pip = make('tour-pip'), track = make('tour-track');
    pip.setAttribute('aria-hidden', 'true');
    pip.innerHTML = pipFace('');
    track.setAttribute('aria-hidden', 'true');
    shown.forEach((_, i) => track.append(node('span', '', { className: i <= index ? 'passed' : '' })));
    const title = node('h2', step.popover.title, { id: 'tour-title', tabIndex: -1 });
    title.setAttribute('aria-describedby', 'tour-count tour-description');
    head.append(pip, title, node('small', `${index + 1} / ${shown.length}`, { id: 'tour-count', dir: 'ltr' }));
    const shownPart = screen && target();
    panel.replaceChildren(head, ...(screen ? [make('tour-land')] : []), ...(shownPart ? [pictureOf(shownPart)] : []),
      node('p', step.popover.description, { id: 'tour-description' }), more, track, row);
    panel.scrollTop = 0;
    reveal();
    title.focus({ preventScroll: true });
  };
  /** @param {KeyboardEvent} e */
  const keys = (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
    if (e.key === 'Escape') { e.preventDefault(); endTour(); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const forward = (e.key === 'ArrowRight') !== (document.dir === 'rtl');
      if (forward ? index < shown.length - 1 : index > 0) { index += forward ? 1 : -1; draw(); }
    } else if (e.key === 'Tab') {
      const links = [...panel.querySelectorAll('button, a[href]')];
      const at = links.findIndex((link) => link === document.activeElement);
      if (at === -1 || (e.shiftKey ? at === 0 : at === links.length - 1)) {
        e.preventDefault();
        const edge = e.shiftKey ? links.at(-1) : links[0];
        if (edge instanceof HTMLElement) edge.focus();
      }
    }
  };
  // A first visit can start the guide while the home controls are still arriving.
  /** @param {AnimationEvent} e */
  const settled = (e) => { if (e.target instanceof Element && e.target.contains(target())) position(); };
  view?.addEventListener('animationend', settled);
  veil.onclick = endTour;
  addEventListener('keydown', keys);
  addEventListener('resize', reveal);
  addEventListener('scroll', position, true);
  active = { remove: () => {
    view?.removeEventListener('animationend', settled);
    removeEventListener('keydown', keys); removeEventListener('resize', reveal); removeEventListener('scroll', position, true);
    veil.remove(); ring.remove(); release();
    card.classList.add('leaving');
    leave(card);
    if (view && startTop !== undefined) view.scrollTop = startTop;
    // Help lives in a drawer which closed when the tour began.
    const backTo = before instanceof HTMLElement && before !== document.body && before.getClientRects().length
      && getComputedStyle(before).visibility === 'visible' && !before.closest('#nav:not(.open)')
      ? before : document.querySelector('.theme.gear') || view;
    if (backTo instanceof HTMLElement) backTo.focus({ preventScroll: true });
    onEnd();
  } };
  draw();
}
/** A still copy of a part of the page, only to look at: no names, no ids, out of reach. @param {Element} part */
function pictureOf(part) {
  const picture = document.createElement('div'), copy = /** @type {Element} */ (part.cloneNode(true));
  picture.className = 'tour-part';
  picture.inert = true;
  picture.setAttribute('aria-hidden', 'true');
  for (const node of [copy, ...copy.querySelectorAll('*')]) { node.removeAttribute('id'); node.removeAttribute('name'); }
  const drawn = part.querySelectorAll('canvas');
  copy.querySelectorAll('canvas').forEach((canvas, i) => { if (drawn[i].width && drawn[i].height) canvas.getContext('2d')?.drawImage(drawn[i], 0, 0); });
  picture.append(copy);
  return picture;
}
export function endTour() { if (active) { const a = active; active = null; a.remove(); } }
export const touring = () => !!active;

// ---------- a short word ----------
/** @type {ReturnType<typeof setTimeout> | undefined} */
let sayTimer;
export function unsay() { clearTimeout(sayTimer); document.querySelectorAll('.toast.brief').forEach((n) => n.remove()); }
/** @param {string} text @param {number} [ms] */
export function say(text, ms = 3800) {
  unsay();
  const note = document.createElement('div');
  note.className = 'toast brief'; note.setAttribute('role', 'status'); note.textContent = text;
  document.body.append(note);
  sayTimer = setTimeout(() => note.remove(), ms);
  // It is read and then in the way: the next touch anywhere takes it off, so it never covers what it asks for.
  setTimeout(() => { if (note.isConnected) addEventListener('pointerdown', () => note.remove(), { once: true, capture: true }); }, 0);
}
