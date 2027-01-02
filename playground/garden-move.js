// The garden's side of its move from malign.me to malign.tech/garden/ (30 Dec 2026; the other side is garden-moved.js).
// It runs before kids.js, so worlds that arrive are on the shelf when the garden opens.
//   malign.me -> here    #worlds-<word>~<parcel>   worlds and named planets kept at malign.me
//   here -> malign.me    #kept-<word>              they are kept here, so the old copy can go
//   malign.me -> here    #worlds-none~<place>      nothing more; go on to the place on the page
// Everything travels after the #, which no server receives. Only on the real site, over https and online.
import { ANIMALS } from './animals.js';
import { fromPaper } from './world.js';
import { lookBack, lookedBack, unpackParcel } from './garden-saves.js';
import { isGarden } from './navigation.js';
import { addressLanguage } from './flags.js';

const KEYS = ANIMALS.map((a) => a.key);

/** What to do on arrival. @param {{ hash: string, looked: boolean, take: (hash: string) => string, language?: string }} now
 * @returns {{ hash: string, go: string }} the address's new end, and where to go next, if anywhere */
export function onArrival({ hash, looked, take, language = '' }) {
  const OLD = 'https://malign.me/' + (language && language + '/'); // a language in the address stays in it
  const none = /^#worlds-none(?:~([\w-]{1,60}))?$/.exec(hash);
  if (none) return { hash: none[1] ? '#' + none[1] : '', go: '' };
  if (hash.startsWith('#worlds-')) { const word = take(hash); return { hash: '', go: word ? `${OLD}#kept-${word}` : '' }; }
  if (looked) return { hash, go: '' };
  return { hash, go: OLD + (/^#[\w-]{1,60}$/.test(hash) ? hash : '#garden') }; // the bare address is the front page (garden-moved.js)
}

if (globalThis.location && location.protocol === 'https:' && isGarden(location.hostname, location.pathname) &&
    !('leaving' in document.documentElement.dataset) && !/(?:^|[^u])bot|crawl|spider|slurp|preview|lighthouse/i.test(navigator.userAgent)) {
  const next = onArrival({ hash: location.hash, looked: lookedBack(), language: addressLanguage(), take: (hash) => unpackParcel(hash, (paper) => !!fromPaper(paper, KEYS)) });
  const online = navigator.onLine !== false;
  const noted = (!next.go || online) && lookBack(); // before leaving, so the question is asked once; offline it waits for another visit
  if (next.hash !== location.hash) history.replaceState(history.state, '', location.pathname + location.search + next.hash);
  if (next.go && noted) location.replace(next.go);
}
