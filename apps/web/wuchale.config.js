// Translations: wuchale collects the words written in the components into src/locales/*.po.
// Add a language here, run `npm run words`, then `npm run words:carry` and translate what is left.
import { adapter as svelte } from '@wuchale/svelte';
import { defineConfig } from 'wuchale';

export default defineConfig({
	// The order of LANGUAGES in public/config.js. The last four are the animal languages: English that
	// the game's own speak.js turns into animal talk (`npm run words:carry` writes them).
	locales: [
		'en', 'de', 'nl', 'da', 'sv', 'cs', 'sk', 'pl', 'uk', 'ru', 'es', 'fr', 'it', 'pt', 'zh', 'ja', 'ar', 'he',
		'vi', 'id', 'tr', 'el', 'ro', 'hu', 'fi', 'ko', 'hi', 'bn', 'sw', 'no', 'tl', 'th', 'fa', 'ur', 'ms',
		'cat', 'dog', 'snake', 'mouse'
	],
	ai: null, // no outside translation service: the .po files are translated by hand
	adapters: {
		main: svelte({ loader: 'sveltekit' })
	}
});
