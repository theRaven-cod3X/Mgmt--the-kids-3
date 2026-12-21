// Night and cream: each site's other theme is written from its own stylesheets and linked on every page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';

const read = (/** @type {string} */ path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('cream, night and christmas stylesheets match the sites’ own stylesheets (node scripts/themes.mjs)', () => {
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

test('Christmas comes on by itself from 24 to 31 December, and the tree button turns it on or off', async () => {
  const shell = read('crossroads/shell.js');
  assert.equal(shell, read('playground/shell.js'));
  assert.match(shell, /class: 'vn-theme vn-xmas-toggle'/);
  assert.match(shell, /const XMAS = 'pip\.christmas'/);
  const source = shell.match(/const christmasTime = (\(d\) => [^;]+);/)?.[1];
  assert.ok(source);
  const { christmasTime } = await import('../public/christmas.js');
  for (const when of [new Function(`return ${source}`)(), christmasTime]) {
    const on = (/** @type {string} */ day) => when(new Date(`${day}T12:00:00`));
    assert.equal(on('2026-12-23'), false);
    assert.equal(on('2026-12-24'), true);
    assert.equal(on('2026-12-31'), true);
    assert.equal(on('2027-01-01'), false);
  }
  for (const dir of ['crossroads', 'playground']) assert.match(read(`${dir}/christmas.css`), /body\.vn-xmas \{ --vn-marble: #0E2A1D/);
  assert.match(read('public/christmas.css'), /:root\[data-theme="night"\]\[data-xmas\] \{ --marble: #0E2A1D/);
  assert.match(read('public/app.js'), /class: 'theme xmas'/);
  assert.match(read('public/sw.js'), /'christmas\.js', 'christmas\.css'/);
});
