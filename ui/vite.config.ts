import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [sveltekit({
    adapter: adapter(),
    preprocess: vitePreprocess(),
    compilerOptions: { runes: true },
    prerender: { entries: ['/invite-cards'] }
  })],
  server: {
    host: '127.0.0.1',
    open: false,
    fs: { allow: ['.', '../public'] }
  }
});
