// A painted egg for each trip, a kraslica: white wax lines on red, black, green or blue, and who was met on the way.
import { el } from './keplr.js';
import { sharp } from './fine.js';

const WIDE = 144, HIGH = 192, MIDDLE = WIDE / 2, LOW = 104, ACROSS = 64; // the thickest place lies a little below the middle
const DYES = [['#A3262B', '#7A171F'], ['#2B2420', '#120D0B'], ['#2F6B45', '#1B472D'], ['#274B8A', '#173160']];
const WAX = '#FFF6E2', GOLD = '#FFC857';
const top = (y) => (y < LOW ? 1 - ((LOW - y) / (LOW - 8)) ** 2 : 1 - ((y - LOW) / (HIGH - 8 - LOW)) ** 2);
/** How far the egg reaches from its middle at a height. */
const half = (y) => ACROSS * Math.sqrt(Math.max(0, top(y)));

/** Paints a trip. `size` is how many times larger than on the page. */
export function egg(v, size = 2) {
  const c = el('canvas', { width: WIDE * size, height: HIGH * size }), p = c.getContext('2d');
  p.scale(size, size);
  p.lineCap = p.lineJoin = 'round';
  const [dye, deep] = DYES[[...v.id + v.planet].reduce((sum, one) => sum + one.codePointAt(0), 0) % DYES.length];
  p.beginPath();
  for (let y = 8; y <= HIGH - 8; y++) p.lineTo(MIDDLE - half(y), y);
  for (let y = HIGH - 8; y >= 8; y--) p.lineTo(MIDDLE + half(y), y);
  p.closePath();
  p.save();
  p.clip();
  const light = p.createRadialGradient(MIDDLE - 22, 62, 8, MIDDLE, LOW, 100);
  light.addColorStop(0, dye); light.addColorStop(0.55, dye); light.addColorStop(1, deep);
  p.fillStyle = light;
  p.fillRect(0, 0, WIDE, HIGH);

  // Everything lies around the egg: a place on it is an angle and a height.
  const at = (turn, y) => [MIDDLE + Math.sin(turn) * half(y), y + Math.cos(turn) * 5];
  const drop = (x, y, r, turn, colour) => { p.fillStyle = colour; p.beginPath(); p.ellipse(x, y, r * 0.42, r, turn, 0, 7); p.fill(); }; // one touch of the pin's head
  const dot = (x, y, r, colour) => { p.fillStyle = colour; p.beginPath(); p.arc(x, y, r, 0, 7); p.fill(); };
  const band = (y, wide, colour) => { p.strokeStyle = colour; p.lineWidth = wide; p.beginPath(); for (let i = -16; i <= 16; i++) p.lineTo(...at(i / 16 * 1.57, y)); p.stroke(); };
  const flower = (x, y, r, flat = 1) => {
    p.save(); p.translate(x, y); p.scale(flat, 1);
    for (let i = 0; i < 8; i++) drop(Math.sin(i * Math.PI / 4) * r * 0.62, -Math.cos(i * Math.PI / 4) * r * 0.62, r * 0.4, i * Math.PI / 4, WAX);
    dot(0, 0, r * 0.2, GOLD); p.restore();
  };
  for (const y of [56, 111, 152]) { band(y, 1.6, WAX); band(y + 5, 1, GOLD); }
  for (let i = -5; i <= 5; i++) { // sprigs around the shoulder, and rays around the foot
    const turn = i / 5 * 1.4, [x, y] = at(turn, 45), flat = Math.cos(turn);
    drop(x, y, 5.4, -turn * 0.25, WAX);
    drop(x - 3 * flat, y + 2, 3.6, -0.7, GOLD); drop(x + 3 * flat, y + 2, 3.6, 0.7, GOLD);
    drop(...at(turn, 164), 5, turn * 0.35, WAX); dot(...at(turn, 173), 1.1, GOLD);
  }
  flower(MIDDLE, 26, 11);
  for (const side of [-1, 1]) { flower(MIDDLE + side * 23, 33, 6, 0.8); }

  const figure = (name, x, y, wide, lies) => {
    dot(x, y, wide * 0.56, WAX);
    p.strokeStyle = GOLD; p.lineWidth = 1.2; p.stroke();
    p.save(); p.translate(x, y); if (lies) p.rotate(-Math.PI / 2);
    p.drawImage(sharp(name, wide * 0.86 * size), -wide * 0.43, -wide * 0.43, wide * 0.86, wide * 0.86);
    p.restore();
  };
  const row = (names, y, most) => {
    const wide = Math.min(most, 104 / names.length);
    names.forEach((name, i) => figure(name, MIDDLE + (i - (names.length - 1) / 2) * wide * 1.17, y, wide, name === 'player' && !v.home));
  };
  row(['player', ...(v.hind ? ['hind'] : []), ...v.foes, ...(v.won ? ['hoplite'] : v.camps ? ['camp'] : [])].slice(0, 4), 89, 40);
  const below = v.animals.slice(0, 3);
  if (below.length) row(below, 137, 24);
  else for (let i = -4; i <= 4; i++) flower(...at(i / 4 * 1.25, 134), 7, Math.cos(i / 4 * 1.25)); // a quiet wreath
  p.restore();
  p.fillStyle = '#ffffff30'; // where the light falls
  p.beginPath(); p.ellipse(MIDDLE - 27, 58, 8, 21, 0.5, 0, 7); p.fill();
  return c;
}
