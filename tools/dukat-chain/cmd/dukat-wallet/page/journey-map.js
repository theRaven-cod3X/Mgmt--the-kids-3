// The small map of an expedition: the city, four places around it, the way there, and a flag where the company is.
import { luck } from './blocks.js';
import { PLACES, along } from './journey.js';

const CITY = [240, 176], SPOTS = { forest: [62, 196], village: [404, 236], ruins: [92, 66], pass: [392, 58] };
const LOOK = { forest: ['#6F8F45', '#5D7D3A'], village: ['#C9B45E', '#D9C878'], ruins: ['#A9A08E', '#978E7D'], pass: ['#E9EEF0', '#C6D0D6'] };
/** A way with one soft bend, as points from 0 to 1. */
const bend = (goal, t) => { const [x, y] = CITY, [a, b] = SPOTS[goal], mx = (x + a) / 2 + (b - y) * 0.22, my = (y + b) / 2 - (a - x) * 0.22, s = 1 - t; return [s * s * x + 2 * s * t * mx + t * t * a, s * s * y + 2 * s * t * my + t * t * b]; };
/** Draws the map. `goal` is the place that is chosen, `icon` gives a small picture of a building. */
export function chart(canvas, city, goal, icon) {
  const p = canvas.getContext('2d'), k = canvas.width / 480; p.reset(); p.scale(k, k); p.imageSmoothingEnabled = false;
  for (let y = 0; y < 288; y += 6) for (let x = 0; x < 480; x += 6) { // the land, in squares
    let c = luck(x, y, 3) < 0.5 ? '#DCC58C' : '#D6BD82';
    for (const [name, [a, b]] of Object.entries(SPOTS)) if (Math.hypot((x - a) / 1.35, y - b) < 48 + luck(x, y, 7) * 16) c = LOOK[name][luck(x, y, 9) < 0.5 ? 0 : 1];
    if (Math.hypot((x - CITY[0]) / 1.3, y - CITY[1]) < 34 + luck(x, y, 5) * 12) c = luck(x, y, 9) < 0.5 ? '#A9BE6B' : '#9DB45F';
    if (Math.abs(x - 470 + Math.sin(y / 40) * 10 - y * 0.05) < 17 || x > 470) c = luck(x, y, 9) < 0.5 ? '#5CA6AF' : '#519EA7';
    p.fillStyle = c; p.fillRect(x, y, 6, 6);
  }
  const trip = city.trip, to = trip?.goal || goal;
  for (const name of Object.keys(SPOTS)) for (let i = 1; i < 26; i++) { const [x, y] = bend(name, i / 26); p.fillStyle = name === to ? '#7A2E1C' : '#A98B55'; const r = name === to ? 5 : 3; if (i % 2 || name === to) p.fillRect(Math.round(x - r / 2), Math.round(y - r / 2), r, r); }
  const put = (kind, [x, y], size) => { const c = icon(kind); p.drawImage(c, x - size / 2, y - size * 0.62, size, size); };
  put('market', CITY, 84); for (const [name, at] of Object.entries(SPOTS)) { if (name === to) { p.beginPath(); p.ellipse(at[0], at[1] + 6, 46, 24, 0, 0, 7); p.lineWidth = 4; p.strokeStyle = '#24130A'; p.stroke(); p.lineWidth = 2; p.strokeStyle = '#FFD25C'; p.stroke(); } put(PLACES[name].face, at, 74); }
  if (!trip) return;
  const [x, y] = bend(trip.goal, along(city)); // the flag of the company
  p.fillStyle = '#24130A'; p.fillRect(x - 2, y - 38, 5, 40); p.fillRect(x + 1, y - 40, 29, 21); p.fillStyle = '#C6352D'; p.fillRect(x + 3, y - 38, 25, 17); p.fillStyle = '#FFD25C'; p.fillRect(x + 11, y - 34, 9, 9);
}
