// packages/core is what the server and the screens share. Every part of it, and every file a part
// imports, must run the same in Node and in a browser: no packages, no Node modules, no page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const CORE = path.join(ROOT, 'packages', 'core');
const pack = JSON.parse(readFileSync(path.join(CORE, 'package.json'), 'utf8'));
const parts = Object.entries(/** @type {Record<string, string>} */ (pack.exports));

/** Every file a part reaches, with the text of each. @param {string} file @param {Map<string, string>} seen */
function reach(file, seen = new Map()) {
  if (seen.has(file)) return seen;
  const text = readFileSync(file, 'utf8');
  seen.set(file, text);
  for (const [, from] of text.matchAll(/^\s*(?:import|export)\b[^'"\n]*?from\s*['"]([^'"]+)['"]/gm)) {
    assert.match(from, /^\.{1,2}\//, `${path.relative(ROOT, file)} imports "${from}": core may only import its own files`);
    reach(path.resolve(path.dirname(file), from), seen);
  }
  return seen;
}

test('core has no packages of its own', () => {
  assert.equal(pack.dependencies, undefined);
  assert.equal(pack.devDependencies, undefined);
  assert.equal(pack.scripts, undefined);
});

for (const [name, target] of parts) {
  test(`core part ${name} runs anywhere and loads`, async () => {
    const entry = path.join(CORE, target);
    for (const [file, text] of reach(entry)) {
      const where = path.relative(ROOT, file);
      // Comments may name these; code may not use them.
      const code = text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      assert.doesNotMatch(code, /\bimport\s*\(/, `${where} loads code while running`);
      assert.doesNotMatch(code, /\b(?:document|window|localStorage|sessionStorage|navigator|process|require)\s*[.([]/, `${where} needs a browser or Node`);
    }
    assert.ok(Object.keys(await import(entry)).length > 0, `${name} exports nothing`);
  });
}
