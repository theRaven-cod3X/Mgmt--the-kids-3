// Tiny illustrated game covers. All shapes stay local and work without an icon font.
const shine = '<path fill="#ffeeba" d="M22 15q1 7 7 8-6 2-7 8-1-6-7-8 6-1 7-8M138 50q1 8 8 9-7 1-8 9-2-8-8-9 6-1 8-9"/><circle cx="45" cy="8" r="2" fill="white"/><circle cx="126" cy="20" r="2" fill="white"/>';
const eyes = '<g fill="#131d40"><ellipse cx="-8" cy="-2" rx="2.4" ry="3.3"/><ellipse cx="8" cy="-2" rx="2.4" ry="3.3"/><path d="M-4 3Q0 5 4 3Q0 13-4 3"/></g>';
const leaf = '<path fill="#aaf18e" stroke="#154e39" stroke-width="2.5" d="M0 13V0Q-16 0-17-13Q-2-14 0-1Q1-18 17-17Q17-2 0 0"/>';
const flower = '<g fill="#ff91b3" stroke="#52235a" stroke-width="2.5"><path d="M-9-13C-10-30 10-30 10-13C26-23 32-1 16 3C32 14 11 28 5 14C4 32-18 25-12 11C-31 16-30-8-16-5Q-24-20-9-13Z"/><circle r="13" fill="#ffda75"/></g>';
/** @type {Record<string,string>} */
const pictures = {
  falling: '<path fill="#1e6e5f" d="M0 74q38-27 90-7t70-3v26H0Z"/><path fill="#25876d" d="M0 85q88-28 160-5v10H0Z"/>' +
    '<g transform="translate(52 59) rotate(-17)">' + flower + '<g transform="scale(.7)">' + eyes + '</g></g>' +
    '<g transform="translate(105 69) rotate(15)">' + leaf + '</g><g transform="translate(92 24) rotate(16)"><rect x="-16" y="-16" width="32" height="32" fill="#ffd65d" stroke="#542f52" stroke-width="3" rx="11"/>' + eyes + '</g><path d="M69 4l-3 14m6 11-2 8" stroke="#fff" stroke-width="2" stroke-linecap="round"/>',
  beat: '<g stroke="#432448" stroke-width="3" stroke-linejoin="round"><path fill="#985335" d="M63 32C32 6 20 80 46 71L67 54M96 35C128 3 142 75 114 71L95 55"/><path fill="#d78a56" d="M53 39C36 27 58 13 61 19C55 5 77-1 82 10C98-2 110 17 104 23C125 30 110 44 106 44Q117 76 81 80Q39 79 53 39Z"/><path fill="#ffcc92" stroke="none" d="M63 62q0-12 17-12t17 12q-2 13-17 13T63 62Z"/><g fill="#291a36"><ellipse cx="68" cy="44" rx="2" ry="3"/><ellipse cx="92" cy="44" rx="2" ry="3"/><path d="M74 56Q80 52 86 56Q80 66 74 56Z"/></g><path d="M73 63q7 4 14 0q-7 20-14 0Z" fill="#ff7892"/></g>' +
    '<path fill="#ffda7c" d="M27 29V9l15-3v17a6 5 0 1 1-4-5v-6l-7 2v15a6 5 0 1 1-4-5M132 28V8l10 5v6l-6-3v12a6 5 0 1 1-4-5"/>',
  mail: '<circle cx="36" cy="53" r="23" fill="#f8856c"/><path fill="#c14d56" d="M16 43q12 22 42 17C47 89 6 74 16 43"/><circle cx="29" cy="44" r="6" fill="#da5b54"/><circle cx="127" cy="29" r="22" fill="#7adeff"/><path fill="#58c591" d="M109 20q4-10 15-11l12 6-12 14-7-6-8 7Zm12 19 14-9 10 8q-8 14-20 11Z"/><path d="M30 21Q78-2 79 45Q81 100 132 66" fill="none" stroke="#ffda7c" stroke-dasharray="4 5" stroke-width="3"/><g transform="rotate(-16 80 46)" stroke="#273455" stroke-width="2.5"><rect x="55" y="31" width="51" height="34" rx="6" fill="#fff2cb"/><path d="m57 34 24 16 23-16" fill="none"/><path fill="#ff6279" d="M81 42C73 31 65 47 81 55C98 45 89 32 81 42Z"/></g>',
  comet: '<ellipse cx="115" cy="65" rx="39" ry="16" stroke="#ffacbe" fill="#673b79" stroke-width="4"/><ellipse cx="115" cy="65" rx="23" ry="9" stroke="#fff" fill="#fc6594" stroke-width="4"/><path fill="#ff905d" d="M10 9q69 2 92 33l-20 23Q68 38 18 31l33 4Z"/><path fill="#ffdc68" d="M41 20q44 12 55 31L82 57Q74 37 41 20"/><g transform="translate(94 49) rotate(25)"><circle r="19" fill="#fff0b0" stroke="#f48940" stroke-width="4"/>' + eyes + '</g>',
  seed: Array.from({length: 7}, (_, x) => Array.from({length: 5}, (_, y) => {
    const on = ['0110110','1111111','0111110','0011100','0001000'][y][x] === '1';
    return '<rect width="14" height="14" rx="4" x="' + (21 + x*17) + '" y="' + (4+y*17) + '" fill="' + (on ? '#8de8b0' : '#c9ffe431') + '"/>';
  }).join('')).join('') + '<g transform="translate(79 45)"><circle r="21" fill="#fff7d9" stroke="#227056" stroke-width="3"/>' + leaf + '</g>',
};
/** Local artwork shared by the browser and the prerendered invitation cards.
 * @param {string} game */
export function coverSvg(game) {
  return '<svg viewBox="0 0 160 90">' + shine + (pictures[game] || '') + '</svg>';
}

/** @param {string} game */
export function cover(game) {
  const box = document.createElement('span');
  box.className = 'pa-art';
  box.setAttribute('aria-hidden', 'true');
  box.innerHTML = coverSvg(game);
  return box;
}
