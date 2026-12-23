// Which language the screens speak right now, in the browser.
// SvelteKit may fetch a page before it is opened (a pointer resting on a link is enough), and that runs
// the page's loading code. So the language that was loaded last is not always the one on the screen:
// `keep` puts the right one back.
import { loadLocale } from 'wuchale/load-utils';
// Registers the word lists first, so the language is ready before the first screen is drawn.
import '../../locales/main.loader.svelte.js';
import type { Locale } from './languages.ts';

let spoken: Locale | undefined;

/** Bring a language's words and speak it. */
export async function speak(locale: Locale) {
	spoken = locale;
	await loadLocale(locale);
}

/** Make sure the screen that is shown speaks its own language. */
export function keep(locale: Locale) {
	if (spoken !== locale) void speak(locale);
}
