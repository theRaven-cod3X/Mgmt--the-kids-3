// Pop-ups: every small window the game opens over a page is made here, with no outside library.
//
//   installTips()       a short line next to a button. It shows when the mouse rests on the button, when the
//                       keyboard reaches it, or when a finger holds it down. A held press never presses the
//                       button, so holding is always a safe way to ask "what does this do?".
//   startTour(steps)    a guided walk. The page dims, one thing is lit, and a card with a little arrow explains it.
//   say(text)           a short word above the bottom bar that leaves by itself.
//   setAside(...keep)   puts the rest of the page out of reach while something covers it.
//
// A tip is any element with a data-tip attribute. A tour step is { element, popover: { title, description } }
// (the shape Driver.js uses); a step may add link: { label, href } to its popover for "read more". Where a pop-up goes is decided by one function, placeNear(): plain arithmetic,
// tested on its own in test/popups.test.js.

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
  /** @param {Element} target */
  const show = (target) => {
    const text = target.getAttribute('data-tip');
    if (!text) return;
    clearTimeout(hideTimer);
    if (owner && owner !== target) owner.removeAttribute('aria-describedby');
    owner = target; tip.textContent = text; tip.hidden = false;
    target.setAttribute('aria-describedby', 'tip');
    tip.style.maxWidth = `${Math.min(280, screenBox().width - 16)}px`;
    put(tip, target.getBoundingClientRect(), { gap: 12 });
  };
  const hide = () => { clearTimeout(hideTimer); if (owner) owner.removeAttribute('aria-describedby'); owner = null; byHold = false; tip.hidden = true; };
  /** @param {EventTarget | null} node @param {string} [selector] @returns {Element | null} */
  const tipped = (node, selector = '[data-tip]') => (node && /** @type {Element} */ (node).closest ? /** @type {Element} */ (node).closest(selector) : null);

  // The mouse rests on it.
  document.addEventListener('pointerover', (e) => { if (e.pointerType !== 'mouse') return; const t = tipped(e.target); if (t && t !== owner) show(t); else if (!t) hide(); });
  // The keyboard reaches it. (A tap also gives focus, but then the button is being used, not asked about.)
  document.addEventListener('focusin', (e) => { const t = tipped(e.target); if (t && /** @type {Element} */ (e.target).matches(':focus-visible')) show(t); });
  document.addEventListener('focusout', () => { if (!byHold) hide(); }); // a held tip stays a moment after the finger lifts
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
 * @param {{ done?: string, next?: string, back?: string, close?: string, onEnd?: () => void }} [words]
 */
export function startTour(steps, { done = 'Done', next = 'Next', back = 'Back', close = 'Close', onEnd = () => {} } = {}) {
  endTour();
  const shown = steps.filter((s) => !s.element || document.querySelector(s.element));
  if (!shown.length) return;
  /** @param {string} cls */
  const make = (cls) => { const n = document.createElement('div'); n.className = cls; return n; };
  const veil = make('tour-veil'), ring = make('tour-ring'), card = make('tour-card pop');
  card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-labelledby', 'tour-title');
  const before = /** @type {HTMLElement | null} */ (document.activeElement);
  document.body.append(veil, ring, card);
  const release = setAside(veil, ring, card);
  let index = 0;
  /** @returns {Element | null} */
  const target = () => { const s = shown[index]; return s.element ? document.querySelector(s.element) : null; };
  // Where the ring and the card go. Cheap, so it also runs when the page scrolls or the window changes.
  const position = () => {
    const t = target();
    veil.classList.toggle('lit', !!t); // with something to light up, the ring's own shadow dims the rest
    if (!t) {
      ring.style.display = 'none'; card.removeAttribute('data-side');
      const s = screenBox();
      card.style.left = `${Math.max(8, Math.round((s.width - card.offsetWidth) / 2))}px`; card.style.top = `${Math.max(8, Math.round((s.height - card.offsetHeight) / 2))}px`;
      return;
    }
    const r = t.getBoundingClientRect(), pad = 6, s = screenBox();
    const box = /** @type {Box} */ ({ left: Math.max(2, r.left - pad), top: Math.max(2, r.top - pad) }); // width and height follow
    box.width = Math.min(s.width - 2, r.right + pad) - box.left; box.height = Math.min(s.height - 2, r.bottom + pad) - box.top;
    Object.assign(ring.style, { display: 'block', left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
    put(card, box, { prefer: 'below', gap: 14 });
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
    row.append(button(close, 'quiet', endTour), ...(index ? [button(back, '', () => { index--; draw(); })] : []),
      button(last ? done : next, 'primary', () => { if (last) endTour(); else { index++; draw(); } }));
    const more = step.popover.link ? node('a', step.popover.link.label, { href: step.popover.link.href, className: 'tour-link', onclick: endTour }) : '';
    card.replaceChildren(node('h2', step.popover.title, { id: 'tour-title' }), node('p', step.popover.description), more, node('small', `${index + 1} / ${shown.length}`), row);
    const t = target();
    if (t) t.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    position();
    /** @type {HTMLElement} */ (card.querySelector('.btn.primary')).focus({ preventScroll: true });
  };
  /** @param {KeyboardEvent} e */
  const keys = (e) => {
    if (e.key === 'Escape') endTour();
    else if (e.key === 'ArrowRight' && index < shown.length - 1) { index++; draw(); }
    else if (e.key === 'ArrowLeft' && index) { index--; draw(); }
  };
  veil.onclick = endTour;
  addEventListener('keydown', keys);
  addEventListener('resize', position);
  addEventListener('scroll', position, true);
  active = { remove: () => {
    veil.remove(); ring.remove(); card.remove(); release();
    removeEventListener('keydown', keys); removeEventListener('resize', position); removeEventListener('scroll', position, true);
    if (before && before.isConnected && before.focus) before.focus({ preventScroll: true });
    onEnd();
  } };
  draw();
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
