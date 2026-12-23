import { error } from '@sveltejs/kit';
import { browser } from '$app/env';
import { isLocale } from '#lib/i18n/languages.ts';
import { speak } from '#lib/i18n/speak.ts';
import type { LayoutLoad } from './$types';

export const load: LayoutLoad = async ({ params }) => {
	if (!isLocale(params.lang)) error(404);
	if (browser) await speak(params.lang);
	return { locale: params.lang };
};
