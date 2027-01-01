// Read it to me: Pip's words read aloud, for whoever cannot read them yet. One file, copied as it is into playground/.
// The shell puts it on every page as a script of its own, so a server that does not know the file yet loses the button alone.
// Only a voice that lives on this device ever speaks: some browsers read with a voice on a company's server, and then
// there is no button at all. It starts only with a tap, ends with the page, and keeps, counts and sends nothing.

/** Speech engines name some languages differently. @type {Record<string, string[]>} */
const ALSO = { no: ['no', 'nb', 'nn'], tl: ['tl', 'fil'], he: ['he', 'iw'], id: ['id', 'in'] };
/** The device's own voice for a language, never one on a server.
 * @param {readonly SpeechSynthesisVoice[]} voices @param {string} language */
export function voiceFor(voices, language) {
  const base = language.toLowerCase().split('-')[0], names = ALSO[base] || [base];
  const own = voices.filter((voice) => voice.localService === true && names.includes(voice.lang.toLowerCase().split(/[-_]/)[0]));
  return own.find((voice) => voice.default) || own[0];
}
/** What is said of a text: no pictures, arrows or marks. Empty when no word is left. @param {string} text */
export function spoken(text) {
  const said = text.replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\u200d\ufe0f\u{1f3fb}-\u{1f3ff}←-⇿■-◿✓✔]/gu, ' ').replace(/\s+/g, ' ').trim();
  return /\p{L}/u.test(said) ? said : '';
}
/** A counter that ticks is not a new sentence. @param {string} text */
export const gist = (text) => text.replace(/[\p{N}.,:]+/gu, '#');
/** What to say now: the new lines first, then those still waiting. Null when nothing is new.
 * @template T @param {{ part: T, text: string }[]} seen @param {ReadonlySet<string>} heard @param {ReadonlySet<string>} waiting */
export function nextLines(seen, heard, waiting) {
  const fresh = seen.filter(({ text }) => !heard.has(gist(text)));
  return fresh.length ? [...fresh, ...seen.filter(({ text }) => heard.has(gist(text)) && waiting.has(gist(text)))] : null;
}

const BLOCK = 'h1, h2, h3, h4, h5, p, li, summary, legend, label, button, a, dt, dd, th, td, figcaption, blockquote';
const SKIP = '[aria-hidden="true"], [translate="no"]:not([lang]), nav, footer, noscript, script, style, svg, select, textarea, body > .vn-top, body > .vn-hud, .vn-read, .vn-skip, .vn-note, .vn-turn-hint, .grown, .sr';

/** @param {SpeechSynthesis} speech */
function start(speech) {
  const button = document.createElement('button'), name = document.createElement('span');
  button.type = 'button';
  button.className = 'vn-read';
  button.setAttribute('aria-pressed', 'false');
  button.dataset.tip = 'Read it to me';
  name.className = 'vn-read-name';
  name.textContent = 'Read it to me';
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 5h12v10H8l-4 4v-4H2zM5.500 8.500h5M5.500 11.500h3"/><path class="vn-read-waves" d="M17.500 7q2.500 3 0 6M20.500 4.500q4 5.500 0 11"/></svg>';
  button.append(name);
  let on = false, run = 0, timer = 0;
  /** The lines of the last look, and those not said yet. @type {Set<string>} */
  let heard = new Set();
  /** @type {Set<string>} */
  let waiting = new Set();
  const voice = () => voiceFor(speech.getVoices(), document.documentElement.lang || 'en');

  /** The screen in front: an open dialog, the menu, or the page. @returns {Element} */
  const front = () => [...document.querySelectorAll('dialog:modal')].pop() || document.querySelector('.vn-view-scrim:not([hidden]) .vn-view') || document.body;
  /** The button waits in the top bar, and comes along to a dialog, where a finger can reach it: in the tour's own bar, or floating.
   * The open menu makes the top bar inert, so it goes into the menu's head. */
  const place = () => {
    const dialog = [...document.querySelectorAll('dialog:modal:not(.vn-language-dialog)')].pop();
    const home = dialog ? dialog.querySelector('.tour-bar') || dialog : document.querySelector('.vn-view-scrim:not([hidden]) .vn-view-head') || document.querySelector('.vn-top .vn-bar') || document.body;
    if (button.parentElement !== home) home.insertBefore(button, [...home.children].find((one) => one.matches('.vn-flag, .tour-sound, .vn-view-close')) || null);
  };
  /** The lines a reader sees now, in the order of the page. */
  function look() {
    /** @type {Map<Element, string>} */
    const parts = new Map();
    const screen = front(), walk = document.createTreeWalker(screen, NodeFilter.SHOW_TEXT), range = document.createRange();
    const under = screen !== document.body ? 0 : (document.querySelector('.vn-top')?.getBoundingClientRect().bottom ?? 0) - 8;
    for (let node = walk.nextNode(); node; node = walk.nextNode()) {
      const holder = node.parentElement;
      if (!holder || !node.nodeValue?.trim() || holder.closest(SKIP) || !holder.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      // Hello in another language, or a list of languages, is not for this voice.
      if ((holder.closest('[lang]')?.getAttribute('lang') || 'en') !== (document.documentElement.lang || 'en')) continue;
      range.selectNodeContents(node);
      const box = range.getBoundingClientRect();
      if (!box.height || box.top < under || box.top > innerHeight - 24 || box.right < 1 || box.left > innerWidth - 1) continue;
      const block = holder.closest(BLOCK), part = block && screen.contains(block) ? block : holder;
      parts.set(part, (parts.get(part) || '') + ' ' + node.nodeValue);
    }
    return [...parts].map(([part, text]) => ({ part, text: spoken(text) })).filter(({ text }) => text);
  }
  const point = (/** @type {Element | null} */ part) => {
    for (const old of document.querySelectorAll('.vn-reading')) old.classList.remove('vn-reading');
    part?.classList.add('vn-reading');
  };
  function read() {
    timer = 0;
    if (!on) return;
    place();
    const seen = look(), lines = nextLines(seen, heard, waiting), teller = voice();
    heard = new Set(seen.map(({ text }) => gist(text)));
    if (!lines || !teller) return;
    const mine = ++run;
    speech.cancel();
    waiting = new Set(lines.map(({ text }) => gist(text)));
    for (const { part, text } of lines) {
      const line = Object.assign(new SpeechSynthesisUtterance(text), { voice: teller, lang: teller.lang, rate: 0.9 });
      line.onstart = () => { if (mine === run) { waiting.delete(gist(text)); point(part); } };
      line.onend = () => { if (mine === run) part.classList.remove('vn-reading'); };
      line.onerror = ({ error }) => { if (mine === run && error === 'not-allowed') stop(); };
      speech.speak(line);
    }
  }
  // While it is on, whatever comes onto the screen is read too: Pip's answer, the next question, a page scrolled to.
  const soon = () => { if (on && !timer) timer = window.setTimeout(read, 450); };
  const changes = new MutationObserver(soon);
  function stop() {
    if (!on) return;
    on = false;
    run++;
    clearTimeout(timer);
    timer = 0;
    speech.cancel();
    changes.disconnect();
    point(null);
    heard = new Set();
    waiting = new Set();
    button.setAttribute('aria-pressed', 'false');
  }
  button.addEventListener('click', (event) => {
    event.stopPropagation(); // the tap belongs to the button, not to a game under it
    if (on) { stop(); return; }
    on = true;
    button.setAttribute('aria-pressed', 'true');
    changes.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'open', 'data-screen', 'data-step'] });
    read(); // in the tap itself: phones let a page speak only then
  });
  addEventListener('scroll', soon, { passive: true, capture: true });
  addEventListener('hashchange', soon);
  addEventListener('pagehide', stop);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  new MutationObserver(place).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open', 'hidden'] });
  document.addEventListener('pointerdown', () => { if (!button.isConnected) place(); }, { passive: true });

  const offer = () => { button.hidden = !voice(); if (button.hidden) stop(); };
  speech.addEventListener?.('voiceschanged', offer);
  new MutationObserver(offer).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  offer();
  place();
}
if (globalThis.document && globalThis.speechSynthesis && globalThis.SpeechSynthesisUtterance) start(globalThis.speechSynthesis);
