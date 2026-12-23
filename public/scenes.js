// Pip, the game's character: a little creature, part alien, part ghost, part human.
const PIP = `<path d="M368 300 V262 A32 32 0 0 1 432 262 V300 L421.3 292 L410.7 300 L400 292 L389.3 300 L378.7 292 Z" fill="#EAF7F0"/>
    <path d="M386 233 L380 217 M414 233 L420 217" fill="none" stroke-linecap="round"/><circle cx="380" cy="215" r="5" fill="#3E9B5F"/><circle cx="420" cy="215" r="5" fill="#3E9B5F"/>
    <ellipse cx="388" cy="262" rx="5" ry="7" fill="#1E2A44" stroke="none"/><ellipse cx="412" cy="262" rx="5" ry="7" fill="#1E2A44" stroke="none"/>
    <path d="M391 279 Q400 286 409 279" fill="none" stroke-linecap="round"/>`;

// The body is white (#EAF7F0) unless a colour is given: orange for a bet that life continues, yellow for a bet that it dies out.
/** @param {string} label @param {string} [body] @returns {string} the <svg> */
export function pipFace(label, body = '#EAF7F0') {
  return `<svg viewBox="352 204 96 102" role="img" aria-label="${label}"><g stroke="#1E2A44" stroke-width="4" stroke-linejoin="round">${PIP.replaceAll('#EAF7F0', body)}</g></svg>`;
}

// Santa brings Pip: the picture shown to players under 18.
/** @param {string} label @returns {string} */
export function christmasScene(label) {
  /** @param {number} a @param {number} b */
  const rand = (a, b) => a + Math.random() * (b - a);
  let stars = '', snow = '';
  for (let i = 0; i < 26; i++) stars += `<circle class="star" style="--d:${rand(0, 2.4).toFixed(2)}s" cx="${rand(10, 790).toFixed(0)}" cy="${rand(10, 230).toFixed(0)}" r="${rand(1.2, 2.8).toFixed(1)}" fill="#FDF3C8"/>`;
  for (let i = 0; i < 34; i++) snow += `<circle class="snow" style="--t:${rand(5, 11).toFixed(1)}s;--d:-${rand(0, 11).toFixed(1)}s" cx="${rand(0, 800).toFixed(0)}" cy="0" r="${rand(2, 4.5).toFixed(1)}" fill="#FFFFFF" opacity="0.85"/>`;
  return `<svg viewBox="0 0 800 450" role="img" aria-label="${label}">
<circle cx="690" cy="78" r="38" fill="#FDF3C8"/><circle cx="676" cy="68" r="34" fill="#0F1B3D"/>
${stars}
<path d="M-20 400 Q200 330 420 372 T820 352 V470 H-20 Z" fill="#F4F1E6"/>
<g stroke="#1E2A44" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">
  <path d="M96 300 L176 252 L252 302 Z" fill="#C8553D"/>
  <path d="M116 310 L118 372 M150 308 L149 372 M184 310 L186 372 M218 308 L217 372" stroke="#7FAEDD" stroke-width="12" fill="none"/>
  <path d="M92 380 Q170 374 258 381" fill="none" stroke-width="6"/>
</g>
<g class="sleigh">
  <path d="M150 96 Q198 86 236 96" fill="none" stroke="#FDF3C8" stroke-width="3" stroke-linecap="round"/>
  <g stroke="#1E2A44" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
    <ellipse cx="262" cy="96" rx="30" ry="15" fill="#A8703F"/><circle cx="296" cy="80" r="12" fill="#A8703F"/>
    <path d="M298 70 L294 52 M294 60 L286 54 M304 70 L310 53 M308 61 L317 56" fill="none"/>
    <path d="M244 108 L238 126 M256 110 L254 128 M272 110 L276 128 M284 106 L292 124" fill="none"/>
    <circle cx="301" cy="78" r="2" fill="#1E2A44"/>
    <path d="M60 86 H150 Q156 118 128 122 H76 Q52 120 60 86 Z" fill="#C8553D"/>
    <path d="M56 134 Q100 142 160 132 Q172 128 168 118" fill="none" stroke="#E39B1C" stroke-width="5"/>
    <circle cx="104" cy="74" r="20" fill="#C8553D"/><circle cx="108" cy="50" r="13" fill="#F6D9C4"/>
    <path d="M96 58 Q110 74 122 56 Q112 62 96 58 Z" fill="#FFFFFF"/>
    <path d="M96 44 Q104 24 124 34 L120 46 Z" fill="#C8553D"/><circle cx="126" cy="34" r="5" fill="#FFFFFF"/>
    <rect x="66" y="64" width="22" height="22" rx="3" fill="#3E9B5F"/>
  </g>
</g>
<g class="gift" stroke="#1E2A44" stroke-width="4" stroke-linejoin="round">
  <g class="peep">
    <path d="M368 300 V262 A32 32 0 0 1 432 262 V300 L421.3 292 L410.7 300 L400 292 L389.3 300 L378.7 292 Z" fill="#EAF7F0"/>
    <path d="M386 233 L380 217 M414 233 L420 217" fill="none" stroke-linecap="round"/><circle cx="380" cy="215" r="5" fill="#3E9B5F"/><circle cx="420" cy="215" r="5" fill="#3E9B5F"/>
    <ellipse cx="388" cy="262" rx="5" ry="7" fill="#1E2A44" stroke="none"/><ellipse cx="412" cy="262" rx="5" ry="7" fill="#1E2A44" stroke="none"/>
    <path d="M391 279 Q400 286 409 279" fill="none" stroke-linecap="round"/>
    <path class="arm" d="M432 268 L454 250" fill="none" stroke-linecap="round" stroke-width="6"/>
    <path d="M368 268 L350 278" fill="none" stroke-linecap="round" stroke-width="6"/>
    <path d="M388 236 L402 212 L412 236 Z" fill="#C8553D"/><circle cx="402" cy="210" r="6" fill="#FFFFFF"/>
    <path d="M384 232 H416 V240 H384 Z" fill="#FFFFFF"/>
  </g>
  <rect x="352" y="318" width="96" height="62" rx="4" fill="#3E9B5F"/>
  <path d="M400 318 V380" stroke="#FDF3C8" stroke-width="10"/>
  <g class="lid"><rect x="344" y="300" width="112" height="22" rx="4" fill="#3E9B5F"/><path d="M400 300 V322" stroke="#FDF3C8" stroke-width="10"/>
  <path d="M400 300 Q376 276 382 298 Z M400 300 Q424 276 418 298 Z" fill="#FDF3C8"/></g>
</g>
${snow}
</svg>`;
}

// The opening: a little planet carrying presents round and round.
/** @param {string} label @returns {string} */
export function planetScene(label) {
  /** @param {number} a @param {number} b */
  const rand = (a, b) => a + Math.random() * (b - a);
  let stars = '', gifts = '';
  for (let i = 0; i < 22; i++) stars += `<circle class="star" style="--d:${rand(0, 2.4).toFixed(2)}s" cx="${rand(8, 392).toFixed(0)}" cy="${rand(8, 292).toFixed(0)}" r="${rand(1, 2.4).toFixed(1)}" fill="#FDF3C8"/>`;
  const colours = ['#C8553D', '#E39B1C', '#3E9B5F', '#7FAEDD', '#EAF7F0'];
  colours.forEach((c, i) => {
    const a = (i / colours.length) * Math.PI * 2, x = 200 + 112 * Math.cos(a), y = 150 + 112 * Math.sin(a);
    gifts += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><g class="gift-spin"><rect x="-13" y="-11" width="26" height="22" rx="3" fill="${c}"/><path d="M0 -11 V11 M-13 0 H13" stroke="#FDF3C8" stroke-width="4"/><path d="M0 -11 Q-9 -22 -7 -11 Z M0 -11 Q9 -22 7 -11 Z" fill="#FDF3C8"/></g></g>`;
  });
  return `<svg viewBox="0 0 400 300" role="img" aria-label="${label}">
${stars}
<g class="orbit" stroke="#1E2A44" stroke-width="3" stroke-linejoin="round">${gifts}</g>
<g class="planet" stroke="#1E2A44" stroke-width="4" stroke-linejoin="round">
  <circle cx="200" cy="150" r="62" fill="#1F5FA8"/>
  <path d="M158 122 Q170 100 196 104 Q204 122 186 132 Q176 150 160 142 Z M214 150 Q238 140 250 160 Q246 184 226 190 Q208 180 214 150 Z M176 176 Q190 170 196 184 Q190 198 178 194 Z" fill="#3E9B5F" stroke-width="3"/>
  <circle cx="186" cy="150" r="5.5" fill="#FDF3C8" stroke="none"/><circle cx="214" cy="146" r="5.5" fill="#FDF3C8" stroke="none"/>
  <path d="M188 166 Q201 177 214 164" fill="none" stroke="#FDF3C8" stroke-linecap="round"/>
</g>
</svg>`;
}

// Pip's spaceship. With `pilot` Pip sits in the window; without, the ship carries Pip's face as its badge.
/** @param {string} label @param {boolean} [pilot] @returns {string} */
export function spaceship(label, pilot = true) {
  /** @param {number} x @param {number} y @param {number} k */
  const face = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k}) translate(-400 -258)" stroke="#1E2A44" stroke-width="${4 / k > 9 ? 9 : 4}" stroke-linejoin="round">${PIP}</g>`;
  return `<svg viewBox="0 0 300 160" role="img" aria-label="${label}">
<g class="flame"><path d="M72 80 L22 62 L44 80 L22 98 Z" fill="#E39B1C"/><path d="M72 80 L40 71 L52 80 L40 89 Z" fill="#FDF3C8"/></g>
<g stroke="#1E2A44" stroke-width="4" stroke-linejoin="round">
  <path d="M96 54 L68 20 L130 50 Z" fill="#1F5FA8"/><path d="M96 106 L68 140 L130 110 Z" fill="#1F5FA8"/>
  <path d="M70 80 Q70 50 110 50 H190 Q240 50 264 80 Q240 110 190 110 H110 Q70 110 70 80 Z" fill="#F4F1E6"/>
  <path d="M206 51 Q244 55 264 80 Q244 105 206 109 Z" fill="#C8553D"/>
  ${pilot ? '<circle cx="150" cy="80" r="27" fill="#BFD6EE"/>' : ''}
</g>
${pilot ? `<clipPath id="ship-window"><circle cx="150" cy="80" r="25"/></clipPath><g clip-path="url(#ship-window)">${face(150, 86, 0.5)}</g><circle cx="150" cy="80" r="27" fill="none" stroke="#1E2A44" stroke-width="4"/>` : face(150, 82, 0.42)}
</svg>`;
}

// The home scene, for a visitor who has not signed in yet, drawn like a child's picture. An evening flat: a window
// on a city of spires, Dad and Mom on the sofa, their dog Bonnie on the rug. Pip flies in through the open window
// and gives Dad three hearts; Dad passes one to Mom and one to Bonnie; then everyone has a heart of their own and
// is happy. The motion is in styles.css (.home-scene) and stands still, at its happy end, in calm mode.
/** @param {string} label @returns {string} */
export function homeScene(label) {
  /** @param {number} x1 @param {number} y1 @param {number} dx @param {string} cls @param {string} colour */
  const arm = (x1, y1, dx, cls, colour) => `<path class="hs-arm ${cls}" d="M${x1} ${y1}l${dx} 15" stroke="${colour}" stroke-width="7" stroke-linecap="round" fill="none"/>`;
  const face = `<circle cx="-5" cy="100" r="1.7" fill="#1E2A44"/><circle cx="5" cy="100" r="1.7" fill="#1E2A44"/><circle cx="-9" cy="105" r="2.6" fill="#F4A9A0" opacity=".7"/><circle cx="9" cy="105" r="2.6" fill="#F4A9A0" opacity=".7"/><path d="M-5 105q5 5 10 0" fill="none" stroke="#1E2A44" stroke-width="1.7" stroke-linecap="round"/>`;
  const dad = `<g class="hs-person hs-dad" transform="translate(206 0)">${arm(-12, 122, -8, 'l', '#1F5FA8')}${arm(12, 122, 8, 'r', '#1F5FA8')}
    <rect x="-14" y="114" width="28" height="42" rx="12" fill="#1F5FA8"/><circle cy="99" r="15" fill="#F6D7B8"/>
    <path d="M-15 97a15 15 0 0 1 30 0c-4-6-9-8-15-8s-11 2-15 8Z" fill="#5B3A1E"/>${face}</g>`;
  const mom = `<g class="hs-person hs-mom" transform="translate(256 0)">
    <path d="M-17 100a17 17 0 0 1 34 0v20a5 5 0 0 1-10 0v-14h-14v14a5 5 0 0 1-10 0Z" fill="#7A3E1D"/>${arm(-12, 122, -8, 'l', '#D64545')}${arm(12, 122, 8, 'r', '#D64545')}
    <path d="M-13 126a13 12 0 0 1 26 0l5 30h-36Z" fill="#D64545"/><circle cy="99" r="14" fill="#F6D7B8"/>
    <path d="M-14 98a14 14 0 0 1 28 0c-7-9-21-9-28 0Z" fill="#7A3E1D"/>${face}</g>`;
  // Bonnie is a dog, and looks like one: a long snout, a black nose, floppy ears, a tongue, a collar and a wagging tail.
  const dog = `<g class="hs-dog">
    <path class="hs-tail" d="M72 139q-11-5-8-19" fill="none" stroke="#D9A066" stroke-width="6" stroke-linecap="round"/>
    <path d="M80 150v10M89 152v9M102 152v9M111 150v10" stroke="#C48A4E" stroke-width="5.5" stroke-linecap="round"/>
    <ellipse cx="94" cy="143" rx="23" ry="12" fill="#D9A066"/><ellipse cx="88" cy="140" rx="8" ry="5" fill="#C48A4E"/>
    <g class="hs-doghead"><circle cx="116" cy="127" r="11" fill="#D9A066"/><ellipse cx="127" cy="131" rx="9" ry="6" fill="#F1D9B5"/>
      <circle cx="134.5" cy="128.5" r="2.8" fill="#1E2A44"/><circle cx="118" cy="124" r="1.8" fill="#1E2A44"/>
      <path d="M123 134q5 4 10 0" fill="none" stroke="#1E2A44" stroke-width="1.5" stroke-linecap="round"/>
      <path class="hs-tongue" d="M126 136q0 7 3.5 7t3.5-7Z" fill="#F08AA0"/>
      <path d="M109 118q-9 2-8 16q1 5 5 4q5-6 6-16Z" fill="#8A5527"/></g>
    <path d="M104 135q5 7 13 6" fill="none" stroke="#D64545" stroke-width="3.5" stroke-linecap="round"/><circle cx="110" cy="141.5" r="2.2" fill="#F8D34C"/></g>`;
  /** @param {number} n */
  const heart = (n) => `<g class="hs-heart hs-h${n}"><g class="hs-beat"><path d="M0 7C-13-3-6-13 0-6C6-13 13-3 0 7Z" fill="#FF5D7A" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/><ellipse cx="-4" cy="-5.5" rx="2.2" ry="1.4" fill="#fff" opacity=".75" transform="rotate(-30 -4 -5.5)"/></g></g>`;
  return `<svg class="home-scene" viewBox="0 0 320 180" role="img" aria-label="${label}">
    <defs><clipPath id="hs-room"><rect width="320" height="180" rx="18"/></clipPath><radialGradient id="hs-lamp"><stop offset="0" stop-color="#F8D34C" stop-opacity=".5"/><stop offset="1" stop-color="#F8D34C" stop-opacity="0"/></radialGradient></defs>
    <g clip-path="url(#hs-room)">
    <rect width="320" height="180" fill="#2E3A70"/><rect y="150" width="320" height="30" fill="#C98F5A"/><rect y="146" width="320" height="5" fill="#F4E7C5"/>
    <path d="M232 0v20" stroke="#F4E7C5" stroke-width="2"/><path d="M220 20h24l6 13h-36Z" fill="#F8D34C"/><circle class="hs-glow" cx="232" cy="40" r="70" fill="url(#hs-lamp)"/>
    <rect x="22" y="20" width="100" height="76" rx="7" fill="#F4E7C5"/><rect x="28" y="26" width="88" height="64" rx="3" fill="#0F1B3D"/>
    <circle cx="58" cy="42" r="8" fill="#F8E7A1"/><g fill="#F4F1E6"><circle cx="38" cy="36" r="1.1"/><circle cx="86" cy="34" r="1.3"/><circle cx="104" cy="46" r="1"/><circle cx="94" cy="58" r="1.1"/><circle cx="44" cy="56" r=".9"/></g>
    <path d="M28 90V72l8-6v-10l3-8l3 8v10l8 6v-7l6-9l6 9v7l9-4v-14l3-9l3 9v14l11 6v-9l7-8l7 8v9l8-3v19Z" fill="#46549A"/>
    <path d="M70 26v64M28 60h42" stroke="#F4E7C5" stroke-width="4"/>
    <path d="M122 20l20 9v72l-20-5Z" fill="#8DB9E6" opacity=".35" stroke="#F4E7C5" stroke-width="3" stroke-linejoin="round"/>
    <ellipse cx="96" cy="163" rx="54" ry="9" fill="#B5524A"/><ellipse cx="96" cy="163" rx="44" ry="6" fill="none" stroke="#F4E7C5" stroke-width="1.5" opacity=".6"/>
    <rect x="164" y="104" width="134" height="52" rx="16" fill="#E39B1C"/><rect x="172" y="134" width="118" height="22" rx="9" fill="#F0B441"/>
    <rect x="154" y="122" width="24" height="36" rx="10" fill="#C9820F"/><rect x="284" y="122" width="24" height="36" rx="10" fill="#C9820F"/>
    ${dad}${mom}${dog}
    <g><path d="M28 160h36l-4 11h-28Z" fill="#8DB9E6"/><text x="46" y="169" text-anchor="middle" font-size="7.5" font-weight="800" fill="#0F1B3D">Bonnie</text></g>
    <g class="hs-pip"><path d="M-13 14V0a13 13 0 0 1 26 0v14l-6.5-5l-6.5 5l-6.5-5Z" fill="#fff"/><path d="M-6-11l-3-9M6-11l3-9" stroke="#fff" stroke-width="2" stroke-linecap="round"/><circle cx="-9.5" cy="-21" r="2.4" fill="#6FD49A"/><circle cx="9.5" cy="-21" r="2.4" fill="#6FD49A"/><circle cx="-4.5" cy="-1" r="2" fill="#1E2A44"/><circle cx="4.5" cy="-1" r="2" fill="#1E2A44"/><path d="M-4 5q4 3.5 8 0" fill="none" stroke="#1E2A44" stroke-width="1.6" stroke-linecap="round"/></g>
    ${heart(1)}${heart(2)}${heart(3)}
    </g>
  </svg>`;
}

// ---------- sketches: small sticker drawings for the choices a player makes ----------
// Who is playing (a person, a cat, a dog, a snake, a mouse, an AI), who they play against (Beep the robot, another
// player's board, a world that grows) and how a player is kept. Drawn like the home scene, each on its own pastel
// tile, so it reads the same by day and by night. A sketch never carries the meaning alone: its card says it in words.
const INK = '#1E2A44';
/** @param {string} shirt @param {string} hair */
const person = (shirt, hair) => `<path d="M10 64v-5a22 17 0 0 1 44 0v5Z" fill="${shirt}"/><circle cx="32" cy="29" r="16" fill="#F6D7B8"/>
  <path d="M16 27a16 16 0 0 1 32 0c-4-7-10-9-16-9s-12 2-16 9Z" fill="${hair}"/>
  <circle cx="26" cy="31" r="2" fill="${INK}"/><circle cx="38" cy="31" r="2" fill="${INK}"/>
  <circle cx="21.500" cy="36.500" r="3" fill="#F4A9A0" opacity=".7"/><circle cx="42.500" cy="36.500" r="3" fill="#F4A9A0" opacity=".7"/>
  <path d="M26 37q6 6 12 0" fill="none" stroke="${INK}" stroke-width="2.200" stroke-linecap="round"/>`;
// A robot. Beep, the game's own AI, has square eyes and a straight mouth; a player who is an AI has round eyes and a smile.
/** @param {string} body @param {string} dark @param {string} light @param {boolean} friendly */
const robot = (body, dark, light, friendly) => `<path d="M32 7v9" stroke="${INK}" stroke-width="3" stroke-linecap="round"/><circle cx="32" cy="7" r="4.500" fill="${light}" stroke="${INK}" stroke-width="2"/>
  <rect x="5" y="27" width="8" height="14" rx="4" fill="${dark}"/><rect x="51" y="27" width="8" height="14" rx="4" fill="${dark}"/>
  <path d="M22 64v-3a10 8 0 0 1 20 0v3Z" fill="${dark}"/>
  <rect x="11" y="15" width="42" height="36" rx="10" fill="${body}" stroke="${INK}" stroke-width="3"/>
  ${friendly ? `<circle cx="24" cy="30" r="5" fill="${INK}"/><circle cx="40" cy="30" r="5" fill="${INK}"/><circle cx="22.500" cy="28.500" r="1.700" fill="#fff"/><circle cx="38.500" cy="28.500" r="1.700" fill="#fff"/>
  <path d="M24 41q8 7 16 0" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`
    : `<rect x="19" y="24" width="9" height="11" rx="3" fill="${INK}"/><rect x="36" y="24" width="9" height="11" rx="3" fill="${INK}"/><rect x="21" y="26" width="3" height="3" rx="1" fill="#fff"/><rect x="38" y="26" width="3" height="3" rx="1" fill="#fff"/>
  <path d="M23 43h18" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`}`;
/** @param {number} x @param {number} y @param {number} [k] */
const heartAt = (x, y, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M0 7C-13-3-6-13 0-6C6-13 13-3 0 7Z" fill="#FF5D7A" stroke="#fff" stroke-width="1.600" stroke-linejoin="round"/></g>`;
const shackle = `<path d="M21 31v-10a11 11 0 0 1 22 0v10" fill="none" stroke="${INK}" stroke-width="4.500" stroke-linecap="round"/>`;
/** @param {number} x @param {number} y @param {number} size @param {number} gap @param {number} n @param {number[]} live */
const cells = (x, y, size, gap, n, live) => { // a little board: n by n squares, the live ones in blue
  let out = '';
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) out += `<rect x="${x + i * (size + gap)}" y="${y + j * (size + gap)}" width="${size}" height="${size}" rx="1" fill="${live.includes(j * n + i) ? '#1F5FA8' : '#E9E2D0'}"/>`;
  return out;
};
/** @type {Record<string, [string, string]>} paper colour and drawing, by name */
const SKETCHES = {
  human: ['#FFE9C9', person('#1F5FA8', '#5B3A1E')],
  cat: ['#FFE3D3', `<path d="M13 31 15 9l15 11Z" fill="#F0A04B"/><path d="M51 31 49 9 34 20Z" fill="#F0A04B"/><path d="M17 24l1-9 7 5Z" fill="#F7C6B0"/><path d="M47 24l-1-9-7 5Z" fill="#F7C6B0"/>
    <ellipse cx="32" cy="37" rx="21" ry="18" fill="#F0A04B"/><path d="M32 20v6M26 21l1.500 5M38 21l-1.500 5" stroke="#C97A2B" stroke-width="2.400" stroke-linecap="round"/>
    <ellipse cx="32" cy="44" rx="10" ry="7" fill="#FFE8CC"/>
    <ellipse cx="23" cy="35" rx="3.600" ry="4.400" fill="#2E9D5B"/><ellipse cx="23" cy="35" rx="1.200" ry="3.400" fill="${INK}"/><ellipse cx="41" cy="35" rx="3.600" ry="4.400" fill="#2E9D5B"/><ellipse cx="41" cy="35" rx="1.200" ry="3.400" fill="${INK}"/>
    <path d="M29.500 40.500h5l-2.500 3Z" fill="#F08AA0"/><path d="M32 43.500q-3 4-6.500 1.500M32 43.500q3 4 6.500 1.500" fill="none" stroke="${INK}" stroke-width="1.700" stroke-linecap="round"/>
    <path d="M20 43 7 40M20 46 7 48M44 43l13-3M44 46l13 2" stroke="${INK}" stroke-width="1.300" stroke-linecap="round"/>`],
  dog: ['#DCEBFA', `<path d="M14 20q-9 5-7 24 2 8 8 4 5-11 5-25Z" fill="#8A5527"/><path d="M50 20q9 5 7 24-2 8-8 4-5-11-5-25Z" fill="#8A5527"/>
    <ellipse cx="32" cy="31" rx="18" ry="17" fill="#D9A066"/><ellipse cx="32" cy="40" rx="11.500" ry="9" fill="#F1D9B5"/>
    <circle cx="25" cy="28" r="2.300" fill="${INK}"/><circle cx="39" cy="28" r="2.300" fill="${INK}"/><ellipse cx="32" cy="35.500" rx="4.400" ry="3.300" fill="${INK}"/>
    <path d="M32 38.500v3.500M32 42q-4 4-7.500 1M32 42q4 4 7.500 1" fill="none" stroke="${INK}" stroke-width="1.700" stroke-linecap="round"/>
    <path d="M29.300 45q0 7.500 2.700 7.500t2.700-7.500Z" fill="#F08AA0"/>
    <path d="M19 53q13 7 26 0" fill="none" stroke="#D64545" stroke-width="4" stroke-linecap="round"/><circle cx="32" cy="58.500" r="2.800" fill="#F8D34C"/>`],
  snake: ['#E3F4E6', `<path d="M48 49q9 1 10-7" fill="none" stroke="#2E9D5B" stroke-width="4.500" stroke-linecap="round"/>
    <ellipse cx="29" cy="48" rx="21" ry="9" fill="#2E9D5B"/><path d="M12 47q17 8 34 0" fill="none" stroke="#9BD8AE" stroke-width="2.200" stroke-linecap="round"/>
    <ellipse cx="29" cy="40" rx="15" ry="7" fill="#37B46A"/><path d="M17 39.500q12 6 24 0" fill="none" stroke="#9BD8AE" stroke-width="2.200" stroke-linecap="round"/>
    <path d="M29 37q-9-11 1-19 8-5 14-1" fill="none" stroke="#2E9D5B" stroke-width="9" stroke-linecap="round"/>
    <ellipse cx="45" cy="18" rx="9" ry="7.500" fill="#2E9D5B"/>
    <circle cx="42" cy="15.500" r="2.600" fill="#fff"/><circle cx="42.600" cy="15.700" r="1.300" fill="${INK}"/><circle cx="49" cy="15.500" r="2.600" fill="#fff"/><circle cx="49.600" cy="15.700" r="1.300" fill="${INK}"/>
    <path d="M41.500 21q4 2.500 8 0" fill="none" stroke="${INK}" stroke-width="1.500" stroke-linecap="round"/>
    <path d="M46 23.500v4.500l-2.500 3M46 28l2.500 3" fill="none" stroke="#D64545" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round"/>`],
  mouse: ['#EFE6F7', `<circle cx="15" cy="20" r="12" fill="#A9AEC0"/><circle cx="15" cy="20" r="7" fill="#F4B6C4"/><circle cx="49" cy="20" r="12" fill="#A9AEC0"/><circle cx="49" cy="20" r="7" fill="#F4B6C4"/>
    <path d="M32 17c13 0 20 9 20 19 0 9-10 16-20 21-10-5-20-12-20-21 0-10 7-19 20-19Z" fill="#C3C7D6"/>
    <circle cx="24" cy="34" r="2.400" fill="${INK}"/><circle cx="40" cy="34" r="2.400" fill="${INK}"/>
    <path d="M27 48 14 44M27 51H13M37 48l13-4M37 51h14" stroke="${INK}" stroke-width="1.300" stroke-linecap="round"/>
    <rect x="29.800" y="53" width="4.400" height="5.500" rx="1" fill="#fff" stroke="${INK}" stroke-width=".9"/><circle cx="32" cy="50" r="3.600" fill="#F08AA0"/>`],
  beep: ['#E6ECFA', robot('#C9D6EE', '#8DA2CC', '#E39B1C', false)],
  ai: ['#DDF3E4', robot('#BFE8D0', '#6FBF93', '#FF5D7A', true)],
  versus: ['#FFE9C9', `<path d="M1 64v-4a17 14 0 0 1 34 0v4Z" fill="#D64545"/><path d="M4 30a14 14 0 0 1 28 0v17a4 4 0 0 1-8 0V35H12v12a4 4 0 0 1-8 0Z" fill="#7A3E1D"/>
    <circle cx="18" cy="32" r="12" fill="#F6D7B8"/><path d="M6 31a12 12 0 0 1 24 0c-6-8-18-8-24 0Z" fill="#7A3E1D"/>
    <circle cx="14" cy="34" r="1.600" fill="${INK}"/><circle cx="22" cy="34" r="1.600" fill="${INK}"/><path d="M14 38.500q4 4 8 0" fill="none" stroke="${INK}" stroke-width="1.700" stroke-linecap="round"/>
    <g transform="rotate(6 48 40)"><rect x="34" y="26" width="28" height="28" rx="4" fill="#fff" stroke="${INK}" stroke-width="2.500"/>${cells(37.500, 29.500, 4.500, 1, 4, [1, 6, 8, 9, 10])}</g>`],
  grow: ['#DCEBFA', `<rect x="9" y="9" width="46" height="46" rx="5" fill="#fff" stroke="${INK}" stroke-width="2.500" stroke-dasharray="5 4"/>
    <rect x="9" y="9" width="23" height="23" rx="4" fill="#BFD6EE" stroke="${INK}" stroke-width="2.500"/>${cells(13, 13, 4.500, 1, 3, [1, 5, 6, 7])}
    <path d="M37 37l11 11M48 39v9h-9" fill="none" stroke="#1F7A45" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`],
  anonymous: ['#E6E9F2', `<path d="M10 64v-5a22 17 0 0 1 44 0v5Z" fill="#7D879F"/><circle cx="32" cy="29" r="16" fill="#A9B2C7"/>
    <path d="M26.500 24.500a5.500 5.500 0 1 1 8.500 4.600c-2 1.400-3 2.400-3 4.900" fill="none" stroke="#fff" stroke-width="3.400" stroke-linecap="round"/><circle cx="32" cy="39.500" r="2.200" fill="#fff"/>`],
  public: ['#FFF1C9', `<path d="M22 3l10 14L42 3" fill="none" stroke="#1F5FA8" stroke-width="3.500" stroke-linejoin="round" stroke-linecap="round"/>
    <rect x="9" y="17" width="46" height="38" rx="7" fill="#fff" stroke="${INK}" stroke-width="2.500"/><path d="M9 29v-5a7 7 0 0 1 7-7h32a7 7 0 0 1 7 7v5Z" fill="#D64545" stroke="${INK}" stroke-width="2.500" stroke-linejoin="round"/>
    <circle cx="32" cy="17" r="2.600" fill="${INK}"/><circle cx="21.500" cy="42" r="6.500" fill="#F6D7B8"/><circle cx="19.300" cy="41.300" r="1" fill="${INK}"/><circle cx="23.700" cy="41.300" r="1" fill="${INK}"/>
    <path d="M19 44q2.500 2.500 5 0" fill="none" stroke="${INK}" stroke-width="1.200" stroke-linecap="round"/><path d="M33 39h15M33 46h10" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`],
  crypto: ['#EDE3FA', `<circle cx="25" cy="25" r="16" fill="#F8D34C" stroke="#C9820F" stroke-width="2.500"/>
    <g fill="none" stroke="#8A5A00" stroke-width="1.700"><ellipse cx="25" cy="25" rx="11" ry="4.300"/><ellipse cx="25" cy="25" rx="11" ry="4.300" transform="rotate(60 25 25)"/><ellipse cx="25" cy="25" rx="11" ry="4.300" transform="rotate(120 25 25)"/></g><circle cx="25" cy="25" r="2.200" fill="#8A5A00"/>
    <circle cx="39" cy="41" r="6" fill="#EDE3FA" stroke="${INK}" stroke-width="4"/><path d="M43.500 45.500 57 59M50 52l4-4M54.500 56.500l3.500-3.500" fill="none" stroke="${INK}" stroke-width="3.600" stroke-linecap="round"/>`],
  device: ['#DDF3E4', `<rect x="19" y="6" width="26" height="52" rx="7" fill="${INK}"/><rect x="22.500" y="12" width="19" height="36" rx="3" fill="#BFD6EE"/>
    <path d="M24.500 48v-4a7.500 6 0 0 1 15 0v4Z" fill="#1F5FA8"/><circle cx="32" cy="31" r="7" fill="#F6D7B8"/><path d="M25 30a7 7 0 0 1 14 0c-2-3-4.500-4-7-4s-5 1-7 4Z" fill="#5B3A1E"/>
    <circle cx="29.500" cy="32" r="1" fill="${INK}"/><circle cx="34.500" cy="32" r="1" fill="${INK}"/><path d="M29.500 34.500q2.500 2.500 5 0" fill="none" stroke="${INK}" stroke-width="1.100" stroke-linecap="round"/><circle cx="32" cy="53" r="2.200" fill="#fff"/>`],
  cloud: ['#E6ECFA', `<path d="M19 47a10.500 10.500 0 0 1 .5-21 14.500 14.500 0 0 1 27.500 3.500 9 9 0 0 1-1 17.500Z" fill="#fff" stroke="${INK}" stroke-width="2.800" stroke-linejoin="round"/>
    <path d="M24 37l6 6 11-12" fill="none" stroke="#1F7A45" stroke-width="4.500" stroke-linecap="round" stroke-linejoin="round"/>`],
  share: ['#DCEBFA', `<circle cx="40" cy="40" r="18" fill="#1F5FA8"/><path d="M29 32q4-7 12-6 2 5-3 8-3 6-9 3ZM45 42q7-3 10 3-1 7-7 8-5-3-3-11Z" fill="#3E9B5F"/>
    <path d="M24 25l5 5" stroke="${INK}" stroke-width="2.600" stroke-linecap="round" stroke-dasharray=".1 5"/>${heartAt(16, 17, 1.150)}`],
  keep: ['#FFE6DC', `${shackle}<rect x="13" y="29" width="38" height="27" rx="8" fill="#E39B1C"/>${heartAt(32, 43, 0.950)}`],
  cake: ['#FFE3EC', `<path d="M9 54h46" stroke="${INK}" stroke-width="3" stroke-linecap="round"/><rect x="13" y="32" width="38" height="21" rx="5" fill="#F0B67A"/>
    <path d="M13 37a5 5 0 0 1 5-5h28a5 5 0 0 1 5 5v3q-4.750 5-9.500 0-4.750 5-9.500 0-4.750 5-9.500 0-4.750 5-9.500 0Z" fill="#fff"/>
    <circle cx="20" cy="48" r="1.500" fill="#D64545"/><circle cx="29" cy="49" r="1.500" fill="#2E9D5B"/><circle cx="38" cy="47.500" r="1.500" fill="#1F5FA8"/><circle cx="45" cy="49" r="1.500" fill="#D64545"/>
    <rect x="30" y="18" width="4" height="14" rx="1.500" fill="#1F5FA8"/><path d="M32 7q5.500 6 0 11-5.500-5 0-11Z" fill="#E39B1C"/>`],
  lock: ['#FFF1C9', `${shackle}<rect x="11" y="28" width="42" height="28" rx="8" fill="#1F5FA8"/><circle cx="20" cy="42" r="3" fill="#fff"/><circle cx="28" cy="42" r="3" fill="#fff"/><circle cx="36" cy="42" r="3" fill="#fff"/><circle cx="44" cy="42" r="3" fill="#fff"/>`],
  plus: ['#DDF3E4', `<circle cx="32" cy="32" r="20" fill="#fff" stroke="#1F7A45" stroke-width="3" stroke-dasharray="6 5"/><path d="M32 22v20M22 32h20" stroke="#1F7A45" stroke-width="5.500" stroke-linecap="round"/>`],
  dice: ['#FFF1C9', `<g transform="rotate(-10 30 34)"><rect x="12" y="18" width="34" height="34" rx="9" fill="#fff" stroke="${INK}" stroke-width="3"/><circle cx="21" cy="27" r="3" fill="#D64545"/><circle cx="37" cy="27" r="3" fill="#1F5FA8"/><circle cx="29" cy="35" r="3" fill="#2E9D5B"/><circle cx="21" cy="43" r="3" fill="#1F5FA8"/><circle cx="37" cy="43" r="3" fill="#D64545"/></g>
    <path d="M50 8l2.600 6.400L59 17l-6.400 2.600L50 26l-2.600-6.400L41 17l6.400-2.600Z" fill="#E39B1C" stroke="${INK}" stroke-width="1.500" stroke-linejoin="round"/>`],
  earth: ['#E9E3F7', `<circle cx="32" cy="33" r="22" fill="#1F5FA8"/><path d="M17 24q5-9 15-8 3 6-3 10-4 7-11 4ZM38 36q9-4 13 4-1 8-9 10-6-3-4-14ZM20 43q6-2 8 4-2 6-7 4Z" fill="#3E9B5F"/>
    <circle cx="26" cy="32" r="2.200" fill="#FDF3C8"/><circle cx="38" cy="30" r="2.200" fill="#FDF3C8"/><path d="M27 39q6 5 12-1" fill="none" stroke="#FDF3C8" stroke-width="2.200" stroke-linecap="round"/>`],
  // The four steps of a game, for the first screen: draw, wake it up, prophesy, watch.
  draw: ['#FFF1C9', `<rect x="7" y="17" width="40" height="40" rx="5" fill="#fff" stroke="${INK}" stroke-width="2.500"/>${cells(11, 21, 7, 1.700, 4, [1, 6, 9, 10, 11])}
    <g transform="rotate(38 46 24)"><rect x="41.500" y="2" width="9" height="27" rx="2" fill="#E39B1C" stroke="${INK}" stroke-width="2.200"/><rect x="41.500" y="2" width="9" height="6" rx="2" fill="#F08AA0" stroke="${INK}" stroke-width="2.200"/>
    <path d="M41.500 29h9L46 37.500Z" fill="#F6D7B8" stroke="${INK}" stroke-width="2.200" stroke-linejoin="round"/><path d="M44.600 34.600h2.800L46 37.500Z" fill="${INK}"/></g>`],
  wake: ['#DDF3E4', `<rect x="6" y="8" width="38" height="38" rx="5" fill="#fff" stroke="${INK}" stroke-width="2.500"/>${cells(10, 12, 6.700, 1.700, 4, [2, 4, 5, 9, 15])}
    <circle cx="45" cy="45" r="14" fill="#1F7A45" stroke="#fff" stroke-width="3"/><path d="M41 38.500v13l11.500-6.500Z" fill="#fff" stroke="#fff" stroke-width="1.500" stroke-linejoin="round"/>
    <path d="M55 12l1.600 4 4 1.600-4 1.600-1.600 4-1.600-4-4-1.600 4-1.600Z" fill="#E39B1C"/>`],
  prophecy: ['#EDE3FA', `<path d="M16 57h32l-5-10H21Z" fill="#7A3E1D" stroke="${INK}" stroke-width="2.500" stroke-linejoin="round"/>
    <circle cx="32" cy="28" r="19" fill="#BFD6EE" stroke="${INK}" stroke-width="2.500"/>${cells(23, 19, 5, 1.600, 3, [1, 5, 6, 7, 3])}
    <path d="M19 22q3-8 11-10" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".8"/>
    <path d="M53 9l1.400 3.400 3.400 1.400-3.400 1.400L53 18.600l-1.400-3.400-3.400-1.400 3.400-1.400ZM10 40l1 2.500 2.500 1-2.500 1L10 47l-1-2.500-2.500-1 2.500-1Z" fill="#E39B1C"/>`],
  watch: ['#DCEBFA', `<rect x="6" y="6" width="52" height="52" rx="6" fill="#fff" stroke="${INK}" stroke-width="2.500"/>${cells(10, 10, 7, 1.800, 5, [2, 8, 10, 11, 12])}
    <path d="M30 50q10-2 14-12" fill="none" stroke="#1F7A45" stroke-width="3.200" stroke-linecap="round" stroke-dasharray="1 5.500"/><path d="M40.500 36.500l4-2 1.300 4.300" fill="none" stroke="#1F7A45" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    ${cells(42, 42, 4.200, 1.200, 3, [1, 5, 6, 7, 3])}`],
};
// The seven bars of a digit on a digital clock, top first: a top, b top right, c bottom right, d bottom, e bottom left,
// f top left, g middle; and the bars each digit lights. The game's four squares and age-door.js draw digits with them.
export const BARS = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
/** @type {Record<string, string>} digit → its bars */
export const DRAWN = { 0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };

export const SKETCH_NAMES = Object.keys(SKETCHES);
// A splash of paint in a team's colour, for the favourite-colour question.
/** @param {string} colour @returns {string} */
export const paintBlob = (colour) => `<svg class="sketch" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="16" fill="#FFF8EA"/>
  <path d="M33 9c7-1 9 6 15 8s9 7 7 14 3 11-3 17-11 2-17 6-14 1-18-6-7-9-3-17-1-11 4-16 8-5 15-6Z" fill="${colour}"/><circle cx="12" cy="14" r="3.500" fill="${colour}"/><circle cx="55" cy="52" r="2.600" fill="${colour}"/>
  <path d="M22 22q5-6 12-6" fill="none" stroke="#fff" stroke-width="3.200" stroke-linecap="round" opacity=".55"/></svg>`;
// With a label the drawing is read out; without one it is decoration next to words that already say it.
/** @param {string} name @param {string} [label] @returns {string} */
export function sketch(name, label = '') {
  const [paper, drawing] = SKETCHES[name] || SKETCHES.human;
  return `<svg class="sketch" viewBox="0 0 64 64" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}><rect width="64" height="64" rx="16" fill="${paper}"/>${drawing}</svg>`;
}
