// The forum and wiki have their own launch switch. Shared game scores come from
// the game server and are available independently, only on the visitor's request.
import { api } from './api.js';
import { mountHelp } from './pip-help.js';
import { COMMUNITY_OPEN, SITES } from './config.js';
import { setupViews } from './views.js';

/** @param {string} tag @param {Record<string, string>} [props] @param {(Node | string)[]} [children] */
const make = (tag, props = {}, children = []) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };

/** @param {HTMLElement} box @param {boolean} [open] */
export function communityDoors(box, open = COMMUNITY_OPEN) {
  if (!open) return;
  box.replaceChildren(
    make('p', { className: 'soft', textContent: 'Read discussions and the player guide. Posting or editing needs your permission to use your game sign-in.' }),
    make('div', { className: 'community-links' }, [
      make('a', { href: SITES.forum, textContent: 'Open the forum', rel: 'noreferrer' }),
      make('a', { href: SITES.wiki + '/wiki/Charter', textContent: 'Read the Charter', rel: 'noreferrer' }),
      make('a', { href: SITES.wiki, textContent: 'Open the guide', rel: 'noreferrer' }),
    ]),
  );
}

/** No session or player lookup. The server calls Beep's side pipWins for compatibility.
 * @param {HTMLButtonElement} button @param {HTMLElement} output */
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
        const scores = make('dl');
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
  mountHelp({ audience: 'adults', links: { life: document.documentElement.classList.contains('slow') ? './?slow=1' : './' } });
}
