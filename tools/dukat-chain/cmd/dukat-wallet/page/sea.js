import { galley, gradient, oval, path, sailcloth, scatter, temple } from './harbour.js';

// Use the same projection for drawing and for steering. The entire channel stays in view.
export function chart(w, h, wide, x, y) {
  const size = Math.min(w / wide, h / 40);
  const left = (w - wide * size) / 2, cy = h * .72;
  return { size, left, cx: w / 2 + (x + .5 - wide / 2) * size, cy, top: y + .5 - cy / size };
}

// Forecast only the births, never the surviving storm squares. The edges do not wrap.
export function weather(bits, wide, length) {
  const storms = Uint8Array.from({ length: wide * length }, (_, i) => bits[i >> 3] >> (i & 7) & 1);
  const next = new Uint8Array(wide * length);
  for (let y = 1; y < length - 1; y++) for (let x = 0; x < wide; x++) {
    let n = 0;
    for (let dy = -wide; dy <= wide; dy += wide) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && x + dx >= 0 && x + dx < wide) n += storms[y * wide + x + dy + dx];
    next[y * wide + x] = !storms[y * wide + x] && n === 3 ? 1 : 0;
  }
  return { storms, next };
}

function island(p, x, y, size, columns) {
  p.save();
  p.translate(x, y);
  p.scale(size, size);
  oval(p, 0, 4, 97, 30, '#31a8ac55');
  oval(p, 0, 4, 84, 22, '#66dcce77');
  const shore = 'M-76 6L-64 -7 -50 -9 -34 -24 12 -23 28 -12 54 -10 74 5 54 13 3 19 -43 13Z';
  path(p, shore, '#efc77a', '#b6f2de', 4);
  path(p, 'M-60 1L-48 -19 -29 -35 10 -41 37 -26 58 -3 32 7 -33 7Z', '#945354');
  path(p, 'M-60 1L-48 -19 -29 -35 10 -41 37 -26 58 -3 41 -8 19 -30 11 -7 -4 -25 -33 -14 -31 4Z', '#de925f');
  oval(p, -5, -31, 39, 12, '#438356');
  for (const [a, b] of [[-36,-39],[-26,-47],[30,-36],[40,-19],[-49,-17]]) {
    oval(p, a, b, 5, 16, '#123e45');
    oval(p, a - 1, b - 3, 3, 11, '#257059');
  }
  if (columns) temple(p, 0, -31, .49, false);
  p.restore();
}

function shoal(p, size, x, y, direction) {
  p.save();
  p.translate(x, y);
  p.scale(direction * size, size);
  for (let i = 0; i < 6; i++) {
    p.save();
    p.translate(Math.cos(i * 3.8) * 2.4, i * 1.4);
    p.rotate(.32);
    path(p, 'M-1 0Q0 -.8 1 0Q0 .8 -1 0L-1.6 .5V-.5Z', '#042e4c96');
    path(p, 'M-.6 -.2Q0 -.6 .9 0', null, '#97f7e252', .12);
    p.restore();
  }
  p.restore();
}

function currents(p, size, edge) {
  p.save();
  p.translate(edge, 0);
  p.scale(size, size);
  for (let i = 0; i < 5; i++) {
    p.translate(-1.3, 0);
    path(p, 'M-3 3C4 8 6 6 11 13S4 22 9 28S19 34 15 38Q12 42 5 41S-2 42 -3 47', null, '#69ded640', .13);
    path(p, 'M-1 4C3 9 5 7 10 14S1 23 8 29S17 34 14 38Q11 41 5 40S-4 42 -4 47', null, '#38cfbf17', 1.2);
  }
  p.restore();
}

// One strip of ripples, repeated in world space. A moving frame only copies this
// texture and paints the visible weather. No random changes while the ship waits.
function water(w, h, left, size) {
  const tile = document.createElement('canvas');
  tile.width = w;
  tile.height = Math.ceil(48 * size);
  const p = tile.getContext('2d'), random = scatter(41);
  const depth = p.createLinearGradient(0, 0, w, 0);
  for (const [at, colour] of [[0,'#138b97'],[.08,'#095c77'],[.36,'#103b65'],[.72,'#0e476c'],[.94,'#095975'],[1,'#138b97']]) depth.addColorStop(at, colour);
  p.fillStyle = depth;
  p.fillRect(0, 0, w, tile.height);
  currents(p, size, left);
  p.save();
  p.translate(w, tile.height);
  p.rotate(Math.PI);
  currents(p, size, left);
  p.restore();
  shoal(p, size, left + 9 * size, size * 13, 1);
  shoal(p, size, w - left - 12 * size, size * 29, -1);
  for (let i = 0; i < 650; i++) {
    const x = random() * w, y = random() * tile.height;
    oval(p, x, y, size * (.3 + random() ** 3 * 3), size * .12, i % 3 ? '#58e1dd23' : '#021d382e');
    if (i % 6 === 0) {
      p.save();
      p.translate(x, y);
      p.scale(size / 9, size / 9);
      path(p, 'M-11 0Q-5 3 0 -1Q6 2 11 0', null, '#93eee952', 1.15);
      p.restore();
    }
  }
  if (left > 0) {
    for (const right of [false, true]) {
      p.save();
      if (right) { p.translate(w, 0); p.scale(-1, 1); }
      p.fillStyle = '#04183180';
      p.fillRect(0, 0, left, tile.height);
      const scale = Math.min(left / 216, h / 560);
      island(p, left * .5, tile.height * (right ? .7 : .29), scale, true);
      island(p, left * .27, tile.height * (right ? .22 : .8), scale * .53, false);
      p.fillStyle = '#fff3bbad';
      p.fillRect(left - 2, 0, 2, tile.height);
      p.restore();
    }
  }
  return tile;
}

function coast(p, x, y, w, height, above) {
  p.save();
  p.translate(x, y);
  const k = w / 640;
  p.scale(k, k);
  // Land ends at the exact row. Details behind the beach stay off the course.
  p.beginPath();
  p.rect(0, above ? -height / k : 0, 640, height / k);
  p.clip();
  const depth = above ? -height / k : height / k;
  p.fillStyle = gradient(p, 0, above ? -94 : 94, '#ffebad', '#eaa469', '#45836a');
  p.fillRect(0, 0, 640, depth);
  island(p, 100, above ? -32 : 85, 1.32, true);
  island(p, 504, above ? -50 : 93, 1.76, true);
  if (above) temple(p, 320, -21, 1.55, false);
  p.fillStyle = '#733d37';
  for (let i = 0; i < 10; i++) p.fillRect(289, (above ? -1 : 1) * (7 + i * 7), 62, 6);
  p.restore();
  p.fillStyle = '#e5fff2';
  p.fillRect(x, y, w, above ? -2 : 2);
}

let texture, dimensions;
export function ocean(p, trip, me, { storms, next }, hit, ratio) {
  const { width: w, height: h } = p.canvas;
  const { size, left, top, cx, cy } = chart(w, h, trip.wide, me.x, me.y);
  const key = [w, h, trip.wide].join();
  if (key !== dimensions) {
    texture = water(w, h, left, size);
    dimensions = key;
  }
  const X = (x) => Math.round(left + x * size), Y = (y) => Math.round((y - top) * size);
  for (let y = Y(0) % texture.height - texture.height; y < h; y += texture.height) p.drawImage(texture, 0, y);
  const width = trip.wide * size;
  if (Y(4) > 0) coast(p, left, Y(4), width, h, true);
  if (Y(trip.length) < h) coast(p, left, Y(trip.length), width, h, false);

  // A soft bank behind adjacent storm cells. This layer has no hard edges or
  // square symbols of its own. Leave the sail and the exact forecast on top.
  const first = Math.max(0, Math.floor(top)), last = Math.min(trip.length, Math.ceil(top + h / size));
  const cloud = p.createRadialGradient(0, 0, .4, 0, 0, 3.4);
  cloud.addColorStop(0, '#2b1639aa');
  cloud.addColorStop(.58, '#472f6266');
  cloud.addColorStop(1, '#60498700');
  p.save();
  p.translate(left, -top * size);
  p.scale(size, size);
  for (let y = first; y < last; y++) for (let x = 0; x < trip.wide; x++) {
    if (!storms[y * trip.wide + x]) continue;
    p.save();
    p.translate(x + .5, y + .5);
    p.scale(1.14, .92);
    p.fillStyle = cloud;
    p.fillRect(-3.4, -3.4, 6.8, 6.8);
    p.restore();
  }
  p.restore();
  const scale = Math.max(4.2 * size, 36 * ratio) / 210;
  p.save();
  p.translate(cx, cy);
  p.scale(scale, scale);
  path(p, 'M-65 -9Q-80 69 -158 138L-49 73 0 124 59 74 139 126Q85 72 69 -8Z', '#75f4e961');
  path(p, 'M-73 1Q-76 51 -125 101M67 -4Q77 46 123 82M-31 34L0 59 29 31', null, '#c6fff7b0', 6);
  galley(p, 0, 16, 1, sailcloth(trip.ship));
  p.restore();

  // Paint hazards over the sail, so even a neighbour behind it can be read.
  for (let y = first; y < last; y++) for (let x = 0; x < trip.wide; x++) {
    const i = y * trip.wide + x;
    if (!storms[i] && !next[i]) continue;
    const a = X(x), b = Y(y), dx = X(x + 1) - a, dy = Y(y + 1) - b;
    p.fillStyle = '#221f49';
    p.fillRect(a, b, dx, dy);
    p.fillStyle = storms[i] ? '#ffae58' : '#a9dbff';
    p.fillRect(a + .5, b + .5, dx - 1, dy - 1);
    if (!storms[i]) {
      p.fillStyle = '#265579';
      p.fillRect(a + dx * .23, b + dy * .23, dx * .54, dy * .54);
    } else if (size >= 8) {
      p.save();
      p.translate(a, b);
      p.scale(dx / 10, dy / 10);
      path(p, 'M5 1H8L5 4H8L3 9 4 6H2Z', '#58264a');
      p.restore();
    }
  }
  const x = X(me.x), y = Y(me.y), dx = X(me.x + 1) - x, dy = Y(me.y + 1) - y;
  p.strokeStyle = '#161831';
  p.lineWidth = Math.min(size * .55, 4 * ratio);
  p.strokeRect(x, y, dx, dy);
  p.strokeStyle = hit ? '#ff5347' : '#fff455';
  p.lineWidth *= .6;
  p.strokeRect(x, y, dx, dy);
}
