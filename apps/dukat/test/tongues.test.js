// The Slovak and Czech texts: complete, with the same blanks as the English ones, and the right words beside numbers.
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { EXAM } from '../src/lib/exam.ts';
import { SPECIES } from '../src/lib/fossils.ts';
import { CHAPTERS, LEVELS, QUESTS } from '../src/lib/quests.ts';
import { STORY } from '../src/lib/story.ts';
import { coins, heard, nice, speak, t, typed } from '../src/lib/tongue.ts';
import { CHAIN, WORDS } from '../src/lib/tongues.ts';

afterEach(() => speak('en'));
const SOURCE = new URL('../src/', import.meta.url);
const read = (file) => readFileSync(new URL(file, SOURCE), 'utf8');

/** Every English text the window translates: what stands in t('…'), and the tables it draws from. */
function texts() {
	const all = new Set();
	for (const file of readdirSync(SOURCE, { recursive: true }).filter((f) => /\.(ts|svelte)$/.test(f) && !/tongues?\.ts$/.test(f)))
		for (const [, one, other] of read(file).matchAll(/\bt\((?:[^'()]*\? )?'([^']+)'(?: : '([^']+)')?/g)) {
			all.add(one);
			if (other) all.add(other);
		}
	const table = (rows, ...keys) => rows.forEach((r) => keys.forEach((k) => r[k] && [r[k]].flat().forEach((x) => all.add(x))));
	table(QUESTS, 'name', 'how');
	table(CHAPTERS, 'name', 'says');
	table(LEVELS, 'name', 'says');
	table(SPECIES, 'name', 'says');
	table(EXAM, 'ask', 'answers', 'why');
	table(STORY, 'name', 'until', 'tells', 'means');
	for (const file of ['routes/+layout.svelte', 'lib/ui/HowValidator.svelte'])
		for (const [, says] of read(file).matchAll(/\b(?:name|says): '([^']+)'/g)) all.add(says);
	for (const [, name] of /const NAMES.*?\};/s.exec(read('lib/season.ts'))[0].matchAll(/: '([^']+)'/g)) all.add(name);
	return all;
}
const blanks = (text) => [...text.matchAll(/\{(\d)/g)].map((m) => m[1]).sort().join();

test('every text of the translated rooms is there in Slovak and Czech, and none is left over', () => {
	const [wanted, there] = [texts(), new Set(WORDS.map((w) => w[0]))];
	assert.deepEqual([...wanted].filter((x) => !there.has(x)), []);
	assert.deepEqual([...there].filter((x) => !wanted.has(x)), []);
	assert.equal(there.size, WORDS.length, 'no text stands twice');
	assert.equal(new Set(CHAIN.map((w) => w[0])).size, CHAIN.length);
});

test('a translation keeps the blanks, the bold part and the names, and gives three words for a number', () => {
	for (const [en, ...others] of [...WORDS, ...CHAIN])
		for (const [i, text] of others.entries()) {
			assert.ok(text && text === text.trim() && !/[“']/.test(text.replace(/„[^“]*“/g, '')), text);
			if (!/^Every world|equal validators|^A validator keeps/.test(en)) assert.equal(blanks(text), blanks(en), text);
			else assert.deepEqual(new Set(blanks(text)), new Set(blanks(en)), text);
			assert.equal(text.split('**').length, en.split('**').length, text);
			for (const [, forms] of text.matchAll(/\{\d\|([^}]*)\}/g)) assert.equal(forms.split('|').length, 3, text);
			for (const word of ['DUKT', 'Pip', 'Beep', 'XP', 'GB', 'Ctrl+C']) assert.equal(text.includes(word), en.includes(word), text);
			assert.ok(!(i ? /[ľĺŕôä]/ : /[ěřů]/).test(text), 'the other language: ' + text);
		}
});

test('numbers and their words follow the language', () => {
	assert.equal(t('{0|hour|hours}', 1), '1 hour');
	assert.equal(nice('1234.5 DUKT'), '1,234.5');
	assert.equal(typed('12.5'), '12.5');
	speak('sk');
	assert.deepEqual([1, 2, 4, 5, 0, 22].map((n) => t('{0|hour|hours}', n)), ['1 hodina', '2 hodiny', '4 hodiny', '5 hodín', '0 hodín', '22 hodín']);
	assert.equal(coins('1234.5 DUKT').replace(/\s/g, ' '), '1 234,5 DUKT');
	assert.deepEqual(['0,5', '1 000,25', '7.5', undefined].map(typed), ['0.5', '1000.25', '7.5', undefined]);
	speak('cs');
	assert.equal(t('{0|day|days}', 3), '3 dny');
	assert.equal(t('Not in any book {0}', 'x'), 'Not in any book x');
});

test('what the wallet program says is translated whole, or stays as it is', () => {
	const says = 'Take 1250.5 DUKT back from Ada. They are free after 21 days';
	assert.equal(heard(says), says);
	speak('sk');
	assert.equal(heard(says).replace(/\s/g, ' '), 'Vybrať 1 250,5 DUKT od validátora Ada. Voľné budú po 21 dňoch');
	assert.equal(heard('Do exactly this: {"send":"all"}'), 'Do exactly this: {"send":"all"}');
	assert.equal(heard('Send 1 DUKT to dukat1abc').replace(/\s/g, ' '), 'Poslať 1 DUKT na dukat1abc');
	assert.match(heard('out for staying away. It may return from 24 December 2026, 22:05'), /24\. decembra 2026.*22:05/);
	for (const [en] of CHAIN) assert.notEqual(heard(en.replace(/\{\d\}/g, 'x')), en, 'an earlier pattern or none fits: ' + en);
});

test('the patterns are what the programs really say', () => {
	const programs = ['../../tools/dukat-chain/cmd/dukat-wallet/', '../../deploy/', 'src-tauri/src/'].flatMap((folder) => {
		const at = new URL('../' + folder, import.meta.url);
		return readdirSync(at).filter((f) => /\.(go|sh|rs)$/.test(f)).map((f) => readFileSync(new URL(f, at), 'utf8'));
	}).join('\n').replace(/\\"/g, '"').toLowerCase();
	for (const [en] of CHAIN) {
		const longest = en.split(/\{\d\}|"|\byes\b|\bno\b(?= on)|\babstain\b|goes on|dies out| \(/).map((x) => x.replace(/[.%]+$/, '').trim()).sort((a, b) => b.length - a.length)[0].toLowerCase();
		assert.ok(programs.includes(longest.replace('% of', '%% of')) || programs.includes(longest) || programs.includes(longest.replace(/(\d)%/g, '$1%%')), en);
	}
});
