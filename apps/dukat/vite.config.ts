import { fileURLToPath } from 'node:url';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	// The fonts and pictures are the wallet page's own (tools/dukat-chain/cmd/dukat-wallet/page).
	server: { fs: { allow: ['../../tools/dukat-chain/cmd/dukat-wallet/page'] } },
	resolve: { alias: { $art: fileURLToPath(new URL('../../tools/dukat-chain/cmd/dukat-wallet/page', import.meta.url)) } },
	clearScreen: false,
	plugins: [
		sveltekit({
			compilerOptions: {
				runes: ({ filename }) => (filename.split(/[/\\]/).includes('node_modules') ? undefined : true)
			},
			// Plain files inside the app. Nothing is loaded from anywhere else.
			adapter: adapter({ pages: 'build', assets: 'build', strict: true }),
			paths: { relative: false }
		})
	]
});
