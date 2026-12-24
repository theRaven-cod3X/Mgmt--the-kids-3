// The language of the window. English is the text itself, and tongues.ts holds the others. A text without a translation
// stays in English. The language is read once: whoever changes it gets the window anew.
import { CHAIN, WORDS } from './tongues.ts';

export type Tongue = 'en' | 'sk' | 'cs';
export const TONGUES: { is: Tongue; name: string }[] = [{ is: 'en', name: 'English' }, { is: 'sk', name: 'Slovenčina' }, { is: 'cs', name: 'Čeština' }];
const KEEP = 'dukat-tongue';

export let tongue: Tongue = 'en';
let numbers = 'en';
let dates = 'en-GB';
let book = new Map<string, string>();
/** What the wallet program and the node say: the English pattern, and its translation. */
let heardOf: [RegExp, string][] = [];
let rules = new Intl.PluralRules('en');

const pattern = (text: string) => new RegExp('^' + text.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\d\}/g, '(.+?)') + '$', 's');

export function speak(to: Tongue) {
	tongue = to;
	numbers = to;
	dates = to === 'en' ? 'en-GB' : to;
	rules = new Intl.PluralRules(to);
	const at = to === 'sk' ? 1 : 2;
	book = new Map(to === 'en' ? [] : WORDS.map((w) => [w[0], w[at]]));
	heardOf = to === 'en' ? [] : CHAIN.map((w) => [pattern(w[0]), w[at]]);
}
const kept = typeof localStorage === 'undefined' ? null : localStorage.getItem(KEEP);
if (kept === 'sk' || kept === 'cs') speak(kept);
if (typeof document !== 'undefined') document.documentElement.lang = tongue;

export function change(to: Tongue) {
	localStorage.setItem(KEEP, to);
	location.reload();
}

export const count = (n: number) => n.toLocaleString(numbers);
export const date = (at: Date, how: Intl.DateTimeFormatOptions) => at.toLocaleString(dates, how);
/** The mark between whole dukáty and their parts. */
export const point = () => (tongue === 'en' ? '.' : ',');

/** Which of the forms fits a number: one and more in English, one, two to four, and more in Slovak and Czech. */
function form(n: number, forms: string[]) {
	const at = { one: 0, few: 1 }[rules.select(n) as 'one' | 'few'] ?? forms.length - 1;
	return forms[Math.min(at, forms.length - 1)];
}

/** Puts in what was given: {0} as it is, and {0|block|blocks} as a number with the word that fits it. */
const fill = (text: string, given: readonly (string | number)[]) =>
	text.replace(/\{(\d)(?:\|([^}]*))?\}/g, (_, at, forms) => {
		const one = given[Number(at)];
		return forms === undefined ? (typeof one === 'number' ? count(one) : String(one)) : count(Number(one)) + ' ' + form(Number(one), forms.split('|'));
	});

export const t = (text: string, ...given: (string | number)[]) => fill(book.get(text) ?? text, given);

/** What the wallet program or the node said, in the language of the window. What is not known stays as it is. */
export function heard(text: string): string {
	for (const [says, into] of heardOf) {
		const found = says.exec(text);
		if (found) return fill(into, found.slice(1).map(inside));
	}
	return text;
}
function inside(text: string) {
	if (/^\d+(\.\d+)? DUKT$/.test(text)) return coins(text);
	if (/^\d+ [A-Z][a-z]+ \d{4}, \d\d:\d\d$/.test(text)) return date(new Date(text.replace(',', '')), { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
	return text;
}

/** "1234.5 DUKT" as a number people read. */
export function nice(text = '0 DUKT') {
	const [whole, rest] = text.replace(' DUKT', '').split('.');
	return count(Number(whole)) + (rest ? point() + rest : '');
}
export const coins = (text?: string) => nice(text) + ' DUKT';
/** An amount as somebody types it, the way the wallet program reads it: 1 234,5 is 1234.5. */
export const typed = <T extends string | undefined>(text: T) => (tongue === 'en' ? text : text?.replace(/\s/g, '').replace(',', '.')) as T;
