import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { wuchale } from 'wuchale/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	// pip-core and the files it passes on live outside this folder.
	server: { fs: { allow: ['../../packages', '../../public'] } },
	plugins: [
		wuchale(),
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// The start script stands in the page itself. Its checksum goes into the page, so no other inline script runs.
			// The web server adds the rest of the policy (deploy/Caddyfile).
			csp: { mode: 'hash', directives: { 'script-src': ['self'] } },
			// Plain files that any web server (or Tauri) can serve: no Node needed to show a page.
			adapter: adapter({ pages: 'build', assets: 'build', strict: true })
		})
	]
});
