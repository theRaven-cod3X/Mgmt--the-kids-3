// Translations: wuchale collects the words written in the components into src/locales/*.po.
// Add a language here, run `npm run words`, then translate the new .po file.
import { adapter as svelte } from '@wuchale/svelte';
import { defineConfig } from 'wuchale';

export default defineConfig({
	locales: ['en', 'cs', 'sk', 'de'],
	ai: null, // no outside translation service: the .po files are translated by hand
	adapters: {
		main: svelte({ loader: 'sveltekit' })
	}
});
