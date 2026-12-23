// The game allows only scripts that come from its own files (script-src 'self'), and SvelteKit writes
// a few lines of starting code straight into each page. This runs after the build and moves those
// lines into a file of their own under _app/, so the pages start under the game's rule unchanged.
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';

const build = new URL('../build/', import.meta.url);
const folder = '_app/immutable/start/';
await mkdir(new URL(folder, build), { recursive: true });

/** @param {URL} dir @returns {Promise<URL[]>} */
async function pages(dir) {
	const found = [];
	for (const entry of await readdir(dir, { withFileTypes: true })) {
		if (entry.isDirectory()) found.push(...(await pages(new URL(entry.name + '/', dir))));
		else if (entry.name.endsWith('.html')) found.push(new URL(entry.name, dir));
	}
	return found;
}

let moved = 0;
const files = new Set();
for (const page of await pages(build)) {
	const html = await readFile(page, 'utf8');
	/** @type {[string, string][]} */
	const writes = [];
	const next = html.replace(/<script>([\s\S]*?)<\/script>/g, (_, code) => {
		// The file is found by its address, so the code may only name whole addresses.
		if (/import\(\s*["']\.{1,2}\//.test(code)) throw Error(`${page.pathname}: starting code names a file by a relative address`);
		const name = createHash('sha256').update(code).digest('hex').slice(0, 16) + '.js';
		writes.push([name, code]);
		return `<script src="/${folder}${name}"></script>`;
	});
	for (const [name, code] of writes) {
		await writeFile(new URL(folder + name, build), code);
		files.add(name);
		moved += 1;
	}
	if (next !== html) await writeFile(page, next);
}
console.log(`Starting code moved out of ${moved} pages into ${files.size} files.`);
