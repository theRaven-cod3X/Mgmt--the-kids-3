// The box in which the player chooses how the own figure looks. It is saved apart from the city, because one figure walks through all of them.
import { LOOKS, anyLook, faceOf, mayor, readLook } from './mayor.js';
import { figure, person } from './city-draw.js';

const SAVE = 'dukat-mayor';
export let look = readLook(null);
try { look = readLook(localStorage.getItem(SAVE)); } catch { /* then the free one */ }
const $ = (id) => document.getElementById(id);
const all = []; // the buttons: { b, c, k, n }
let changed = () => {};

function paint() {
  figure($('look-front'), mayor(look), 1); figure($('look-back'), mayor(look), 3); person($('look-face'), faceOf(look));
  for (const { b, c, k, n } of all) {
    const one = { ...look, [k]: n };
    if (k === 'dress') figure(c, mayor(one), 1); else person(c, faceOf(one));
    b.setAttribute('aria-pressed', String(look[k] === n));
  }
}
function wear(next) {
  look = readLook(JSON.stringify(next));
  try { localStorage.setItem(SAVE, JSON.stringify(look)); $('look-word').textContent = 'Saved in this browser.'; } catch { $('look-word').textContent = 'Saving is off. This look lasts until you leave.'; }
  paint(); changed();
}
/** Fills the box. `does` is called after every change. */
export function wardrobe(does) {
  changed = does;
  for (const [k, { name, all: choices }] of Object.entries(LOOKS)) {
    const set = document.createElement('fieldset'), title = document.createElement('legend');
    title.textContent = name; set.append(title);
    choices.forEach(([word], n) => {
      const b = document.createElement('button'), c = document.createElement('canvas');
      b.type = 'button'; c.width = c.height = 104; c.setAttribute('aria-hidden', 'true'); b.append(c, word);
      b.addEventListener('click', () => wear({ ...look, [k]: n }));
      set.append(b); all.push({ b, c, k, n });
    });
    $('looks').append(set);
  }
  $('look-any').addEventListener('click', () => wear(anyLook()));
  paint();
}
