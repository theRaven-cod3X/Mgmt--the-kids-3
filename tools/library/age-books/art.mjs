// The drawings of Pip's age books: plain SVG strings, no pictures from anywhere else.
const INK = '#171433';
const S = `stroke="${INK}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"`;
const RAINBOW = ['#E5202B', '#FF9B21', '#FFE234', '#6CC31D', '#3F7DE8', '#4B35A8', '#7A3FA6'];
let ids = 0;

/** @param {string} inside @param {string} box @param {string} [cls] */
export const svg = (inside, box = '0 0 100 100', cls = '') => `<svg viewBox="${box}" class="${cls}">${inside}</svg>`;
const at = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ s, /** @type {string} */ inside, turn = 0) =>
  `<g transform="translate(${x} ${y}) scale(${s}) rotate(${turn})">${inside}</g>`;

const EYES = {
  open: '<circle cx="45" cy="68" r="7.5" fill="#171433"/><circle cx="75" cy="68" r="7.5" fill="#171433"/><circle cx="47.5" cy="65" r="2.6" fill="#FFF"/><circle cx="77.5" cy="65" r="2.6" fill="#FFF"/>',
  shut: `<path d="M37 68q8 7 16 0m14 0q8 7 16 0" fill="none" ${S}/>`,
  glad: `<path d="M37 70q8-9 16 0m14 0q8-9 16 0" fill="none" ${S}/>`,
};
const FACES = {
  happy: [EYES.open, `<path d="M48 80h24q-2 15-12 15T48 80Z" fill="${INK}"/><path d="M54 90q6-5 12 0-2 5-6 5t-6-5Z" fill="#FF7A8A"/>`],
  glad: [EYES.glad, `<path d="M48 80h24q-2 15-12 15T48 80Z" fill="${INK}"/><path d="M54 90q6-5 12 0-2 5-6 5t-6-5Z" fill="#FF7A8A"/>`],
  calm: [EYES.shut, `<path d="M52 83q8 7 16 0" fill="none" ${S}/>`],
  soft: [EYES.open, `<path d="M51 83q9 8 18 0" fill="none" ${S}/>`],
  sad: [EYES.open + `<path d="M36 56l12-5m36 5-12-5" ${S}/><path d="M40 80q-5 9 0 11t0-11Z" fill="#7CC4FF" stroke="${INK}" stroke-width="2"/>`, `<path d="M51 90q9-9 18 0" fill="none" ${S}/>`],
  cross: [EYES.open + `<path d="M36 53l14 6m34-6-14 6" ${S}/>`, `<path d="M50 90q5-7 10-1t10 0" fill="none" ${S}/>`],
  scared: [EYES.open + `<path d="M36 55l11-6m37 6-11-6" ${S}/>`, `<ellipse cx="60" cy="87" rx="5" ry="6.5" fill="${INK}"/>`],
};
const ARMS = {
  wave: 'M22 88Q6 92 8 106M98 84Q114 76 110 58|8,107|110,56',
  up: 'M22 84Q6 76 10 56M98 84Q114 76 110 56|10,54|110,54',
  down: 'M22 88Q8 94 10 110M98 88Q112 94 110 110|10,111|110,111',
  hold: 'M22 92Q14 108 30 112M98 92Q106 108 90 112|32,112|88,112',
};
/** Pip. @param {{ face?: keyof typeof FACES, arms?: keyof typeof ARMS, towel?: '' | 'cape' | 'held', light?: boolean, plain?: boolean }} [look] */
export function pip({ face = 'happy', arms = 'wave', towel = '', light = false, plain = false } = {}) {
  const id = 'body' + ++ids;
  const shape = 'M60 28C90 28 101 50 101 80S88 130 60 130 19 110 19 80 30 28 60 28Z';
  const [path, left, right] = ARMS[arms].split('|');
  const hand = (/** @type {string} */ p) => `<circle cx="${p.split(',')[0]}" cy="${p.split(',')[1]}" r="8" fill="${plain ? '#FFF' : '#FF9B21'}" stroke="${INK}" stroke-width="3.5"/>`;
  const cloth = `fill="#5B95F5" stroke="${INK}" stroke-width="4" stroke-linejoin="round"`;
  return (light ? '<circle cx="60" cy="12" r="26" fill="#FFF3A0" opacity=".32"/>' : '')
    + (towel === 'cape' ? `<path d="M28 58Q0 110-6 136q20 8 34-2 16 10 32 0 16 10 32 0 14 10 34 2Q120 110 92 58Z" ${cloth}/>` : '')
    + `<path d="M46 126v16m28-16v16" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/><path d="${path}" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`
    + `<path d="M60 28V14" stroke="${INK}" stroke-width="5"/><circle cx="60" cy="11" r="8" fill="${plain ? '#FFF' : light ? '#FFE234' : '#E5202B'}" stroke="${INK}" stroke-width="3.5"/>`
    + `<clipPath id="${id}"><path d="${shape}"/></clipPath><g clip-path="url(#${id})">${plain ? '<path fill="#FFF" d="M0 0h120v150H0z"/>'
      : RAINBOW.map((c, i) => `<path fill="${c}" d="M0 ${28 + i * 14.6}h120v15.2H0z"/>`).join('') + '<ellipse cx="60" cy="112" rx="25" ry="14" fill="#DCC9FF" opacity=".75"/>'}</g>`
    + `<path d="${shape}" fill="none" stroke="${INK}" stroke-width="4.5"/>`
    + (plain ? '' : '<ellipse cx="33" cy="80" rx="6.5" ry="4.5" fill="#FF8FB1"/><ellipse cx="87" cy="80" rx="6.5" ry="4.5" fill="#FF8FB1"/>') + FACES[face].join('')
    + (towel === 'held' ? `<path d="M26 108q34 8 68 0v30q-34 8-68 0Z" ${cloth}/><path d="M34 128q26 6 52 0" fill="none" stroke="#FFF" stroke-width="3" stroke-linecap="round"/>` : '')
    + (towel === 'held' ? hand('26,110') + hand('94,110') : hand(left) + hand(right));
}
/** @param {Parameters<typeof pip>[0]} [look] */
export const PIP = (look) => svg(pip(look), '-12 -16 144 166', 'pip');

const moon = '<path d="M62 8a42 42 0 1 0 30 62A38 38 0 0 1 62 8Z" fill="#FFE234" ' + S + '/>';
const star = '<path d="M50 8l12 27 29 3-22 20 7 30-26-16-26 16 7-30L9 38l29-3Z" fill="#FFE234" ' + S + '/>';
const cloud = (c = '#FFF') => `<path d="M28 74a18 18 0 0 1 0-36 24 24 0 0 1 45-7 21 21 0 0 1 3 43Z" fill="${c}" ${S}/>`;
const earth = `<circle cx="50" cy="50" r="42" fill="#4E9BF0" ${S}/><path d="M20 34q10-14 26-12 6 10-6 16-2 14-12 12-8-6-8-16Zm34-10q18-2 26 12-2 12-14 10-14-8-12-22ZM48 58q18-4 22 8-4 16-16 14-10-10-6-22Z" fill="#6CC31D" ${S}/>`;
const heart = `<path d="M50 88C-14 46 24-2 50 28c26-30 64 18 0 60Z" fill="#E5202B" ${S}/>`;
const lantern = `<circle cx="50" cy="56" r="44" fill="#FFF3A0" opacity=".7"/><path d="M36 26a14 14 0 0 1 28 0" fill="none" ${S}/><path d="M30 30h40v10H30zM30 80h40v10H30z" fill="#FF9B21" ${S}/><path d="M34 40h32v40H34z" fill="#FFE234" ${S}/><path d="M50 50q10 12 0 22-10-10 0-22Z" fill="#E5202B"/>`;
const letter = `<path d="M8 24h84v56H8Z" fill="#FFF" ${S}/><path d="M8 24l42 34 42-34" fill="none" ${S}/><path d="M50 78q-22-15-10-23 6-2 10 5 4-7 10-5 12 8-10 23Z" fill="#E5202B" ${S}/>`;
const plank = (/** @type {number} */ x, /** @type {number} */ y, /** @type {string} */ c, turn = 0) => `<rect x="${x}" y="${y}" width="42" height="13" rx="3" fill="${c}" ${S} transform="rotate(${turn} ${x + 21} ${y + 6})"/>`;

/** Small pictures on cards. */
export const ICON = Object.fromEntries(Object.entries({
  moon, star, earth, heart, lantern, letter, cloud: cloud(),
  rain: cloud('#BFD8FF') + `<path d="M34 80l-5 12m24-12-5 12m24-12-5 12" stroke="#3F7DE8" stroke-width="5" stroke-linecap="round"/>`,
  puddle: `<path d="M8 72q6-16 42-16t42 16q-4 18-42 18T8 72Z" fill="#7CC4FF" ${S}/><path d="M50 48V20M30 50 20 28m50 22 10-22" stroke="#3F7DE8" stroke-width="6" stroke-linecap="round"/>`,
  sock: `<path d="M36 8h32v44q0 8 14 18t2 20q-10 8-26-2L38 74q-6-6-4-18Z" fill="#FF8FB1" ${S}/><path d="M36 20h32M35 32h33" ${S}/><path d="M66 70q12 4 14 14" fill="none" ${S}/>`,
  ship: `<path d="M50 10v56" ${S}/><path d="M22 18h56q-8 18 0 38H22q8-20 0-38Z" fill="#E5202B" ${S}/><path d="M38 18q-5 18 0 38m24-38q-5 18 0 38" fill="none" ${S}/><path d="M6 60q44 14 88-8-4 34-22 34H28Q10 86 6 60Z" fill="#9A6A4F" ${S}/><path d="M2 94q8-8 16 0t16 0 16 0 16 0 16 0 16 0" fill="none" ${S}/>`,
  sun: `<path d="M50 4v14M50 82v14M4 50h14M82 50h14M18 18l10 10M72 72l10 10M82 18 72 28M28 72 18 82" ${S}/><circle cx="50" cy="50" r="24" fill="#FFE234" ${S}/>`,
  storm: cloud('#8E93B5') + `<path d="M52 66 40 84h12l-6 14 20-22H54l8-10Z" fill="#FFE234" ${S}/>`,
  rainbow: ['#E5202B', '#FF9B21', '#FFE234', '#6CC31D', '#3F7DE8', '#7A3FA6'].map((c, i) => `<path d="M${8 + i * 6} 78a${42 - i * 6} ${42 - i * 6} 0 0 1 ${84 - i * 12} 0" fill="none" stroke="${c}" stroke-width="6.5"/>`).join(''),
  wind: `<path d="M8 38h52a14 14 0 1 0-14-14M8 54h70a13 13 0 1 1-13 13M8 70h34a10 10 0 1 1-10 10" fill="none" ${S}/>`,
  seed: `<path d="M8 80h84" ${S}/><path d="M50 80V44" stroke="#4E9B12" stroke-width="6"/><path d="M50 52Q26 52 24 30q24-2 26 22Zm0-8q2-24 28-22 0 22-28 22Z" fill="#6CC31D" ${S}/>`,
  pencil: `<path d="M20 80l6-22 42-42 16 16-42 42Z" fill="#FF9B21" ${S}/><path d="M20 80l6-22 16 16Z" fill="#FFE9C9" ${S}/><path d="M60 24l16 16" ${S}/>`,
  speech: `<path d="M16 18h68a8 8 0 0 1 8 8v34a8 8 0 0 1-8 8H50L30 86V68H16a8 8 0 0 1-8-8V26a8 8 0 0 1 8-8Z" fill="#FFF" ${S}/><path d="M26 36h48M26 50h30" ${S}/>`,
  foot: `<path d="M30 60q-6-34 16-36t20 26q2 40-16 42T30 60Z" fill="#6CC31D" ${S}/><circle cx="28" cy="20" r="7" fill="#6CC31D" ${S}/><circle cx="46" cy="12" r="7" fill="#6CC31D" ${S}/><circle cx="64" cy="16" r="7" fill="#6CC31D" ${S}/>`,
  candle: `<path d="M38 40h24v50H38z" fill="#FF8FB1" ${S}/><path d="M50 40V32" ${S}/><path d="M50 6q14 14 0 26-14-12 0-26Z" fill="#FFE234" ${S}/>`,
  hand: `<path d="M34 92q-4-16-16-30 0-10 10-6l8 10V24q6-10 12 0v-8q7-9 13 0v10q7-7 12 1v10q8-5 11 3v28q0 16-10 24Z" fill="#FFC49B" ${S}/><path d="M48 24v24m13-22v22m12-12v14" ${S}/>`,
  hug: `<circle cx="34" cy="30" r="16" fill="#FFC49B" ${S}/><circle cx="68" cy="38" r="13" fill="#B97A4B" ${S}/><path d="M12 92q0-42 26-42 14 0 18 14 4-10 14-10 20 0 20 38Z" fill="#6CC31D" ${S}/><path d="M34 74q22 10 42-4" fill="none" ${S}/>`,
  elephant: `<path d="M22 78V48q2-24 32-24 32 0 32 30v24H70V64H42v14Z" fill="#9FB4D8" ${S}/><path d="M22 50Q6 54 10 78q8 6 10-6" fill="#9FB4D8" ${S}/><path d="M42 30q16 8 8 26-16 2-18-12Z" fill="#C4D2EC" ${S}/><circle cx="30" cy="44" r="3" fill="${INK}"/>`,
  volcano: `<path d="M8 88 38 38h24l30 50Z" fill="#9A6A4F" ${S}/><path d="M38 38h24l6 14-10 4-6 14-8-14-10-2Z" fill="#E5202B" ${S}/><path d="M50 30V8M34 28 24 12m42 16 10-16" stroke="#FF9B21" stroke-width="6" stroke-linecap="round"/>`,
  phone: `<rect x="28" y="6" width="44" height="88" rx="9" fill="#FFF" ${S}/><path d="M36 20h28v52H36z" fill="#BFE0FF" ${S}/><path d="M46 84h8" ${S}/>`,
  photo: `<rect x="8" y="16" width="84" height="68" rx="6" fill="#FFF" ${S}/><path d="M18 74l20-26 14 16 10-10 20 20Z" fill="#6CC31D" ${S}/><circle cx="66" cy="36" r="8" fill="#FFE234" ${S}/>`,
  note: `<path d="M36 74V20l42-8v54" fill="none" ${S}/><ellipse cx="26" cy="76" rx="12" ry="9" fill="#3F7DE8" ${S}/><ellipse cx="68" cy="68" rx="12" ry="9" fill="#3F7DE8" ${S}/>`,
  box: `<path d="M12 42h76v46H12z" fill="#FF8FB1" ${S}/><path d="M8 24h84v18H8z" fill="#FF9B21" ${S}/><path d="M50 76q-22-14-10-22 6-2 10 5 4-7 10-5 12 8-10 22Z" fill="#E5202B"/>`,
  book: `<path d="M50 24Q30 10 8 16v64q22-6 42 8 20-14 42-8V16q-22-6-42 8Z" fill="#FFF" ${S}/><path d="M50 24v64M18 34q12-2 22 4M18 50q12-2 22 4m20-16q10-6 22-4M60 54q10-6 22-4" fill="none" ${S}/>`,
  eye: `<path d="M6 50q44-52 88 0-44 52-88 0Z" fill="#FFF" ${S}/><circle cx="50" cy="50" r="17" fill="#3F7DE8" ${S}/><circle cx="50" cy="50" r="6" fill="${INK}"/>`,
  clock: `<circle cx="50" cy="50" r="40" fill="#FFF" ${S}/><path d="M50 24v26l18 12" fill="none" ${S}/>`,
  stop: `<path d="M34 8h32l26 26v32L66 92H34L8 66V34Z" fill="#E5202B" ${S}/><path d="M32 50h36" stroke="#FFF" stroke-width="10" stroke-linecap="round"/>`,
  fork: `<path d="M50 94V60Q50 44 26 34M50 60q0-16 24-26" fill="none" stroke="${INK}" stroke-width="8" stroke-linecap="round"/><path d="M16 40 20 20l18 10Zm68 0-4-20-18 10Z" fill="#6CC31D" ${S}/>`,
  mirror: `<path d="M42 70h16v24H42z" fill="#FF9B21" ${S}/><ellipse cx="50" cy="40" rx="36" ry="37" fill="#FF9B21" ${S}/><ellipse cx="50" cy="40" rx="26" ry="27" fill="#DDF0FF" ${S}/><circle cx="42" cy="37" r="3" fill="${INK}"/><circle cx="58" cy="37" r="3" fill="${INK}"/><path d="M43 49q7 5 14 0" fill="none" ${S}/>`,
  dog: `<path d="M26 34Q8 30 10 56q8 8 16-2v14q0 18 24 18t24-18V54q8 10 16 2 2-26-16-22-10-10-24-10t-24 10Z" fill="#D59A5B" ${S}/><circle cx="40" cy="50" r="4" fill="${INK}"/><circle cx="60" cy="50" r="4" fill="${INK}"/><ellipse cx="50" cy="64" rx="7" ry="5" fill="${INK}"/>`,
  house: `<path d="M46 60h10v34H46z" fill="#9A6A4F" ${S}/><circle cx="50" cy="44" r="38" fill="#6CC31D" ${S}/><path d="M30 44l20-18 20 18v22H30Z" fill="#FFE9C9" ${S}/><path d="M45 66V52h10v14" fill="#E5202B" ${S}/>`,
  jelly: `<path d="M8 84q6-10 14 0t14 0 14 0 14 0 14 0 14 0" fill="none" ${S}/><path d="M20 72q0-50 30-50t30 50Z" fill="#FF8FB1" opacity=".9" ${S}/><circle cx="42" cy="50" r="3.5" fill="${INK}"/><circle cx="58" cy="50" r="3.5" fill="${INK}"/><path d="M44 58q6 6 12 0" fill="none" ${S}/>`,
  hamster: `<circle cx="28" cy="28" r="12" fill="#E2A25C" ${S}/><circle cx="72" cy="28" r="12" fill="#E2A25C" ${S}/><path d="M50 20q36 0 36 38 0 32-36 32T14 58q0-38 36-38Z" fill="#E2A25C" ${S}/><ellipse cx="50" cy="70" rx="22" ry="16" fill="#FFF3E0"/><circle cx="38" cy="50" r="5" fill="${INK}"/><circle cx="62" cy="50" r="5" fill="${INK}"/><path d="M46 60h8l-4 5Zm4 5v5" fill="#FF7A8A" ${S}/>`,
  hamsterOld: `<path d="M10 78q-2-38 36-38 42 0 44 38Z" fill="#E2A25C" ${S}/><circle cx="26" cy="44" r="9" fill="#E2A25C" ${S}/><path d="M22 60q5 5 10 0M12 68q4 4 8 1" fill="none" ${S}/><path d="M36 58q30-10 58 4v26H36Z" fill="#5B95F5" ${S}/><path d="M4 88h94" ${S}/>`,
}).map(([name, inside]) => [name, svg(inside, '0 0 100 100', 'icon')]));

/** Bonnie, the curly brown poodle, sitting. About 160 wide and 200 high. */
const curls = (/** @type {number[][]} */ spots) => spots.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#8A5A3A" ${S}/>`).join('') + spots.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r - 1.5}" fill="#8A5A3A"/>`).join('');
const bonnie = (happy = false) => `<path d="M128 170q30-4 26-34" fill="none" stroke="${INK}" stroke-width="13" stroke-linecap="round"/><path d="M128 170q30-4 26-34" fill="none" stroke="#8A5A3A" stroke-width="6" stroke-linecap="round"/>` + curls([[156, 128, 11]])
  + curls([[80, 140, 36], [58, 162, 24], [104, 164, 26], [80, 110, 26]]) + curls([[60, 188, 11], [98, 188, 11]])
  + curls([[34, 66, 17], [30, 86, 15], [126, 66, 17], [130, 86, 15]]) + curls([[80, 62, 36], [60, 28, 17], [80, 20, 19], [100, 28, 17]])
  + `<ellipse cx="80" cy="78" rx="21" ry="16" fill="#D9A877" ${S}/><ellipse cx="80" cy="70" rx="8" ry="6" fill="${INK}"/><path d="M71 81q9 9 18 0" fill="none" ${S}/>`
  + (happy ? `<path d="M56 56q7-8 14 0m20 0q7-8 14 0" fill="none" ${S}/>` : `<circle cx="63" cy="55" r="5.5" fill="${INK}"/><circle cx="97" cy="55" r="5.5" fill="${INK}"/><circle cx="65" cy="53" r="2" fill="#FFF"/><circle cx="99" cy="53" r="2" fill="#FFF"/>`)
  + `<path d="M58 104q22 13 44 0" fill="none" stroke="#E5202B" stroke-width="8" stroke-linecap="round"/><circle cx="80" cy="116" r="6" fill="#FFE234" ${S}/>`;
const rocket = `<path d="M34 120 14 150v26l26-14Zm52 0 20 30v26l-26-14Z" fill="#E5202B" ${S}/><path d="M60 4q34 34 34 84 0 44-14 76H40q-14-32-14-76Q26 38 60 4Z" fill="#FFF" ${S}/><path d="M60 4q20 20 28 46H32Q40 24 60 4Z" fill="#E5202B" ${S}/><circle cx="60" cy="86" r="19" fill="#9ED0FF" ${S}/>`;
const flame = `<path d="M44 168q-8 24 16 46 24-22 16-46Z" fill="#FF9B21" ${S}/><path d="M52 170q-4 14 8 26 12-12 8-26Z" fill="#FFE234"/>`;
const mars = `<circle cx="50" cy="50" r="42" fill="#E0703C" ${S}/><path d="M18 40q16-8 30 0t32-4M14 62q20 8 38 0t34 4" fill="none" stroke="#B94E22" stroke-width="5" stroke-linecap="round"/><circle cx="64" cy="26" r="6" fill="#B94E22"/><circle cx="36" cy="76" r="5" fill="#B94E22"/>`;

/** Pip's face alone, for cards. @param {keyof typeof FACES} face */
export const FACE = (face) => svg(pip({ face, arms: 'down' }), '10 -2 100 136', 'icon');

export const BONNIE = svg(bonnie(true), '6 -6 166 212', 'icon');
export const MARS = svg(mars, '0 0 100 100', 'icon');
export const ROCKET = svg(rocket + flame, '4 -4 112 226', 'icon');

const sky = (/** @type {number[][]} */ spots) => spots.map(([x, y, s]) => at(x, y, s, star)).join('');
const bridge = (/** @type {number} */ from, /** @type {number} */ to, /** @type {number} */ y, /** @type {number} */ rise, wide = 26) => {
  const many = Math.round((to - from) / wide);
  const spot = (/** @type {number} */ i) => [from + (to - from) * i / many, y - rise * Math.sin(Math.PI * i / many / 2)];
  let out = '';
  for (let i = 0; i < many; i++) {
    const [x, h] = spot(i), [x2, h2] = spot(i + 1);
    out += `<path d="M${x} ${h}L${x2 - 2} ${h2}v12L${x} ${h + 12}Z" fill="${RAINBOW[i % 7]}" ${S}/>`;
  }
  const rail = Array.from({ length: many + 1 }, (_, i) => { const [x, h] = spot(i); return `${i ? 'L' : 'M'}${x.toFixed(1)} ${(h - 24).toFixed(1)}`; }).join('');
  return `<path d="${rail}" fill="none" ${S} stroke-dasharray="1 9"/>` + out;
};
const roundMoon = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#FFE98A" ${S}/><circle cx="${x - r * .35}" cy="${y - r * .3}" r="${r * .16}" fill="#F2CC4E"/><circle cx="${x + r * .3}" cy="${y + r * .1}" r="${r * .22}" fill="#F2CC4E"/><circle cx="${x - r * .2}" cy="${y + r * .45}" r="${r * .12}" fill="#F2CC4E"/>`;
const stair = (/** @type {number} */ many, /** @type {(i: number) => string} */ word, pipAt = -1) => {
  const w = 700 / many;
  return Array.from({ length: many }, (_, i) => `<path d="M${20 + i * w} ${210 - i * (130 / many)}h${w}V240h-${w}Z" fill="${RAINBOW[(i + 1) % 7]}" ${S}/><rect x="${27 + i * w}" y="${216 - i * (130 / many)}" width="${w - 14}" height="${20}" fill="none"/><text x="${20 + i * w + w / 2}" y="${232 - i * (130 / many)}" text-anchor="middle" class="on" font-size="19">${i + 1}</text>`).join('')
    + Array.from({ length: many }, (_, i) => word(i).split('|').map((line, n) => `<text x="${20 + i * w + w / 2}" y="${262 + n * 21}" text-anchor="middle" class="under" font-size="18">${line}</text>`).join('')).join('')
    + (pipAt >= 0 ? at(20 + pipAt * w + w / 2 - 36, 210 - pipAt * (130 / many) - 85, .6, pip({ face: 'soft', arms: 'up', towel: 'cape' })) : '')
    + at(20 + 700 - w / 2 - 22, 210 - 130 - 50 + 130 / many - 4, .45, star);
};

export const SCENE = {
  maze: svg(`<circle cx="170" cy="170" r="158" fill="#FFF" ${S}/><path d="M170 328v-24M170 40a130 130 0 1 1-24 2M170 74a96 96 0 1 0 30 5M170 108a62 62 0 1 1-24 5" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round"/><path d="M196 326q4-14 6-24 88-22 88-112 0-60-36-98-12-12-36-10-8-26-30-24-112-6-124 98-4 96 82 124 40 0 74-26 34-34 30-82-14-60-66-66-14 0-14 26" fill="none" stroke="#E5202B" stroke-width="6" stroke-linecap="round" stroke-dasharray="1 11"/>` + at(138, 126, .54, pip({ face: 'soft', light: true })) + `<circle cx="206" cy="322" r="16" fill="#E5202B" ${S}/><path d="M194 318q12-8 24 2m-22 8q10-8 20 0" fill="none" ${S}/>`, '0 0 340 345', 'scene'),
  hopeJar: svg(`<path d="M94 122h112l10 22q56 40 34 118-12 58-66 72h-68q-54-14-66-72-22-78 34-118Z" fill="#D9824A" ${S}/><path d="M80 104h140v22H80z" fill="#FF9B21" ${S}/><path d="M50 218h200M56 244h188" ${S}/><circle cx="150" cy="282" r="46" fill="#FFF3A0" opacity=".85"/>` + at(116, 246, .68, star) + at(10, 6, .72, cloud('#8E93B5')) + at(212, 0, .8, cloud('#C9BDF5')) + at(112, 10, .7, `<path d="M52 6 30 46h18l-10 34 38-46H56l14-28Z" fill="#FFE234" ${S}/>`), '0 0 300 344', 'scene'),
  marsHome: svg(sky([[30, 20, .22], [130, 60, .14], [300, 14, .18], [420, 60, .14]]) + at(520, 14, .62, earth) + `<path d="M0 250q90-70 190-26t170-20 260 30v76H0Z" fill="#E0703C" ${S}/><path d="M60 274q20 10 44 0m320-6q24 10 50-2M250 284q14 6 30 0" fill="none" stroke="#B94E22" stroke-width="6" stroke-linecap="round"/><path d="M40 232a64 58 0 0 1 128 0Z" fill="#FFE9C9" ${S}/><path d="M92 232v-26q12-14 24 0v26Z" fill="#7A3FA6" ${S}/><circle cx="66" cy="208" r="8" fill="#FFE234" ${S}/><circle cx="142" cy="208" r="8" fill="#FFE234" ${S}/>` + at(196, 88, 1.02, pip({ face: 'glad', arms: 'down', towel: 'cape' })) + at(400, 98, .98, pip({ face: 'soft', arms: 'wave' })) + at(318, 150, .64, pip({ face: 'happy', arms: 'up', light: true })), '0 0 620 300', 'scene wide'),
  starGift: svg(`<circle cx="180" cy="86" r="84" fill="#FFF3A0" opacity=".28"/>` + at(118, 20, 1.24, star) + at(100, 126, 1.35, pip({ face: 'glad', arms: 'up' })), '20 0 320 320', 'scene'),
  launch: svg(sky([[10, 30, .22], [250, 60, .26], [30, 170, .14], [270, 200, .16]]) + `<path d="M0 372q80-40 160-24t160-6v58H0Z" fill="#E0703C" ${S}/>` + at(88, 20, 1.28, rocket) + at(136, 108, .4, pip({ face: 'happy', arms: 'down' })) + at(88, 20, 1.28, flame) + `<path d="M90 352q-40-10-44 18m170-18q44-8 48 20" fill="none" stroke="#FFF" stroke-width="8" stroke-linecap="round"/>`, '0 0 320 400', 'scene'),
  fiveStars: svg(at(20, 90, .9, star) + at(140, 20, .8, star, 8) + at(250, 110, .9, star, -6) + at(370, 30, .8, star, 10) + at(500, 100, .9, star) + `<g transform="translate(300 260) rotate(68) scale(.62)">${rocket}${flame}</g>` + `<path d="M170 296q-70 8-150-20" fill="none" stroke="#FFF" stroke-width="5" stroke-dasharray="2 14" stroke-linecap="round"/>`, '0 0 620 340', 'scene wide'),
  landing: svg(`<path d="M0 240q150-34 310-10t310-10v80H0Z" fill="#6CC31D" ${S}/><g transform="translate(150 60) rotate(152 60 90) scale(1)">${rocket}</g><path d="M70 236q-20-26 6-36-6-30 26-28 12-22 34-6m76 66q26-14 10-32 14-22-10-32" fill="#FFF" ${S}/>` + at(286, 118, .98, pip({ face: 'happy', arms: 'up' }), -16) + at(440, 56, 1, bonnie()) + `<path d="M300 84l-14-20m44 10V50m32 32 14-18" ${S}/>`, '0 0 620 300', 'scene wide'),
  meetBonnie: svg(`<path d="M0 260h360" ${S}/>` + at(10, 82, 1.2, pip({ face: 'glad', arms: 'wave' })) + at(180, 66, 1, bonnie(true)), '0 40 360 236', 'scene'),
  bonnieSun: svg(at(256, 0, 1, `<path d="M50 4v14M50 82v14M4 50h14M82 50h14M18 18l10 10M72 72l10 10M82 18 72 28M28 72 18 82" ${S}/><circle cx="50" cy="50" r="24" fill="#FFE234" ${S}/>`) + `<ellipse cx="160" cy="286" rx="150" ry="22" fill="#FFE98A"/><path d="M10 306h340" ${S}/>` + at(56, 52, 1.24, bonnie(true)), '0 0 360 316', 'scene'),
  lookUp: svg(sky([[30, 30, .22], [120, 60, .14], [60, 130, .14], [320, 120, .16]]) + at(256, 14, .5, mars) + `<path d="M0 372q100-34 210-16t210-6v50H0Z" fill="#33278A" ${S}/>` + at(60, 204, 1.05, pip({ face: 'soft', arms: 'down', towel: 'held' })) + at(210, 166, 1, bonnie()), '0 0 420 400', 'scene'),
  helloMars: svg(sky([[40, 70, .2], [150, 20, .16], [250, 90, .14], [400, 20, .18]]) + `<circle cx="534" cy="70" r="62" fill="#FFB08A" opacity=".3"/>` + at(494, 30, .8, mars) + `<path d="M190 96q130-60 280-32" fill="none" stroke="#FFE234" stroke-width="5" stroke-dasharray="1 14" stroke-linecap="round"/>` + `<path d="M0 262q130-90 340-26 60 20 80 64H0Z" fill="#FFE98A" ${S}/><circle cx="66" cy="268" r="14" fill="#F2CC4E"/><circle cx="300" cy="262" r="18" fill="#F2CC4E"/>` + at(96, 92, 1, pip({ face: 'glad', arms: 'up', towel: 'cape' })) + at(134, 44, .52, star) + at(222, 86, .74, bonnie(true)), '0 0 620 300', 'scene wide'),
  stations: svg(`<path d="M70 70H620q60 0 60 54t-60 54H130q-60 0-60 54t60 54h490" fill="none" ${S} stroke-dasharray="2 12"/>` + Array.from({ length: 12 }, (_, i) => { const row = i / 4 | 0, step = i % 4, x = row % 2 ? 560 - step * 130 : 170 + step * 130, y = 70 + row * 108; return `<circle cx="${x}" cy="${y}" r="33" fill="#FFF" ${S}/><circle cx="${x + 26}" cy="${y - 26}" r="14" fill="${RAINBOW[(i + 1) % 7]}" ${S}/><text x="${x + 26}" y="${y - 21}" text-anchor="middle" class="on" font-size="15">${i + 1}</text>`; }).join('') + at(14, 22, .9, mars) + at(628, 240, .9, earth), '0 0 740 340', 'scene wide'),
  blueDot: svg(sky([[30, 40, .22], [110, 90, .14], [360, 60, .2], [340, 190, .14]]) + `<circle cx="230" cy="96" r="58" fill="#9ED0FF" opacity=".35"/>` + at(192, 58, .76, earth) + `<path d="M0 330q110-34 220-14t200-10v94H0Z" fill="#E0703C" ${S}/><path d="M150 372q24 10 54 0m120-22q18 8 40 0" fill="none" stroke="#B94E22" stroke-width="6" stroke-linecap="round"/>` + at(56, 196, 1.02, pip({ face: 'glad', arms: 'wave', towel: 'cape' })) + at(190, 252, .6, pip({ face: 'happy', arms: 'up', light: true })) + at(280, 200, .98, pip({ face: 'soft', arms: 'down' })), '0 0 420 404', 'scene'),
  coverMoon: svg(sky([[10, 20, .25], [330, 20, .3], [380, 150, .2], [30, 180, .2], [120, 40, .16], [280, 200, .15]]) + roundMoon(200, 250, 118) + at(140, 34, 1, pip({ face: 'calm', arms: 'down', light: true })), '0 0 420 420', 'scene'),
  coverWeather: svg(at(10, 20, 1.1, cloud()) + at(260, 0, 1.3, '<path d="M50 4v14M50 82v14M4 50h14M82 50h14M18 18l10 10M72 72l10 10M82 18 72 28M28 72 18 82" stroke="#FFE234" stroke-width="5" stroke-linecap="round"/><circle cx="50" cy="50" r="24" fill="#FFE234" ' + S + '/>')
    + ['#E5202B', '#FF9B21', '#FFE234', '#6CC31D', '#3F7DE8', '#7A3FA6'].map((c, i) => `<path d="M${30 + i * 15} 380a${180 - i * 15} ${180 - i * 15} 0 0 1 ${360 - i * 30} 0" fill="none" stroke="${c}" stroke-width="15.5"/>`).join('') + at(140, 180, 1.18, pip({ face: 'glad', arms: 'up' })), '0 0 420 400', 'scene'),
  coverLantern: svg(sky([[20, 20, .25], [340, 50, .3], [80, 110, .16], [300, 10, .16]]) + `<path d="M0 400 130 210l50 60 80-150 160 280Z" fill="#6A7BD1" ${S}/><path d="M228 180l32-60 36 63-20 14-16-12-14 12Z" fill="#FFF" ${S}/><path d="M30 392q70-50 130-46t60-60 34-90" fill="none" stroke="#FFE234" stroke-width="6" stroke-dasharray="3 14" stroke-linecap="round"/>` + at(224, 32, .72, pip({ face: 'happy', arms: 'up', towel: 'cape', light: true })), '0 0 420 400', 'scene'),
  coverTeen: svg(sky([[20, 40, .2], [330, 30, .3], [90, 100, .14], [370, 170, .16], [200, 10, .16], [40, 200, .13]]) + `<path d="M0 330h420v70H0Z" fill="#4B35A8" ${S}/><path d="M40 330V230h70v100M300 330V200h84v130" fill="#33278A" ${S}/><path d="M56 250h14v16H56zm24 0h14v16H80zM56 284h14v16H56zM318 222h16v18h-16zm34 0h16v18h-16zm-34 38h16v18h-16z" fill="#FFE234"/><g transform="translate(-122 -165) scale(1.5)"><path d="M196 330v-34q-20-6-18-34 2-30 28-30t28 30q2 28-18 34v34" fill="#FFC49B" ${S}/><path d="M176 262q-6-40 32-40t30 42q-10-20-30-20t-32 18Z" fill="#5A3214" ${S}/><path d="M168 332q2-34 38-34t38 34Z" fill="#E5202B" ${S}/></g>` + at(258, 238, .64, pip({ face: 'calm', arms: 'down', light: true })), '0 0 420 400', 'scene'),
  coverGrown: svg(`<path d="M30 380q0-150 120-150t120 150Z" fill="#6CC31D" ${S}/><circle cx="150" cy="170" r="62" fill="#FFC49B" ${S}/><path d="M88 168q-8-76 62-76t62 76q-24-40-62-40t-62 40Z" fill="#5A3214" ${S}/><path d="M126 174q6 5 12 0m24 0q6 5 12 0M136 198q14 10 28 0" fill="none" ${S}/><path d="M206 380q0-96 72-96t72 96Z" fill="#FF9B21" ${S}/><circle cx="278" cy="244" r="46" fill="#B97A4B" ${S}/><path d="M232 240q-2-52 46-52t46 52q-20-24-46-24t-46 24Z" fill="${INK}"/><path d="M258 248q5 4 10 0m20 0q5 4 10 0M266 264q12 10 24 0" fill="none" ${S}/><path d="M214 330q-44-18-88 0v56q44-18 88 0 44-18 88 0v-56q-44-18-88 0Z" fill="#FFF" ${S}/><path d="M214 330v56" ${S}/>` + at(340, 280, .72, pip({ face: 'soft' })), '0 0 440 400', 'scene'),
  bridgeDream: svg(sky([[20, 10, .22], [150, 30, .16], [300, 6, .2], [400, 90, .14]]) + at(0, 196, 1, earth) + bridge(70, 480, 230, 150) + roundMoon(530, 80, 62), '0 0 620 300', 'scene wide'),
  bridgeWalk: svg(sky([[20, 10, .22], [150, 30, .16], [300, 6, .2]]) + at(0, 196, 1, earth) + bridge(70, 480, 230, 150) + roundMoon(530, 80, 62) + at(240, 40, .56, pip({ face: 'soft', arms: 'up', towel: 'cape', light: true })), '0 0 620 300', 'scene wide'),
  bridgeMoon: svg(sky([[20, 20, .22], [90, 90, .16], [330, 10, .24], [380, 110, .16], [30, 190, .14]]) + roundMoon(210, 262, 122) + at(148, 30, 1.02, pip({ face: 'glad', arms: 'up', towel: 'cape', light: true })), '0 0 420 400', 'scene'),
  bridgeBroken: svg(`<path d="M10 180h90m320 0h90" ${S}/>` + plank(60, 150, RAINBOW[0]) + plank(104, 158, RAINBOW[1], 18) + plank(160, 210, RAINBOW[2], 64) + plank(210, 224, RAINBOW[3], -12) + plank(270, 218, RAINBOW[4], 40) + plank(372, 156, RAINBOW[5], -20) + plank(416, 150, RAINBOW[6]) + at(200, 40, .95, pip({ face: 'cross', arms: 'hold' })) + `<path d="M340 214h34l-5 34h-24Z" fill="#9FB4D8" ${S} transform="rotate(38 350 230)"/>`, '0 0 520 270', 'scene wide'),
  jar: svg(`<rect x="50" y="8" width="140" height="30" rx="8" fill="#FF9B21" ${S}/><path d="M60 38h120q30 20 30 60v170q0 24-24 24H54q-24 0-24-24V98q0-40 30-60Z" fill="#FFF" ${S}/>` + at(52, 240, .3, star, 10) + at(150, 250, .3, star, -8), '0 0 240 300', 'scene'),
  balloon: svg(`<circle cx="150" cy="150" r="136" fill="#BFE0FF" ${S} stroke-dasharray="2 14"/><circle cx="150" cy="150" r="104" fill="#9ED0FF" opacity=".8"/>` + at(92, 72, .98, pip({ face: 'calm', arms: 'down' })), '0 0 300 300', 'scene'),
  dark: svg(`<rect x="4" y="4" width="392" height="332" rx="22" fill="#111A44" ${S}/><path d="M250 40h110v110H250z" fill="#22307A" ${S}/>` + at(280, 56, .55, moon) + `<path d="M250 95h110M305 40v110" ${S}/><circle cx="60" cy="90" r="4" fill="#FFF"/><path d="M30 60q20-18 40 0M36 78q14-10 26 0" fill="none" stroke="#FFF" stroke-width="3" stroke-linecap="round"/><text x="90" y="84" fill="#FFF" font-size="30" class="say">creak!</text>` + at(110, 150, 1.15, pip({ face: 'scared', towel: 'held' })), '0 0 400 340', 'scene'),
  lit: svg(`<rect x="4" y="4" width="392" height="332" rx="22" fill="#2B3B94" ${S}/><circle cx="180" cy="200" r="132" fill="#5468C9"/><path d="M250 40h110v110H250z" fill="#22307A" ${S}/>` + at(280, 56, .55, moon) + `<path d="M250 95h110M305 40v110" ${S}/><path d="M244 40q-26 40 4 114l-26 0V34Zm122 0q26 40-4 114h26V34Z" fill="#FF8FB1" ${S}/>` + at(110, 150, 1.15, pip({ face: 'glad', arms: 'up', light: true })), '0 0 400 340', 'scene'),
  shadow: svg(`<rect x="4" y="4" width="612" height="272" rx="20" fill="#C9BDF5" ${S}/><path d="M310 4v272" ${S}/><path d="M70 276V120Q40 110 24 60q30 10 44 34 0-54 44-54t44 54q14-24 44-34-16 50-46 60v156Z" fill="#33278A"/><circle cx="96" cy="86" r="7" fill="#FFF"/><circle cx="128" cy="86" r="7" fill="#FFF"/><path d="M400 262V120h110v142M400 196h110v20H400Z" fill="#B97A4B" ${S}/><path d="M388 112q66-16 134 0l-8 74q-60-12-118 0Z" fill="#5B95F5" ${S}/><path d="M404 170q52-10 104 0" fill="none" stroke="#FFF" stroke-width="4"/>` + at(536, 150, .68, pip({ face: 'happy', arms: 'wave', light: true })), '0 0 620 280', 'scene wide'),
  body: svg(`<path d="M80 16a34 34 0 0 1 0 68 34 34 0 0 1 0-68ZM56 92h48q18 0 22 20l14 78q-10 14-22 0l-12-54v64l-4 100q-12 12-22 0V214h0v86q-10 12-22 0l-4-100v-64l-12 54q-12 14-22 0l14-78q4-20 22-20Z" fill="#FFF" ${S}/>`, '0 0 160 320', 'scene'),
  falls: svg(at(20, 70, 1.05, pip({ face: 'scared', arms: 'up' }), -28) + `<path d="M210 130h70m-20-18 20 18-20 18" fill="none" ${S}/>` + at(310, 20, 1.05, pip({ face: 'glad', arms: 'up' })) + `<path d="M10 172h450" ${S}/>`, '0 0 470 190', 'scene wide'),
  hop: svg(`<path d="M30 220q30-70 60 0 30-90 70 0" fill="none" ${S} stroke-dasharray="1 12"/><path d="M20 236h280" ${S}/>` + at(150, 40, 1.15, pip({ face: 'glad', arms: 'up' })), '0 0 310 250', 'scene'),
  stomp: svg(`<path d="M20 246h280M60 230l-20-14m24-4-8-20M262 230l20-14m-24-4 8-20" ${S}/>` + plank(14, 226, RAINBOW[1], 8) + plank(256, 224, RAINBOW[3], -14) + at(92, 74, 1.15, pip({ face: 'cross', arms: 'hold' })), '0 0 320 260', 'scene'),
  drip: svg(`<path d="M250 100q20 60-10 130" fill="none" ${S}/><path d="M250 20q36 0 36 42t-36 42-36-42 36-42Z" fill="#E5202B" ${S} transform="translate(10 -10)"/><path d="M60 236q70-20 140 0t-140 0Z" fill="#7CC4FF" ${S}/>` + at(60, 74, 1.12, pip({ face: 'sad', arms: 'down' })), '0 0 310 260', 'scene'),
  wobble: svg(`<path d="M34 90q-14 14 0 28t0 28 0 28M286 90q14 14 0 28t0 28 0 28" fill="none" ${S}/>` + at(86, 50, 1.2, pip({ face: 'scared', towel: 'held' })), '0 0 320 240', 'scene'),
  stairs4: svg(stair(4, (i) => ['Look at it|from far away', 'Go a bit|closer', 'Try it with|someone', 'Try it|yourself'][i], 1), '0 -10 740 310', 'scene wide'),
  stairsTalk: svg(stair(5, (i) => ['Tell it to|your pet', 'Tell one|friend', 'Tell a small|group', 'Ask one|question|in class', 'Give|the talk'][i], 2), '0 -10 740 330', 'scene wide'),
  stairsTeen: svg(stair(5, (i) => ['Say hello|in the corridor', 'Sit at|their table', 'Join in for|ten minutes', 'Message|one of them', 'Go to|the thing'][i]), '0 20 740 280', 'scene wide'),
  stairsEmpty: svg(stair(4, () => ''), '0 20 740 224', 'scene wide'),
  map: svg(`<rect x="4" y="4" width="752" height="322" rx="20" fill="#FFF3D6" ${S}/><path d="M4 230q90-30 170 20t110 76H24q-20 0-20-20Z" fill="#9ED0FF" ${S}/><path d="M250 190q50-90 100-90t92 90Z" fill="#9A6A4F" ${S}/>` + at(300, 24, .9, cloud('#8E93B5')) + `<ellipse cx="500" cy="256" rx="92" ry="34" fill="#7CC4FF" ${S}/><path d="M580 200 660 60l80 140Z" fill="#6A7BD1" ${S}/>` + at(628, 12, .64, lantern) + `<path d="M150 240q70-60 130-40t140 10 90-10 90-50 50-50" fill="none" stroke="#E5202B" stroke-width="6" stroke-dasharray="2 14" stroke-linecap="round"/>` + `<path d="M60 224h60l-12 24H72Z" fill="#E5202B" ${S}/><path d="M90 224v-60l34 44H90" fill="#FFF" ${S}/>` + at(150, 130, .5, pip({ face: 'happy' }))
    + [[92, 290, 'Dream Harbour'], [346, 172, 'Storm Hill'], [500, 264, 'Quiet Lake'], [660, 190, 'Lantern Peak']].map(([x, y, t]) => `<text x="${x}" y="${y}" text-anchor="middle" font-size="22" class="tag">${t}</text>`).join(''), '0 0 760 330', 'scene wide'),
  iceberg: svg(`<path d="M0 110q20-12 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0" fill="none" ${S}/><path d="M110 106 160 20l50 30 26 56Z" fill="#FFF" ${S}/><path d="M60 118h230l-26 120-90 56-84-60Z" fill="#BFE0FF" ${S}/><text x="172" y="86" text-anchor="middle" font-size="24" class="dark">angry</text><g font-size="21" text-anchor="middle" class="dark"><text x="122" y="158">tired</text><text x="222" y="152">left out</text><text x="172" y="194">hurt</text><text x="126" y="226">worried</text><text x="224" y="224">hungry</text></g>`, '0 0 360 300', 'scene'),
  circle: svg(`<circle cx="170" cy="170" r="160" fill="#FFF" ${S}/><circle cx="170" cy="170" r="106" fill="#DFF1C9" ${S}/><circle cx="170" cy="170" r="48" fill="#FFE234" ${S}/><text x="170" y="178" text-anchor="middle" font-size="26" class="dark">Me</text>`, '0 0 340 340', 'scene'),
  waves: svg(`<path d="M10 60q30-100 60 0t60 0q26-66 52 0t52 0q22-44 44 0t44 0q18-24 36 0t36 0q14-12 28 0t28 0" fill="none" stroke="#3F7DE8" stroke-width="7" stroke-linecap="round"/>`, '0 0 460 120', 'scene wide short'),
  threads: svg(RAINBOW.map((c, i) => `<path d="M10 ${20 + i * 18}q30 ${60 - i * 18} 60 ${30 - i * 12}t70 ${i * 6 - 10}q40 -${30 - i * 9} 80 ${20 - i * 6}" fill="none" stroke="#8E93B5" stroke-width="6"/><path d="M330 ${20 + i * 18}h210" stroke="${c}" stroke-width="7" stroke-linecap="round"/>`).join('') + `<path d="M252 76h46m-14-12 14 12-14 12" fill="none" ${S}/>`, '0 0 550 160', 'scene wide short'),
  heard: svg(`<path d="M196 20h118a14 14 0 0 1 14 14v56a14 14 0 0 1-14 14h-70l-34 26 8-26h-22a14 14 0 0 1-14-14V34a14 14 0 0 1 14-14Z" fill="#FFF" ${S}/><path d="M255 86q-30-20-14-32 9-3 14 8 5-11 14-8 16 12-14 32Z" fill="#3F7DE8" ${S}/>` + at(20, 90, 1.35, pip({ face: 'soft', arms: 'wave' })) + at(206, 150, .95, '<circle cx="50" cy="40" r="30" fill="#B97A4B" ' + S + '/><path d="M20 40q-2-36 30-36t30 36q-12-18-30-18t-30 18Z" fill="#171433"/><path d="M36 44q4 4 8 0m12 0q4 4 8 0M42 56q8 7 16 0" fill="none" ' + S + '/><path d="M6 138q0-66 44-66t44 66Z" fill="#6CC31D" ' + S + '/>'), '0 0 340 300', 'scene'),
  starColour: svg(star.replace('#FFE234', '#FFF'), '0 0 100 100', 'scene'),
};
