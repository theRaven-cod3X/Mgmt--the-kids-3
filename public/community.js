// The community page on gameoflife.digital (adults): the forum and the guide (the wiki, where the Charter of the DAO
// lives). Hidden until it runs: while COMMUNITY_OPEN is false (public/config.js) the page offers only local discussion samples
// and the proposal example. Once deploy/community-setup.sh has run and both answer, the same switch shows their doors here and in the
// game. Pip asks for help here too.
import { mountHelp } from './pip-help.js';
import { COMMUNITY_OPEN, SITES } from './config.js';
import { adultHelpLinks, setupViews } from './views.js';

/** @param {string} tag @param {Record<string, string>} [props] @param {(Node | string)[]} [children] */
const make = (tag, props = {}, children = []) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };

/**
 * The forum's and the guide's doors, made only when the community is open. Closed, the card that says it opens soon
 * stays as it is in community.html.
 * @param {HTMLElement} box @param {boolean} [open]
 */
export function communityDoors(box, open = COMMUNITY_OPEN) {
  if (!open) return;
  box.replaceChildren(
    make('section', { className: 'card' }, [make('h2', { textContent: 'The forum' }),
      make('p', { className: 'soft', textContent: 'Talk about the game, ask questions, bring ideas and polls. Kind words only: the same rules as Pip’s nicknames.' }),
      make('p', { className: 'actions' }, [make('a', { className: 'btn primary', href: SITES.forum, textContent: 'Open the forum' })])]),
    make('section', { className: 'card' }, [make('h2', { textContent: 'The guide' }),
      make('p', { className: 'soft', textContent: 'A wiki that changes over time. It keeps the Charter of the DAO, one page for each Part, exactly as the Charter in the code says, and the guide to the game written by its players.' }),
      make('p', { className: 'actions' }, [make('a', { className: 'btn', href: `${SITES.wiki}/wiki/Charter`, textContent: 'Read the Charter' }), ' ', make('a', { className: 'btn', href: SITES.wiki, textContent: 'Open the guide' })])]),
  );
}

if (typeof document !== 'undefined') {
  const box = document.getElementById('doors');
  if (box) communityDoors(box);
  setupViews();
  mountHelp({ audience: 'adults', links: adultHelpLinks(document.documentElement.classList.contains('slow')) });
}
