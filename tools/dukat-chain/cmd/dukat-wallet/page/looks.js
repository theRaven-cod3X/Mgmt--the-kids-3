// The box in which the player chooses how the own figure looks. It is saved apart from the city, because one figure walks through all of them.
import { LOOKS, anyLook, faceOf, mayor, readLook } from './mayor.js';
import { figure, person } from './city-draw.js';
import { costumed, disguise, soul, soulChoice, whenSoul } from './soul.js';
import { DOGS, readDog, stray } from './strays.js';

const SAVE = 'dukat-mayor', DOG = 'dukat-dog';
/** The figure with the costume of the spirit animal, if the player goes about in it. Friends and saved figures never get to know it. */
const costume = (l) => (costumed() ? { ...l, soul: disguise(), element: soul.element } : l);
export let look = costume(readLook(null));
try { look = costume(readLook(localStorage.getItem(SAVE))); } catch { /* then the free one */ }
export let dog = 0; // the colour of the player's dog
try { dog = readDog(localStorage.getItem(DOG)); } catch { /* then the brown one */ }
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
  const plain = readLook(JSON.stringify(next)); look = costume(plain);
  try { localStorage.setItem(SAVE, JSON.stringify(plain)); $('look-word').textContent = 'Saved in this browser.'; } catch { $('look-word').textContent = 'Saving is off. This look lasts until you leave.'; }
  paint(); changed();
}
/** The six dogs to choose from. */
function kennel() {
  const set = document.createElement('fieldset'), title = document.createElement('legend'); title.textContent = 'Your dog'; set.append(title);
  const each = DOGS.map((word, n) => {
    const b = document.createElement('button'), c = document.createElement('canvas');
    b.type = 'button'; c.width = c.height = 104; c.setAttribute('aria-hidden', 'true'); figure(c, stray('dog', n, 'sit', false, true), 0); b.append(c, word); set.append(b);
    b.addEventListener('click', () => {
      dog = n; mark();
      try { localStorage.setItem(DOG, String(n)); $('look-word').textContent = 'Saved in this browser.'; } catch { $('look-word').textContent = 'Saving is off. This look lasts until you leave.'; }
      changed();
    });
    return b;
  });
  const mark = () => each.forEach((b, n) => b.setAttribute('aria-pressed', String(n === dog)));
  mark(); $('looks').append(set);
}
/** Fills the box. `does` is called after every change. */
export function wardrobe(does) {
  changed = does; $('looks').append(soulChoice()); whenSoul(() => { look = costume(readLook(JSON.stringify(look))); paint(); changed(); }); kennel();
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
