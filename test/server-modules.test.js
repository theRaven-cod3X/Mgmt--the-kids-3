// server/modules.json says which module each file of the server belongs to and which other modules a module
// may import. This keeps it true: a new file has to be given a home, and a new tie between two modules has to
// be written down, where a reviewer sees it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SERVER = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'server');
/** @type {{ modules: Record<string, { about: string, files: string[], uses: string[] }> }} */
const map = JSON.parse(readFileSync(path.join(SERVER, 'modules.json'), 'utf8'));
const modules = Object.entries(map.modules);
/** @type {Map<string, string>} file to module */
const home = new Map(modules.flatMap(([name, module]) => module.files.map((file) => [file, name])));

const onDisk = readdirSync(SERVER, { withFileTypes: true }).flatMap((entry) => entry.isDirectory()
  ? readdirSync(path.join(SERVER, entry.name)).filter((name) => name.endsWith('.js')).map((name) => entry.name + '/' + name)
  : entry.name.endsWith('.js') ? [entry.name] : []).sort();

test('every file of the server has one home', () => {
  const listed = modules.flatMap(([, module]) => module.files);
  assert.deepEqual(listed.filter((file, i) => listed.indexOf(file) !== i), [], 'a file is listed twice');
  assert.deepEqual(onDisk.filter((file) => !home.has(file)), [], 'give these files a module in server/modules.json');
  assert.deepEqual(listed.filter((file) => !existsSync(path.join(SERVER, file))), [], 'server/modules.json names files that are gone');
  for (const [name, module] of modules) {
    assert.ok(module.about.length > 20, `${name} needs a sentence that says what it is for`);
    for (const other of module.uses) assert.ok(other !== name && map.modules[other], `${name} uses an unknown module: ${other}`);
  }
});

test('modules import only the modules they say they use', () => {
  for (const [name, module] of modules) {
    /** @type {Map<string, string>} the other module, and one line that ties to it */
    const found = new Map();
    for (const file of module.files) {
      const text = readFileSync(path.join(SERVER, file), 'utf8');
      // Type imports in comments count too: a module that names another's types leans on it.
      for (const [, from] of text.matchAll(/(?:from\s*|import\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g)) {
        const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), from));
        const other = home.get(target);
        if (other && other !== name && !found.has(other)) found.set(other, `${file} imports ${from}`);
      }
    }
    for (const [other, line] of found) assert.ok(module.uses.includes(other), `${name} does not say it uses ${other}, but ${line}. Avoid the tie, or add it to server/modules.json.`);
    assert.deepEqual(module.uses.filter((other) => !found.has(other)), [], `${name} no longer uses these: take them out of server/modules.json`);
  }
});

test('the table in server/README.md says what modules.json says', () => {
  const readme = readFileSync(path.join(SERVER, 'README.md'), 'utf8');
  for (const [name, module] of modules) {
    const row = new RegExp('^\\| `' + name + '` \\|[^|]*\\| ([^|]*) \\|$', 'm').exec(readme);
    assert.ok(row, `server/README.md has no row for ${name}`);
    const says = row[1].split(', ').sort();
    assert.deepEqual(says, [...module.uses].sort(), `server/README.md: the row for ${name} lists other modules than modules.json`);
  }
});

test('the rules of a game, the chain and the records never reach back into the routes', () => {
  for (const name of ['accounts', 'worlds', 'chain', 'storage', 'dao', 'books', 'pip', 'office']) {
    assert.ok(!map.modules[name].uses.includes('http'), `${name} must not import the routes`);
  }
  for (const file of onDisk) {
    if (file === 'server.js') continue;
    assert.doesNotMatch(readFileSync(path.join(SERVER, file), 'utf8'), /from\s*['"]\.{1,2}\/(?:\.\.\/)?server\.js['"]/, `${file} imports server.js`);
  }
});
