// The languages of the new build: every language of the game that people speak.
// Their names and writing direction come from the game's own list, so nothing is kept twice.
import { LANGUAGES, RTL_LANGUAGES } from '#lib/game/config.ts';
import { locales, type Locale } from '../../locales/data.js';

export { locales, type Locale };

/** A language's name, written in that language and never translated. */
export const languageName = (locale: Locale) => LANGUAGES[locale] ?? locale;

export const isLocale = (value: string | undefined): value is Locale =>
	locales.includes(value as Locale);

export const direction = (locale: string) => (RTL_LANGUAGES.includes(locale) ? 'rtl' : 'ltr');

/** The address of a screen in one language, such as /en/#game. */
export const address = (locale: Locale, screen = '') => `/${locale}/${screen ? '#' + screen : ''}`;
