import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { CODES, EVERYWHERE, languageFiles } from '../scripts/language-files.mjs';
import { inEveryLanguage } from '../public/i18n.js';
import * as spoken from '../public/spoken.js';

const read = (file) => readFileSync(new URL('../public/' + file, import.meta.url), 'utf8');

test('each language file and the shared sentences match the catalogue', () => {
  for (const [name, text] of Object.entries(languageFiles())) assert.ok(read(name) === text, name + ': run node scripts/language-files.mjs');
  assert.equal(CODES.length, 34);
  for (const text of EVERYWHERE) assert.deepEqual(spoken.inEveryLanguage(text), inEveryLanguage(text));
  assert.deepEqual(spoken.inEveryLanguage('Not a shared sentence'), { en: 'Not a shared sentence' });
});

test('browsers never download the whole catalogue, and only a chosen language is kept offline', () => {
  for (const file of ['index.html', 'boot.js', 'app.js', 'sw.js', 'speak.js', 'spoken.js']) {
    assert.doesNotMatch(read(file), /(?:from|import\(|href=|src=)\s*['"](?:\.\/)?i18n\.js/, file);
  }
  assert.doesNotMatch(read('sw.js'), /'(?:i18n|words-[a-z]+)\.js'/);
});

test('a language arrives on request, English and the animals need none, and an unknown code stays English', () => {
  // A new process, because importing i18n.js above has already given this one every language.
  const said = execFileSync(process.execPath, ['--input-type=module', '-e', `
    const v = await import(${JSON.stringify(new URL('../public/speak.js', import.meta.url).href)});
    const out = [];
    v.setLanguage('cs'); out.push(v.language());
    out.push(await v.switchLanguage('cs'), v.language(), v.t('Try again'));
    out.push(await v.switchLanguage('cat'), v.baseLanguage());
    out.push(await v.switchLanguage('xx'), v.language());
    const quick = [v.switchLanguage('de'), v.switchLanguage('sk')];
    out.push(...await Promise.all(quick), v.language());
    console.log(JSON.stringify(out));`], { encoding: 'utf8' });
  assert.deepEqual(JSON.parse(said), ['en', 'spoken', 'cs', 'Zkusit znovu', 'spoken', 'en', 'spoken', 'en', 'replaced', 'spoken', 'sk']);
});
