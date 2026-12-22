// Ask Pip together: a grown-up and a child of 6 or 7 at one screen. Ready answers, care and personal details are
// settled on this device. Only a new question goes to the server, and it is kept only after a tap on Share.
import { LANGUAGES } from './config.js';
import { el } from './elements.js';
import { adultVisit } from './gate.js';
import { KIDS_CATEGORIES, KIDS_FAQ } from './pip-kids.js';
import { kidsTagged, kidsTopic, localChildAnswer } from './pip-kids-local.js';
import { turnstile } from './security.js';
import { applyReadingView } from './views.js';

/** @typedef {{ language: string, category: string, sub: string, tags: string[], ticket: string }} ShareOffer */
/** @typedef {{ kind: string, reply: string, topic?: string, share?: Partial<ShareOffer> }} Answer */
const door = /** @type {HTMLElement} */ (document.getElementById('wp-door'));
const enter = /** @type {HTMLButtonElement} */ (document.getElementById('wp-enter'));
const place = /** @type {HTMLElement} */ (document.getElementById('wp-visit'));
const ANIMALS = new Set(['cat', 'dog', 'snake', 'mouse']);

/** @param {string} path @param {unknown} [body] @param {AbortSignal} [signal] */
const api = (path, body, signal) => fetch('/api/' + path, { credentials: 'omit', cache: 'no-store', signal,
  ...(body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) });

/** @param {AbortSignal} signal */
function together(signal) {
  let human = '';
  const asked = el('p', { class: 'wp-asked' });
  const reply = el('p', { class: 'wp-reply', text: 'Hello, you two! What do you wonder about? Pick a picture.' });
  const fresh = el('p', { class: 'wp-new' });
  const after = el('div', { class: 'wp-after' });
  const says = el('section', { class: 'wp-says', 'aria-label': 'Pip says' }, [
    el('img', { src: 'dao-pip.svg', alt: '', width: 400, height: 300 }),
    el('div', { class: 'wp-bubble', role: 'status' }, [asked, reply, fresh]), after]);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.matches('.calm');
  const look = (/** @type {HTMLElement} */ node) => node.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });

  /** @param {string} question @param {Answer} answer */
  function say(question, answer) {
    says.classList.remove('wp-thinks');
    asked.textContent = question;
    reply.textContent = answer.reply;
    fresh.textContent = answer.kind === 'live' ? 'A new answer, written by an AI and checked twice. It can still be wrong.' : '';
    after.replaceChildren();
    const topic = kidsTopic(answer.topic);
    if (topic) {
      const next = kidsTopic(topic.next);
      if (next) after.append(el('button', { type: 'button', class: 'wp-chip', text: next.question, onclick: () => choose(next.id) }));
      for (const tag of topic.tags) {
        if (kidsTagged(tag, topic.id).length) after.append(el('button', { type: 'button', class: 'wp-chip', 'data-tip': 'Show the questions with this tag', text: '# ' + tag.replace('-', ' '), onclick: () => showTag(tag) }));
      }
    }
    if (answer.share?.ticket) shareButton(question, answer.reply, answer.share);
    look(says);
  }
  /** @param {string} id */
  const choose = id => { const topic = kidsTopic(id); if (topic) say(topic.question, { kind: 'prepared', reply: topic.answer, topic: id }); };

  /** @param {string} question @param {string} answer @param {Partial<ShareOffer>} offer */
  function shareButton(question, answer, offer) {
    const note = el('p', { class: 'wp-small wp-share-note', role: 'status', text: 'Sharing keeps this question and answer, with nothing about you. A person reads it before any child sees it.' });
    const button = /** @type {HTMLButtonElement} */ (el('button', { type: 'button', class: 'wp-chip wp-share', 'data-tip': 'Keep this question for other children', text: 'Share this question with other children', onclick: async () => {
      button.disabled = true;
      const ok = await api('pip/share', { adult: true, together: true, question, answer, ...offer }, signal).then(r => r.ok ? r.json() : null, () => null);
      if (signal.aborted) return;
      note.textContent = ok?.shared ? 'Thank you! It is waiting for a person to read it.' : 'It could not be shared now. Nothing was kept.';
      button.remove();
    } }));
    after.append(button, note);
  }

  const shelf = el('div', { class: 'wp-open', 'aria-live': 'off' });
  /** @param {readonly import('./pip-kids.js').KidsEntry[]} entries */
  const list = entries => el('ul', { class: 'wp-list' }, entries.map(({ id, question }) =>
    el('li', {}, el('button', { type: 'button', text: question, onclick: () => choose(id) }))));
  /** @param {string} title @param {HTMLElement[]} parts */
  function open(title, parts) {
    const heading = el('h2', { tabindex: -1, text: title });
    shelf.replaceChildren(heading, ...parts);
    look(shelf);
    heading.focus({ preventScroll: true });
  }
  /** @param {string} tag */
  function showTag(tag) {
    mark('');
    open('# ' + tag.replace('-', ' '), [list(kidsTagged(tag))]);
  }
  const shelves = KIDS_CATEGORIES.map(({ id, title, emoji, subs }) => el('button', { type: 'button', class: 'wp-shelf', 'data-shelf': id, 'aria-expanded': 'false', 'data-tip': 'Open these questions',
    onclick: () => {
      mark(id);
      open(title, subs.flatMap(sub => [el('h3', { text: sub.title }), list(KIDS_FAQ.filter(entry => entry.category === id && entry.sub === sub.id))]));
    } }, [el('span', { 'aria-hidden': 'true', text: emoji }), title]));
  /** @param {string} id */
  const mark = id => { for (const button of shelves) button.setAttribute('aria-expanded', String(button.dataset.shelf === id)); };

  place.replaceChildren(el('h1', { tabindex: -1, text: 'Ask Pip together' }), says, el('div', { class: 'wp-shelves' }, shelves), shelf);
  /** @type {HTMLElement} */ (place.querySelector('h1')).focus({ preventScroll: true });

  // The box appears only where new answers are switched on. The ready answers never need the server.
  void api('config', undefined, signal).then(r => r.json()).then(config => {
    if (signal.aborted || config.pipTogether !== true) return;
    if (!asked.textContent) reply.textContent = 'Hello, you two! What do you wonder about? Pick a picture, or ask me something new.';
    says.after(askForm(config.turnstileSiteKey));
  }).catch(() => {});

  /** @param {string | null} siteKey */
  function askForm(siteKey) {
    const box = /** @type {HTMLTextAreaElement} */ (el('textarea', { id: 'wp-question', maxlength: 200, rows: 1, required: true, autocomplete: 'off', enterkeyhint: 'send', 'aria-describedby': 'wp-private' }));
    const mine = navigator.language.slice(0, 2).toLowerCase();
    const language = /** @type {HTMLSelectElement} */ (el('select', { id: 'wp-language', 'aria-label': 'Pip answers in', 'data-tip': 'The language of new answers' },
      Object.entries(LANGUAGES).filter(([code]) => !ANIMALS.has(code)).map(([code, name]) => el('option', { value: code, lang: code, selected: code === mine, text: name }))));
    const send = /** @type {HTMLButtonElement} */ (el('button', { type: 'submit', 'data-tip': 'Ask Pip', text: 'Ask Pip' }));
    const check = el('div', {});
    const form = el('form', { class: 'wp-ask' }, [
      el('label', { for: 'wp-question', text: 'Grown-up, type the child’s question here:' }), box,
      el('p', { class: 'wp-small', id: 'wp-private', text: 'Leave out names, places, schools and anything private. A new question goes to OpenAI, whose ChatGPT models write and check the answer. Pip’s own server keeps it only if you share it.' }),
      check, el('div', { class: 'wp-row' }, [language, send])]);
    box.addEventListener('keydown', event => {
      // Enter asks, Shift+Enter starts a line, and Enter that finishes a composed word does neither.
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode !== 229) { event.preventDefault(); if (form instanceof HTMLFormElement) form.requestSubmit(); }
    });
    /** One bot check for the visit, only when a new question needs it. */
    const prove = () => new Promise((resolve) => {
      if (!siteKey) return resolve(false);
      const frame = el('div', {});
      check.replaceChildren(el('p', { class: 'wp-small', text: 'A quick check that you are a person:' }), frame);
      turnstile(frame, siteKey, async token => {
        const result = token ? await api('human/check', { adult: true, token }, signal).then(r => r.json(), () => null) : null;
        human = result?.verdict === 'possibly-human' ? result.proof : '';
        check.replaceChildren();
        resolve(!!human);
      }, { dark: true }).catch(() => { check.replaceChildren(); resolve(false); });
    });
    /** @param {string} question */
    const ask = question => api('pip/child', { adult: true, together: true, question, language: language.value, ...(human ? { human } : {}) }, signal);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const question = box.value.trim();
      if (!question || send.disabled) return;
      const local = localChildAnswer(question);
      if (local) { box.value = ''; return say(local.kind === 'prepared' ? kidsTopic(local.topic)?.question || '' : '', local); }
      send.disabled = true;
      says.classList.add('wp-thinks');
      asked.textContent = question;
      reply.textContent = 'Hmm, let me think…';
      fresh.textContent = '';
      after.replaceChildren();
      look(says);
      try {
        let response = await ask(question);
        if (response.status === 403 && (await response.clone().json()).reason === 'human' && await prove()) response = await ask(question);
        if (!response.ok) throw new Error();
        say(question, await response.json());
        box.value = '';
      } catch {
        if (!signal.aborted) say(question, { kind: 'resting', reply: 'I could not reach my thinking cap just now. Try again soon, or pick a ready question!' });
      } finally { send.disabled = false; }
    });
    return form;
  }
}

enter.hidden = false;
applyReadingView();
adultVisit(enter, signal => {
  door.hidden = true;
  together(signal);
}, () => {
  place.replaceChildren();
  door.hidden = false;
});
