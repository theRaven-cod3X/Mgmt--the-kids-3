// Carries the game's existing translations into the new build.
// For every sentence in src/locales/<language>.po that has no translation yet, this looks the same
// English sentence up in public/i18n.js and writes its translation in. Nothing already translated is
// touched. The four animal languages have no list: the game's own speak.js turns English into their
// talk, and that is what is written for them, for any sentence.
// Run it after `npm run words`; with --check it changes nothing and fails if work is left.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { isAnimal, setLanguage, t, wordsOf } from '../../../public/i18n.js';

const dir = new URL('../src/locales/', import.meta.url);
const check = process.argv.includes('--check');

/** The game names its blanks ({g}, {n}); wuchale numbers them in reading order ({0}, {1}). */
const numbered = (/** @type {string} */ sentence) => {
	/** @type {string[]} */
	const names = [];
	const text = sentence.replace(/\{(\w+)\}/g, (_, /** @type {string} */ name) => {
		if (!names.includes(name)) names.push(name);
		return '{' + names.indexOf(name) + '}';
	});
	return { text, names };
};

const quote = (/** @type {string} */ text) => JSON.stringify(text);

// wuchale writes a file for a new language only when a new sentence arrives. Start it from the
// English one, with nothing translated yet.
const { locales } = await import('../src/locales/data.js');
const english = await readFile(new URL('en.po', dir), 'utf8');
for (const code of locales) {
	const path = new URL(code + '.po', dir);
	if (check || (await readFile(path, 'utf8').catch(() => null)) !== null) continue;
	const [header, ...sentences] = english.split('\n\n');
	const empty = sentences.map((/** @type {string} */ entry) => entry.replace(/^msgstr ".*"$/m, 'msgstr ""'));
	await writeFile(path, [header.replace('"Language: en\\n"', `"Language: ${code}\\n"`), ...empty].join('\n\n'));
}

let carried = 0;
let waiting = 0;
for (const file of (await readdir(dir)).filter((name) => name.endsWith('.po')).sort()) {
	const code = file.slice(0, -3);
	const animal = isAnimal(code);
	// Animals speak from the English sentences; any full language lists them all.
	const words = wordsOf(animal ? 'de' : code) ?? {};
	// The same sentence, as wuchale writes it, and how its blanks were named.
	const known = new Map(
		Object.keys(words).map((sentence) => {
			const { text, names } = numbered(sentence);
			return [text, { english: sentence, names }];
		})
	);
	const path = new URL(file, dir);
	const original = await readFile(path, 'utf8');
	const next = original.replace(/^msgid (".+")\nmsgstr ""$/gm, (/** @type {string} */ whole, /** @type {string} */ id) => {
		const sentence = JSON.parse(id);
		if (code === 'en') return whole; // English is the sentence itself
		// An animal can say a sentence the game has never said: its blanks are already numbered.
		const blanks = [...new Set(Array.from(sentence.matchAll(/\{(\w+)\}/g), (found) => found[1]))];
		const match = known.get(sentence) ?? (animal ? { english: sentence, names: blanks } : undefined);
		if (!match) {
			waiting += 1;
			console.log(`${code}: no translation yet for ${id}`);
			return whole;
		}
		const spoken = animal ? (setLanguage(code), t(match.english, Object.fromEntries(match.names.map((name) => [name, '{' + name + '}'])))) : words[match.english];
		const translated = spoken.replace(/\{(\w+)\}/g, (blank, name) =>
			match.names.includes(name) ? '{' + match.names.indexOf(name) + '}' : blank
		);
		carried += 1;
		return `msgid ${id}\nmsgstr ${quote(translated)}`;
	});
	if (next !== original && !check) await writeFile(path, next);
	// Anything still empty that the lines above could not read, such as a sentence written over several lines.
	const unread = [...next.matchAll(/^msgid (?!""\nmsgstr ""\n")[\s\S]*?\nmsgstr ""$(?!\n")/gm)].length - [...next.matchAll(/^msgid (".+")\nmsgstr ""$(?!\n")/gm)].length;
	if (unread > 0) {
		waiting += unread;
		console.log(`${code}: ${unread} longer sentences wait for a translation`);
	}
}
console.log(`${carried} carried over, ${waiting} waiting for a translation.`);
if (check && (carried || waiting)) process.exit(1);
