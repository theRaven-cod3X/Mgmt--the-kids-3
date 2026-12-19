import { readFileSync } from 'node:fs';
import { svelte, vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

// Use the browser's existing modules, including its single translation catalogue.
// Only Svelte itself and the UI components belong in the generated panel.
const gameModule = /^(?:\.\.\/)+public\/([\w-]+\.js)$/;
const license = readFileSync(new URL('./node_modules/svelte/LICENSE.md', import.meta.url), 'utf8');

export default defineConfig({
  plugins: [
    svelte({ preprocess: vitePreprocess(), compilerOptions: { runes: true } }),
    {
      name: 'game-modules',
      enforce: 'pre',
      resolveId(source) {
        const match = gameModule.exec(source);
        if (match) return { id: './' + match[1], external: 'absolute' };
      }
    }
  ],
  publicDir: false,
  build: {
    lib: { entry: 'src/lib/mount.ts', formats: ['es'], fileName: () => 'invite-view.js' },
    target: 'es2022',
    outDir: 'panel',
    rolldownOptions: {
      output: {
        banner: '/*! Generated from ui/src/lib. Run npm run generate in ui/.\nSvelte\n' + license + '\n*/'
      }
    }
  }
});
