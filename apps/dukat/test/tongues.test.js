// The translations: complete, with the same blanks as the English texts, and the right words beside numbers.
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { EXAM } from '../src/lib/exam.ts';
import { SPECIES } from '../src/lib/fossils.ts';
import { TILES } from '../src/lib/land.ts';
import { PATTERNS } from '../src/lib/patterns.ts';
import { PUZZLES } from '../src/lib/puzzles.ts';
import { CHAPTERS, LEVELS, QUESTS } from '../src/lib/quests.ts';
import { PIECES, PRIZES, WEEK_ANIMALS } from '../src/lib/rules.ts';
import { SEEDS } from '../../../tools/dukat-chain/cmd/dukat-wallet/page/shapes.js';
import { sharedWords } from '../../../public/shared-words.js';
import { appWords, gameTexts } from '../../../scripts/app-words.mjs';
import { gameWords } from '../src/lib/game-words.js';
import { STORY } from '../src/lib/story.ts';
import { coins, count, dir, exact, heard, nice, purse, speak, t, TONGUES, typed } from '../src/lib/tongue.ts';

const OTHERS = TONGUES.map(([to]) => to).filter((to) => to !== 'en');
const BOOKS = await Promise.all(OTHERS.map(async (to) => [to, await import(`../src/lib/tongues/${to}.ts`)]));
/** How many words stand beside a number, where it is not two. */
const FORMS = { hu: 1, tr: 1, fa: 1, bn: 1, zh: 1, ja: 1, ko: 1, vi: 1, th: 1, id: 1, ms: 1, tl: 1, sw: 1, cs: 3, sk: 3, pl: 3, uk: 3, ru: 3, ro: 3, ar: 3 };
/** Pip and Beep in the letters of the language, where they are written that way. */
const NAMES = { uk: ['Піп', 'Біп'], ru: ['Пип', 'Бип'], el: ['Πιπ', 'Μπιπ'] };

afterEach(() => speak('en'));
const SOURCE = new URL('../src/', import.meta.url);
const read = (file) => readFileSync(new URL(file, SOURCE), 'utf8');

/** Every English text the window translates: what stands in t('…'), and the tables it draws from. */
function texts() {
	const all = new Set();
	for (const file of readdirSync(SOURCE, { recursive: true }).filter((f) => /\.(ts|svelte)$|planet-map\.js$/.test(f) && !/tongue\.ts$|tongues\//.test(f)))
		for (const [, one, other] of read(file).matchAll(/\bt\((?:[^'()]*\? )?'([^']+)'(?: : '([^']+)')?/g)) {
			all.add(one);
			if (other) all.add(other);
		}
	const table = (rows, ...keys) => rows.forEach((r) => keys.forEach((k) => r[k] && [r[k]].flat().forEach((x) => all.add(x))));
	table(QUESTS, 'name', 'how');
	table(CHAPTERS, 'name', 'says');
	table(LEVELS, 'name', 'says');
	table(SPECIES, 'name', 'says');
	table(PATTERNS, 'name', 'does');
	table([...PIECES, ...PRIZES.flat(), ...WEEK_ANIMALS, ...SEEDS], 'name');
	table(PUZZLES, 'name', 'goal', 'says');
	TILES.forEach((name) => all.add(name));
	table(EXAM, 'ask', 'answers', 'why');
	for (const [file, name] of [['lib/senate.ts', 'STANCES'], ['lib/ui/Trial.svelte', 'POTS']])
		for (const [, says] of new RegExp(`const ${name}\\b.*?};`, 's').exec(read(file))[0].matchAll(/: '([^']+)'/g)) all.add(says);
	for (const [, says] of read('lib/ui/Propose.svelte').matchAll(/\bsays: '([^']+)'/g)) all.add(says);
	for (const [, says] of readFileSync(new URL('../../../tools/dukat-chain/cmd/dukat-wallet/practice.go', import.meta.url), 'utf8').matchAll(/Character: "([^"]+)"/g)) all.add(says);
	table(STORY, 'name', 'until', 'tells', 'means');
	for (const file of ['routes/+layout.svelte', 'lib/ui/HowValidator.svelte'])
		for (const [, says] of read(file).matchAll(/\b(?:name|says): '([^']+)'/g)) all.add(says);
	for (const [, name] of /const OCCASIONS.*?};/s.exec(read('lib/senate.ts'))[0].matchAll(/: '([^']+)'/g)) all.add(name);
	for (const [, name] of /const COLOURS.*?];/s.exec(read('lib/senate.ts'))[0].matchAll(/'([A-Z][^']+)'/g)) all.add(name);
	for (const [, name] of /const KNOWN.*?};/s.exec(read('lib/tongue.ts'))[0].matchAll(/'([A-Z][^']+)'/g)) all.add(name);
	for (const [, name] of /var seatNames[^}]*}/.exec(readFileSync(new URL('../../../tools/dukat-chain/cmd/dukat-wallet/senate.go', import.meta.url), 'utf8'))[0].matchAll(/"([^"]+)"/g)) all.add(name);
	for (const [, name] of /const NAMES.*?\};/s.exec(read('lib/season.ts'))[0].matchAll(/: '([^']+)'/g)) all.add(name);
	return all;
}
const CHAIN = BOOKS[0][1].chain;
const blanks = (text) => [...text.matchAll(/\{(\d)/g)].map((m) => m[1]).sort().join();

test('every text of the translated rooms is there in each language, and none is left over', () => {
	const wanted = [...texts()].sort();
	const heard = Object.keys(BOOKS[0][1].chain);
	assert.deepEqual(readdirSync(new URL('lib/tongues', SOURCE)).sort(), OTHERS.map((to) => to + '.ts').sort());
	for (const [to, { words, chain }] of BOOKS) {
		assert.deepEqual(Object.keys(words).sort(), wanted, to);
		assert.deepEqual(Object.keys(chain), heard, to);
	}
});

test('the lantern game speaks every language of the window, in the website’s words', () => {
	assert.equal(readFileSync(new URL('lib/game-words.js', SOURCE), 'utf8'), appWords(), 'run node scripts/app-words.mjs');
	for (const to of OTHERS) for (const text of gameTexts()) assert.ok(sharedWords[to][text] ?? gameWords[to][text], to + ': ' + text);
});

test('the languages are those of the website, in its order', () => {
	const flags = readFileSync(new URL('../../../public/flags.js', import.meta.url), 'utf8');
	for (const [to, name] of TONGUES) assert.ok(flags.includes(name), to + ' ' + name);
	assert.equal(TONGUES.length, 35);
});

test('a translation keeps the blanks, the bold part and the names, and gives the words a number needs', () => {
	for (const [to, { words, chain }] of BOOKS)
		for (const [en, text] of Object.entries({ ...words, ...chain })) {
			const where = to + ': ' + text;
			assert.ok(text && text === text.trim() && !/"/.test(text.replace(/"\{\d\}"/g, '')), where);
			// The program names the rule in English. The translation speaks of a rule, and the trial below it lists the change.
			if (en.startsWith('This would mean {0}.')) assert.equal(blanks(text), '', where);
			else if (!/^Every world|equal validators|^A validator keeps/.test(en)) assert.equal(blanks(text), blanks(en), where);
			else assert.deepEqual(new Set(blanks(text)), new Set(blanks(en)), where);
			assert.equal(text.split('**').length, en.split('**').length, where);
			for (const [, forms] of text.matchAll(/\{\d\|([^}]*)\}/g)) assert.equal(forms.split('|').length, FORMS[to] ?? 2, where);
			for (const word of ['DUKT', 'XP', 'GB', 'Ctrl+C']) assert.equal(text.includes(word), en.includes(word), where);
			const [pip, beep] = NAMES[to] ?? ['Pip', 'Beep'];
			assert.equal(text.includes(pip), en.includes('Pip'), where);
			assert.equal(text.includes(beep), en.includes('Beep'), where);
			const wrong = { sk: /[ěřů]/, cs: /[ľĺŕôä]/ }[to];
			assert.ok(!wrong?.test(text), 'the other language: ' + where);
		}
});

test('the message on the desktop speaks every language too', () => {
	const alarms = JSON.parse(readFileSync(new URL('../src-tauri/alarms.json', import.meta.url), 'utf8'));
	assert.deepEqual(Object.keys(alarms), TONGUES.map(([to]) => to));
	for (const [to, says] of Object.entries(alarms)) assert.ok(Object.keys(says).join() === Object.keys(alarms.en).join() && Object.values(says).every(Boolean), to);
});

test('numbers, dates and the side a line begins on follow the language', async () => {
	await speak('bn');
	assert.equal(t('{0|hour|hours}', 1234), '1,234 ঘণ্টা');
	assert.equal(t('The chain wrote {0|block|blocks}.', 3).includes('3টি'), true, 'a word can touch its number');
	await speak('sw');
	assert.equal(t('{0|hour|hours}', 5), 'saa 5', 'or stand before it');
	assert.equal(typed('12.5'), '12.5');
	await speak('ar');
	assert.equal(dir, 'rtl');
	assert.match(t('{0} GB are free. A chain wants 20.', 24), /\u206624 GB\u2069/, 'the number stays before its unit');
	assert.equal(coins('1 DUKT'), '\u20661 DUKT\u2069');
	assert.equal(t('+15 XP'), '\u2066+15 XP\u2069', 'and so does the plus');
	assert.match(count(1234), /^[\d.,]+$/, 'the digits stay those that amounts are typed with');
	await speak('fa');
	assert.match(heard('out for staying away. It may return from 24 December 2026, 22:05'), /2026/, 'the year is the same everywhere');
	await speak('de');
	assert.equal(dir, 'ltr');
	assert.equal(typed('1.234,5'), '1234.5');
	assert.equal(typed('1.234'), '1234');
});

test('numbers and their words follow the language', async () => {
	assert.equal(t('{0|hour|hours}', 1), '1 hour');
	assert.equal(nice('1234.5 DUKT'), '1,234.5');
	assert.equal(typed('12.5'), '12.5');
	await speak('sk');
	assert.deepEqual([1, 2, 4, 5, 0, 22].map((n) => t('{0|hour|hours}', n)), ['1 hodina', '2 hodiny', '4 hodiny', '5 hodín', '0 hodín', '22 hodín']);
	assert.equal(coins('1234.5 DUKT').replace(/\s/g, ' '), '1 234,5 DUKT');
	assert.deepEqual(['0,5', '1 000,25', '7.5', undefined].map(typed), ['0.5', '1000.25', '7.5', undefined]);
	await speak('cs');
	assert.equal(t('{0|day|days}', 3), '3 dny');
	assert.equal(t('Not in any book {0}', 'x'), 'Not in any book x');
});

test('less than one DUKT is shown in groš, and every other amount stays as it is', async () => {
	assert.deepEqual(['0.01', '0.5', '0.012622', '0.000001', '0.99', '1', '10.05', '0', '1234.5'].map((n) => coins(n + ' DUKT')), ['1 groš', '50 groš', '1.2622 groš', '0.0001 groš', '99 groš', '1 DUKT', '10.05 DUKT', '0 DUKT', '1,234.5 DUKT']);
	assert.equal(exact('0.01 DUKT'), '0.01 DUKT', 'what is signed also stands in the chain’s own coin');
	assert.deepEqual([purse('0.2 DUKT'), purse('1200 DUKT')], [['20', 'groš'], ['1,200', 'DUKT']]);
	assert.equal(t('**{0} DUKT** in rewards wait at {1}.', nice('0.25 DUKT'), 'Ada'), '**25 groš** in rewards wait at Ada.');
	assert.deepEqual(['50 groš', '1 gros', '250 Groš', '1.5 groš', '0.0001 groš'].map(typed), ['0.50', '0.01', '2.50', '0.015', '0.000001'], 'a field that asks for DUKT also takes groš');
	assert.deepEqual(['1 234 groš', '1,500 groš', '1,234.5 groš', '1,5 groš', '1.2.3 groš'].map(typed), ['12.34', '15.00', '12.345', '1,5 groš', '1.2.3 groš'], 'what could be read in two ways stays as it was typed, and the wallet program refuses it');
	await speak('cs');
	assert.deepEqual(['0.01', '0.03', '0.05', '0.015'].map((n) => coins(n)), ['1 groš', '3 groše', '5 grošů', '1,5 groše']);
	assert.deepEqual(['1,5 groše', '1 234,5 grošů'].map(typed), ['0.015', '12.345']);
	await speak('sk');
	assert.deepEqual(['0.03', '0.05', '0.015', '0.22'].map((n) => coins(n)), ['3 groše', '5 grošov', '1,5 groša', '22 grošov']);
	await speak('ar');
	assert.equal(coins('0.05'), '\u20665 groš\u2069');
});

test('what the wallet program says is translated whole, or stays as it is', async () => {
	const says = 'Take 1250.5 DUKT back from Ada. They are free after 21 days';
	assert.equal(heard(says), says);
	await speak('sk');
	assert.equal(heard(says).replace(/\s/g, ' '), 'Vybrať 1 250,5 DUKT od validátora Ada. Voľné budú po 21 dňoch');
	assert.equal(heard('Do exactly this: {"send":"all"}'), 'Do exactly this: {"send":"all"}');
	assert.equal(heard('Send 1 DUKT to dukat1abc').replace(/\s/g, ' '), 'Poslať 1 DUKT na dukat1abc');
	assert.match(heard('out for staying away. It may return from 24 December 2026, 22:05'), /24\. decembra 2026.*22:05/);
	for (const en of Object.keys(CHAIN)) assert.notEqual(heard(en.replace(/\{\d\}/g, 'x')), en, 'an earlier pattern or none fits: ' + en);
});

test('the patterns are what the programs really say', () => {
	const programs = ['../../tools/dukat-chain/cmd/dukat-wallet/', '../../deploy/', 'src-tauri/src/', '../../contracts/dao-common/src/', '../../contracts/dao-timelock/src/'].flatMap((folder) => {
		const at = new URL('../' + folder, import.meta.url);
		return readdirSync(at).filter((f) => /\.(go|sh|rs)$/.test(f)).map((f) => readFileSync(new URL(f, at), 'utf8'));
	}).join('\n').replace(/\\"/g, '"').toLowerCase();
	for (const en of Object.keys(CHAIN)) {
		const longest = en.split(/\{\d\}|"|\byes\b|\bno\b(?= on)|\babstain\b|goes on|dies out|far fewer squares|about as many squares|clearly more squares| \(|(?<=Senate's )(?:agenda|report)|(?<=winning the )(?:shared world|mosaic)/).map((x) => x.replace(/[.%]+$/, '').trim()).sort((a, b) => b.length - a.length)[0].toLowerCase();
		assert.ok(programs.includes(longest.replace('% of', '%% of')) || programs.includes(longest) || programs.includes(longest.replace(/(\d)%/g, '$1%%')), en);
	}
});
