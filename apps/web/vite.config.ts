import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { wuchale } from 'wuchale/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	// pip-core and the files it passes on live outside this folder.
	server: { fs: { allow: ['../../packages', '../../public', '../../brand', '../../crossroads'] } },
	plugins: [
		wuchale(),
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// Plain files that any web server (or Tauri) can serve: no Node needed to show a page.
			// 404.html is what the web server sends for an address under a language folder that has no page.
			adapter: adapter({ pages: 'build', assets: 'build', fallback: '404.html', strict: true }),
			// Whole addresses (/_app/...), so a page's files are found from any folder and from a separate start file.
			paths: { relative: false }
		})
	]
});
