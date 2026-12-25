// Painted scenery, in local drawing units. Nothing here knows the rules of a voyage.
export function path(p, d, fill, stroke, weight = 1) {
  const shape = new Path2D(d);
  if (fill) { p.fillStyle = fill; p.fill(shape); }
  if (stroke) { p.strokeStyle = stroke; p.lineWidth = weight; p.stroke(shape); }
}

export function oval(p, x, y, rx, ry, ink) {
  p.fillStyle = ink;
  p.beginPath();
  p.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  p.fill();
}

export function gradient(p, y, bottom, ...colours) {
  const g = p.createLinearGradient(0, y, 0, bottom);
  colours.forEach((c, i) => g.addColorStop(i / (colours.length - 1), c));
  return g;
}

// Keep the same stars, ripples and leaves on each repaint.
export function scatter(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function stars(p, w, h, count) {
  const random = scatter(137);
  for (let i = 0; i < count; i++) {
    const x = random() * w, y = random() * h, r = random() ** 3 + .3;
    if (i % 23) oval(p, x, y, r, r, i % 3 ? '#d9eaff99' : '#ffe9bb');
    else {
      p.save();
      p.translate(x, y);
      path(p, 'M0 -5 Q.4 0 4 0 Q.4 0 0 5 Q-.4 0 -4 0 Q-.4 0 0 -5', '#fff4bd');
      p.restore();
    }
  }
}

/** A wooden temple on a stone footing: a steep roof with crossed beams at its top. */
export function temple(p, x, y, scale, night) {
  p.save();
  p.translate(x, y);
  p.scale(scale, scale);
  const stone = night ? '#77708a' : '#d9cdb4', wood = night ? '#51405a' : '#b27a45', beam = night ? '#33283f' : '#7a4e2c', roof = night ? '#3a2b45' : '#8e3b26', edge = night ? '#8a6b7c' : '#e0a869';
  path(p, 'M-48 0v-6h96v6Z', stone);
  path(p, 'M-36 -6v-24h72v24Z', wood);
  path(p, 'M-36 -12H36M-36 -18H36M-36 -24H36', null, beam, 1);
  for (const post of [-36, -18, 14, 32]) { p.fillStyle = beam; p.fillRect(post, -31, 4, 25); }
  path(p, 'M-7 -6v-13q7 -8 14 0v13Z', '#ffd680');
  path(p, 'M-34 -29L0 -66L34 -29Z', wood);
  path(p, 'M-22 -42H22M-12 -53H12M0 -29V-64', null, beam, 1);
  path(p, 'M-52 -23L0 -76L52 -23L44 -21L0 -65L-44 -21Z', roof);
  path(p, 'M-52 -23L0 -76L52 -23', null, edge, 1.6);
  oval(p, 0, -42, 4.5, 4.5, '#ffd680');
  path(p, 'M-10 -86L5 -70M10 -86L-5 -70', null, edge, 3.2);
  p.restore();
}

export const sailcloth = (ship) => ['#bb3736', '#176478', '#743859'][ship % 3];

// One hull for the port, the fleet, the voyage and the arrival. Origin at the waterline.
export function galley(p, x, y, scale, paint = sailcloth(0)) {
  p.save();
  p.translate(x, y);
  p.scale(scale, scale);
  p.lineJoin = 'round';
  const brown = '#401e2a', gold = '#ffcb62';
  const draw = (d, fill, stroke, width) => path(p, d, fill, stroke, width);
  oval(p, 0, 2, 106, 6, '#06213999');
  draw('M-87 -32L-5 -161 87 -31M-69 -20L-5 -131 51 -21', null, brown, 1.6);
  draw('M-5 -167V-17', null, brown, 5);
  draw('M-4 -162Q-24 -173 -49 -157L-37 -154 -50 -147Q-21 -156 -4 -149Z', paint, brown, 1);
  oval(p, -5, -166, 3.5, 3.5, gold);
  draw('M-68 -138L53 -147', null, brown, 5);
  // A square sail under wind, two dyed panels and a sun stitched into the linen.
  draw('M-63 -137L49 -145Q83 -101 58 -49Q-9 -65 -72 -41Q-46 -86 -63 -137Z', gradient(p, -146, -42, '#fff9df', '#ffe8ad', '#e7aa65'), brown, 2);
  draw('M-57 -136L-43 -137Q-25 -92 -50 -49L-66 -44Q-41 -87 -57 -136 M28 -143L44 -144Q76 -101 54 -51L39 -54Q60 -102 28 -143', paint);
  draw('M-33 -136Q-14 -96 -36 -54M17 -141Q45 -103 25 -57M-9 -137Q12 -97 -6 -56', null, '#86473055', 1.5);
  p.save();
  p.translate(5, -97);
  for (let i = 0; i < 12; i++) {
    draw('M-2 -15L0 -26 2 -15Z', paint);
    p.rotate(Math.PI / 6);
  }
  oval(p, 0, 0, 13, 13, paint);
  oval(p, 0, 0, 8, 8, gold);
  p.restore();
  draw('M-94 -54Q-102 -72 -83 -63Q-104 -63 -85 -43Q-56 -19 61 -33Q90 -36 91 -62L100 -55 93 -19 111 -18 109 -11 86 -10 70 0H-61Q-92 -8 -94 -54Z', brown, brown, 3);
  draw('M-91 -49Q-77 -19 63 -30Q91 -34 93 -49L90 -27Q60 -6 -65 -15Z', paint);
  draw('M-91 -48Q-69 -16 65 -29Q88 -32 95 -52M-79 -22Q-40 -9 61 -16L89 -25', null, gold, 3);
  draw('M65 -26Q73 -36 87 -32Q80 -21 65 -26', '#fff4cf');
  oval(p, 77, -29, 3, 3, brown);
  for (let i = -55; i < 58; i += 14) {
    oval(p, i, -24, 4, 4, gold);
    oval(p, i, -24, 2, 2, brown);
    p.fillStyle = '#eba65b';
    p.save();
    p.translate(i, -17);
    p.rotate(.68);
    p.fillRect(-1, 0, 2, 27);
    p.fillRect(-2, 22, 4, 10);
    p.restore();
  }
  draw('M-115 3L-69 1 -21 4 19 1 77 3 98 -1 115 2 80 7 -39 7Z', '#d2fcf2ce');
  p.restore();
}

function headland(p, x, y, scale, night) {
  p.save();
  p.translate(x, y);
  p.scale(scale, scale);
  const shade = night ? '#182342' : '#305066', stone = night ? '#433f68' : '#c9815d';
  path(p, 'M-600 0V-116L-131 -81 -96 -96 -78 -89 -53 -92 56 -92 80 -67 120 -59 151 -24 178 -17 187 0Z', shade);
  path(p, 'M-114 -65L-53 -92H56L80 -67 120 -59 151 -24 178 -17 187 0H123L107 -26 66 -32 54 -62 20 -64 -10 -78Z', stone);
  path(p, 'M-55 -89H52L75 -69 51 -73 36 -82 -12 -80 M111 -57L157 -9 138 -18 125 -37', night ? '#736284' : '#fac98a');
  const tree = (x, y, h) => {
    p.fillStyle = '#262340';
    p.fillRect(x - 1.5, y - 10, 3, 12);
    oval(p, x, y - h / 2 - 5, h / 7, h / 2, night ? '#111934' : '#14454a');
    oval(p, x + h / 20, y - h * .65, h / 14, h * .34, night ? '#242944' : '#447146');
  };
  for (const [a, b, h] of [[-98,-78,86],[-76,-84,63],[-58,-89,38],[62,-82,51],[76,-68,37],[98,-48,59],[136,-17,30]]) tree(a, b, h);
  temple(p, 0, -90, 1, night);
  path(p, 'M-89 -38H-68V-43H-7V-34H36V-24H68V-13H-98Z', night ? '#25223c' : '#80444a');
  path(p, 'M-95 -36H-68V-42H-9V-33H33V-22H58', null, night ? '#82768d' : '#d49569', 2);
  for (const [a, b] of [[-54,-37],[-20,-44],[12,-34],[50,-24],[27,-12],[-4,-13],[76,-9]]) {
    p.save();
    p.translate(a, b);
    path(p, 'M-15 0V-19H15V0Z', night ? '#655678' : '#ffe5ae');
    path(p, 'M-15 0V-19H-4V0Z', stone);
    path(p, 'M-18 -18L-9 -26H6L18 -18Z', night ? '#302746' : '#b5412d');
    p.fillStyle = night ? '#ffc06a' : shade;
    p.fillRect(2, -11, 5, 11);
    p.fillRect(10, -13, 3, 4);
    p.restore();
  }
  path(p, 'M-200 0V-17H-46V-9H106V0Z', night ? '#101d36' : '#75424a');
  path(p, 'M-132 -16H-46V-9H106', null, night ? '#ceb785' : '#ffda93', 3);
  p.restore();
}

// The bay is wide on the page and much narrower in the arrival sheet.
export function bay(p, w, night, { sky = false, arrived = false, ship = 0 } = {}) {
  const random = scatter(97);
  const horizon = sky ? 275 : 194;
  const sun = w * (sky ? .84 : .455), high = sky ? 95 : 109;
  p.fillStyle = night ? gradient(p, 0, horizon, '#080f2b', '#243264', '#986184', '#ffb379')
    : gradient(p, 0, horizon, '#439dc1', '#a8dfdb', '#ffe3a2', '#ffa46a');
  p.fillRect(0, 0, w, horizon);
  if (night) stars(p, w, horizon, w * .56);
  const glow = p.createRadialGradient(sun, high, 20, sun, high, 130);
  glow.addColorStop(0, '#fff5a989');
  glow.addColorStop(1, '#ffc77500');
  oval(p, sun, high, 130, 130, glow);
  oval(p, sun, high, night ? 27 : 39, night ? 27 : 39, '#fff6cb');
  if (night) oval(p, sun - 10, high - 8, 24, 24, '#313969');
  for (let i = 0; i < 18; i++) {
    const x = random() * w, y = horizon - 18 - random() * 95;
    oval(p, x, y, 15 + random() * 80, 1 + random() * 3, night ? '#fbbba02b' : '#fffade70');
  }
  // Two receding mountain ranges with facets catching the light.
  for (const layer of [0, 1]) {
    const ink = (night ? ['#5b537c', '#303862'] : ['#9397ab', '#4b7f91'])[layer];
    for (let x = -100; x < w + 110; x += 78) {
      const y = horizon - (24 + random() * 80) * (.5 + Math.abs(x / w - .5)) * (layer ? .57 : 1);
      path(p, `M${x-150} ${horizon}L${x-54} ${y+27} ${x-28} ${y+23} ${x} ${y} ${x+126} ${horizon}Z`, ink);
      path(p, `M${x} ${y}l22 30 -3 -12 42 17Z`, night ? '#dcb6c137' : '#fff2c053');
    }
  }
  p.fillStyle = night ? gradient(p, horizon, 320, '#5883a1', '#204a70', '#0a1c3c')
    : gradient(p, horizon, 320, '#81e1d7', '#168ca0', '#064065');
  p.fillRect(0, horizon, w, 320 - horizon);
  for (let i = 0; i < w * .72; i++) {
    const y = random() * (320 - horizon), x = random() * w;
    const gold = Math.abs(x - sun) < 14 + random() * (29 + y * .72);
    oval(p, x, horizon + y, 2 + random() * (10 + y * .13), .4 + y / 110, gold ? '#ffe4a8ba' : i % 3 ? '#c1ffe657' : '#0a395154');
  }
  const scale = Math.min(1.26, w / 575);
  headland(p, w * .19, horizon + (sky ? 14 : 38), sky ? scale * .73 : scale, night);
  p.save();
  p.translate(w, 0);
  p.scale(-1, 1);
  headland(p, w * .035, horizon + 6, scale * .48, night);
  p.restore();
  if (sky) return;
  for (const [x, y, s] of [[.33,51,.7],[.37,67,.48],[.305,76,.32],[.82,60,.55],[.85,43,.34]]) {
    p.save();
    p.translate(w * x, y);
    p.scale(s, s);
    path(p, 'M-19 -6Q-6 -9 0 0Q5 -12 20 -11Q8 -8 1 5Z', '#263852');
    p.restore();
  }
  if (arrived) {
    // At landfall the bow faces the quay and pennants hang over the water.
    p.save();
    p.translate(w, 0);
    p.scale(-1, 1);
    galley(p, w * .39, 266, Math.min(1.24, w / 450), sailcloth(ship));
    p.restore();
    p.save();
    p.scale(w / 550, 1);
    path(p, 'M0 5Q275 79 550 5', null, '#462436', 2);
    for (let n = 0; n < 17; n++) {
      const t = (n + .5) / 17;
      p.save();
      p.translate(t * 550, 5 + 148 * t * (1 - t));
      p.rotate(.27 - .54 * t);
      path(p, 'M-12 0H12L0 29Z', ['#b73736', '#ffcc66', '#147478', '#fff4bd'][n % 4], '#542c32', 1);
      p.restore();
    }
    p.restore();
  } else galley(p, w * .65, 268, Math.min(1.29, w / 410), sailcloth(ship));
  // Foreground quay, posts, mooring line and a coil of rope.
  p.save();
  p.translate(0, 320);
  p.scale(scale, scale);
  path(p, 'M0 -59L117 -35 186 0H0Z', '#302536');
  path(p, 'M0 -59L117 -35 147 -20 0 -41Z', '#ad7651');
  for (const x of [19, 110]) {
    p.fillStyle = '#382638';
    p.fillRect(x, -87 + x / 4, 19, 90);
    oval(p, x + 9, -87 + x / 4, 10, 4, '#d58a55');
    p.fillStyle = '#ebae67';
    for (let j = 0; j < 3; j++) p.fillRect(x - 2, -80 + x / 4 + j * 4, 23, 3);
  }
  path(p, 'M-10 -52L21 -69Q59 -11 117 -46Q157 -13 210 7', null, '#cc9157', 4);
  p.restore();
}

// Resize only with the CSS box. Setting one dimension of the backing store clears it.
export function mural(canvas, paint) {
  const light = matchMedia('(prefers-color-scheme: light)');
  function render() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    canvas.width = Math.round(w * devicePixelRatio);
    canvas.height = Math.round(h * devicePixelRatio);
    const p = canvas.getContext('2d');
    const width = Math.max(460, 320 * w / h);
    p.scale(canvas.width / width, canvas.height / 320);
    paint(p, width, !light.matches);
  }
  new ResizeObserver(render).observe(canvas);
  light.addEventListener('change', render);
}
