// The stars and the vases that this browser remembers. It asks the chain nothing.
import { $, el } from './keplr.js';
import { vase } from './art.js';
import { breakVase, sky, STARS, starOf, story, vases } from './sky-book.js';

const SKIES = [ // each constellation: its story, and the lines between its stars
  ['The Lyre', 'Orpheus played it so well that trees walked after him.', [[4, 2], [2, 0], [0, 1], [1, 3], [3, 5], [4, 5]]],
  ['The Argo', 'Jason’s ship, whose bow could speak. Its stars are rare shapes.', [[0, 1], [1, 2], [2, 3], [0, 4], [4, 3], [4, 5]]],
  ['The Chariot', 'Helios drives it over the sky each day. Its stars are shapes that blink.', [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 1]]],
  ['The Star of Hermes', 'The messenger never rests, and neither does this shape. It travels.', []],
];
const count = (n) => Number(n).toLocaleString('en');
const plural = (n, one, more) => count(n) + ' ' + (n === 1 ? one : more);
const cellsOf = (shape) => shape.split('/').flatMap((row, y) => [...row].flatMap((c, x) => (c === 'o' ? [[x, y]] : [])));
const day = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const SVG = 'http://www.w3.org/2000/svg';
function draw(tag, props, ...children) {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(props)) node.setAttribute(k, v);
  node.append(...children);
  return node;
}

function constellation([name, myth, lines]) {
  const found = sky(), stars = STARS.filter((s) => s.sky === name).map((s) => ({ ...s, seen: found[s.shapes.find((one) => Object.hasOwn(found, one))] }));
  const picture = draw('svg', { viewBox: stars.length > 1 ? '0 0 100 92' : '0 36 100 28', 'aria-hidden': 'true' });
  for (const [a, b] of lines) {
    const both = stars[a].seen && stars[b].seen;
    picture.append(draw('line', { x1: stars[a].at[0], y1: stars[a].at[1], x2: stars[b].at[0], y2: stars[b].at[1], stroke: both ? '#FFC857' : '#4A5488', 'stroke-width': both ? 0.9 : 0.5, 'stroke-dasharray': both ? 'none' : '1.5 1.5' }));
  }
  for (const s of stars) {
    const [x, y] = s.at;
    if (!s.seen) { picture.append(draw('circle', { cx: x, cy: y, r: 1.6, fill: '#7C86BC' })); continue; }
    const cells = cellsOf(s.shapes[0]), w = Math.max(...cells.map((c) => c[0])) + 1, h = Math.max(...cells.map((c) => c[1])) + 1, size = Math.min(2.6, 15 / Math.max(w, h));
    picture.append(draw('circle', { cx: x, cy: y, r: 9.5, fill: '#1B2656' }), ...cells.map(([cx, cy]) => draw('rect', { x: x + (cx - w / 2) * size, y: y + (cy - h / 2) * size, width: size * 0.92, height: size * 0.92, fill: '#19C6D8' })));
  }
  const all = stars.every((s) => s.seen);
  return el('section', { className: 'night' }, el('h2', { textContent: name + (all ? ' shines' : '') }), el('p', { className: 'myth', textContent: myth }), picture,
    el('ul', {}, ...stars.map((s) => el('li', { className: s.seen ? 'lit' : '' }, el('b', { textContent: s.name }), el('span', { textContent: s.seen ? s.seen.planet : 'not found yet' })))));
}

function words(v) {
  const list = new Intl.ListFormat('en-GB');
  const did = [v.beaten && 'beat ' + plural(v.beaten, 'enemy', 'enemies'), v.animals.length && 'met ' + list.format(v.animals.map((a) => (/^[AO]/.test(a) ? 'an ' : 'a ') + a.toLowerCase())), v.camps && 'built ' + plural(v.camps, 'camp', 'camps'), v.won && 'conquered a rival’s camp', v.hind && 'saw the golden hind'].filter(Boolean);
  const all = list.format(did);
  return all[0].toUpperCase() + all.slice(1) + (v.home ? ', then came home.' : ', then fell.');
}

function show() {
  const found = sky(), named = STARS.filter((s) => s.shapes.some((one) => Object.hasOwn(found, one))).length;
  const others = Object.keys(found).filter((shape) => !starOf(shape));
  $('count').textContent = named + ' of ' + STARS.length + ' stars shine' + (others.length ? ', and ' + plural(others.length, 'star has', 'stars have') + ' no name' : '');
  $('skies').replaceChildren(...SKIES.map(constellation));
  $('milk-words').textContent = others.length ? 'Shapes so rare that no star chart names them. You found ' + (others.length === 1 ? 'this one.' : 'these ' + count(others.length) + '.') : 'Shapes so rare that no star chart names them gather here. There are hundreds, and you have not met one yet.';
  $('milk').replaceChildren(...others.map((shape) => {
    const cells = cellsOf(shape), side = Math.max(...cells.flat()) + 3, c = el('canvas', { width: side, height: side }), p = c.getContext('2d');
    const w = Math.max(...cells.map((one) => one[0])) + 1, h = Math.max(...cells.map((one) => one[1])) + 1;
    p.fillStyle = '#19C6D8';
    for (const [x, y] of cells) p.fillRect(x + Math.floor((side - w) / 2), y + Math.floor((side - h) / 2), 1, 1);
    c.setAttribute('role', 'img');
    c.setAttribute('aria-label', 'A shape of ' + cells.length + ' squares, found on ' + found[shape].planet);
    return el('li', {}, c);
  }));
  const lines = story().toReversed();
  $('story-words').textContent = lines.length ? 'The newest line comes first.' : 'It is still empty. Come close to the golden hind, solve a riddle of the Oracle or do a task for Pip, and it begins.';
  $('story').replaceChildren(...lines.map((l) => el('li', {}, el('span', { className: 'quiet', textContent: day(l.day) + ', ' + l.planet }), el('p', { textContent: l.text }))));
  const all = vases().toReversed();
  $('vases-words').textContent = all.length ? 'One for each trip on which something happened, the newest first.' : 'After each trip on which you met, beat or built something, a vase is painted for it. The first one waits for you.';
  $('vases').replaceChildren(...all.map((v) => {
    const c = vase(v), when = day(v.day);
    c.setAttribute('aria-hidden', 'true'); // the words below say it all
    const save = el('button', { type: 'button', textContent: 'Save the picture', onclick: () => {
      const big = el('canvas', { width: c.width * 12, height: c.height * 12 }), p = big.getContext('2d');
      p.imageSmoothingEnabled = false;
      p.drawImage(c, 0, 0, big.width, big.height);
      el('a', { href: big.toDataURL('image/png'), download: 'vase-' + v.day + '.png' }).click();
    } });
    save.setAttribute('aria-label', 'Save the picture of the vase of ' + when);
    const gone = el('button', { type: 'button', textContent: 'Break it' });
    gone.setAttribute('aria-label', 'Break the vase of ' + when);
    gone.onclick = () => { // twice, so that nobody breaks one by accident
      if (gone.dataset.sure) { breakVase(v.id); show(); $('vases-title').tabIndex = -1; $('vases-title').focus(); return; }
      gone.dataset.sure = 'yes';
      gone.textContent = 'Really break it?';
      gone.removeAttribute('aria-label');
    };
    return el('li', {}, c, el('b', { textContent: v.planet + ', ' + when }), el('p', { textContent: words(v) }), el('div', { className: 'acts' }, save, gone));
  }));
}
show();
addEventListener('storage', show); // another window walks
