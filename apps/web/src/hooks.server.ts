// While the pages are written out at build time, each one is rendered in the language of its address.
import type { Handle } from '@sveltejs/kit/hooks';
import { loadLocales, runWithLocale } from 'wuchale/load-utils/server';
import { direction, isLocale, locales, pageLanguage } from '#lib/i18n/languages.ts';
import * as main from './locales/main.loader.server.svelte.js';

await loadLocales(main.key, main.loadCount, main.loadCatalog, locales);

export const handle: Handle = async ({ event, resolve }) => {
	const locale = isLocale(event.params.lang) ? event.params.lang : locales[0];
	return runWithLocale(locale, () =>
		resolve(event, {
			transformPageChunk: ({ html }) =>
				html.replace('%lang%', pageLanguage(locale)).replace('%dir%', direction(locale))
		})
	);
};
