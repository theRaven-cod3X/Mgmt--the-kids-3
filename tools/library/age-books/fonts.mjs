// The free fonts of the age books in other languages, and how each script is set. The fonts come from npm (see build.mjs).
export const FONTS = ['@fontsource/pangolin@5.3.1', '@fontsource-variable/nunito@5.3.1', '@fontsource-variable/playpen-sans@5.3.1',
  '@fontsource-variable/playpen-sans-arabic@5.3.1', '@fontsource-variable/playpen-sans-hebrew@5.3.1', '@fontsource-variable/playpen-sans-thai@5.3.1',
  '@fontsource-variable/playpen-sans-deva@5.3.1', '@fontsource-variable/baloo-da-2@5.3.1', '@fontsource-variable/baloo-thambi-2@5.3.1',
  '@fontsource/jua@5.3.1', '@fontsource/gowun-dodum@5.3.1', '@fontsource/zen-maru-gothic@5.3.2', '@fontsource/zcool-kuaile@5.3.1', '@fontsource-variable/noto-sans-sc@5.3.2'];

/** @typedef {{ hand: string, read?: string, files: string[], name?: string, dir?: string, lang?: string, digits?: string, list?: string }} Script */
const V = '@fontsource-variable';
/** @type {Record<string, Script>} */
const SCRIPTS = {
  el: { hand: '"Playpen Sans Variable"', files: [`${V}/playpen-sans/index.css`] },
  // Pangolin leaves a gap after ș and ț.
  ro: { hand: '"Playpen Sans Variable"', read: '"Nunito Variable"', files: [`${V}/playpen-sans/index.css`] },
  ar: { hand: '"Playpen Sans Arabic Variable"', files: [`${V}/playpen-sans-arabic/index.css`], name: 'tall plain', dir: 'rtl' },
  he: { hand: '"Playpen Sans Hebrew Variable"', files: [`${V}/playpen-sans-hebrew/index.css`], name: 'plain', dir: 'rtl' },
  th: { hand: '"Playpen Sans Thai Variable"', files: [`${V}/playpen-sans-thai/index.css`], name: 'tall plain' },
  hi: { hand: '"Playpen Sans Deva Variable"', files: [`${V}/playpen-sans-deva/index.css`], name: 'tall plain' },
  bn: { hand: '"Baloo Da 2 Variable"', files: [`${V}/baloo-da-2/index.css`], name: 'tall plain', digits: '০১২৩৪৫৬৭৮৯', list: 'bengali' },
  ta: { hand: '"Baloo Thambi 2 Variable"', files: [`${V}/baloo-thambi-2/index.css`], name: 'tall plain' },
  ko: { hand: 'Jua, "Gowun Dodum"', read: '"Gowun Dodum"', files: ['@fontsource/jua/index.css', '@fontsource/gowun-dodum/index.css'], name: 'plain solid' },
  ja: { hand: '"Zen Maru Gothic"', files: ['500', '700'].map((w) => `@fontsource/zen-maru-gothic/${w}.css`), name: 'plain phrase' },
  zh: { hand: '"ZCOOL KuaiLe"', read: '"Noto Sans SC Variable"', files: ['@fontsource/zcool-kuaile/index.css', `${V}/noto-sans-sc/index.css`], name: 'plain', lang: 'zh-Hans' },
};
SCRIPTS.fa = { ...SCRIPTS.ar, digits: '۰۱۲۳۴۵۶۷۸۹', list: 'persian' };

/** What the page of one language needs in its head and on its body. @param {string} code */
export function stylesOf(code) {
  if (code === 'en') return { lang: 'en', dir: '', links: '', css: '', name: '', digits: '' };
  const own = SCRIPTS[code], pangolin = 'Pangolin, sans-serif', nunito = '"Nunito Variable", sans-serif';
  const hand = own ? `${own.hand}, ${pangolin}` : pangolin, read = own ? `${own.read || own.hand}, ${nunito}` : nunito;
  return { lang: own?.lang || code, dir: own?.dir ? ` dir="${own.dir}"` : '', name: own?.name ? ` ${own.name}` : '',
    links: ['@fontsource/pangolin/index.css', `${V}/nunito/index.css`, ...(own?.files || [])].map((path) => `<link rel="stylesheet" href="http://fonts.local/${path}">`).join(''),
    digits: own?.digits || '',
    css: `body { --hand: ${hand}; --read: ${read}; }${own?.list ? ` ol { list-style-type: ${own.list}; }` : ''}` };
}
