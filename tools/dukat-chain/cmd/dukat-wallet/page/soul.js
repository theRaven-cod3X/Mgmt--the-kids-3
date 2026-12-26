// The spirit animal of a player: one of the twelve of the Chinese zodiac. The game asks for the birth date once, on this
// computer. It works out the animal and the element of that year and whether the player is 18 or older, and then forgets
// the date. The player takes that animal, any other, or lets chance pick one. Who plays as an animal wears its costume, and
// its gift counts in every year of the city (guests.js). The animal of the own year brings a little more. All this is kept
// in this browser and is in no code for friends. Only who wants to records the animal and the element on the chain, in the
// main profile of a wallet. What somebody types here is their own word and not checked.
import { ANIMALS, RACE, playAs } from './guests.js';
import { ZODIAC } from './zodiac.js';
import { figure } from './city-draw.js';
import { stray } from './strays.js';
import { OWN } from './balance.js';

const SAVE = 'dukat-soul', FROM = 1910, ADULT = 18;
/** The first day of each Chinese year from 1910 to 2030, as days after 20 January. The dates are those of the calendar in Unicode's ICU. */
const NEW_YEARS = 'lath6pe3mcvj8rg4od3lash6pf4mbuj7qg5od2l9sh7pf4nbtj8qg5od1kash7qe3mbti8rg5odvk9sh7qf3lbui8rg4nc2k9ti6pe3lbuj8rg5nc2l9si6od';
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** If there is such a day, after 1910 and not after `now`. */
export function real(y, m, d, now = new Date()) {
  if (![y, m, d].every(Number.isInteger) || y <= FROM) return false;
  const t = new Date(y, m - 1, d); return t.getFullYear() === y && t.getMonth() === m - 1 && t.getDate() === d && t <= now;
}
/** The Chinese year begins between 21 January and 20 February, so before that it is still the year before. */
const chinese = (y, m, d) => (Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 20)) / 864e5) < parseInt(NEW_YEARS[y - FROM] ?? 'f', 36) ? y - 1 : y);
/** The animal of a birth date. */
export const animalOf = (y, m, d) => RACE[(chinese(y, m, d) - 4) % 12];
export const adult = (y, m, d, now = new Date()) => now >= new Date(y + ADULT, m - 1, d);
/** The five elements, each for two years in a row. */
export const ELEMENTS = ['wood', 'fire', 'earth', 'metal', 'water'];
/** The element of a birth date, by the same year as its animal. */
export const elementOf = (y, m, d) => ELEMENTS[Math.floor(((chinese(y, m, d) - 4) % 10) / 2)];
/** The years that an animal and an element together stand for, for somebody who is an adult now. */
export const yearsOf = (animal, element, now = new Date().getFullYear()) => { const out = []; for (let y = FROM + 1; y <= now - ADULT; y++) if (RACE[(y - 4) % 12] === animal && ELEMENTS[Math.floor(((y - 4) % 10) / 2)] === element) out.push(y); return out; };
/** What is kept: `animal`, as which the player plays, or null, `plays`, if the player goes about as it, `own`, the animal of the birth
 * year, and `element`, if the player gave a date, and `cat`, if the rabbit goes as a cat. An older copy knew only the own animal. */
export function readSoul(text) {
  try {
    const s = JSON.parse(text); if (!s || !(s.animal === null || RACE.includes(s.animal))) return null;
    const own = s.own === undefined ? s.animal : RACE.includes(s.own) ? s.own : null;
    return { animal: s.animal, plays: Boolean(s.animal) && s.plays === true, own, element: own && ELEMENTS.includes(s.element) ? s.element : null, cat: s.animal === 'rabbit' && s.cat === true };
  } catch { /* then the game asks */ }
  return null;
}
export let soul = null;
try { soul = readSoul(localStorage.getItem(SAVE)); } catch { /* then it asks each time */ }
/** The animal as which the player goes about now, or undefined. */
export const costumed = () => (soul?.plays ? soul.animal : undefined);
/** Whose costume that is: the rabbit can go as a cat. */
export const disguise = () => (soul?.plays && soul.cat ? 'cat' : costumed());
const tell = () => playAs(costumed(), soul?.animal === soul?.own);
tell();
const heard = [];
/** `does` is called after every change. */
export const whenSoul = (does) => heard.push(does);
export function keepSoul(next) {
  soul = readSoul(JSON.stringify(next)); tell();
  try { localStorage.setItem(SAVE, JSON.stringify(soul)); } catch { /* until the page is closed */ }
  for (const does of heard) does();
}

const el = (tag, props, ...inside) => { const e = Object.assign(document.createElement(tag), props); e.append(...inside); return e; };
const low = (s) => s[0].toLowerCase() + s.slice(1);
const portrait = (animal, cat = false, small = false) => { const c = el('canvas', small ? { width: 132, height: 100 } : { width: 240, height: 180, className: 'soul' }); c.setAttribute('aria-hidden', 'true'); figure(c, cat ? stray('cat', 2, 'stand', false, true) : ZODIAC[animal](), 0); return c; };
const button = (text, does, go) => { const b = el('button', { type: 'button', textContent: text, className: go ? 'go' : '' }); b.addEventListener('click', does); return b; };
/** The animal in words: `cat`, or with its element `wood rat`. */
const named = (animal, cat = false, element = null) => [element, cat ? 'cat' : low(ANIMALS[animal].name)].filter(Boolean).join(' ');
const MORE = `Because it is the animal of your own year, every home is also ${OWN} more content.`;
const CAT = 'In Vietnam the cat stands in the rabbit’s place. You can play it as a cat, with the same gift.';
/** Opens the box in which a player finds or chooses an animal. It stays until there is an answer, or with `again` can be left. `done`
 * is called with it closed. `at` is where it begins: 'date' or 'choose'. */
export function askSoul(done = () => {}, again = false, at = 'date') {
  const box = el('dialog', { id: 'soul-box' }), title = el('h2', { id: 'soul-title', tabIndex: -1 }), inside = el('div', { className: 'sheet' });
  let own = soul?.own || null, element = soul?.element || null;
  box.setAttribute('aria-labelledby', 'soul-title'); box.append(inside);
  const close = () => { box.close(); box.remove(); done(); };
  box.addEventListener('cancel', (e) => { if (!again) e.preventDefault(); }); box.addEventListener('close', () => { if (box.isConnected && again) { box.remove(); done(); } });
  const keep = (animal, plays, cat = false) => { keepSoul({ animal, plays, own, element, cat }); close(); };
  const pick = (name, options) => { const s = el('select', { id: `soul-${low(name)}` }, el('option', { value: '', textContent: name }), ...options.map(([value, textContent]) => el('option', { value, textContent }))); return el('label', {}, el('span', { textContent: name }), s); };
  const year = new Date().getFullYear(), no = el('p', { id: 'soul-no', className: 'warn' }); no.setAttribute('role', 'alert');
  const show = (head, ...parts) => { title.textContent = head; inside.replaceChildren(title, ...parts); box.scrollTop = 0; title.focus({ preventScroll: true }); };
  function answer() {
    const [d, m, y] = ['day', 'month', 'year'].map((k) => Number(document.getElementById(`soul-${k}`).value));
    if (!real(y, m, d)) { no.textContent = 'Please choose a day, a month and a year that fit together.'; return; }
    if (!adult(y, m, d)) { again = false; show('This game is for adults', el('p', { textContent: 'You can play it when you are 18. Your birth date was not saved.' })); return; }
    own = animalOf(y, m, d); element = elementOf(y, m, d); meet(own);
  }
  /** One animal, before the player takes it. */
  function meet(animal, chance = false) {
    const a = ANIMALS[animal], mine = animal === own;
    show(mine ? `Your spirit animal is the ${named(animal, false, element)}` : chance ? `Chance picked the ${low(a.name)}` : `Play as the ${low(a.name)}?`, portrait(animal), el('p', { textContent: `${a.is}.` }),
      el('p', { textContent: `Your figure wears its costume, and in your city its gift counts in every year: ${low(a.gives)}` }), el('p', { textContent: mine ? MORE : own ? `The ${named(own, false, element)} is the animal of your own year. Only with it every home is also ${OWN} more content.` : `With the animal of your own year every home would also be ${OWN} more content. For that the game needs your birth date.` }),
      ...(animal === 'rabbit' ? [el('p', { textContent: CAT })] : []),
      el('div', { className: 'acts' }, button(`Play as the ${low(a.name)}`, () => keep(animal, true), true), ...(animal === 'rabbit' ? [button('Play it as a cat', () => keep(animal, true, true))] : []), button('Choose another', choose), button('Surprise me', () => surprise(animal)), ...(mine ? [button('Play without a costume', () => keep(animal, false))] : [])),
      el('p', { className: 'quiet small', textContent: `All twelve are meant to be equally strong. You can change it at any time under “Your figure”.${mine ? ' Your birth date is already forgotten.' : ''}` }));
  }
  const surprise = (not) => { const all = RACE.filter((a) => a !== not); meet(all[Math.floor(Math.random() * all.length)], true); };
  function choose() {
    show('Choose your spirit animal', el('div', { className: 'acts' }, button('Surprise me', () => surprise(null), true), own ? button('Back', () => meet(own)) : button('Find mine by my birth date', ask), ...(again ? [button('Leave it as it is', close)] : [])),
      el('div', { className: 'herd' }, ...RACE.map((animal) => { const b = button('', () => meet(animal)); b.append(portrait(animal, false, true), el('strong', { textContent: ANIMALS[animal].name }), el('span', { textContent: ANIMALS[animal].gives }), ...(animal === own ? [el('em', { textContent: `Yours: homes ${OWN} more content` })] : [])); return b; })));
  }
  function ask() {
    no.textContent = '';
    show('When were you born?', el('p', { textContent: 'Your birth date shows which animal of the Chinese zodiac is yours, with its element, and that you are 18 or older. This game is for adults.' }),
      el('div', { className: 'born' }, pick('Day', Array.from({ length: 31 }, (_, i) => [i + 1, i + 1])), pick('Month', MONTHS.map((name, i) => [i + 1, name])), pick('Year', Array.from({ length: year - FROM }, (_, i) => [year - i, year - i]))), no,
      el('p', { className: 'quiet small', textContent: 'The date stays on this device and is not saved. You can take another animal afterwards.' }),
      el('div', { className: 'acts' }, button('Show my animal', answer, true), ...(again ? [button('Back', close)] : [button('I am 18 or older, let me choose an animal', choose), button('I am 18 or older, go on without an animal', () => keep(null, false))])));
  }
  if (at === 'choose') choose(); else ask();
  document.body.append(box); box.showModal(); box.scrollTop = 0; title.focus({ preventScroll: true });
}

/** What goes onto the chain for the player as it is now: never a date. */
export const recordOf = (s) => (s?.animal ? { animal: s.animal, ...(s.element ? { element: s.element } : {}), ...(s.element && s.own === s.animal ? { own: true } : {}) } : null);
/** Says before anybody signs what the record gives away. */
export function gives(record) {
  const all = record.own ? yearsOf(record.animal, record.element) : [];
  return `Everybody can see on the chain that this wallet plays as the ${named(record.animal, false, record.own ? record.element : null)}${record.element && !record.own ? `, and that your element is ${record.element}` : ''}. ${all.length ? `Whoever knows the Chinese calendar can tell from it that you were born in the Chinese year ${all.join(' or ')}. ` : ''}Your birth date is not in it.`;
}
/** The part with which a wallet records the animal in its main profile. It asks for nothing until it is pressed. */
function chainPart() {
  const part = el('div', { className: 'record' }), word = el('p', { className: 'small' }), acts = el('div', { className: 'acts' }); word.setAttribute('role', 'status');
  let turn = 0;
  const first = () => { acts.replaceChildren(button('Record it on the chain', look)); };
  async function look() {
    const now = ++turn, record = recordOf(soul), say = (text) => { if (now === turn) word.textContent = text; };
    acts.querySelector('button').disabled = true; say('Looking at your wallet…');
    try {
      const { account, ask, sign } = await import('./sign.js'), me = await account(); if (now !== turn) return;
      if (!me) { say('The record belongs to a wallet. Open this page in the Dukát app, or in a browser with Keplr.'); first(); return; }
      const { spirit, fee } = await ask(`spirit?address=${encodeURIComponent(me.address)}`); if (now !== turn) return;
      const same = ['animal', 'element', 'own'].every((k) => (spirit?.[k] || '') === (record[k] || ''));
      if (same) { say(`The chain has it already: this wallet plays as the ${named(record.animal, false, record.own ? record.element : null)}.`); first(); return; }
      say(`${gives(record)} It costs ${fee}, a groš, and the network’s fee.`);
      const go = button(spirit?.animal ? 'Change it on the chain' : 'Sign the record', async () => {
        for (const b of acts.children) b.disabled = true;
        say('Your wallet asks you to sign. Then a block has to take it in.');
        try { const { result } = await sign(me, { do: 'spirit', spirit: record }); if (result.code) throw new Error(result.error || 'The chain did not take it.'); say(`Recorded in block ${result.height}. In a city on the chain your animal joins you with the next save.`); first(); } catch (e) { say(`${e.message} “Try again” first looks whether the chain has it.`); first(); acts.querySelector('button').textContent = 'Try again'; }
        if (now === turn) acts.querySelector('button').focus();
      }, true);
      acts.replaceChildren(go, button('Not now', () => { turn++; word.textContent = ''; first(); acts.querySelector('button').focus(); })); go.focus();
    } catch (e) { say(e.message); first(); if (now === turn) acts.querySelector('button').focus(); }
  }
  first(); part.append(word, acts); return part;
}
/** The part about the spirit animal in the box of the figure. */
export function soulChoice() {
  const set = el('fieldset', { className: 'mine' });
  const paint = () => {
    const a = soul?.animal && ANIMALS[soul.animal], had = set.contains(document.activeElement), back = () => set.querySelector('button')?.focus(), name = a && named(soul.animal, soul.cat);
    const plays = a && button(soul.plays ? `You play as the ${name}` : `Play as the ${name}`, () => { keepSoul({ ...soul, plays: !soul.plays }); back(); }); if (plays) plays.setAttribute('aria-pressed', String(soul.plays));
    set.replaceChildren(el('legend', { textContent: 'Your spirit animal' }), ...(a ? [portrait(soul.animal, soul.cat), el('p', { textContent: `${name[0].toUpperCase() + name.slice(1)}. In your city, while you play as it: ${low(a.gives)}${soul.animal === soul.own ? ` ${MORE}` : ''}` }),
      ...(soul.element ? [el('p', { textContent: soul.animal === soul.own ? `Your element is ${soul.element}. The scarf of your figure has its colour.` : `Your own year is that of the ${named(soul.own, false, soul.element)}.` })] : []), plays] : [el('p', { textContent: 'Take the animal of your birth year, any other of the twelve, or let chance pick one.' })]),
      ...(soul?.animal === 'rabbit' ? [button(soul.cat ? 'Show it as a rabbit' : 'Show it as a cat', () => { keepSoul({ ...soul, cat: !soul.cat }); set.querySelectorAll('button')[1].focus(); })] : []),
      button('Choose an animal', () => askSoul(back, true, 'choose')), button(soul?.element ? 'Type the date again' : 'Find mine by my birth date', () => askSoul(back, true)), ...(a ? [chainPart()] : []));
    if (had) back();
  };
  paint(); whenSoul(paint); return set;
}
