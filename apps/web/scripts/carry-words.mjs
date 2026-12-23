// Carries the game's existing translations into the new build.
// For every sentence in src/locales/<language>.po that has no translation yet, this looks the same
// English sentence up in public/i18n.js and writes its translation in. Nothing already translated is
// touched. Run it after `npm run words`; with --check it changes nothing and fails if work is left.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { wordsOf } from '../../../public/i18n.js';

const dir = new URL('../src/locales/', import.meta.url);
const check = process.argv.includes('--check');

/** The game names its blanks ({g}, {n}); wuchale numbers them in reading order ({0}, {1}). */
const numbered = (/** @type {string} */ sentence) => {
	/** @type {string[]} */
	const names = [];
	const text = sentence.replace(/\{(\w+)\}/g, (_, name) => {
		if (!names.includes(name)) names.push(name);
		return '{' + names.indexOf(name) + '}';
	});
	return { text, names };
};

const quote = (/** @type {string} */ text) => JSON.stringify(text);

let carried = 0;
let waiting = 0;
for (const file of (await readdir(dir)).filter((name) => name.endsWith('.po')).sort()) {
	const code = file.slice(0, -3);
	const words = wordsOf(code) ?? {};
	// The same sentence, as wuchale writes it, and how its blanks were named.
	const known = new Map(
		Object.keys(words).map((english) => {
			const { text, names } = numbered(english);
			return [text, { english, names }];
		})
	);
	const path = new URL(file, dir);
	const original = await readFile(path, 'utf8');
	const next = original.replace(/^msgid (".+")\nmsgstr ""$/gm, (whole, id) => {
		const sentence = JSON.parse(id);
		if (code === 'en') return whole; // English is the sentence itself
		const match = known.get(sentence);
		if (!match) {
			waiting += 1;
			console.log(`${code}: no translation yet for ${id}`);
			return whole;
		}
		const translated = words[match.english].replace(/\{(\w+)\}/g, (blank, name) =>
			match.names.includes(name) ? '{' + match.names.indexOf(name) + '}' : blank
		);
		carried += 1;
		return `msgid ${id}\nmsgstr ${quote(translated)}`;
	});
	if (next !== original && !check) await writeFile(path, next);
}
console.log(`${carried} carried over, ${waiting} waiting for a translation.`);
if (check && (carried || waiting)) process.exit(1);
