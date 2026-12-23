import { error } from '@sveltejs/kit';
import { browser } from '$app/env';
import { loadLocale } from 'wuchale/load-utils';
import { isLocale } from '#lib/i18n/languages.ts';
// Registers the word lists first, so the language is ready before the first screen is drawn.
import '../../locales/main.loader.svelte.js';
import type { LayoutLoad } from './$types';

export const load: LayoutLoad = async ({ params }) => {
	if (!isLocale(params.lang)) error(404);
	if (browser) await loadLocale(params.lang);
	return { locale: params.lang };
};
