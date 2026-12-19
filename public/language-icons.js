// The visible language names label the controls. These little voices are decorative.
// One shared palette per group. The motifs come from Pip’s story, not from countries.
import { LANGUAGE_GROUPS } from './config.js';

const ink = '#292149';
const cream = '#fff9eb';
const gold = '#ffcb68';

/** @param {string} drawing */
function frame(drawing) {
  return '<svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true" focusable="false" ' +
    'pointer-events="none" stroke-linejoin="round" stroke-linecap="round">' + drawing + '</svg>';
}

/** @param {string} paper @param {string} accent @param {string} art */
function medal(paper, accent, art) {
  return frame('<circle cx="24" cy="25" r="21.5" fill="' + accent + '" stroke="' + ink + '" stroke-width="2"/>' +
    '<circle cx="24" cy="23" r="21" fill="' + paper + '" stroke="' + ink + '" stroke-width="2"/>' +
    '<path d="M8 19Q11 8 23 7" fill="none" stroke="' + cream + '" stroke-width="2.5"/>' +
    '<g fill="' + accent + '" stroke="' + ink + '" stroke-width="2.2">' + art + '</g>');
}

/** @param {string} paper @param {string} voice */
function bubble(paper, voice) {
  return frame('<path d="M23 3C9 3 2 10 2 21Q2 32 12 37L9 44Q14 44 24 40C39 40 46 32 46 21S38 3 23 3Z" ' +
    'stroke="' + ink + '" stroke-width="2.2" fill="' + paper + '"/>' +
    '<path d="M8 16Q11 9 19 8" stroke="' + cream + '" stroke-width="2.6" fill="none"/>' +
    voice + '<path d="M39 1.5Q40 7 45 8Q40 9 39 15Q38 9 33 8Q38 7 39 1.5Z" fill="' + gold +
    '" stroke="' + ink + '" stroke-width="1.7"/>');
}

// Music, a constellation, a heart, a book, an orbit, a kite, a rocket, a moon,
// cells, a flower, a paper plane, a present and a paw, in the order of the menu.
/** @type {Record<string, [string, string, string]>} */
const groups = {
  Germanic: ['#e5d9ff', '#9975da',
    '<path d="M19 30V15l15-4v15M19 20l15-4"/><ellipse cx="15" cy="31" rx="4.8" ry="3.9"/><ellipse cx="30" cy="27" rx="4.8" ry="3.9"/>'],
  Slavic: ['#d3eaff', '#759bdc',
    '<path fill="none" d="M12 25L21 14L34 20L26 33"/><circle cx="12" cy="25" r="3.3"/><circle cx="21" cy="14" r="3.3"/>' +
    '<circle cx="26" cy="33" r="3.3"/><path fill="#ffcf78" d="M34 12Q35 19 41 20Q35 21 34 28Q33 21 27 20Q33 19 34 12Z"/>'],
  Romance: ['#ffdcdd', '#fe8198',
    '<path d="M24 36C-4 18 17 6 24 17C31 6 52 18 24 36Z"/><path d="M15 20Q15 17 18 17" stroke="#fff9eb" fill="none"/>'],
  'East Asian': ['#f5dafa', '#ca8ad8',
    '<path d="M10 16Q17 14 24 18Q31 14 38 16V33Q30 31 24 35Q18 31 10 33Z"/>' +
    '<path fill="#fff9eb" d="M13 12Q20 12 24 17Q28 12 35 12V28Q29 28 24 32Q19 28 13 28ZM24 17V32"/>'],
  Semitic: ['#ffe6b7', '#efa24d',
    '<circle cx="24" cy="23" r="11"/><path d="M13 21C0 33 14 35 31 25S42 11 33 15" fill="none"/><circle cx="22" cy="18" r="2" fill="#fff9eb" stroke="none"/>'],
  'Southeast Asian': ['#c5f3ed', '#52bfb5',
    '<path d="M24 9L36 18L24 33L12 18ZM12 18H36M24 9V33"/><path fill="#fff9eb" d="M24 9V18H12ZM24 18V33L36 18Z"/>' +
    '<path d="M24 33Q24 39 17 36" fill="none"/>'],
  Turkic: ['#ffddc6', '#f99166',
    '<path d="M21 20Q12 18 10 26L18 25M27 27Q29 36 21 38L22 30M19 29L12 36"/>' +
    '<path fill="#fff9eb" d="M15 23Q24 9 36 11Q38 23 24 32Z"/><circle cx="28" cy="19" r="3.5"/>'],
  Hellenic: ['#dcdfff', '#959bea',
    '<path d="M21 10A13 13 0 1 0 36 28Q18 30 21 10Z"/><path fill="#ffcf78" d="M31 11Q32 17 37 18Q32 19 31 25Q30 19 25 18Q30 17 31 11Z"/>'],
  Uralic: ['#d6f1ff', '#73bde5',
    '<rect x="12" y="12" width="10" height="10" rx="3"/><rect x="12" y="25" width="10" height="10" rx="3"/>' +
    '<rect x="25" y="25" width="10" height="10" rx="3"/><path fill="#ffcf78" d="M31 9l6 7-6 7-6-7Z"/>'],
  'Indo-Iranian': ['#ffe1db', '#f69aa9',
    '<path d="M24 15C30 5 38 13 32 20C43 23 39 33 30 30C30 41 18 41 18 30C9 33 5 23 16 20C10 13 18 5 24 15Z"/>' +
    '<circle cx="24" cy="23" r="5" fill="#ffcf78"/>'],
  Africa: ['#fff0b8', '#e9ac42',
    '<path d="M10 21L37 11L30 35L23 29L18 35L17 25Z"/><path d="M17 25L37 11L21 27L30 35" fill="#fff9eb"/>'],
  Austronesian: ['#cfeaff', '#7bace0',
    '<path fill="#fff9eb" d="M24 18C7 17 16 3 24 18C32 3 41 17 24 18Z"/><path d="M13 23H35V35H13Z"/>' +
    '<rect x="11" y="18" width="26" height="6" rx="2"/><path fill="#ffcf78" d="M21 18H27V35H21Z"/>'],
  Animal: ['#f1e2ff', '#ae8adb',
    '<path d="M24 23C17 23 10 36 20 35Q24 33 28 35C38 36 31 23 24 23Z"/>' +
    '<ellipse cx="13" cy="21" rx="3" ry="4"/><ellipse cx="20" cy="15" rx="3" ry="4"/><ellipse cx="28" cy="15" rx="3" ry="4"/><ellipse cx="35" cy="21" rx="3" ry="4"/>'],
};

const eyes = '<path d="M18 22v1m11-1v1" stroke-width="3.6"/>';
/** @type {Record<string, string>} */
const animals = {
  cat: '<path fill="#ffbf78" d="M11 22V10L19 15Q23 13 28 15L36 10V22C41 37 6 37 11 22Z"/>' + eyes +
    '<path d="M21 27q2 3 5 0M9 24l5 1M9 29l5-2M38 24l-5 1M38 29l-5-2"/>',
  dog: '<rect x="11" y="12" width="25" height="21" rx="10" fill="#fff2d6"/>' +
    '<path fill="#c87e58" d="M18 13C12 8 4 22 9 25Q15 26 18 13M29 13C35 8 43 22 38 25Q32 26 29 13"/>' + eyes +
    '<path fill="#fd9c99" d="M20 27V30a3.5 4 0 0 0 7 0V27Z"/><path fill="#292149" d="M21 26h5l-2.5 2Z"/>',
  snake: '<path fill="#8ad6bd" d="M10 31Q19 28 16 22C11 9 37 8 36 21Q36 27 25 26Q22 34 10 31Z"/>' +
    '<path d="M22 19v1m9-1v1" stroke-width="3.6"/><path d="M29 26v4l-3 3m3-3 3 3" stroke="#aa355e"/>',
  mouse: '<path fill="#aa9bde" d="M11 24A7 7 0 1 1 20 15Q24 14 28 15A7 7 0 1 1 37 24C35 36 13 36 11 24Z"/>' +
    '<path d="M13 16v1m21-1v1" stroke="#ffb6bf" stroke-width="5"/>' + eyes + '<ellipse cx="23.5" cy="28" rx="3" ry="2.3" fill="#ffb6bf"/>',
};

// Hand-lettered outlines stay legible on a device missing a script’s fonts.
// Each native name, with the correct language and direction, belongs beside its mark.
/** @type {Record<string, string>} */
const letters = {
  en: 'M30 13H18V30H30M18 21H28', // E
  de: 'M16 31V17C16 9 30 9 29 16C29 20 24 19 24 22C24 25 31 24 31 28Q31 33 23 31', // ß
  nl: 'M14 13H21M17.5 13V28M14 28H21M30 13V26Q30 33 23 32', // Ĳ
  da: 'M12 30L21 13H34M25 13V30H34M16 23H25V21H33', // Æ
  sv: 'M15 31L22 16H25L32 31M18 25H29M26 10.5a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0', // Å
  no: 'M32 21.5a8.5 9 0 1 1-17 0a8.5 9 0 1 1 17 0M15 31L32 12', // Ø
  cs: 'M30 16C12 10 12 36 30 30M20 9L24 12L28 9', // Č
  sk: 'M17 13V30H30M27 13L25 18', // Ľ
  pl: 'M19 13V30H31M15 25L27 17', // Ł
  uk: 'M20 10v.1M27 10v.1M19 15H28M23.5 15V31M19 31H28', // Ї
  ru: 'M30 30V13H23C14 13 14 23 23 23H30M23 23L17 30', // Я
  es: 'M16 31V16L31 31V16M18 11C21 6 25 15 29 10', // Ñ
  fr: 'M30 13C12 7 12 33 30 27M23 28L25 31L22 34', // Ç
  it: 'M30 15H18V31H30M18 23H28M21 9L25 11', // È
  pt: 'M31 23a7.5 8 0 1 1-15 0a7.5 8 0 1 1 15 0M18 11C21 6 25 15 29 10', // Õ
  ro: 'M15 31L22 16H25L32 31M18 25H29M19 9Q23 15 28 9', // Ă
  zh: 'M14 27V16H33V27M14 26H33M23.5 11V32', // 中
  ja: 'M16 31V12H31V31M16 21H31M16 30H31', // 日
  ko: 'M14 14H25M19.5 11V14M23.5 20a4 3 0 1 1-8 0a4 3 0 1 1 8 0M30 11V25M30 18H34M17 26V31H32', // 한
  ar: 'M27 13C19 10 13 18 23 20M30 18C14 20 12 36 32 31', // ع
  he: 'M15 29H29C26 23 31 19 30 14L27 13M16 13L19 14C15 19 24 24 19 29', // ע
  vi: 'M17 13H22C36 13 36 30 22 30H17V13M13 21H23', // Đ
  id: 'M18 13H29M23.5 13V30M18 30H29', // I
  th: 'M16 30V24Q16 21 21 20L16 17C18 10 31 11 31 18V30', // ก
  tr: 'M23.5 10v.1M18 15H29M23.5 15V31M18 31H29', // İ
  el: 'M14 30H20C5 7 42 7 27 30H33', // Ω
  hu: 'M31 23a7.5 8 0 1 1-15 0a7.5 8 0 1 1 15 0M19 12L22 9M25 12L28 9', // Ő
  fi: 'M15 31L22 16H25L32 31M18 25H29M20 10v.1M27 10v.1', // Ä
  hi: 'M14 12H33M28 12V17H22Q16 17 20 22M22 31C6 18 39 19 28 27', // ह
  bn: 'M14 13H33M29 13V30Q25 23 16 22Q20 18 29 16', // ব
  fa: 'M14 17Q9 27 23 26Q37 26 33 16M23.5 30v.1M20 33v.1M27 33v.1', // پ
  ur: 'M14 20Q9 31 23 30Q37 30 33 19M21 11V17M19 17C31 6 32 19 19 17', // ٹ
  sw: 'M17 13V30M30 13L17 24M22 20L31 30', // K
  tl: 'M15 13H32M23.5 13V30', // T
  ms: 'M15 30V13L23.5 24L32 13V30', // M
};

// Build from the project catalogue only. Caller input is a lookup key, never part of markup.
/** @type {Map<string, string>} */
const voices = new Map();
/** @type {Map<string, string>} */
const badges = new Map();
for (const [family, codes] of LANGUAGE_GROUPS) {
  if (!Object.hasOwn(groups, family)) continue;
  const [paper, accent, art] = groups[family];
  badges.set(family, medal(paper, accent, art));
  for (const code of codes) {
    if (Object.hasOwn(letters, code)) {
      const weight = ['ko', 'fa', 'ur'].includes(code) ? 2.5 : 3.2;
      voices.set(code, bubble(paper, '<path fill="none" stroke="' + ink + '" stroke-width="' + weight + '" d="' + letters[code] + '"/>'));
    }
    if (Object.hasOwn(animals, code)) voices.set(code, bubble(paper,
      '<g fill="none" stroke="' + ink + '" stroke-width="2">' + animals[code] + '</g>'));
  }
}
const globe = medal('#eee9fd', '#9786d2',
  '<circle cx="24" cy="23" r="13"/><ellipse cx="24" cy="23" rx="6" ry="13" fill="none"/><path d="M11 23h26"/>');

/** Decorative icon beside a visible native name. @param {string} code */
export function languageIcon(code) {
  return voices.get(code) ?? globe;
}

/** Decorative icon beside a visible group name. @param {string} name */
export function languageGroupIcon(name) {
  return badges.get(name) ?? globe;
}
