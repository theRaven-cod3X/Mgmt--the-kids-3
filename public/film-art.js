// Seven original, self-contained pictures. Their story and controls live outside the drawing.
// Each position is in camera coordinates (960 × 540). Animated groups sit inside their static poses
// so even with CSS disabled the last frame still makes sense.
/** @typedef {'title'|'mars'|'earth'|'city'|'window'|'family'|'farewell'} FilmShot */

/** @param {number} count @param {(n: number) => string} paint */
const draw = (count, paint) => Array.from({ length: count }, (_, n) => paint(n)).join('');

// Fixed skies make the stars stay in place from shot to shot.
const sky = `<defs>
  <linearGradient id="fa-sky" x2=".28" y2="1">
    <stop stop-color="#0b1236"/><stop offset=".44" stop-color="#252059"/>
    <stop offset=".74" stop-color="#493482"/><stop offset="1" stop-color="#b465a2"/>
  </linearGradient>
  <radialGradient id="fa-violet"><stop stop-color="#9870fa" stop-opacity=".75"/><stop offset="1" stop-color="#7247ee" stop-opacity="0"/></radialGradient>
  <radialGradient id="fa-gold"><stop stop-color="#ffea9b"/><stop offset=".22" stop-color="#ffbf64" stop-opacity=".6"/><stop offset="1" stop-color="#ff8573" stop-opacity="0"/></radialGradient>
  <radialGradient id="fa-ice"><stop stop-color="#efffff"/><stop offset=".26" stop-color="#66eeff" stop-opacity=".6"/><stop offset="1" stop-color="#496cff" stop-opacity="0"/></radialGradient>
  <path id="fa-star" d="M0-15Q1-1 12 0Q1 1 0 15Q-1 1-12 0Q-1-1 0-15"/>
  <g id="fa-moon"><circle r="126" fill="url(#fa-gold)" opacity=".6"/><path d="M8-44A45 45 0 1 0 43 14A39 39 0 0 1 8-44" fill="#fff3ba"/></g>
  <g id="fa-heart">
    <path d="M0 21C-52-12-17-40 0-18C17-40 52-12 0 21Z" fill="#ff5371" stroke="#ffeccd" stroke-width="4"/>
    <ellipse cx="-12" cy="-12" rx="5" ry="4" fill="#ffebbc"/>
  </g>
  <g id="fa-beacon">
    <circle r="58" fill="url(#fa-gold)"/>
    <use href="#fa-star" fill="#fffbd2"/>
  </g>
</defs>
<path fill="url(#fa-sky)" d="M0 0H960V540H0z"/>
<ellipse cx="517" cy="228" rx="705" ry="180" transform="rotate(-21 517 228)" fill="url(#fa-violet)" opacity=".68"/>
<ellipse cx="215" cy="338" rx="380" ry="99" transform="rotate(-18 215 338)" fill="url(#fa-ice)" opacity=".12"/>
<g fill="#e9ddff">${draw(148, i => {
  const x = 14 + (193 * i + i * i * 19) % 932, y = 16 + (127 * i + i * i * 31 + 53) % 508;
  return i % 11 ? `<circle cx="${x}" cy="${y}" r="${[.8, 1, 1.4, 1.8][i % 4]}" opacity=".${4 + i % 6}"/>`
    : `<g transform="translate(${x} ${y}) scale(.${5 + i % 5})"><use class="fa-twinkle" href="#fa-star" style="animation-delay:-${i % 3}s"/></g>`;
})}</g>`;

// Pip's soft scalloped hem, antennae and smile are visible even in the smallest saucer.
const pip = `<g stroke="#191e4c" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
  <path d="M-15-26l-7-21M15-26l7-21" stroke="#fff"/>
  <circle cx="-22" cy="-47" r="6" fill="#75efbe"/><circle cx="22" cy="-47" r="6" fill="#75efbe"/>
  <path d="M-34 34V0a34 34 0 0 1 68 0v34l-13-9-14 10-14-10-14 10z" fill="#fff"/>
  <g class="fa-eyes" fill="#191e4c" stroke="none"><ellipse cx="-12" rx="4.8" ry="7"/><ellipse cx="12" rx="4.8" ry="7"/></g>
  <path d="M-8 13q8 8 16 0" fill="none" stroke-width="3"/>
  <path d="M-25 9h6m38 0h6" stroke="#ffafa8" stroke-width="5"/>
</g>`;

/** @param {string} crew */
const hull = crew => `<g class="fa-hover">
  <ellipse rx="146" ry="115" fill="url(#fa-ice)" opacity=".32"/>
  <g stroke="#111943" stroke-width="4">
    <ellipse cy="28" rx="62" ry="25" fill="#3c4194"/>
    <ellipse cy="45" rx="37" ry="10" fill="#88eeff"/>
    <ellipse cy="11" rx="97" ry="29" fill="#d95a59"/>
    <path d="M-93 5Q-78 31 0 32T93 5Q75 40 0 40T-93 5" fill="#8f3555" stroke="none"/>
    <ellipse cy="3" rx="95" ry="22" fill="#fff5d9"/>
    <path d="M-62 0a62 62 0 0 1 124 0q-57 18-124 0Z" fill="#67b6da" stroke="#212965"/>
    <path d="M-55-1a55 55 0 0 1 110 0q-58 13-110 0Z" fill="#2f589a" stroke="none"/>
  </g>
  ${crew}
  <path d="M-64 0Q0 21 64 0v10Q0 29-64 10Z" fill="#cbc5e8" stroke="#1b2451" stroke-width="3"/>
  <path d="M-51-15q4-18 17-26" stroke="#d9ffff" fill="none" stroke-width="6" stroke-linecap="round"/>
  <g fill="#ffef93">${draw(5, i => `<circle class="fa-port" cx="${(i - 2) * 34}" cy="${[21,27,30,27,21][i]}" r="4.8" style="animation-delay:${i * 160}ms"/>`)}</g>
  <ellipse cy="56" rx="88" ry="18" fill="url(#fa-ice)" opacity=".8"/>
</g>`;
const ship = hull(`<g transform="translate(0 -14) scale(.8)">${pip}</g>`);

// Pip steps out of the saucer to say thank you: little mittens, a bow, a wave and hearts that rise.
// The resting pose (arm up, hearts above) reads as a thank-you even without animation.
const thankful = `<g class="fa-float-in"><g class="fa-hover">
  <circle r="92" fill="url(#fa-gold)" opacity=".55"/>
  <g class="fa-bow">
    <g stroke="#191e4c" stroke-width="4" stroke-linecap="round">
      <path d="M-31 12q-15 6-19 18" fill="none" stroke="#fff" stroke-width="9"/>
      <circle cx="-50" cy="31" r="8" fill="#fff"/>
      <g class="fa-wave">
        <path d="M31 6q18-6 24-26" fill="none" stroke="#fff" stroke-width="9"/>
        <circle cx="56" cy="-24" r="8" fill="#fff"/>
      </g>
    </g>
    ${pip}
    <g class="fa-bow-eyes" fill="none" stroke="#191e4c" stroke-width="3.5" stroke-linecap="round" opacity="0">
      <path d="M-17 0q5-6 10 0M7 0q5-6 10 0"/>
    </g>
  </g>
  ${[[-24,-76,.46],[22,-100,.58],[-4,-136,.38]].map(([x, y, size], i) => `<g transform="translate(${x} ${y}) scale(${size})">
    <g class="fa-rise" style="animation-delay:${2300 + i * 700}ms"><use href="#fa-heart"/></g>
  </g>`).join('')}
</g></g>`;

// Life cells light up from the edges of a heart.
function title() {
  const rows = ['01100110', '11111111', '11111111', '01111110', '00111100', '00011000'];
  return `<defs>
    <linearGradient id="fa-glass" x2="0" y2="1">
      <stop stop-color="#fff" stop-opacity=".36"/><stop offset=".48" stop-color="#fff" stop-opacity="0"/>
      <stop offset="1" stop-color="#822561" stop-opacity=".17"/>
    </linearGradient>
    <g id="fa-tile"><rect width="48" height="48" rx="11"/><rect width="48" height="48" rx="11" fill="url(#fa-glass)"/></g>
  </defs>
    <ellipse cx="480" cy="270" rx="440" ry="355" fill="url(#fa-violet)"/>
    <g transform="translate(480 275) rotate(-17)">
      <ellipse rx="351" ry="102" fill="none" stroke="#c5a5ff" stroke-width="2" opacity=".46" stroke-dasharray="3 8"/>
      <ellipse rx="402" ry="126" fill="none" stroke="#b5acff" opacity=".23"/>
      <g transform="scale(1 .29)">
        <g class="fa-orbit" transform="translate(-351 0)" style="animation-delay:-5s"><g transform="scale(1 3.45)">
          <circle r="42" fill="url(#fa-gold)"/><circle r="8" fill="#ffe38d"/>
        </g></g>
        <g class="fa-orbit" transform="translate(286 -200)" style="animation-delay:-9s"><g transform="scale(1 3.45)">
          <circle r="42" fill="url(#fa-ice)"/><circle r="11" fill="#7ae9df"/>
        </g></g>
      </g>
    </g>
    <g transform="translate(480 250)">
      ${rows.map((row, y) => draw(row.length, x => row[x] === '0' ? '' :
        `<g transform="translate(${(x-4)*54+3} ${(y-3)*54+3})"><use class="fa-cell" href="#fa-tile"
         fill="${['#ffe69f','#ffb984','#ff907b','#f67588','#e065af','#c478ef'][y]}" style="animation-delay:${(x + y) * 85}ms"/></g>`)).join('')}
      <g transform="translate(0 6) scale(2.4)"><g class="fa-hello"><g class="fa-hover">${pip}</g></g></g>
      <g fill="#fffbd2"><use href="#fa-star" x="-239" y="-109"/><use href="#fa-star" x="125" y="115"/></g>
    </g>`;
}

function mars() {
  return `<defs>
    <linearGradient id="fa-mars" x2="0" y2="1"><stop stop-color="#ffbf81"/><stop offset=".19" stop-color="#f58066"/><stop offset="1" stop-color="#842d59"/></linearGradient>
  </defs>
  <g transform="translate(153 126) rotate(-24)">
    <circle r="44" fill="#9965cc"/><path d="M-7-43a44 44 0 0 1 23 84C-20 34-28-23-7-43" fill="#d695cd"/>
    <path d="M-42-9C-150 19 160 19 42-9" fill="none" stroke="#ffde9a" stroke-width="6"/>
  </g>
  <ellipse cx="506" cy="364" rx="650" ry="146" fill="url(#fa-gold)" opacity=".86"/>
  <path d="M-10 410Q451 165 970 410V560H-10Z" fill="url(#fa-mars)" stroke="#ffdd9e" stroke-width="6"/>
  <path d="M0 450L136 348 185 346 212 330 231 338 290 301 319 302 399 363 518 379 653 361 664 337 747 344 781 318 850 332 960 402V540H0Z" fill="#e46856"/>
  <path d="M0 484L125 418 209 396 302 329 391 366 330 369 274 411 331 409 574 382 748 372 786 333 819 377 960 420V540H0Z" fill="#be4d55"/>
  <path d="M0 482Q217 439 445 466T960 440V540H0Z" fill="#8b395e"/>
  <ellipse class="fa-shadow" cx="473" cy="409" rx="107" ry="12" fill="#722c55" opacity=".59"/>
  <g transform="translate(475 405)">
    <ellipse class="fa-liftoff" rx="182" ry="47" fill="url(#fa-ice)" opacity="0"/>
    <g class="fa-dust" opacity="0" fill="#ffba7d">
      <path d="M-183 0q1-18 25-12q12-43 45-23q41-19 69 35M35 0q23-19 43-16q32-34 51-3q28-12 41 19"/>
      <path d="M-234-34h79m-43 43h77m241-55h49m-25 34h80" stroke="#ffe0a6" stroke-width="4" stroke-linecap="round"/>
    </g>
  </g>
  <g fill="#703264">${draw(17, i => `<path transform="translate(${170 + i * 38} ${422 + (i * 13 + i * i * 5) % 70}) scale(.${3 + i % 7})" d="M-21 0l11-6 14-1 16 7Z"/>`)}</g>
  <g fill="#481f50"><path d="M0 401l95-51 26 6 22 101 111 42 110 41H0ZM960 325l-75 56-23 84-72 7-131 68H960Z"/></g>
  <path d="M97 354l24 2 22 101 111 42-126-24ZM885 381L862 465 790 472 888 481Z" fill="#f27f6c"/>
  <g transform="translate(475 214) scale(1.75)"><g class="fa-launch">${ship}</g></g>`;
}

function earth() {
  return `<defs>
    <clipPath id="fa-earth"><circle r="222"/></clipPath>
    <radialGradient id="fa-sea" cx=".28" cy=".27" r=".75"><stop stop-color="#4cdbe4"/><stop offset=".5" stop-color="#218cce"/><stop offset="1" stop-color="#292e92"/></radialGradient>
  </defs>
  <g transform="translate(704 270)"><g class="fa-approach">
    <circle r="340" fill="url(#fa-ice)"/>
    <circle r="222" fill="url(#fa-sea)" stroke="#86edff" stroke-width="7"/>
    <g clip-path="url(#fa-earth)">
      <g fill="#7adb99">
        <path d="M-224-65l65-80 46-5 16-29 85-22 8 35-41 26-11 38-41 26-42 5-9 37 31 23-5 18-43-32-14-40Z"/>
        <path d="M-124 7l45-17 11 19 43 19-4 40-28 21-33 79 3 19-30-26 9-64-23-38Z"/>
        <path d="M247-118L118-207 54-143 22-140 31-119 14-99 54-84 47-66 16-71-17-23-8 26 42 22 68 114 99 97 113 37 142-19 118-23 93-62 116-62 152-29 155 2 177 7 180-29 218-48Z"/>
      </g>
      <g class="fa-clouds" fill="none" stroke="#fffbee" stroke-linecap="round" opacity=".8">
        <path d="M-252-139q74-19 167 20t188-13M-73 115q77 44 174 5t143 4M-175 5q28 25 57 24" stroke-width="12"/>
        <path d="M-213-123q51-5 102 21M-191 88q48 34 90 38M-49 140q65 23 147-1M59-57q70 12 115-27" stroke-width="5"/>
      </g>
      <path d="M147-203C202 11 19 195-197 118L-47 252 260 219 289-91Z" fill="#231266" opacity=".51"/>
      <path d="M-220-33A222 222 0 0 1 78-209" stroke="#dbfffe" stroke-width="19" opacity=".5" fill="none"/>
    </g>
    <g transform="translate(47 -107)">
      <g class="fa-signal">
        <circle class="fa-echo" r="36" fill="none" stroke="#fffbd2" stroke-width="3" opacity="0"/>
        <use href="#fa-beacon"/>
      </g>
    </g>
  </g></g>
  <g transform="translate(224 242) scale(1.32)"><g class="fa-travel">
    <path class="fa-stream" d="M-380 45L0 40M-480 69L-40 42M-420 22L-39 39" stroke="#83deff" stroke-width="3" stroke-linecap="round"/>
    ${ship}
  </g></g>`;
}

// An unnamed city. Three cut-paper layers move at different speeds as the ship drifts past.
function town() {
  const towers = [96, 142, 47, 74, 124, 54, 65, 87, 67, 109, 60, 94, 44];
  return `<defs>
    <linearGradient id="fa-dawn" x2="0" y2="1"><stop stop-color="#f083b1" stop-opacity="0"/><stop offset="1" stop-color="#ffab70"/></linearGradient>
    <g id="fa-fir"><path d="M-5 0v-22h-30l18-31h-11l16-30h-8l20-48 20 48h-8l16 30H17l18 31H5V0Z"/></g>
  </defs>
  <path d="M0 104H960V430H0Z" fill="url(#fa-dawn)"/>
  <use href="#fa-moon" x="143" y="106"/>
  <path class="fa-clouds" fill="#f3a5cc" opacity=".27" d="M52 201h339l-94-12-26-12-43 5-27-5-61 16ZM674 135h205l-54-7-26-11-49 10ZM439 235h430l-112-12-69 4-49-12-57 8Z"/>
  <g class="fa-hills">
    <path d="M-100 329L71 261 168 289 255 256 361 281 509 242 661 306 772 270 846 282 1060 208V446H-100Z" fill="#914c93"/>
    <path d="M-100 318L104 277 151 316 386 283 528 333 688 301 792 308 908 267 1060 257V455H-100Z" fill="#6a4283"/>
    <path fill="#523578" d="M-70 402${draw(32,i => `V${372 - towers[i % 13] / 2}l17 -${i%7===1 ? 83 : 15} 18 ${i%7===1 ? 83 : 15}`)}V430H-70Z"/>
  </g>
  <g class="fa-roofs">
    <g transform="translate(763 248)">
      <path d="M-35 177V-2H35V177" fill="#302458"/>
      <path d="M-24 150V-2H25V150" fill="#593567"/>
      <path d="M-46 0v-10h10L0-108 36-10h10V0Z" fill="#241e50"/>
      <path d="M-36-10L0-108-7-10" fill="#563073"/>
      <path d="M0-94v-39" stroke="#241e50" stroke-width="4"/><circle cy="-128" r="5" fill="#ffda84"/>
      <use class="fa-signal" href="#fa-beacon" y="-128"/>
      <circle cy="36" r="19" fill="#ffe6aa"/>
      <path d="M0 22v14l9 5" fill="none" stroke="#5b376a" stroke-width="3" stroke-linecap="round"/>
      <path d="M-11 71v49M0 71v49M11 71v49" stroke="#ffa478" stroke-width="5"/>
    </g>
    ${draw(14, i => `<g transform="translate(${i * 97 - 190} ${468-towers[i%13]})">
      <path d="M0 0H98V230H0Z" fill="${['#422a69','#30275e','#492d68'][i%3]}"/>
      <path d="M0 0h98M22-12V-44" stroke="#282150" stroke-width="9"/>
      <path d="M-5 0L42 -${i%4===0 ? 75 : 34} 103 0Z" fill="#241f4f"/>
      <path d="M-6 0L42 -${i%4===0 ? 75 : 34}" stroke="#c66b98" stroke-width="3"/>
      ${draw(12, j => `<rect x="${13+(j%3)*29}" y="${14+Math.floor(j/3)*36}" width="12" height="19" rx="4" fill="${['#ffcc7b','#eb9376','#201b4c','#201b4c','#feebac'][(i+j*3)%5]}"/>`)}
      <circle class="fa-lantern" cx="48" cy="24" r="42" fill="url(#fa-gold)" opacity=".28" style="animation-delay:${i * .24}s"/>
    </g>`)}
  </g>
  <g class="fa-near" fill="#13163b">
    <path d="M-310 458l120-40 176 81 142-72 183 75 153-28 173 62 202-96 86 31 230-61V610H-310Z"/>
    ${draw(15, i => `<use href="#fa-fir" transform="translate(${i * 99-229} 567) scale(${[1.4,.8,1.62,1.1,.7,.64,.9,.42][i%8]})"/>`)}
  </g>`;
}

function city() {
  return `${town()}
    <g transform="translate(474 193) scale(1.13)"><g class="fa-glide">
      <path class="fa-wake-trail" d="M-330 18Q-156 62-19 45" stroke="#bcfaff" fill="none" stroke-dasharray="2 12" stroke-linecap="round" stroke-width="3"/>
      ${ship}
    </g></g>`;
}

// The warm rectangle picked out of the dozens of little windows below.
function windowLight() {
  return `${town()}
  <g class="fa-window">
    <path d="M450-60H1040V606H450Z" fill="#30265c"/>
    <path d="M455-60H508V606H455Z" fill="#473673"/>
    <path d="M455-60V606" stroke="#b36195" stroke-width="10"/>
    ${draw(8,i=>`<path d="M${[510,859,555,916][i%4]} ${i*69+32}h38" stroke="#764176" stroke-width="18" opacity=".44"/>`)}
    <rect x="559" y="60" width="337" height="394" rx="14" fill="#141b42"/>
    <rect x="569" y="63" width="318" height="354" rx="10" fill="#ffc16b"/>
    <ellipse class="fa-light-up" cx="716" cy="210" rx="458" ry="385" fill="url(#fa-gold)" opacity=".74"/>
    <path d="M585 334L864 87V178L585 412M653 399L862 200V232L691 399Z" opacity=".25" fill="#fff5c3"/>
    <path d="M575 65Q604 231 700 65M876 65Q855 244 737 65M565 65V410H635Q628 322 591 256Q677 197 651 65M890 65V410H817Q819 314 869 256Q777 197 800 65Z" fill="#d55b66"/>
    <g stroke="#613555" stroke-width="14" fill="none">
      <rect x="573" y="60" width="312" height="353" rx="9"/>
      <path d="M725 64V412M575 249H884"/>
    </g>
    <path d="M542 406h373v30H542Z" fill="#805076"/><path d="M540 405h377" stroke="#ffe0a0" stroke-width="11"/>
    <path d="M572 354h69l-11 49h-47Z" fill="#853f59"/>
    <path d="M605 354Q562 361 563 314Q593 313 609 341Q603 309 631 282Q647 318 621 350Q627 328 666 331Q656 359 605 354" fill="#4a5162"/>
    <g transform="translate(779 318)"><g class="fa-knock">
      <path d="M-43-4Q-26 8 0 25Q29 5 41-4Q29-45 0-19Q-20-45-43-4Z" fill="#ff7459"/>
      <ellipse cx="-15" cy="-13" rx="7" ry="5" fill="#ffdfaa"/>
    </g></g>
    <use class="fa-note" href="#fa-beacon" opacity="0"/>
  </g>
  <g transform="translate(301 244) scale(1.55)"><g class="fa-arrive">${ship}</g></g>`;
}

// The opening heart returns as seven lights, one for each of the dedications.
// The saucer drifts off to wait while Pip floats in front of the city, bows and waves thank you.
function farewell() {
  const lights = [[-79,28], [-108,-40], [-53,-86], [53,-86], [108,-40], [79,28], [0,97]];
  return `${town()}
    <path class="fa-trail" d="M93 481Q375 286 744 83" stroke="#ffefaf" fill="none" stroke-width="4" stroke-linecap="round" stroke-dasharray="1 17"/>
    <g transform="translate(440 148)">
      <path class="fa-constellation" d="M0 97Q-52 58-79 28T-108-40Q-102-84-53-86Q-19-84 0-51Q19-84 53-86Q102-84 108-40Q106-2 79 28Q52 58 0 97"
        fill="none" stroke="#ffe0ab" stroke-width="3" opacity=".8" pathLength="1"/>
      ${lights.map(([x, y], i) => `<g transform="translate(${x} ${y})">
        <g class="fa-dedication" style="animation-delay:${1950 + 300 * i}ms"><use href="#fa-beacon"/></g>
      </g>`).join('')}
    </g>
    <g transform="translate(674 117) scale(.5)"><g class="fa-depart">${hull('')}</g></g>
    <g class="fa-twinkle" fill="#ffffdd"><use href="#fa-star" x="620" y="172"/><use href="#fa-star" x="410" y="291"/></g>
    <g transform="translate(236 222) scale(1.45)">${thankful}</g>`;
}

// A pair of toy-like figures sitting shoulder to shoulder, with room on the rug for Bonnie.
/** @param {boolean} longHair */
function sitter(longHair) {
  const wool = longHair ? '#e85562' : '#3270b5';
  return `<g transform="translate(${longHair ? 739 : 603} 249)">
    ${longHair ? '<rect x="-55" y="-56" width="110" height="136" rx="50" fill="#6a3142"/>' : ''}
    <path d="M-21 98l-8 80M22 98l8 80" stroke-linecap="round" stroke-width="35" stroke="#382853"/>
    <path d="M-23 169Q-67 162-56 191h43Z M17 169Q66 162 56 191H13Z" fill="#fff1d2"/>
    <rect x="-52" y="31" width="104" height="87" rx="26" fill="${wool}"/>
    <path d="M-40 61Q-74 103-24 104M40 61Q70 103 24 104" stroke="${wool}" stroke-linecap="round" stroke-width="26" fill="none"/>
    <path d="M-30 98H29" stroke="#332452" stroke-width="24" stroke-linecap="round" opacity=".3"/>
    <path d="M-22 98h6m29 0h8" stroke="#ffc792" stroke-width="24" stroke-linecap="round"/>
    <g class="fa-smile" style="animation-delay:${longHair ? 5.2 : 3.2}s">
      <circle r="48" fill="#ffce9d"/>
      <path d="${longHair ? 'M-48 5Q-28-30 3-37Q18-8 49-2Q60-58 0-58Q-54-56-48 5' : 'M-46 0Q-39-29-22-29Q-3-18 25-35Q42-27 47-5Q49-54 15-52L6-60Q0-54-18-53Q-64-51-46 0'}" fill="${longHair ? '#6a3142' : '#422038'}"/>
      <path d="M-24 2q6-10 12 0M12 2q6-10 12 0M-10 17q10 10 20 0" fill="none" stroke="#39213a" stroke-linecap="round" stroke-width="4"/>
      <path d="M-34 12h10M24 12h10" stroke="#f08c76" stroke-linecap="round" stroke-width="10"/>
    </g>
  </g>`;
}

const puppy = `<g transform="translate(299 459)"><g class="fa-land">
  <path class="fa-tail" d="M-50-47Q-91-58-86-96Q-42-87-50-47Z" fill="#e69f52"/>
  <path d="M-42-35v27M-17-35v31M18-35v31M43-35v28" stroke="#d5894c" stroke-width="18" stroke-linecap="round"/>
  <ellipse cy="-44" rx="65" ry="33" fill="#fabc68"/>
  <path d="M-51-62q27-25 46-8q-5 41-46 8" fill="#cf7a48"/>
  <g transform="translate(58 -86)"><g class="fa-nod">
    <circle r="40" fill="#ffbe72"/>
    <path d="M-13-36Q-59-46-55 12Q-24 29-13-36" fill="#904338"/>
    <path d="M-16 21Q8 38 27 26" stroke="#c83756" stroke-width="12" fill="none"/>
    <circle cx="7" cy="33" r="8" fill="#ffe67d"/>
    <path d="M35 10v12q3 19 14 4V10" fill="#ff8f87" stroke="#6b3540" stroke-width="3"/>
    <ellipse cx="37" cy="5" rx="31" ry="19" fill="#fff1c8"/>
    <ellipse cx="59" cy="-4" rx="11" ry="9" fill="#271c3c"/>
    <circle cx="14" cy="-14" r="6" fill="#271c3c"/><circle cx="16" cy="-16" r="2" fill="#fff"/>
    <path d="M32 8q7 12 20 9" fill="none" stroke="#271c3c" stroke-width="3" stroke-linecap="round"/>
  </g></g>
</g></g>`;

// Three gifts travel together to Dad. One stays, one goes to Mom, one to Bonnie.
// The outer translations are the final poses, also used in the still illustration.
function gifts() {
  return draw(3, i => `<g transform="translate(${[392,589,754][i]} ${i ? 145 : 304})">
    <g class="${['fa-to-bonnie','fa-to-dad','fa-to-mom'][i]}">
      <g class="fa-love" style="animation-delay:${2100 + i * 320}ms; --fa-from:${220 - (527 + i * 62)}px">
        <g class="fa-beat">
          <circle r="65" fill="url(#fa-gold)" opacity=".6"/>
          <use href="#fa-heart"/>
        </g>
      </g>
    </g>
  </g>`);
}

function family() {
  return `<defs><clipPath id="fa-pane"><rect x="61" y="47" width="310" height="242" rx="13"/></clipPath></defs>
  <rect width="960" height="461" fill="#513768"/>
  <path d="M0 439H960V540H0Z" fill="#b76360"/>
  <path d="M0 437H960" stroke-width="14" stroke="#e89871"/>
  <rect x="52" y="38" width="328" height="260" rx="18" fill="#f2bc86"/>
  <g clip-path="url(#fa-pane)"><g transform="translate(87 41) scale(.5)">
    <path d="M-70 0H690V530H-70Z" fill="url(#fa-sky)"/>${town()}
  </g></g>
  <path d="M214 50V290M60 155H373" stroke-width="11" stroke="#f2bc86"/>
  <path d="M54 26V327H127Q116 259 76 189Q151 153 126 26M381 26V327H308Q321 259 363 189Q288 153 309 26" fill="#b34b68"/>
  <path d="M26 27H401" stroke="#40234d" stroke-width="14" stroke-linecap="round"/>
  <ellipse cx="646" cy="140" rx="427" ry="412" fill="url(#fa-gold)" opacity=".86"/>
  <g class="fa-lamp">
    <path d="M668 0v48" stroke="#281d49" stroke-width="6"/><circle cx="668" cy="74" r="21" fill="#fff6c1"/>
    <path d="M637 43h62l31 40H606Z" fill="#f7943f"/><path d="M606 83H730" stroke="#ffe590" stroke-width="5"/>
  </g>
  <ellipse cx="678" cy="454" rx="254" ry="19" fill="#803e54"/>
  <rect x="467" y="247" width="410" height="178" rx="38" fill="#c1603b"/>
  <rect x="486" y="260" width="367" height="124" rx="28" fill="#e78942"/>
  <rect x="475" y="345" width="390" height="56" rx="26" fill="#ffb751"/>
  <rect x="436" y="312" width="80" height="134" rx="32" fill="#f49943"/>
  <rect x="825" y="312" width="78" height="134" rx="32" fill="#f49943"/>
  ${sitter(false)}${sitter(true)}
  <ellipse cx="308" cy="471" rx="229" ry="45" fill="#623258"/>
  <ellipse cx="308" cy="471" rx="192" ry="33" fill="#b9425d" stroke="#ef9967" stroke-width="5"/>
  <ellipse class="fa-rug" cx="308" cy="455" rx="102" ry="16" fill="#642752" opacity=".6"/>
  <g transform="translate(190 202) scale(1.22)"><g class="fa-enter"><g class="fa-hover">${pip}</g></g></g>
  ${puppy}
  <g transform="translate(118 462)">
    <ellipse cy="24" rx="70" ry="9" fill="#50294e" opacity=".63"/>
    <path d="M-50-14H50L63 24H-63Z" fill="#417ba5" stroke="#312d59" stroke-width="4" stroke-linejoin="round"/>
    <ellipse cy="-14" rx="51" ry="7" fill="#373559" stroke="#a9efde" stroke-width="5"/>
    <text y="17" text-anchor="middle" fill="#fff8d8" font-family="system-ui, sans-serif" font-size="24" font-weight="700">Bonnie</text>
  </g>
  ${gifts()}`;
}

const shots = { title, mars, earth, city, window: windowLight, family, farewell };
let frame = 0;
/** @param {FilmShot} shot */
export function filmArt(shot) {
  // Adjacent shots can overlap briefly during a dissolve. Keep paint servers inside each frame.
  const key = `fa${++frame}-`;
  const content = (sky + shots[shot]()).replaceAll('id="fa-', 'id="' + key).replaceAll('#fa-', '#' + key);
  return `<svg class="film-art fa-${shot}" aria-hidden="true" focusable="false" viewBox="0 0 960 540" preserveAspectRatio="xMidYMid slice">${content}</svg>`;
}
