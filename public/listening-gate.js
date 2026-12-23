// Euterpe's shelves (patron-music.html): the official YouTube links wait in a <template> until the birth-year question
// in front of the page is answered. The answer lasts for this visit only: nothing is stored, sent or played.
import { adultAnswer } from './age-door.js';
import { adultVisit } from './gate.js';

const shelves = /** @type {HTMLTemplateElement | null} */ (document.getElementById('listening-shelves'));
const place = document.getElementById('listening-links');
if (shelves && place) {
  adultVisit(adultAnswer, () => place.replaceChildren(shelves.content.cloneNode(true)), () => place.replaceChildren());
}
