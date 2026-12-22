// The one shared world: the same start, the same steps and the same rules for every age, on every site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SHARED_FILES } from '../scripts/shared-world.mjs';

const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');

test('every site carries the shared files, unchanged', () => {
  for (const [file, folders] of Object.entries(SHARED_FILES)) {
    for (const folder of folders) assert.equal(read(`${folder}/${file}`), read(`public/${file}`), `${folder}/${file}: run node scripts/shared-world.mjs`);
  }
});
