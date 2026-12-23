// Looks at what `npm run build` wrote, without a browser: every language has its page, the page says
// which language and direction it is, its words are translated, every file it asks for is there, and
// no page carries code of its own (the game allows scripts only from its own files).
import { access, readFile } from 'node:fs/promises';
import { LANGUAGE_GROUPS, RTL_LANGUAGES } from 'pip-core/config';
import { locales } from '../src/locales/data.js';

const build = new URL('../build/', import.meta.url);
const animals = new Set(LANGUAGE_GROUPS.find(([group]) => group === 'Animal')?.[1]);
/** @type {string[]} */
const problems = [];

const english = await readFile(new URL('en/index.html', build), 'utf8').catch(() => null);
if (english === null) {
	console.error('No build found. Run npm run build first.');
	process.exit(1);
}
const sentence = (/** @type {string} */ html) => /<p[^>]*>([^<]+)<\/p>/.exec(html)?.[1];

for (const code of locales) {
	const html = await readFile(new URL(code + '/index.html', build), 'utf8').catch(() => null);
	if (html === null) {
		problems.push(`${code}: no page was written`);
		continue;
	}
	const lang = animals.has(code) ? 'en' : code;
	const dir = RTL_LANGUAGES.includes(code) ? 'rtl' : 'ltr';
	if (!html.includes(`<html lang="${lang}" dir="${dir}">`)) problems.push(`${code}: the page does not say lang="${lang}" dir="${dir}"`);
	if (!html.includes('id="game"')) problems.push(`${code}: the #game place is missing`);
	if (code !== 'en' && !animals.has(code) && sentence(html) === sentence(english)) problems.push(`${code}: the page is still in English`);
	if (/<script(?![^>]*\bsrc=)[^>]*>/.test(html)) problems.push(`${code}: the page carries a script of its own`);
	if (/<style[\s>]/.test(html)) problems.push(`${code}: the page carries a style sheet of its own`);
	if (/\son[a-z]+="/.test(html)) problems.push(`${code}: the page carries code in an attribute`);
	for (const [, file] of html.matchAll(/(?:href|src)="\/?(?:\.\.?\/)*(_app\/[^"]+)"/g)) {
		await access(new URL(file, build)).catch(() => problems.push(`${code}: ${file} is missing`));
	}
}

// The page for an address with nothing behind it follows the same rule.
const lost = await readFile(new URL('404.html', build), 'utf8').catch(() => null);
if (lost === null) problems.push('404.html: the not-found page was not written');
else if (/<script(?![^>]*\bsrc=)[^>]*>/.test(lost) || /<style[\s>]/.test(lost)) problems.push('404.html: the page carries code of its own');

for (const problem of problems) console.error(problem);
console.log(`${locales.length} languages checked, ${problems.length} problems.`);
if (problems.length) process.exit(1);
