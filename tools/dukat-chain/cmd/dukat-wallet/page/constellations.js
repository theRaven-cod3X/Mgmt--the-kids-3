// The four figures are drawn behind the chart. Positions and connections come
// from the book, including the empty rows in a shape made of several parts.
import { gradient, oval, path, stars } from './harbour.js';

export function cellsOf(shape) {
  return shape.split('/').flatMap((row, y) => [...row].flatMap((c, x) => c === 'o' ? [[x, y]] : []));
}

function tiles(p, cells, x, y, extent) {
  const width = Math.max(...cells.map(([a]) => a)) + 1, height = Math.max(...cells.map(([, b]) => b)) + 1;
  const step = extent / Math.max(3, width, height);
  p.fillStyle = '#93fff2';
  for (const [a, b] of cells) p.fillRect(x + (a - width / 2) * step, y + (b - height / 2) * step, step * .88, step * .88);
}

export function glyph(canvas, shape) {
  const cells = cellsOf(shape);
  tiles(canvas.getContext('2d'), cells, canvas.width / 2, canvas.height / 2, canvas.width * .86);
  return cells.length;
}

function engraving(p, name) {
  const ink = '#e6b570a6', bronze = '#d17b432e';
  const line = (d, fill, width = .59) => path(p, d, fill, ink, width);
  if (name === 'The Gusle') { // a flat board with strings, held on the knees
    line('M10 70Q8 58 22 48L70 16Q84 10 90 22Q95 36 86 52L74 74Q66 86 48 85L24 82Q12 80 10 70Z', bronze);
    line('M16 69Q15 60 26 52L71 22Q81 17 85 25Q88 36 80 49L69 70Q62 80 48 79L26 77Q17 76 16 69Z', null, 1);
    for (let i = 0; i < 8; i++) line(`M${24 + 5.6*i} ${74 + i*.3}L${76 + i*.9} ${24 + 5*i}`, null, .35);
    for (let i = 0; i < 8; i++) line(`M${75.4 + i*.9} ${23.4 + 5*i}l3 -1`, null, 1);
    line('M36 58q5 -7 11 -2q-1 8 -9 8q-4 -2 -2 -6Z');
  } else if (name === 'The Boat') { // a river boat with a bird's head and one square sail
    line('M8 44Q10 34 18 38L15 42Q20 58 34 60H68Q84 58 90 40Q96 46 91 58Q86 76 70 78H32Q12 74 8 44Z', bronze);
    line('M18 58Q50 72 88 58M24 68Q50 77 82 67M51 60V10');
    line('M26 14Q51 20 77 14Q82 32 77 48Q51 53 26 48Q31 32 26 14Z', bronze);
    line('M27 25Q51 31 79 25M28 37Q51 43 79 37M42 17Q46 33 42 50M61 17Q65 33 61 50', null, .35);
    for (let i = 0; i < 7; i++) line(`M${32 + 6*i} 69l-8 12`);
    line('M15 86q6 5 12 0t12 0t12 0t12 0t12 0t12 0');
  } else if (name === 'The Great Cart') { // a farm cart with ladders at its sides
    line('M14 40L84 32L80 56L22 60Z', bronze);
    line('M84 44L98 38M16 46L83 38M20 54L81 49');
    for (let i = 0; i < 9; i++) line(`M${20 + 7.4*i} ${39.4 - .85*i}L${25 + 6.6*i} ${59.6 - .4*i}`, null, .8);
    for (const x of [33, 70]) {
      p.save();
      p.translate(x, 70);
      for (let i = 0; i < 12; i++) {
        line('M0 0V-13M-3.5 -13Q0 -14 3.5 -13');
        p.rotate(Math.PI / 6);
      }
      p.restore();
    }
    line('M28 34Q38 18 50 28Q60 14 72 30', bronze);
  } else { // the horned hat of Veles, over a road
    line('M36 44Q12 42 14 16Q22 32 40 32M64 44Q88 42 86 16Q78 32 60 32', bronze);
    line('M34 46Q34 28 50 28Q66 28 66 46Q50 40 34 46Z', bronze);
    line('M30 48Q50 40 70 48L68 54Q50 46 32 54Z', null, 1);
    line('M50 58Q40 66 52 74T48 92M56 58Q48 66 60 74T58 92');
  }
}

export function drawChart(canvas, name, points, lines) {
  const p = canvas.getContext('2d');
  p.fillStyle = gradient(p, 0, canvas.height, '#0a1531', '#1c3058', '#212145');
  p.fillRect(0, 0, canvas.width, canvas.height);
  p.scale(2, 2);
  stars(p, 400, 368, 280);
  p.scale(4, 4);
  engraving(p, name);
  for (const [a, b] of lines) {
    const both = points[a].seen && points[b].seen;
    p.setLineDash(both ? [] : [1, 1.4]);
    path(p, 'M' + points[a].at.join(' ') + 'L' + points[b].at.join(' '), null, both ? '#ffd280' : '#93a7d7', both ? .75 : .45);
  }
  p.setLineDash([]);
  for (const { at: [x, y], shape } of points) {
    if (!shape) {
      p.save();
      p.translate(x, y);
      oval(p, 0, 0, 4, 4, '#101f44');
      path(p, 'M0 -5L1.4 -1.4 5 0 1.4 1.4 0 5 -1.4 1.4 -5 0 -1.4 -1.4Z', null, '#ccdcff', .55);
      p.restore();
      continue;
    }
    const halo = p.createRadialGradient(x, y, 7, x, y, 15);
    halo.addColorStop(0, '#ffca6299');
    halo.addColorStop(1, '#ffca6200');
    oval(p, x, y, 15, 15, halo);
    oval(p, x, y, 8.6, 8.6, '#ffdb91');
    oval(p, x, y, 8, 8, '#102446');
    tiles(p, cellsOf(shape), x, y, 11);
  }
}
