// Run only after editing the loading, failure or retry wording in public/i18n.js.
// The tiny first screen must also work if the full translation catalogue fails to load.
import { readFileSync, writeFileSync } from 'node:fs';
import { inEveryLanguage } from '../public/i18n.js';
import { startup } from '../public/boot.js';

const path = new URL('../public/boot.js', import.meta.url);
const source = readFileSync(path, 'utf8');
const words = startup.en.map(inEveryLanguage);
const rows = Object.keys(inEveryLanguage('Play')).map(code => {
  const values = words.map(row => row[code]);
  if (values.some(value => !value)) throw new Error('Missing opening translation in ' + code);
  return '  ' + code + ': ' + JSON.stringify(values) + ',';
});
const table = /export const startup = \{\n[\s\S]*?\n\};/;
if (!table.test(source)) throw new Error('Startup text table missing.');
const updated = source.replace(table, () => ['export const startup = {', ...rows, '};'].join('\n'));
if (updated !== source) writeFileSync(path, updated);
