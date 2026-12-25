// The stars and the painted eggs that this browser remembers. It asks the chain nothing.
import { $, el, fromBase64 } from './keplr.js';
import { egg } from './egg.js';
import { animalName } from './names.js';
import { portrait } from './fine.js';
import { breakVase, chapters, constellationOf, sky, STARS, starOf, story, vases } from './sky-book.js';
import { bay, mural } from './harbour.js';
import { drawChart, glyph } from './constellations.js';

mural($('dusk'), (p, width) => bay(p, width, true, { sky: true }));

const SKIES = [ // each constellation: its story, and the lines between its stars
  ['The Gusle', 'Whoever hears them has to dance, and the trees do too.', [[4, 2], [2, 0], [0, 1], [1, 3], [3, 5], [4, 5]]],
  ['The Boat', 'The one that was ready when the rain began. Its stars are rare shapes.', [[0, 1], [1, 2], [2, 3], [0, 4], [4, 3], [4, 5]]],
  ['The Great Cart', 'Svarog made it, and Dažbog drives it over the sky each day. Its stars are shapes that blink.', [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 1]]],
  ['The Star of Veles', 'Veles is always just leaving, and so is this shape. It travels.', []],
];
const count = (n) => Number(n).toLocaleString('en');
const plural = (n, one, more) => count(n) + ' ' + (n === 1 ? one : more);
const day = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
function picture(width, height) {
  const c = el('canvas', { width, height });
  c.setAttribute('aria-hidden', 'true');
  return c;
}

function constellation([name, myth, lines], found) {
  const points = constellationOf(name, found), chart = picture(800, 736);
  drawChart(chart, name, points, lines);
  const title = name + (points.every((s) => s.seen) ? ' shines' : '');
  return el('section', { className: 'night' },
    el('h2', { textContent: title }), el('p', { className: 'myth', textContent: myth }), chart,
    el('ul', {}, ...points.map(({ name, shape, seen }) => {
      const icon = shape ? picture(76, 76) : el('span', { className: 'unlit', textContent: '☆' });
      if (shape) glyph(icon, shape);
      return el('li', { className: seen ? 'lit' : '' }, icon,
        el('div', {}, el('b', { textContent: name }), el('span', { textContent: seen ? seen.planet : 'Not found yet' })));
    })));
}

function journal(lines) {
  const signs = { hind: 'hind', task: 'camp', riddle: 'Owl', god: 'gate' };
  return chapters(lines).map(({ day: date, entries }) =>
    el('li', {}, el('h3', {}, el('time', { dateTime: date, textContent: day(date) })),
      ...entries.map((line) => {
        const kind = line.key.split(',')[0];
        return el('div', { className: 'entry' }, portrait(Object.hasOwn(signs, kind) ? signs[kind] : 'player', '#14254b'),
          el('div', {}, el('b', { textContent: line.planet }), el('p', { textContent: line.text })));
      })));
}

function words(v) {
  const list = new Intl.ListFormat('en-GB');
  const did = [v.beaten && 'beat ' + plural(v.beaten, 'enemy', 'enemies'), v.animals.length && 'met ' + list.format(v.animals.map(animalName).map((a) => (/^[AO]/.test(a) ? 'an ' : 'a ') + a.toLowerCase())), v.camps && 'built ' + plural(v.camps, 'camp', 'camps'), v.won && 'conquered a rival’s camp', v.hind && 'saw the deer with golden antlers'].filter(Boolean);
  const all = list.format(did);
  return all[0].toUpperCase() + all.slice(1) + (v.home ? ', then came home.' : ', then fell.');
}

function show() {
  const found = sky(), named = STARS.filter((s) => s.shapes.some((one) => Object.hasOwn(found, one))).length;
  const others = Object.keys(found).filter((shape) => !starOf(shape));
  $('count').textContent = named + ' of ' + STARS.length + ' stars lit'
    + (others.length ? ' · ' + count(others.length) + ' in the river' : '');
  $('skies').replaceChildren(...SKIES.map((one) => constellation(one, found)));
  $('milk-words').textContent = others.length ? 'These shapes are too rare for the star charts.' : 'Shapes too rare for the star charts gather here. The river is quiet for now.';
  $('milk').replaceChildren(...others.map((shape) => {
    const c = picture(144, 144), n = glyph(c, shape);
    return el('li', {}, c, el('span', { textContent: plural(n, 'square', 'squares') }), el('b', { textContent: found[shape].planet }));
  }));
  const lines = story();
  $('story-words').textContent = lines.length ? 'The newest line comes first.' : 'Meet the deer with golden antlers, solve a riddle of Svetovit or do a task for Pip to write the first line.';
  $('story').replaceChildren(...journal(lines));
  const all = vases().toReversed();
  $('vases-words').textContent = all.length ? 'One for each trip on which something happened, the newest first.' : 'After each trip on which you met, beat or built something, an egg is painted for it. The first one waits for you.';
  $('vases').replaceChildren(...all.map((v) => {
    const c = egg(v), when = day(v.day);
    c.setAttribute('aria-hidden', 'true'); // the words below say it all
    const save = el('button', { type: 'button', textContent: 'Save the picture', onclick: () => {
      // At once: toBlob waits until the browser is idle, which can take seconds.
      const png = fromBase64(egg(v, 6).toDataURL('image/png').split(',')[1]), href = URL.createObjectURL(new Blob([png], { type: 'image/png' }));
      el('a', { href, download: 'egg-' + v.day + '.png' }).click();
      setTimeout(() => URL.revokeObjectURL(href), 30000);
    } });
    save.setAttribute('aria-label', 'Save the picture of the egg of ' + when);
    const gone = el('button', { className: 'cancel', type: 'button', textContent: 'Break it' });
    gone.setAttribute('aria-label', 'Break the egg of ' + when);
    gone.onclick = () => { // twice, so that nobody breaks one by accident
      if (gone.dataset.sure) { breakVase(v.id); show(); $('vases-title').tabIndex = -1; $('vases-title').focus(); return; }
      gone.dataset.sure = 'yes';
      gone.textContent = 'Really break it?';
      gone.removeAttribute('aria-label');
    };
    return el('li', {}, el('div', { className: 'alcove' }, c), el('h3', { textContent: v.planet }),
      el('time', { className: 'quiet', dateTime: v.day, textContent: when }),
      el('p', { textContent: words(v) }), el('div', { className: 'acts' }, save, gone));
  }));
}
show();
addEventListener('storage', (event) => {
  if (!event.key || ['dukat-sky', 'dukat-story', 'dukat-vases'].includes(event.key)) show();
}); // another window walks
