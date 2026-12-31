// Draws the icons of Pip's sites for a phone's home screen: Pip on the ground of each place, in the same squares as
// everywhere else. Needs Playwright and Chromium. Run by hand after changing a drawing: node scripts/pip-icons.cjs
// Pip stays inside the middle 80% of the square, because phones cut icons into circles and other shapes.
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const root = join(__dirname, '..');
/** Rows of squares, one letter for each colour. */
const cells = (rows, colours, x, y, size) => rows.map((row, j) => [...row].map((c, i) => colours[c] ? `<path d="M${x + i * size} ${y + j * size}h${size + .4}v${size + .4}h-${size + .4}z" fill="${colours[c]}"/>` : '').join('')).join('');
const ground = (light, dark) => `<path d="M0 392h64v-16h96v-16h192v16h96v16h64v120H0z" fill="${light}"/><path d="M0 440h112v-16h288v16h112v72H0z" fill="${dark}"/>`;
const stars = [[70, 96], [120, 170], [410, 80], [440, 190], [330, 60], [60, 260], [452, 300]].map(([x, y]) => `<path d="M${x} ${y}h10v10h-10z" fill="#fff6d6"/>`).join('');
const APPS = {
  'crossroads/app-mars': '#1b1c5a' + '|' + stars + ground('#e8703f', '#a63f48'),
  'crossroads/app-passport': '#2b4fb3' + '|' + `<path d="M72 72h368v368H72z" fill="none" stroke="#ffd166" stroke-width="12" stroke-dasharray="24 12"/>` + ground('#23408f', '#1b3377'),
  'playground/app-garden': '#8fd9f0' + '|' + ground('#4fb06a', '#2f8a58')
    + cells(['.r.', 'ryr', '.r.', '.g.', '.g.'], { r: '#ff7d6b', y: '#ffd166', g: '#1f6b43' }, 84, 306, 16) + cells(['.p.', 'pyp', '.p.', '.g.'], { p: '#c9b8ff', y: '#ffd166', g: '#1f6b43' }, 384, 316, 16),
  'playground/app-workshop': '#4a2f86' + '|' + cells(['.y.y.y.', 'yyyyyyy', '.yy.yy.', 'yy...yy', '.yy.yy.', 'yyyyyyy', '.y.y.y.'], { y: '#6d4bb5' }, 88, 60, 48) + ground('#ffb454', '#c9742f'),
};

(async () => {
  const { pip } = await import(pathToFileURL(join(root, 'crossroads/film-art.js')).href);
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const [file, drawn] of Object.entries(APPS)) {
    const [sky, scene] = [drawn.slice(0, 7), drawn.slice(8)];
    for (const size of [192, 512]) {
      await page.setViewportSize({ width: size, height: size });
      await page.setContent(`<body style="margin:0"><svg style="display:block" width="${size}" height="${size}" viewBox="0 0 512 512"><path d="M0 0h512v512H0z" fill="${sky}"/>${scene}<g transform="translate(256 278) scale(3.5)">${pip(3.5)}</g></svg>`);
      await page.screenshot({ path: join(root, `${file}-${size}.png`) });
    }
  }
  await browser.close();
})();
