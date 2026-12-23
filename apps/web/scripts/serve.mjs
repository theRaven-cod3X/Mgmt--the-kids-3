// Serves build/ the way the live site will: plain files, with the rule the game server sends on every
// page (SECURITY_HEADERS in server/server.js) minus the two outside services no screen here uses yet.
// A page the live site would stop is stopped here first. `npm run preview`, then http://localhost:4173
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const build = fileURLToPath(new URL('../build/', import.meta.url));
const port = Number(process.env.PORT) || 4173;
const headers = {
	'content-security-policy':
		"default-src 'self'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
	'x-content-type-options': 'nosniff',
	'referrer-policy': 'no-referrer'
};
/** @type {Record<string, string>} */
const types = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.json': 'application/json',
	'.png': 'image/png',
	'.svg': 'image/svg+xml',
	'.txt': 'text/plain; charset=utf-8',
	'.woff2': 'font/woff2'
};

createServer(async (request, response) => {
	let name = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
	if (name.endsWith('/')) name += 'index.html';
	const file = path.join(build, name);
	// Nothing outside build/ is ever read.
	const body = file.startsWith(build) ? await readFile(file).catch(() => null) : null;
	if (body === null) {
		// As the live web server will: the build's own not-found page, with the status 404.
		const page = await readFile(path.join(build, '404.html')).catch(() => 'Not found');
		response.writeHead(404, { ...headers, 'content-type': typeof page === 'string' ? types['.txt'] : types['.html'] }).end(page);
		return;
	}
	response.writeHead(200, { ...headers, 'content-type': types[path.extname(file)] ?? 'application/octet-stream' }).end(body);
}).listen(port, '127.0.0.1', () => console.log(`build/ is served on http://localhost:${port}`));
