// The world drawn with Godot (godot/world). Godot itself is not needed here.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL('../godot/world/' + path, import.meta.url), 'utf8');
const page = readFileSync(new URL('../../../tools/dukat-chain/cmd/dukat-wallet/page/realm.js', import.meta.url), 'utf8');
const scripts = readdirSync(new URL('../godot/world/parts', import.meta.url)).filter((f) => f.endsWith('.gd')).map((f) => read('parts/' + f)).join('\n');

test('its pictures are those of the page version', () => {
	const rows = Object.fromEntries([...read('parts/art.gd').matchAll(/^\t"(\w{2,})": "([^"]+)",$/gm)].map((m) => [m[1], m[2]]));
	const art = page.match(/const ART = \{\n([\s\S]*?)\n\};/)[1];
	const theirs = Object.fromEntries([...art.matchAll(/^ {2}(\w+): \[(.*)\],$/gm)].map((m) => [m[1], m[2].replace(/'/g, '').split(', ').join('/')]));
	assert.ok(Object.keys(theirs).length > 20);
	assert.deepEqual(rows, theirs);
});

test('its page fits what dukat-wallet allows', () => {
	const html = read('shell/index.html');
	assert.doesNotMatch(html, /<style|style=|\son\w+=/); // nothing written inside
	for (const [, how] of html.matchAll(/<script([^>]*)>/g)) assert.match(how, /src=|application\/json/);
	assert.match(html, /href="\/realm\.html"/);
	assert.match(html, /role="status"/);
	assert.match(read('export_presets.cfg'), /variant\/thread_support=false/); // threads would need headers that the page does not send
	assert.doesNotMatch(scripts, /JavaScriptBridge\.eval/);
	assert.doesNotMatch(scripts + read('shell/shell.js') + html, /https?:\/\/(?!127\.0\.0\.1)/); // nothing from elsewhere
});

test('it knows the agreement, and has no place for a secret', () => {
	const doors = readFileSync(new URL('../../../docs/WORLD-DOORS.md', import.meta.url), 'utf8');
	assert.equal(read('parts/doors.gd').match(/const KNOWN := (\d+)/)[1], doors.match(/This is agreement \*\*(\d+)\*\*/)[1]);
	assert.doesNotMatch(scripts + read('shell/shell.js'), /mnemonic|passphrase|private key|LineEdit|TextEdit/i);
});
