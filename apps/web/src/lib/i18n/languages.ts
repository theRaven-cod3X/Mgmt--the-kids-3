// The languages the new build speaks so far. Each name is written in its own language and never translated.
// The full list of the game is LANGUAGES in public/config.js; a language joins here once its .po file is translated.
import { locales, type Locale } from '../../locales/data.js';

export { locales, type Locale };

export const LANGUAGE_NAMES: Record<Locale, string> = {
	en: 'English',
	cs: 'Čeština',
	sk: 'Slovenčina',
	de: 'Deutsch'
};

/** Languages written from right to left (RTL_LANGUAGES in public/config.js). */
const RTL = new Set(['ar', 'he', 'fa', 'ur']);

export const isLocale = (value: string | undefined): value is Locale =>
	locales.includes(value as Locale);

export const direction = (locale: string) => (RTL.has(locale) ? 'rtl' : 'ltr');

/** The address of a screen in one language, such as /en/#game. */
export const address = (locale: Locale, screen = '') => `/${locale}/${screen ? '#' + screen : ''}`;
