// The little games of the landing tour. The same rules run as a small preview on the shelf and as a full game on the
// whole screen. Each one is drawn in squares on a small canvas, 160 wide, and answers one tap or one key.
import { cheer, HEART, SCALE, tone } from './tour-kit.js';

/** @typedef {{ tap: (x: number, y: number) => void, step: (seconds: number) => void, aim?: () => [number, number] }} Play aim: where the space bar taps */
/** What a game may do. A gentle game never hurries: nothing times out and nothing speeds up.
 * @typedef {{ width: number, height: number, gentle: boolean, rect: (x: number, y: number, w: number, h: number, colour: string) => void,
 *   disc: (x: number, y: number, r: number, colour: string) => void, art: (x: number, y: number, rows: string[], colours: Record<string, string>, size?: number) => void,
 *   word: (x: number, y: number, text: string) => void, night: (colour: string, seconds: number, drift?: number) => void,
 *   say: (text: string) => void, point: (count?: number) => void, miss: () => void }} Stage */
/** @typedef {{ name: string, hint: string, goals: [number, number, number], start: (stage: Stage) => Play }} Game */

const FLOWERS = ['#ff8f87', '#c9b8ff', '#ffcc73', '#7fe9d8', '#ff91b3'];
const SHIP = ['...rr......', 'f..wwwww...', 'ffwwwbbwwr.', 'ffwwwbbwwrr', 'ffwwwbbwwr.', 'f..wwwww...', '...rr......'];
const SHIP_COLOURS = { r: '#ff6b6b', w: '#fff1dc', b: '#5ed5ed', f: '#ffcc73' };
const BONNIE = ['...aabbbb....', '..aaabbbbbb..', '.aaaabbbbkb..', '.aaaabbbbbkk.', '.aaa.bbwwwwk.', '..aa.bbwwww..', '.....rrrr....', '......yy.....'];
const BONNIE_COLOURS = { a: '#904338', b: '#ffbe72', w: '#fff1dc', k: '#241433', r: '#d9487d', y: '#ffd166' };
const ANIMALS = ['🐀', '🐂', '🐅', '🐇', '🐉', '🐍', '🐎', '🐐', '🐒', '🐓', '🐕', '🐖'];
const { random, max, min, sin, cos, hypot, abs, floor } = Math;

/** @param {Stage} stage @param {number} x @param {number} y @param {string} colour */
function flower({ rect }, x, y, colour) {
  rect(x - 4, y - 1, 9, 4, '#091932');
  rect(x - 2, y - 3, 5, 8, '#091932');
  rect(x - 3, y - 1, 7, 3, colour);
  rect(x - 1, y - 3, 3, 7, colour);
  rect(x - 1, y - 3, 2, 1, '#fff3cb');
  rect(x - 1, y - 1, 3, 3, '#b74a50');
  rect(x - 1, y - 1, 2, 2, '#fff2a3');
}
/** @param {Stage} stage */
function ground({ rect, width, height }) {
  for (let x = 0; x < width; x++) {
    const y = height - 12 - sin(x / 22) * 3;
    rect(x, y, 1, 20, '#174149');
    rect(x, y, 1, 3 + x % 3, '#278069');
    rect(x, y, 1, 1, '#86e4c4');
  }
}

/** @type {Record<string, Game>} */
export const GAMES = {
  flappy: { name: 'Flappy Rocket Bird', hint: 'Tap to boost the rocket', goals: [5, 12, 25], start(stage) {
    const { width, height, disc } = stage;
    let y = height / 2, speed = 0, safe = 0;
    const gaps = [[120, height / 2 - 10], [204, height / 2 + 10]];
    return {
      tap() { speed = -52; tone(330, .1); },
      step(seconds) {
        stage.night('#161a4e', seconds, 2);
        speed += 105 * seconds;
        y += speed * seconds;
        if (y > height - 9) { y = height - 9; speed = -38; }
        if (y < 4) { y = 4; speed = 0; }
        for (const gap of gaps) {
          gap[0] -= 42 * seconds;
          if (gap[0] < -8) {
            gap[0] = width + 8;
            gap[1] = max(28, min(height - 28, gap[1] + (random() - .5) * 64));
            tone(587, .12);
            stage.point();
          }
          for (let far = 34; far < height; far += 20) for (const at of [gap[1] - far, gap[1] + far]) {
            if (at < -9 || at > height + 9) continue;
            disc(gap[0], at, 9, '#913e59');
            disc(gap[0] - 1, at - 1, 8, '#e78a67');
            disc(gap[0] - 5, at - 6, 1, '#ffd097');
            disc(gap[0] - 3, at - 2, 2, '#9a4d43');
            disc(gap[0] + 3, at + 3, 1, '#9a4d43');
            if (safe <= 0 && hypot(gap[0] - 30, at - y - 3) < 13) { safe = 1; tone(140, .2); stage.miss(); }
          }
        }
        safe -= seconds;
        if (safe <= 0 || sin(safe * 40) > 0) stage.art(24, y, SHIP, SHIP_COLOURS);
      },
    };
  } },
  falling: { name: 'Falling Garden', hint: 'Tap a falling flower to plant it.', goals: [10, 25, 50], start(stage) {
    const { width, height, rect } = stage;
    let planted = 0;
    const falling = FLOWERS.map((colour, i) => ({ x: 14 + i * 32, y: -i * 16, colour }));
    /** @type {{ x: number, tall: number, colour: string }[]} */
    const bed = [];
    const again = (/** @type {{ x: number, y: number }} */ one) => { one.y = -8; one.x = 10 + random() * (width - 20); };
    const lowest = () => falling.reduce((a, b) => b.y > a.y ? b : a);
    return {
      aim() { const one = lowest(); return [one.x, one.y]; },
      tap(x, y) {
        const one = falling.reduce((a, b) => hypot(b.x - x, b.y - y) < hypot(a.x - x, a.y - y) ? b : a);
        if (hypot(one.x - x, one.y - y) > 26) return;
        bed.push({ x: one.x, tall: 0, colour: one.colour });
        if (bed.length > 40) bed.shift();
        again(one);
        tone(SCALE[planted++ % 9]);
        stage.point();
      },
      step(seconds) {
        stage.night('#0C3340', seconds);
        ground(stage);
        for (const one of bed) {
          one.tall = min(12, one.tall + seconds * 20);
          rect(one.x, height - 10 - one.tall, 1, one.tall, '#8de8b0');
          if (one.tall > 9) flower(stage, one.x, height - 11 - one.tall, one.colour);
        }
        for (const one of falling) {
          one.y += (14 + height / 14) * seconds;
          if (one.y > height - 14) { again(one); stage.miss(); }
          flower(stage, one.x + sin(one.y / 9) * 4, one.y, one.colour);
        }
      },
    };
  } },
  mail: { name: 'Mars Mail', hint: 'Tap when the arrow points at the blue planet.', goals: [4, 9, 18], start(stage) {
    const { width, height, rect, disc } = stage, from = height - 22;
    let clock = 0, angle = 0, earthX = 132, earthY = 24;
    /** @type {{ x: number, y: number, angle: number } | null} */
    let letter = null;
    return {
      tap() { if (!letter) { letter = { x: 24, y: from, angle }; tone(392, .15); } },
      step(seconds) {
        stage.night('#241b50', seconds, .4);
        clock += seconds;
        angle = Math.atan2(earthY - from, earthX - 24) + sin(clock * 1.5) * .5;
        disc(16, height - 14, 12, '#a63f48');
        disc(15, height - 15, 11, '#f47b55');
        rect(8, height - 23, 8, 2, '#ffbf81');
        disc(12, height - 17, 2, '#a63f48');
        disc(earthX, earthY, 11, '#2672c3');
        disc(earthX - 1, earthY - 1, 10, '#63bbff');
        rect(earthX, earthY + 1, 7, 3, '#92f0ba');
        rect(earthX - 4, earthY - 8, 8, 1, '#dbf4ff');
        disc(earthX - 3, earthY - 2, 4, '#79e8be');
        for (let i = 1; i < 6; i++) rect(24 + cos(angle) * i * 7, from + sin(angle) * i * 7, 2, 2, '#ffcc73');
        if (!letter) return;
        letter.x += cos(letter.angle) * 95 * seconds;
        letter.y += sin(letter.angle) * 95 * seconds;
        rect(letter.x - 5, letter.y - 3, 10, 7, '#fff2cb');
        for (let n = 0; n < 4; n++) {
          rect(letter.x - 5 + n, letter.y - 3 + n, 2, 1, '#ce8279');
          rect(letter.x + 3 - n, letter.y - 3 + n, 2, 1, '#ce8279');
        }
        rect(letter.x - 1, letter.y - 1, 3, 3, '#ff6279');
        if (hypot(letter.x - earthX, letter.y - earthY) < 15) {
          letter = null;
          earthX = 100 + random() * 45;
          earthY = 16 + random() * height * .5;
          cheer();
          stage.point();
        } else if (letter.x > width + 9 || letter.y < -9) { letter = null; stage.miss(); }
      },
    };
  } },
  comet: { name: 'Comet Curling', hint: 'Tap to let go. A longer bar slides farther.', goals: [6, 14, 28], start(stage) {
    const { width, height, rect, disc } = stage, lane = height * .74, target = 126;
    let clock = 0, power = 0, x = 16, speed = 0, rest = 0;
    return {
      tap() { if (!speed && !rest) { speed = 40 + power * 105; tone(220, .3); } },
      step(seconds) {
        stage.night('#3b2163', seconds);
        clock += seconds;
        power = abs(sin(clock * 1.3));
        rect(0, height * .55, width, height * .45, '#30497c');
        rect(0, height * .55, width, 2, '#a7c7ff');
        for (let i = 0; i < 10; i++) rect(i * 16, lane, 7, 1, '#91c4df');
        disc(target, lane, 14, '#ff8fa2');
        disc(target, lane, 9, '#fff1dc');
        disc(target, lane, 4, '#ff5f7e');
        if (speed) {
          x += speed * seconds;
          speed -= 48 * seconds;
          if (speed <= 0) {
            const off = abs(x - target);
            speed = 0;
            rest = 1;
            if (off < 17) { cheer(); stage.point(off < 6 ? 3 : off < 11 ? 2 : 1); } else stage.miss();
          }
        } else if (rest) {
          rest = max(0, rest - seconds);
          if (!rest) x = 16;
        } else rect(12, height - 10, power * 70, 4, '#ffcc73');
        for (let i = 1; i < 6; i++) rect(x - i * 4, lane - 3 + i % 2 * 3, 3, 2, '#ff905d');
        disc(x, lane - 2, 6, '#fff0b0');
        disc(x - 1, lane - 4, 2, '#fff');
      },
    };
  } },
  seed: { name: 'One Seed of Life', hint: 'Plant flowers, but not too close together.', goals: [6, 12, 24], start(stage) {
    const { width, height, rect } = stage;
    let turn = 0;
    /** @type {{ x: number, grown: number }[]} */
    const plants = [];
    return {
      aim: () => [10 + turn++ * 14 % (width - 15), height / 2],
      tap(x) {
        if (plants.some(plant => abs(plant.x - x) < 9)) { tone(180, .15); stage.miss(); return; }
        plants.push({ x, grown: 0 });
        if (plants.length > 11) plants.shift();
        tone(SCALE[floor(x / 18)] || 330);
        stage.point();
      },
      step(seconds) {
        stage.night('#0C3340', seconds);
        ground(stage);
        for (const plant of plants) {
          plant.grown = min(1, plant.grown + seconds * .5);
          const tall = plant.grown * height * .5, foot = height - 10;
          for (let y = 0; y < tall; y += 4) {
            rect(plant.x, foot - y, 3, 3, '#8de8b0');
            if (y % 12 === 8) { rect(plant.x - 4, foot - y, 3, 3, '#4db774'); rect(plant.x + 4, foot - y - 4, 3, 3, '#4db774'); }
          }
          if (plant.grown > .8) stage.art(plant.x - 9, foot - tall - 15, HEART, { '#': FLOWERS[floor(plant.x) % 5] }, 3);
        }
      },
    };
  } },
  signal: { name: 'Pip’s signal from Mars', hint: 'Tap when a note reaches the heart.', goals: [6, 15, 30], start(stage) {
    const { height, rect, disc } = stage;
    const notes = [170, 215, 260, 305];
    let caught = 0, pulse = 0;
    return {
      tap() {
        const near = notes.findIndex(x => abs(x - 40) < 12);
        if (near < 0) { stage.miss(); return; }
        notes[near] = max(...notes) + 45;
        pulse = 1;
        tone(SCALE[caught++ % 9], .4);
        stage.point();
      },
      step(seconds) {
        stage.night('#3A1145', seconds);
        pulse = max(0, pulse - seconds * 2);
        const size = 3 + Math.round(pulse * 2);
        stage.art(40 - 3.5 * size, height / 2 - 3 * size, HEART, { '#': '#ff5f7e' }, size);
        notes.forEach((_, i) => {
          notes[i] -= 40 * seconds;
          if (notes[i] < -6) notes[i] = max(...notes) + 45;
          const x = notes[i], y = height / 2 + sin(x / 14) * 6;
          disc(x, y + 5, 4, '#ffcc73');
          rect(x + 3, y - 9, 2, 14, '#ffcc73');
          rect(x + 3, y - 9, 6, 3, '#ffcc73');
        });
      },
    };
  } },
  puzzles: { name: 'Puzzles', hint: 'Make the right half a mirror of the left.', goals: [2, 6, 12], start(stage) {
    const { width, height, rect } = stage;
    const size = floor((min(width, height) - 12) / 6), left = (width - size * 6) / 2, top = (height - size * 6) / 2;
    const twin = (/** @type {number} */ i) => i - i % 6 + 5 - i % 6;
    const fresh = () => Array.from({ length: 36 }, (_, i) => i % 6 < 3 && random() < .55 ? 1 : 0);
    let cells = fresh(), solved = 0;
    return {
      aim() { const i = cells.findIndex((on, at) => at % 6 > 2 && on !== cells[twin(at)]); return [left + (i % 6 + .5) * size, top + (floor(i / 6) + .5) * size]; },
      tap(x, y) {
        const i = floor((x - left) / size), j = floor((y - top) / size);
        if (solved || i < 3 || i > 5 || j < 0 || j > 5) return;
        cells[j * 6 + i] ^= 1;
        tone(392, .1);
        if (cells.every((on, at) => on === cells[twin(at)])) { solved = 1; cheer(); stage.point(2); }
      },
      step(seconds) {
        stage.night('#0D2A4A', seconds);
        if (solved) { solved -= seconds; if (solved <= 0) { solved = 0; cells = fresh(); } }
        cells.forEach((on, i) => rect(left + i % 6 * size + 1, top + floor(i / 6) * size + 1, size - 2, size - 2, on ? i % 6 < 3 ? '#ffcc73' : '#7fe9d8' : '#173f5c'));
        rect(width / 2 - .5, top - 3, 1, size * 6 + 6, '#fff');
      },
    };
  } },
  zodiac: { name: 'Which animal comes next?', hint: 'The lit animals make a pattern. Tap the next one.', goals: [4, 10, 20], start(stage) {
    const { width, height, disc } = stage, far = min(width, height) * .4;
    let stride = 1, first = 0, lit = 3;
    const fresh = () => { stride = 1 + floor(random() * 3); first = floor(random() * 12); lit = 3; };
    const spot = (/** @type {number} */ i) => /** @type {[number, number]} */ ([width / 2 + cos((i / 12 - .25) * 6.283) * far, height / 2 + sin((i / 12 - .25) * 6.283) * far]);
    const next = () => (first + lit * stride) % 12;
    fresh();
    return {
      aim: () => spot(next()),
      tap(x, y) {
        const near = Array.from({ length: 12 }, (_, i) => i).reduce((a, b) => hypot(spot(b)[0] - x, spot(b)[1] - y) < hypot(spot(a)[0] - x, spot(a)[1] - y) ? b : a);
        if (near !== next()) { tone(180, .15); stage.miss(); return; }
        tone(SCALE[lit++ % 9]);
        stage.point();
        if (lit > 5) { cheer(); fresh(); }
      },
      step(seconds) {
        stage.night('#0F1C49', seconds);
        const on = new Set(Array.from({ length: lit }, (_, i) => (first + i * stride) % 12));
        ANIMALS.forEach((animal, i) => { const [x, y] = spot(i); disc(x, y, 9, on.has(i) ? '#ffcc73' : '#23386f'); stage.word(x, y, animal); });
      },
    };
  } },
  beat: { name: 'Bonnie’s Beat', hint: 'Tap the glowing paw', goals: [10, 25, 50], start(stage) {
    const { width, height, rect, disc } = stage, patience = 3.2, colours = ['#ffcc73', '#ff9db4', '#7fe9d8', '#c9b8ff'];
    let glowing = 0, left = patience, hop = 0;
    return {
      aim: () => [(glowing + .5) * width / 4, height * .8],
      tap(x, y) {
        if (y < height * .5) return;
        const paw = min(3, floor(x / width * 4));
        tone([262, 330, 392, 523][paw], .3);
        if (paw !== glowing) { stage.miss(); return; }
        hop = 1;
        glowing = (glowing + 1 + floor(random() * 3)) % 4;
        left = patience;
        stage.point();
      },
      step(seconds) {
        stage.night('#432058', seconds);
        hop = max(0, hop - seconds * 3);
        if (!stage.gentle) left -= seconds;
        if (left <= 0) { left = patience; glowing = (glowing + 1) % 4; stage.miss(); }
        const size = max(2, min(5, floor(height / 32)));
        stage.art(width / 2 - 6.5 * size, height * .1 - sin(hop * 3.14) * 6, BONNIE, BONNIE_COLOURS, size);
        colours.forEach((colour, i) => {
          const on = i === glowing, wide = width / 4 - 4, x = i * width / 4 + 2, top = height * .56, mark = on ? '#241433' : colour;
          rect(x, top, wide, height * .4, on ? colour : '#423664');
          rect(x, top, wide, 2, on ? '#fff7de' : '#88709e');
          rect(x, top + height * .4 - 3, wide, 3, '#251e434a');
          if (on && !stage.gentle) rect(x, top - 3, wide * left / patience, 2, '#fff');
          const a = x + wide / 2, b = top + height * .22;
          disc(a, b + 3, 5, mark);
          for (const [dx, dy] of [[-8, -3], [-3, -7], [3, -7], [8, -3]]) disc(a + dx, b + dy, 2, mark);
        });
      },
    };
  } },
};

/** Put a game on a canvas. @param {HTMLCanvasElement} canvas @param {string} key
 * @param {{ gentle?: boolean, say?: (text: string) => void, point?: (count: number) => void, miss?: () => void }} [on] @returns {Play} */
export function startGame(canvas, key, { gentle = false, say = () => {}, point = () => {}, miss = () => {} } = {}) {
  const pen = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d')), { width, height } = canvas;
  const stars = Array.from({ length: 40 }, () => ({ x: random() * width, y: random() * height, speed: 4 + random() * 12 }));
  /** @type {Stage['rect']} */
  const rect = (x, y, w, h, colour) => { pen.fillStyle = colour; pen.fillRect(Math.round(x), Math.round(y), w, h); };
  // Set up the still horizon once per game. Never use the game's random sequence for scenery.
  // The sprite positions, hit areas and one-tap controls all stay in the same 160-square coordinates.
  const dawn = pen.createLinearGradient(0, 0, 0, height);
  dawn.addColorStop(0, '#030c2e9c');
  dawn.addColorStop(.55, '#20467233');
  dawn.addColorStop(1, '#59d7c848');
  const hills = Array.from({ length: Math.ceil(width / 3) }, (_, i) =>
    Math.round(height * .87 - Math.cos(i * .48) * 4 - Math.sin(i * .14) * 7));
  return GAMES[key].start({
    width, height, gentle, rect, say, miss, point: (count = 1) => point(count),
    disc(x, y, r, colour) { for (let j = -r; j <= r; j++) { const w = floor(Math.sqrt(r * r - j * j)); rect(Math.round(x) - w, Math.round(y) + j, w * 2 + 1, 1, colour); } },
    art(x, y, rows, colours, size = 1) { rows.forEach((row, j) => [...row].forEach((letter, i) => { if (colours[letter]) rect(x + i * size, y + j * size, size > 2 ? size - 1 : size, size > 2 ? size - 1 : size, colours[letter]); })); },
    word(x, y, text) { pen.font = '12px system-ui'; pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.fillStyle = '#fff'; pen.fillText(text, x, y + 1); },
    night(colour, seconds, drift = 0) {
      rect(0, 0, width, height, colour);
      pen.fillStyle = dawn;
      pen.fillRect(0, 0, width, height);
      hills.forEach((y, i) => {
        rect(i * 3, y, 3, height - y, '#060f2d55');
        rect(i * 3, y, 3, 1, '#99dae024');
      });
      for (const dot of stars) { dot.x = (dot.x - dot.speed * seconds * drift + width) % width; rect(dot.x, dot.y, 1, 1, '#ffffffa0'); }
    },
  });
}
