// Looks at what `npm run build` wrote, without a browser: every language has its page, the page says
// which language and direction it is, its words are translated, and every file it asks for is there.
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
	if (!/<meta http-equiv="content-security-policy" content="script-src 'self' 'sha256-/i.test(html)) problems.push(`${code}: the page does not name its start script by checksum`);
	for (const [, file] of html.matchAll(/(?:href|src)="(?:\.\.?\/)*(_app\/[^"]+)"/g)) {
		await access(new URL(file, build)).catch(() => problems.push(`${code}: ${file} is missing`));
	}
}

for (const problem of problems) console.error(problem);
console.log(`${locales.length} languages checked, ${problems.length} problems.`);
if (problems.length) process.exit(1);
