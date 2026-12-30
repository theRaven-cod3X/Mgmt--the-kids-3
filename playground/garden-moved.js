// malign.me's front door. The garden moved to malign.tech/garden/ (30 Dec 2026). This page takes the worlds and named
// planets that this device kept here along, and opens the garden there. The other side is garden-move.js.
import { addressLanguage } from './flags.js';
import { packParcel, parcelArrived } from './garden-saves.js';


/** Where to go from here. @param {string} hash
 * @param {{ arrived: (word: string) => string | null, pack: (place: string) => string }} shelf
 * @param {string} [language] the one in the address, which stays in it */
export function onward(hash, { arrived, pack }, language = '') {
  const GARDEN = 'https://malign.tech/' + (language && language + '/') + 'garden/';
  const kept = /^#kept-([a-z0-9]{12})$/.exec(hash);
  const place = kept ? arrived(kept[1]) : /^#([\w-]{1,60})$/.exec(hash)?.[1] || '';
  // A word that is not this trip's own changes nothing, and does not start another trip.
  if (place === null) return GARDEN + '#worlds-none';
  return GARDEN + (pack(place) || '#worlds-none' + (place ? '~' + place : ''));
}

if (globalThis.location && /^(?:www\.)?malign\.me$/.test(location.hostname)) location.replace(onward(location.hash, { arrived: parcelArrived, pack: packParcel }, addressLanguage()));
