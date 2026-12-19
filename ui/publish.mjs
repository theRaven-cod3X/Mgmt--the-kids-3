// Only ship the three reviewed files. Never copy a Vite directory, source
// maps, build metadata or a second app shell into the public/Tauri directory.
import { readFile, writeFile } from 'node:fs/promises';
import { strict as assert } from 'node:assert';

const verify = process.argv.includes('--check');
const artifacts = [
  ['panel', 'invite-view.js'],
  ['build', 'invite-cards.html'],
  ['build', 'invite-cards.css']
];

for (const [dir, name] of artifacts) {
  const built = await readFile(new URL('./' + dir + '/' + name, import.meta.url), 'utf8');
  const target = new URL('../public/' + name, import.meta.url);
  if (name.endsWith('.html')) {
    assert.doesNotMatch(built, /<(?:script|style)\b|\s(?:style|on\w+)=|\/_app\//i);
    assert.equal(built.match(/<article\b/g)?.length, 6);
  }
  if (name.endsWith('.js')) {
    const imports = Array.from(built.matchAll(/\bfrom ["']([^"']+)["']/g), m => m[1]);
    assert.ok(imports.includes('./invite-code.js'));
    assert.ok(imports.every(file => /^\.\/[\w-]+\.js$/.test(file)), 'Only existing same-directory ES modules may be imported');
  }
  if (verify) {
    if (built !== await readFile(target, 'utf8')) throw Error(name + ' is stale. Run npm run generate in ui/.');
  } else {
    await writeFile(target, built);
  }
  console.log(verify ? 'Verified' : 'Generated', name);
}
