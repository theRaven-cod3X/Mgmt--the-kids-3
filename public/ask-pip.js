// The same little book of free questions works in chat and in guest practice.
// It knows nothing about players, sign-in or the network.
import { el } from './elements.js';
import { plain, t } from './speak.js';
import { SUPPORT_WORDS } from './support-words.js';
import { PIP_FAQ } from './pip-chat.js';

/** With a chat, a tap posts that published question to the local thread.
 * Without one it just unfolds the answer in place.
 * @param {(id: string) => boolean} [choose]
 */
export function freeQuestions(choose) {
  const title = el('summary', { class: 'ask-title' }, [
    el('span', { class: 'ask-mark', text: '?', 'aria-hidden': 'true' }),
    el('strong', { text: t('Free questions') }),
    el('span', { class: 'ask-count', text: PIP_FAQ.length }),
  ]);
  const shelf = /** @type {HTMLDetailsElement} */ (el('details', { class: 'ask-shelf' }, title));
  const content = el('div', { class: 'ask-index' });
  const close = () => {
    shelf.open = false;
    title.focus({ preventScroll: true });
    title.scrollIntoView({ block: 'nearest' });
  };
  const sections = [el('section', {}, el('h3', { text: t('The game') })), el('section', {}, el('h3', { text: t('Community') }))];
  for (const [index, topic] of PIP_FAQ.entries()) {
    const { id } = topic;
    const label = [el('span', { class: 'ask-no', 'aria-hidden': 'true', text: index + 1 }), t(topic.question)];
    const section = sections[['dao', 'privacy', 'firebase', 'books', 'pool', 'support'].includes(id) ? 1 : 0];
    section.append(choose ? el('button', { type: 'button', class: 'ask-topic', 'data-topic': id, onclick: () => {
      if (choose(id)) close();
    } }, label) : el('details', { class: 'ask-read', 'data-topic': id }, [
      el('summary', { class: 'ask-topic' }, label),
      el('p', { text: t(topic.answer), dir: 'auto' }),
    ]));
  }
  content.append(...sections);
  shelf.append(content);
  shelf.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !shelf.open) return;
    e.stopPropagation();
    close();
  });
  return { shelf, title };
}

/** A shortcut is local to the last answer the adult *chose*. Neither stored
 * text nor a generated reply can insert a link, offer a gift or start sign-in.
 * @param {string} topic @param {boolean} large */
export function questionDoor(topic, large) {
  const reading = large ? '?slow=1' : '';
  /** @type {Record<string, [string,string]>} */
  const doors = {
    books: [t('Bookshop'), 'books.html' + reading],
    dao: ['DAO', 'dao.html' + reading],
    privacy: [plain('About'), '#about'],
    worlds: [t('Gallery'), '#gallery'],
    pool: [plain(SUPPORT_WORDS.pool), '#donate'],
    support: [plain(SUPPORT_WORDS.pool), '#donate'],
  };
  if (!Object.hasOwn(doors, topic)) return null;
  const [label, href] = doors[topic];
  return el('a', { class: 'ask-door', href, rel: 'noreferrer', target: href.startsWith('#') ? null : '_blank' }, [
    label, el('span', { 'aria-hidden': 'true', text: href.startsWith('#') ? '→' : '↗' }),
  ]);
}
