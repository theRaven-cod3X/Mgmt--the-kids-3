// An optional shortcut from an explicit browser region to some available translations.
// These are suggestions. People can choose any language, including one absent here.
// Use no inferred country, coordinates, time zone, IP lookup or saved regional preference.
import { LANGUAGES } from './config.js';

const regions = {
  en: 'US GB AU NZ CA IE IN ZA NG PH SG MY KE TZ UG GH PK MT HK JM',
  de: 'DE AT CH BE LI LU', nl: 'NL BE SR', da: 'DK GL', sv: 'SE FI', no: 'NO',
  cs: 'CZ', sk: 'SK', pl: 'PL', uk: 'UA', ru: 'RU KZ KG BY',
  es: 'ES MX AR BO CL CO CR CU DO EC GT HN NI PA PE PR PY SV UY VE GQ US',
  fr: 'FR BE CH LU CA MC SN CI CD HT MG CM DZ MA TN', it: 'IT CH SM VA',
  pt: 'PT BR AO MZ CV TL', ro: 'RO MD', zh: 'CN HK MO TW SG MY', ja: 'JP', ko: 'KR KP',
  ar: 'EG SA AE QA BH KW OM JO LB SY YE IQ PS DZ MA TN SD LY MR SO',
  he: 'IL', vi: 'VN', id: 'ID', th: 'TH', tr: 'TR CY', el: 'GR CY',
  hu: 'HU SK RO', fi: 'FI', hi: 'IN FJ', bn: 'BD IN', fa: 'IR AF', ur: 'PK IN',
  sw: 'TZ KE UG CD RW', tl: 'PH', ms: 'MY SG BN',
};

/** Only called after the one-time regional choice. @param {string} tag @returns {string[]} */
export function regionalLanguages(tag) {
  try {
    const region = new Intl.Locale(tag).region;
    if (!region) return [];
    return Object.entries(regions).filter(([, list]) => list.split(' ').includes(region)).map(([code]) => code);
  } catch { return []; }
}

/** Fold Latin accents without dropping distinguishing marks from other scripts. @param {string} value */
function folded(value) {
  return value.trim().toLowerCase().normalize('NFD').replace(/(\p{Script=Latin})\p{Mark}+/gu, '$1').normalize('NFC');
}

/** Match a native name, a familiar translation of it, or a full language code.
 * @param {string} text @param {string} locale */
export function findLanguages(text, locale) {
  const query = folded(text);
  if (!query) return [];
  /** @type {Intl.DisplayNames[]} */
  let names = [];
  try {
    names = [...new Set([locale, 'en'])].map(tag => new Intl.DisplayNames(tag, { type: 'language' }));
  } catch { /* Older WebViews still have the native names and codes. */ }
  return Object.entries(LANGUAGES).filter(([code, name]) =>
    code === query || folded(name).includes(query) ||
    (code.length === 2 && names.some(list => folded(list.of(code) ?? '').includes(query)))
  ).map(([code]) => code).sort((a,b) => Number(b === query) - Number(a === query));
}
