// To the artists I've been listening to (malign.io/artists.html): the maker's music journal. One entry per artist,
// in the maker's own words. An entry appears only when the owner has supplied or approved it (published: true);
// nothing is guessed, and no artist or song is added until the owner gives the list. Official listening links are
// reached only through the adults' path on Mars (the patron of music), never from this page directly: no players,
// no embeds, no advertising, no tracking. Each artist gets a little emblem drawn in cells, never a likeness.
import { seasonLine } from './season.js';
import { SAUL, NOTE, artSvg } from './heroes.js';

/** @typedef {{ key: string, name: string, songs: string[], dedication: string, listened?: string, listen?: boolean,
 *   emblem: typeof SAUL, published: boolean }} Artist */

/** @type {readonly Artist[]} */
export const ARTISTS = Object.freeze([
  Object.freeze({ key: 'saul', name: 'SAUL', songs: [], published: true, emblem: SAUL,
    dedication: 'Every tune on Heart and Soul is played for my favourite Slovak artist. The playlist of SAUL’s songs is still to come.' }),
]);

/** Only what the owner approved reaches the page. @param {readonly Artist[]} [list] */
export const published = (list = ARTISTS) => list.filter((a) => a.published);

/** Plain words for an entry, for the page and its tests. @param {Artist} a */
export function entryWords(a) {
  return {
    songs: a.songs.length ? a.songs.join(' · ') : 'Songs to come',
    listened: a.listened ? `Listening since ${a.listened}` : '',
  };
}

if (typeof document !== 'undefined' && document.getElementById('journal')) {
  const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
  $('season').textContent = seasonLine();
  const journal = $('journal');
  for (const a of published()) {
    const words = entryWords(a);
    const entry = document.createElement('article');
    entry.className = 'a-entry'; entry.id = a.key;
    entry.setAttribute('aria-labelledby', `${a.key}-name`);
    const emblem = document.createElement('figure');
    emblem.className = 'a-emblem';
    emblem.innerHTML = artSvg(a.emblem, 'a-emblem-art', true);
    const body = document.createElement('div');
    const name = Object.assign(document.createElement('h2'), { id: `${a.key}-name`, textContent: a.name });
    const songs = Object.assign(document.createElement('p'), { className: 'a-songs', textContent: words.songs });
    const said = Object.assign(document.createElement('blockquote'), { className: 'a-words', textContent: a.dedication });
    body.append(name, songs, said);
    if (words.listened) body.append(Object.assign(document.createElement('p'), { className: 'a-date', textContent: words.listened }));
    if (a.listen) {
      const go = Object.assign(document.createElement('a'), { href: './#adults-music', textContent: 'Official listening · 18+ through Mars' });
      go.dataset.tip = 'Grown-ups reach the official recordings through the patron of music, on the adults’ path from Mars';
      body.append(Object.assign(document.createElement('p'), { className: 'a-listen' }), go);
    }
    body.append(Object.assign(document.createElement('p'), { className: 'a-sign', textContent: 'R.P.T.P 🙏❤️' }));
    entry.append(emblem, body);
    journal.append(entry);
  }
  $('a-note').textContent = NOTE;
}
