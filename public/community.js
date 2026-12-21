// The community page on gameoflife.digital (adults): the forum and the guide (the wiki, where the Charter of the DAO
// lives). Hidden until it runs: while COMMUNITY_OPEN is false (public/config.js) the page offers only local discussion samples
// and the proposal example. Once deploy/community-setup.sh has run and both answer, the same switch shows their doors here and in the
// game. Pip asks for help here too.
import { mountHelp } from './pip-help.js';
import { api } from './api.js';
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

// Shared game scores come from the game server, independently of the forum and wiki
// switch, and only on the visitor's request. No session or player lookup.
/** @param {HTMLButtonElement} button @param {HTMLElement} output */
export function communityTotals(button, output) {
  button.hidden = false;
  button.addEventListener('click', async () => {
    // Keep focus on the same button while waiting for the server.
    if (button.getAttribute('aria-disabled') === 'true') return;
    button.setAttribute('aria-disabled', 'true');
    output.textContent = 'Loading shared games…';
    try {
      const { games, worldWins, pipWins } = await api.world();
      if (!games) output.textContent = 'No shared scores yet.';
      else {
        const number = new Intl.NumberFormat('en');
        const scores = make('dl', { className: 'community-tally' });
        for (const [label, value] of Object.entries({ Games: games, 'Player wins': worldWins, 'Beep wins': pipWins })) {
          scores.append(make('div', {}, [make('dt', { textContent: label }), make('dd', { textContent: number.format(value) })]));
        }
        output.replaceChildren(scores);
      }
      button.textContent = 'Refresh totals';
    } catch {
      output.textContent = 'Scores are unavailable. Check your connection and try again.';
      button.textContent = 'Try again';
    } finally {
      button.removeAttribute('aria-disabled');
    }
  });
}

if (typeof document !== 'undefined') {
  const box = document.getElementById('doors');
  if (box) communityDoors(box);
  const refresh = document.getElementById('community-refresh'), totals = document.getElementById('community-totals');
  if (refresh instanceof HTMLButtonElement && totals) communityTotals(refresh, totals);
  setupViews();
  mountHelp({ audience: 'adults', links: adultHelpLinks(document.documentElement.classList.contains('slow')) });
}
