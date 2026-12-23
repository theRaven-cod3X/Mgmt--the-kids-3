// The languages of the new build: every language of the game.
// Their names and writing direction come from the game's own list, so nothing is kept twice.
import { LANGUAGES, LANGUAGE_GROUPS, RTL_LANGUAGES } from '#lib/game/config.ts';
import { locales, type Locale } from '../../locales/data.js';

export { locales, type Locale };

/** A language's name, written in that language and never translated. */
export const languageName = (locale: Locale) => LANGUAGES[locale] ?? locale;

export const isLocale = (value: string | undefined): value is Locale =>
	locales.includes(value as Locale);

export const direction = (locale: string) => (RTL_LANGUAGES.includes(locale) ? 'rtl' : 'ltr');

const ANIMALS = new Set(LANGUAGE_GROUPS.find(([group]) => group === 'Animal')?.[1]);

/** What the page tells browsers and screen readers it is written in. Animal talk is English underneath. */
export const pageLanguage = (locale: string) => (ANIMALS.has(locale) ? 'en' : locale);

/** The address of a screen in one language, such as /en/#game. */
export const address = (locale: Locale, screen = '') => `/${locale}/${screen ? '#' + screen : ''}`;
