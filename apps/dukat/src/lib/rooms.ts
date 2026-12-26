// The places of the app and the pages in them, in the order of the list on the left. The open place unfolds its pages.
import type { Icon } from './icons.ts';
import { t } from './tongue.ts';

/** `n` counts what waits there for the person. */
export type Page = { at: string; name: string; icon: Icon; n?: number };
export type Place = Page & { /** The game this app is about. */ main?: true; pages: Page[] };
/** What waits, by the page that has it. */
export type Waits = Record<string, number | undefined>;

export function places(waits: Waits = {}, node = true): Place[] {
	const page = (at: string, name: string, icon: Icon): Page => ({ at, name, icon, n: waits[at] });
	/** A closed place counts what waits on all its pages. */
	const place = (name: string, icon: Icon, pages: Page[]): Place => ({ at: pages[0].at, name, icon, pages, n: pages.reduce((n, p) => n + (p.n ?? 0), 0) });
	return [
		{ ...page('/', t('Home'), 'home'), pages: [] },
		{ ...page('/worlds', t('Create the block world'), 'worlds'), main: true, pages: [] },
		place(t('Worlds'), 'planet', [
			page('/world', t('The Block Worlds'), 'city'),
			page('/planet', t('Planet'), 'planet'),
			page('/life', t('Testing grounds'), 'life'),
			page('/land', t('World maker'), 'land')
		]),
		place(t('Wallet'), 'wallet', [
			page('/wallet', t('Overview'), 'wallet'),
			page('/wallet/ways', t('Take part'), 'quests'),
			page('/stake', t('Staking'), 'stake'),
			...(node ? [page('/wallet/mining', t('Automatic mining'), 'pick')] : []),
			page('/wallet/donate', t('Donate'), 'heart'),
			page('/wallet/history', t('What happened'), 'history'),
			page('/wallet/keys', t('Your wallets'), 'key')
		]),
		place(t('Assembly'), 'assembly', [
			page('/assembly', t('Proposals'), 'assembly'),
			page('/juries', t('Juries'), 'juries'),
			page('/senate', t('Senate'), 'senate'),
			page('/common', t('Common life'), 'common')
		]),
		place(t('Validator'), 'node', [
			...(node ? [page('/node', t('My validator'), 'node')] : []),
			page('/network', t('Network'), 'network'),
			page('/invite', t('Invitations'), 'heart')
		])
	];
}
/** The pages that unfold below the creature. */
export const yours = (): Page[] => [
	{ at: '/quests', name: t('Quests'), icon: 'star' },
	{ at: '/museum', name: t('Museum'), icon: 'temple' }
];

export const placeOf = (all: Place[], at: string) => all.find((p) => p.at === at || p.pages.some((x) => x.at === at));
/** Where Ctrl and a digit lead: to the place, and pressed again to its next page. */
export function onward(place: Place, now: string) {
	const i = place.pages.findIndex((p) => p.at === now);
	return i < 0 ? place.at : place.pages[(i + 1) % place.pages.length].at;
}
