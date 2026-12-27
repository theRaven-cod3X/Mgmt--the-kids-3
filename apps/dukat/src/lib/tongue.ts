// The language of the window. English is the text itself, and tongues/ holds one book for each other language. A text
// without a translation stays in English. The language is read once: whoever changes it gets the window anew.

/** English texts, each with its translation. {0} is what is put in, **bold** is bold, and {0|…|…} a number with its words. */
export type Book = Record<string, string>;
type Books = { words: Book; chain: Book };

const BOOKS = {
	de: () => import('./tongues/de.ts'),
	nl: () => import('./tongues/nl.ts'),
	da: () => import('./tongues/da.ts'),
	sv: () => import('./tongues/sv.ts'),
	no: () => import('./tongues/no.ts'),
	cs: () => import('./tongues/cs.ts'),
	sk: () => import('./tongues/sk.ts'),
	pl: () => import('./tongues/pl.ts'),
	uk: () => import('./tongues/uk.ts'),
	ru: () => import('./tongues/ru.ts'),
	es: () => import('./tongues/es.ts'),
	fr: () => import('./tongues/fr.ts'),
	it: () => import('./tongues/it.ts'),
	pt: () => import('./tongues/pt.ts'),
	ro: () => import('./tongues/ro.ts'),
	hu: () => import('./tongues/hu.ts'),
	fi: () => import('./tongues/fi.ts'),
	el: () => import('./tongues/el.ts'),
	tr: () => import('./tongues/tr.ts'),
	ar: () => import('./tongues/ar.ts'),
	he: () => import('./tongues/he.ts'),
	fa: () => import('./tongues/fa.ts'),
	ur: () => import('./tongues/ur.ts'),
	hi: () => import('./tongues/hi.ts'),
	bn: () => import('./tongues/bn.ts'),
	zh: () => import('./tongues/zh.ts'),
	ja: () => import('./tongues/ja.ts'),
	ko: () => import('./tongues/ko.ts'),
	vi: () => import('./tongues/vi.ts'),
	th: () => import('./tongues/th.ts'),
	id: () => import('./tongues/id.ts'),
	ms: () => import('./tongues/ms.ts'),
	tl: () => import('./tongues/tl.ts'),
	sw: () => import('./tongues/sw.ts')
} satisfies Record<string, () => Promise<Books>>;
export type Tongue = 'en' | keyof typeof BOOKS;

/** Every language by its own name, in the order of the website (public/flags.js). */
export const TONGUES: [Tongue, string][] = [
	['en', 'English'],
	['de', 'Deutsch'],
	['nl', 'Nederlands'],
	['da', 'Dansk'],
	['sv', 'Svenska'],
	['no', 'Norsk'],
	['cs', 'Čeština'],
	['sk', 'Slovenčina'],
	['pl', 'Polski'],
	['uk', 'Українська'],
	['ru', 'Русский'],
	['es', 'Español'],
	['fr', 'Français'],
	['it', 'Italiano'],
	['pt', 'Português'],
	['ro', 'Română'],
	['hu', 'Magyar'],
	['fi', 'Suomi'],
	['el', 'Ελληνικά'],
	['tr', 'Türkçe'],
	['ar', 'العربية'],
	['he', 'עברית'],
	['fa', 'فارسی'],
	['ur', 'اردو'],
	['hi', 'हिन्दी'],
	['bn', 'বাংলা'],
	['zh', '中文'],
	['ja', '日本語'],
	['ko', '한국어'],
	['vi', 'Tiếng Việt'],
	['th', 'ภาษาไทย'],
	['id', 'Bahasa Indonesia'],
	['ms', 'Bahasa Melayu'],
	['tl', 'Tagalog'],
	['sw', 'Kiswahili']
];
/** These are written from right to left. */
const LEFTWARD = ['ar', 'he', 'fa', 'ur'];
const KEEP = 'dukat-tongue';

export let tongue: Tongue = 'en';
export let dir: 'ltr' | 'rtl' = 'ltr';
let numbers = 'en';
let dates = 'en-GB';
let group = ',';
let decimal = '.';
let book = new Map<string, string>();
/** What the wallet program and the node say: the English pattern, and its translation. */
let heardOf: [RegExp, string][] = [];
let rules = new Intl.PluralRules('en');

const pattern = (text: string) => new RegExp('^' + text.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\d\}/g, '(.+?)') + '$', 's');

export async function speak(to: Tongue) {
	const { words, chain } = to === 'en' ? { words: {}, chain: {} } : await BOOKS[to]();
	tongue = to;
	dir = LEFTWARD.includes(to) ? 'rtl' : 'ltr';
	// The digits are the same everywhere, because amounts are typed and signed with them.
	numbers = to + '-u-nu-latn';
	dates = to === 'en' ? 'en-GB' : numbers + '-ca-gregory';
	rules = new Intl.PluralRules(to);
	const parts = new Intl.NumberFormat(numbers).formatToParts(1234567.5);
	group = parts.find((p) => p.type === 'group')?.value ?? '';
	decimal = parts.find((p) => p.type === 'decimal')?.value ?? '.';
	book = new Map(Object.entries(words));
	heardOf = Object.entries(chain).map(([en, says]) => [pattern(en), says]);
}
/** Takes the language that this computer kept. The layout waits for it before it draws anything. */
export async function begin() {
	const kept = localStorage.getItem(KEEP);
	if (kept && Object.hasOwn(BOOKS, kept)) await speak(kept as Tongue);
	Object.assign(document.documentElement, { lang: tongue, dir });
}

export function change(to: Tongue) {
	localStorage.setItem(KEEP, to);
	location.reload();
}

export const count = (n: number) => n.toLocaleString(numbers);
export const date = (at: Date, how: Intl.DateTimeFormatOptions) => at.toLocaleString(dates, how.hour ? { ...how, hourCycle: 'h23' } : how);
/** The mark between whole dukáty and their parts. */
export const point = () => decimal;

/** Which of the forms fits a number. They stand in the order one, few, more, and a language has one to three of them. */
function form(n: number, forms: string[]) {
	const kind = rules.select(n);
	const at = kind === 'one' ? 0 : kind === 'few' || (kind === 'two' && forms.length === 3) ? 1 : forms.length - 1;
	return forms[Math.min(at, forms.length - 1)];
}

/** Puts in what was given: {0} as it is, and {0|block|blocks} as a number with the word that fits it. A word that begins with ~ touches the number. */
const fill = (text: string, given: readonly (string | number)[]) =>
	text.replace(/\{(\d)(?:\|([^}]*))?\}/g, (_, at, forms) => {
		const one = given[Number(at)];
		if (forms === undefined) return typeof one === 'number' ? count(one) : String(one);
		const word = form(Number(one), forms.split('|'));
		return count(Number(one)) + (word.startsWith('~') ? word.slice(1) : ' ' + word);
	});

/** Keeps a number before its unit where a line begins on the right: 24 GB would turn into GB 24. */
export const units = (text: string) => (dir === 'rtl' ? text.replace(/\+?\d[\d.,\s]*(?:DUKT|gro[sš]\p{L}*|GB|MB|XP)/gu, '\u2066$&\u2069') : text);

/** A groš is a hundredth of a dukát: the same coin, for small amounts. Czech and Slovak bend the word, for other languages it is a name. */
const GROS: Partial<Record<Tongue, Partial<Record<Intl.LDMLPluralRule, string>>>> = {
	cs: { few: 'groše', many: 'groše', other: 'grošů' },
	sk: { few: 'groše', many: 'groša', other: 'grošov' }
};
/** "0.0125 DUKT", in the numbers of this language, as 1.25 groš. One dukát and more stay as they are. */
const small = (text: string) =>
	text.replace(/(?<![\d.,])0[.,](\d+)([ \u00a0])DUKT(?!\p{L})/gu, (whole, parts: string, space: string) => {
		const [, before, after] = /^(\d\d)(\d*?)0*$/.exec(parts.padEnd(2, '0'))!;
		const n = Number(before + '.' + (after || '0'));
		return n ? count(Number(before)) + (after && decimal + after) + space + (GROS[tongue]?.[rules.select(n)] ?? 'groš') : whole;
	});

export const t = (text: string, ...given: (string | number)[]) => units(small(fill(book.get(text) ?? text, given)));

/** What the wallet program or the node said, in the language of the window. What is not known stays as it is. */
export function heard(text: string): string {
	for (const [says, into] of heardOf) {
		const found = says.exec(text);
		if (found) return units(fill(into, found.slice(1).map(inside)));
	}
	return text;
}
/** Words of the program that stand inside its sentences. */
const KNOWN: Book = { true: 'Yes', false: 'No', between: 'In between', contested: 'In between', Pattern: 'Pattern', Myth: 'Myth', Epoch: 'Epoch',
	'answer questions as Pip': 'Answer questions as Pip', 'play the characters of the world game': 'Play the characters of the world game', 'play the world game for members without a node': 'Play the world game for members without a node', 'let the other computers in': 'Let the other computers in', "teach Pip's model when the Assembly posts a task": 'Teach Pip’s model when the Assembly posts a task' };
function inside(text: string): string {
	if (text.includes('\n')) return text.split('\n').map(heard).join('\n');
	if (Object.hasOwn(KNOWN, text)) return t(KNOWN[text]);
	const jobs = text.split(', to ');
	if (jobs.length > 1 && jobs.every((job) => Object.hasOwn(KNOWN, job))) return jobs.map(inside).join(' · ');
	const seat = /^seat (\d+), (.+)$/.exec(text);
	if (seat) return t('Seat {0}: {1}', seat[1], t(seat[2]));
	const term = /^(?:the founding term|term (\d+))$/.exec(text);
	if (term) return term[1] ? t('term {0}', term[1]) : t('the founding term');
	// An honour with its reason, and what a case is about when it has one line only.
	if (/^(For|The|World|Does|Is|Was|Did|Would) /.test(text)) return heard(text);
	const grant = /^(\d+(?:\.\d+)? DUKT) to (dukat1\w+: .*)$/.exec(text);
	if (grant) return inside(grant[1]) + ' · ' + grant[2];
	if (/^\d+(\.\d+)? DUKT$/.test(text)) return nice(text) + ' DUKT';
	if (/^\d+ [A-Z][a-z]+ \d{4}$/.test(text)) return date(new Date(text + ' UTC'), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
	if (/^\d+ [A-Z][a-z]+ \d{4}, \d\d:\d\d$/.test(text)) return date(new Date(text.replace(',', '')), { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
	return text;
}

/** "1234.5 DUKT" as a number people read. */
export function nice(text = '0 DUKT') {
	const [whole, rest] = text.replace(' DUKT', '').split('.');
	return count(Number(whole)) + (rest ? point() + rest : '');
}
export const coins = (text?: string) => units(small(nice(text) + ' DUKT'));
/** The amount as the chain counts it, for what is signed. */
export const exact = (text?: string) => units(nice(text) + ' DUKT');
/** The same amount as a number and its coin, where the two are written in different sizes. */
export const purse = (text?: string) => small(nice(text) + ' DUKT').split(/ (?=\D+$)/) as [string, string];
/**
 * An amount as somebody types it, the way the wallet program reads it: 1 234,5 is 1234.5. Where a point stands between
 * thousands, 1.234 is a thousand and more. Where the point marks the parts, the text goes on as it is. The fields ask for
 * DUKT, and 50 groš counts as 0.5.
 */
export function typed<T extends string | undefined>(text: T): T {
	const named = /^([\d.,\s]*\d)\s*gro[sš]\p{L}*$/iu.exec(text?.trim() ?? '');
	if (named) {
		const plain = typed(named[1]).replace(/\s/g, '');
		const number = /^(\d+)(?:\.(\d*))?$/.exec(/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(plain) ? plain.replaceAll(',', '') : plain);
		if (!number) return text;
		const [, whole, parts = ''] = number;
		const all = whole.padStart(3, '0');
		return `${Number(all.slice(0, -2))}.${all.slice(-2)}${parts}` as T;
	}
	if (decimal !== ',' || !text) return text;
	const plain = text.replace(/\s/g, '');
	return (group === '.' && /^\d{1,3}(\.\d{3})+(,\d*)?$/.test(plain) ? plain.replaceAll('.', '') : plain).replace(',', '.') as T;
}
