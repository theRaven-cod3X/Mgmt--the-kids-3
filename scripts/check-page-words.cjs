// Optional QA: node scripts/check-page-words.cjs [code ...] with Playwright and Chromium. Local files only.
// Opens every page of the four malign sites (crossroads/ and playground/) with the browser set to a language and lists
// the sentences the page still shows in English: shell.js collects them in pipWordsMissing. Default language: de.
// --json prints {page: [sentences]} instead, which scripts/page-words.mjs --keys can add to the English list.
const { existsSync, readdirSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');

const ROOT = join(__dirname, '..');
const args = process.argv.slice(2);
const json = args.includes('--json');
const codes = args.filter((arg) => !arg.startsWith('--'));
const PAGES = [
  ...readdirSync(join(ROOT, 'crossroads')).filter((f) => f.endsWith('.html')).map((f) => ['crossroads', f]),
  ...readdirSync(join(ROOT, 'playground')).filter((f) => f.endsWith('.html') && f !== 'index.html').map((f) => ['playground', f]),
  ['shop-adults', 'catalogue.html'],
];

async function missingOn(browser, code, dir, file, width, height) {
  const origin = 'https://pages.test';
  const phone = width < 860;
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: phone, isMobile: phone, locale: code,
    reducedMotion: 'reduce', serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    const name = url.pathname.slice(1) || file;
    if (url.origin === origin) {
      for (const where of [dir, 'playground', 'crossroads', 'public']) {
        const path = join(ROOT, where, name);
        if (/^[\w.-]+$/.test(name) && existsSync(path)) return route.fulfill({ path });
      }
    }
    return route.abort();
  });
  await page.goto(`${origin}/${file}`);
  await page.waitForTimeout(1200);
  const missing = await page.evaluate(() => [.../** @type {any} */ (globalThis).pipWordsMissing || []]);
  const dir2 = await page.evaluate(() => document.documentElement.dir);
  await page.close();
  return { missing, errors, dir: dir2 };
}

(async () => {
  // Names stay as they are in every language: the project's own, and the musicians' on the maker's shelves.
  const { shelved } = await import('../crossroads/artists.js');
  const names = new Set(['Raven', ...shelved().map((artist) => artist.name)]);
  const browser = await chromium.launch();
  /** @type {Record<string, string[]>} */
  const found = {};
  let problems = 0;
  for (const code of codes.length ? codes : ['de']) {
    for (const [dir, file] of PAGES) {
      const seen = new Set();
      for (const [w, h] of [[1280, 900], [375, 740]]) {
        const { missing, errors } = await missingOn(browser, code, dir, file, w, h);
        missing.filter((m) => !names.has(m)).forEach((m) => seen.add(m));
        for (const e of errors) { problems++; if (!json) console.log(`${code} ${dir}/${file} ${w}: error ${e}`); }
      }
      found[`${dir}/${file}`] = [...new Set([...(found[`${dir}/${file}`] || []), ...seen])];
      if (!json && seen.size) { problems += seen.size; console.log(`${code} ${dir}/${file}: ${seen.size} in English\n  ${[...seen].join('\n  ')}`); }
    }
  }
  await browser.close();
  if (json) console.log(JSON.stringify(found));
  else console.log(problems ? `${problems} problems.` : 'Every page speaks the language.');
  process.exitCode = problems && !json ? 1 : 0;
})();
