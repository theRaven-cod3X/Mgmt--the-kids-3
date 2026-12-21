// Night and cream: each site's other theme is written from its own stylesheets and linked on every page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';

const read = (/** @type {string} */ path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('crossroads/cream.css and playground/night.css match the sites’ own stylesheets (node scripts/themes.mjs)', () => {
  execFileSync(process.execPath, [new URL('../scripts/themes.mjs', import.meta.url).pathname, '--check'], { stdio: 'pipe' });
});

test('every page with the shell links its other theme last, and playground pages start at night', () => {
  for (const [dir, sheet] of [['crossroads', 'cream.css'], ['playground', 'night.css']]) {
    for (const f of readdirSync(new URL(`../${dir}`, import.meta.url)).filter((n) => n.endsWith('.html'))) {
      const html = read(`${dir}/${f}`);
      if (!html.includes('src="shell.js"')) continue;
      const links = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map((m) => m[1]);
      assert.equal(links.at(-1), sheet, `${dir}/${f}`);
      if (dir === 'playground') assert.match(html, /<body class="[^"]*\bvn-night\b/, `${dir}/${f}`);
    }
  }
});

test('the shell’s theme button keeps one word on the device: night or cream', () => {
  const shell = read('crossroads/shell.js');
  assert.match(shell, /class: 'vn-theme'/);
  assert.match(shell, /'aria-pressed'/);
  assert.match(shell, /const THEME = 'pip\.theme'/);
  assert.match(shell, /keep\(cream \? 'cream' : 'night'\)/);
  assert.doesNotMatch(shell, /sessionStorage|cookie/);
});
