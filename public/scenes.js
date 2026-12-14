// Pip, the game's character: a little creature, part alien, part ghost, part human.
const PIP = `<path d="M368 300 V262 A32 32 0 0 1 432 262 V300 L421.3 292 L410.7 300 L400 292 L389.3 300 L378.7 292 Z" fill="#EAF7F0"/>
    <path d="M386 233 L380 217 M414 233 L420 217" fill="none" stroke-linecap="round"/><circle cx="380" cy="215" r="5" fill="#3E9B5F"/><circle cx="420" cy="215" r="5" fill="#3E9B5F"/>
    <ellipse cx="388" cy="262" rx="5" ry="7" fill="#1E2A44" stroke="none"/><ellipse cx="412" cy="262" rx="5" ry="7" fill="#1E2A44" stroke="none"/>
    <path d="M391 279 Q400 286 409 279" fill="none" stroke-linecap="round"/>`;

// The body is white (#EAF7F0) unless a colour is given: orange for a bet that life continues, yellow for a bet that it dies out.
export function pipFace(label, body = '#EAF7F0') {
  return `<svg viewBox="352 204 96 102" role="img" aria-label="${label}"><g stroke="#1E2A44" stroke-width="4" stroke-linejoin="round">${PIP.replaceAll('#EAF7F0', body)}</g></svg>`;
}

// Santa brings Pip: the picture shown to players under 16.
export function christmasScene(label) {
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
export function planetScene(label) {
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
export function spaceship(label, pilot = true) {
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
export function homeScene(label) {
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
