// malign.me's front door. The garden moved to malign.tech/garden/ (30 Dec 2026). This page takes the worlds and named
// planets that this device kept here along, and opens the garden there. The other side is garden-move.js.
// Since 2 Jan 2027 malign.me shows the author, the muses and the profiles (makers/people.html). The bare address opens
// them. The garden opens from here only with a world to carry, or when the address names it or a place in it.
import { addressLanguage } from './flags.js';
import { packParcel, parcelArrived } from './garden-saves.js';


/** Where to go from here. @param {string} hash
 * @param {{ arrived: (word: string) => string | null, pack: (place: string) => string }} shelf
 * @param {string} [language] the one in the address, which stays in it */
export function onward(hash, { arrived, pack }, language = '') {
  const GARDEN = 'https://malign.tech/' + (language && language + '/') + 'garden/';
  const kept = /^#kept-([a-z0-9]{12})$/.exec(hash);
  const named = kept ? arrived(kept[1]) : /^#([\w-]{1,60})$/.exec(hash)?.[1] || '', place = named === 'garden' ? '' : named;
  // A word that is not this trip's own changes nothing, and does not start another trip.
  if (place === null) return GARDEN + '#worlds-none';
  const parcel = pack(place);
  if (!parcel && !hash) return 'https://malign.me/' + (language && language + '/') + 'makers/people.html';
  return GARDEN + (parcel || '#worlds-none' + (place ? '~' + place : ''));
}

if (globalThis.location && /^(?:www\.)?malign\.me$/.test(location.hostname)) location.replace(onward(location.hash || (/\/kids\.html$/.test(location.pathname) ? '#garden' : ''), { arrived: parcelArrived, pack: packParcel }, addressLanguage()));
