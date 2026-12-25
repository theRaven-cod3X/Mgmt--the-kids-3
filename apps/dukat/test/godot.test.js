// The world drawn with Godot (godot/world). Godot itself is not needed here.
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const read = (path) => readFileSync(new URL('../godot/world/' + path, import.meta.url), 'utf8');
const page = readFileSync(new URL('../../../tools/dukat-chain/cmd/dukat-wallet/page/art.js', import.meta.url), 'utf8');
const scripts = readdirSync(new URL('../godot/world/parts', import.meta.url)).filter((f) => f.endsWith('.gd')).map((f) => read('parts/' + f)).join('\n');

test('its pictures are those of the page version', () => {
	const { mark, CELL, GAP, ACROSS } = createRequire(import.meta.url)('../../../scripts/godot-pictures.cjs'), gd = read('parts/art.gd');
	const names = [...page.match(/const ART = \{\n([\s\S]*?)\n\};/)[1].matchAll(/^ {2}(\w+): /gm)].map((m) => m[1]);
	assert.ok(names.length > 20);
	assert.deepEqual(gd.match(/const NAMES[^\n]*\n([\s\S]*?)\n\]/)[1].match(/\w+/g), names);
	assert.equal(gd.match(/const MADE_FROM := "(\w+)"/)[1], mark(), 'a picture has changed: run scripts/godot-pictures.cjs');
	const sheet = readFileSync(new URL('../godot/world/parts/pictures.png', import.meta.url));
	assert.deepEqual([sheet.readUInt32BE(16), sheet.readUInt32BE(20)], [ACROSS * (CELL + GAP), Math.ceil(names.length / ACROSS) * (CELL + GAP)]);
	assert.match(read('parts/pictures.png.import'), /mipmaps\/generate=true/); // small ones would flicker without
	const beasts = (text, start) => text.slice(text.indexOf(start) + start.length).match(/\[([^\]]*)\]/)[1].replace(/["' ]/g, '').split(',');
	assert.deepEqual(beasts(read('parts/art.gd'), 'const BEASTS: Array[String] = '), beasts(page, 'const BEASTS = '));
});

test('its page fits what dukat-wallet allows', () => {
	const html = read('shell/index.html');
	assert.doesNotMatch(html, /<style|style=|\son\w+=/); // nothing written inside
	for (const [, how] of html.matchAll(/<script([^>]*)>/g)) assert.match(how, /src=|application\/json/);
	assert.match(html, /href="\/realm\.html"/);
	assert.match(html, /role="status"/);
	assert.match(read('export_presets.cfg'), /variant\/thread_support=false/); // threads would need headers that the page does not send
	assert.doesNotMatch(scripts, /JavaScriptBridge\.eval/);
	assert.doesNotMatch(scripts + read('shell/shell.js') + read('shell/day.js') + html, /https?:\/\/(?!127\.0\.0\.1)/); // nothing from elsewhere
});

test('it knows the agreement, and has no place for a secret', () => {
	const doors = readFileSync(new URL('../../../docs/WORLD-DOORS.md', import.meta.url), 'utf8');
	assert.equal(read('parts/doors.gd').match(/const KNOWN := (\d+)/)[1], doors.match(/This is agreement \*\*(\d+)\*\*/)[1]);
	assert.doesNotMatch(scripts + read('shell/shell.js') + read('shell/day.js'), /mnemonic|passphrase|private key|LineEdit|TextEdit/i);
});

test('it keeps the same day as the page version', async (t) => {
	const kept = new Map(), folder = mkdtempSync(join(tmpdir(), 'dukat-day-'));
	globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
	t.after(() => { delete globalThis.localStorage; rmSync(folder, { recursive: true }); });
	const files = new URL('../../../tools/dukat-chain/cmd/dukat-wallet/page/', import.meta.url);
	writeFileSync(join(folder, 'day.mjs'), read('shell/day.js').replace(/from '\/([\w-]+\.js)'/g, (_, f) => `from '${new URL(f, files)}'`));
	const { follow } = await import(join(folder, 'day.mjs'));
	const { openTasks, isDone, nothingYet } = await import(new URL('today.js', files));
	const book = await import(new URL('sky-book.js', files));

	const block = [[40, 50], [41, 50], [40, 51], [41, 51]];
	const ask = async (path) => ({ ownable: true, habitats: [{ kind: 1, x: 9, y: 9, cells: block }, { kind: 0, species: Number(path.match(/number=(\d+)/)[1]) % 9, x: 40, y: 50, cells: block }] });
	const seen = { chainId: 'test-1', planet: 0, name: 'The big world', seed: 'Pip', side: 16384, tide: 0, gates: [{ x: 5000, y: 5000 }], temples: ['Pan'], species: Array(9).fill({ name: 'Owl' }), trip: null };
	const day = follow(ask);
	assert.equal(day.look(seen, 'dukat1x'), '');
	await new Promise((r) => setTimeout(r, 20));
	const { hind, riddle, tasks } = day.today();
	assert.match(riddle, /^Leave the temple of Pan\. Go /);
	assert.equal(tasks.length, 7);

	const at = (x, y, more) => ({ number: 1, x, y, land: Math.floor(y / 256) * 64 + Math.floor(x / 256), beaten: 0, finds: [], camps: [], enemies: [], said: [], hearts: 5, over: false, fell: false, ...more });
	day.begin(at(5000, 5000));
	assert.deepEqual(day.step(at(5001, 5000, { said: ['wood', 'wood'], enemies: [{ kind: 2, level: 0, x: 5002, y: 5000 }] })), { news: [], glad: '' });
	day.step(at(5001, 5000, { said: ['beaten'], beaten: 1 }));
	day.step(at(5001, 5000, { beaten: 1, enemies: [{ kind: 4, beast: 1, level: 0, x: 5003, y: 5000 }] }));
	day.step(at(5001, 5000, { said: ['beaten', 'slain'], beaten: 2 }));
	day.step(at(hind.x + 9, hind.y, { beaten: 1 })); // the land is asked for
	await new Promise((r) => setTimeout(r, 5));
	assert.deepEqual(day.step(at(hind.x + 1, hind.y, { beaten: 1 })).news, ['The deer with golden antlers looks at you and does not run. This is a line in your story now.', 'A new star in your sky: Block.']);
	const did = JSON.parse(kept.get('dukat-trip')).did;
	assert.deepEqual({ ...did, from: 0 }, { ...nothingYet(), beaten: 1, foes: ['harpy', 'hydra'], wood: 2, hind: true, stars: 1, far: 1, from: 0 });

	// Somebody who changes to the page version and comes back goes on where they were.
	const again = follow(ask), last = at(5000, 5000, { beaten: 1, over: true });
	again.look(seen, ''); // the page first shows the world, and then learns who plays
	again.look({ ...seen, trip: { ...last, over: false } }, 'dukat1x');
	await new Promise((r) => setTimeout(r, 20));
	assert.equal(again.today().riddle, riddle);
	const { glad } = again.step(last), done = openTasks().filter((one) => isDone(one, did));
	assert.deepEqual(book.tasksDone(), done.map((one) => one.day));
	assert.equal(Boolean(glad), done.length > 0);
	assert.equal(book.vases().length, 1);
	assert.equal(book.vases()[0].hind, true);
	assert.deepEqual(book.vases()[0].foes, ['hydra', 'harpy']); // the monster first
	assert.equal(follow(ask).look({ ...seen, trip: last }, 'dukat1x'), ''); // told once
	assert.equal(book.vases().length, 1);
	assert.doesNotMatch([...kept.values()].join(), /dukat1x/); // no address
});
