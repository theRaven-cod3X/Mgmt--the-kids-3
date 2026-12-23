// One copy of this page is written out for each language.
import { locales } from '#lib/i18n/languages.ts';
import type { EntryGenerator } from './$types';

export const entries: EntryGenerator = () => locales.map((lang) => ({ lang }));
