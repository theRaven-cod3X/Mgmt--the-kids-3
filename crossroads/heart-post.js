// "Deliver the hearts" on the heroes' page (heroes.html): Pip carries a heart to each hero's symbol, one tap at a time.
// It is a game with the symbols only. It never changes "Hearts delivered" below, which counts the heroes who have really seen the
// game (heroes.js, `reached`), and it says so at the end. The names come from the cards as the owner wrote them. Nothing is kept or sent.
// It is a script of its own, and its part of the page stays hidden without it: the page works on a server with an older list.
import { pip as ghost } from './film-art.js';
import { SCALE, burst, calm, cheer, heart, make, middle, tone } from './tour-kit.js';

if (typeof document !== 'undefined' && document.getElementById('post')) {
  const box = /** @type {HTMLElement} */ (document.getElementById('post')), cards = [...document.querySelectorAll('.h-grid .h-card')];
  const sky = make('div', 'h-post'), said = make('p', 'h-said'), acts = make('div', 'h-acts'), again = make('button', '', 'Start again'), home = make('span', 'h-home'), pip = make('span', 'h-pip');
  let left = cards.length;
  said.setAttribute('role', 'status');
  pip.setAttribute('aria-hidden', 'true');
  pip.innerHTML = `<svg viewBox="-37 -58 74 96">${ghost(3)}</svg>${heart}`;
  home.append(pip);
  const stops = cards.map((card) => {
    const stop = /** @type {HTMLButtonElement} */ (make('button', 'h-stop')), name = card.querySelector('b')?.textContent || '', mark = make('span', 'h-mark');
    mark.innerHTML = heart;
    mark.setAttribute('aria-hidden', 'true');
    stop.append(/** @type {Element} */ (card.querySelector('svg')).cloneNode(true), mark);
    stop.setAttribute('aria-label', name);
    stop.setAttribute('aria-pressed', 'false');
    stop.addEventListener('click', () => {
      if (stop.getAttribute('aria-pressed') === 'true') return;
      stop.setAttribute('aria-pressed', 'true');
      const [x, y] = middle(stop, home);
      pip.style.transform = `translate(${Math.round(x - home.clientWidth / 2)}px, ${Math.round(y - home.clientHeight / 2)}px)`;
      setTimeout(() => burst(sky, ...middle(stop, sky), 5), calm.matches ? 0 : 350);
      tone(SCALE[cards.length - left]);
      left--;
      said.replaceChildren(make('span', 'h-to', '❤️ '), make('b', '', name));
      if (left) return;
      said.replaceChildren(make('span', '', 'Every symbol has a heart now. The real hearts are still on their way.'));
      again.hidden = false;
      setTimeout(cheer, 300);
      document.dispatchEvent(new CustomEvent('pip-played', { detail: 'heroes' })); // a stamp for the passport, if there is one (passport-menu.js)
    });
    return stop;
  });
  again.hidden = true;
  again.addEventListener('click', () => {
    left = cards.length;
    for (const stop of stops) stop.setAttribute('aria-pressed', 'false');
    pip.style.transform = '';
    said.replaceChildren();
    stops[0].focus({ preventScroll: true });
    again.hidden = true;
  });
  // Pip waits in the middle of the symbols, on a phone as well as on a wide screen.
  sky.append(...stops.slice(0, 4), home, ...stops.slice(4));
  acts.append(again);
  box.append(sky, said, acts);
  if (stops.length) box.hidden = false;
}
