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
  if (name === 'The Lyre') {
    line('M32 13C12 14 2 43 18 68Q30 92 50 86Q70 92 82 68C98 43 88 14 68 13C92 40 77 63 50 63S8 40 32 13Z', bronze);
    line('M20 24H80M22 26H78M28 66Q50 74 72 66M30 73Q50 85 70 73', null, 1);
    for (let i = 0; i < 9; i++) line(`M${30 + 5*i} 24L${39 + 2.75*i} 68`, null, .35);
    line('M20 32Q8 53 24 65M80 32Q92 53 76 65');
  } else if (name === 'The Argo') {
    line('M12 52Q18 60 46 58L80 57Q93 56 94 46Q92 74 73 80H30Q13 75 12 52Z', bronze);
    line('M15 61Q48 70 90 60M22 70Q50 76 83 69M50 54V8L66 11L50 15M23 18L77 17');
    line('M27 18Q38 33 23 48Q50 41 76 45Q84 31 73 17Z', bronze);
    for (let i = 0; i < 8; i++) line(`M${31 + 6*i} 67l-9 12`);
    for (let i = 0; i < 4; i++) line(`M${33 + 10*i} 18q9 12 0 25`, null, .35);
    line('M15 84q6 5 12 0t12 0t12 0t12 0t12 0t12 0');
  } else if (name === 'The Chariot') {
    line('M14 26L37 39Q65 49 90 33Q90 57 77 65H43L31 40Z', bronze);
    line('M35 44Q66 55 88 40M41 59Q63 62 83 54M55 64L43 75M67 64L77 75');
    for (const x of [42, 76]) {
      p.save();
      p.translate(x, 74);
      for (let i = 0; i < 12; i++) {
        line('M0 0V-13M-3.5 -13Q0 -14 3.5 -13');
        p.rotate(Math.PI / 6);
      }
      p.restore();
    }
    for (let x = 44; x <= 76; x += 8) line(`M${x} 49l3 5 -3 3 -3 -3Z`);
  } else {
    for (const sign of [-1, 1]) {
      p.save();
      p.translate(50, 50);
      p.scale(sign, 1);
      line('M6 -3Q18 -23 43 -28Q42 -18 31 -14L39 -15Q36 -7 25 -4H32Q26 6 13 6L5 3Z', bronze);
      line('M8 -2Q29 -15 43 -28M9 1Q25 -6 33 -12M10 3L25 -4');
      line('M-3 10Q-30 20 -30 35Q-18 25 0 24', bronze);
      p.restore();
    }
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
