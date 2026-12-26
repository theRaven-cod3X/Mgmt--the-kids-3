// The places of the app and the pages in them, in the order of the list on the left. The open place unfolds its pages.
import type { Icon } from './icons.ts';
import { t } from './tongue.ts';

/** `n` counts what waits there for the person. */
export type Page = { at: string; name: string; icon: Icon; n?: number; /** The kind of proof behind this work. */ proof?: 'PoS' | 'PoW' | 'PoG' | 'ZK' };
export type Place = Page & { /** The game this app is about. */ main?: true; pages: Page[] };
/** What waits, by the page that has it. */
export type Waits = Record<string, number | undefined>;

export function places(waits: Waits = {}, node = true): Place[] {
	const page = (at: string, name: string, icon: Icon, proof?: Page['proof']): Page => ({ at, name, icon, proof, n: waits[at] });
	/** A closed place counts what waits on all its pages. */
	const place = (name: string, icon: Icon, pages: Page[]): Place => ({ at: pages[0].at, name, icon, pages, n: pages.reduce((n, p) => n + (p.n ?? 0), 0) });
	return [
		{ ...page('/', t('Home'), 'home'), pages: [] },
		{ ...page('/worlds', t('Create the block world'), 'worlds'), main: true, pages: [] },
		place(t('Worlds'), 'planet', [
			page('/world', t('The Block Worlds'), 'city'),
			page('/world/ages', t('The rising sea'), 'land'),
			page('/world/animals', t('Spirit animals'), 'star'),
			page('/planet', t('Planet'), 'planet'),
			page('/life', t('Testing grounds'), 'life'),
			page('/land', t('World maker'), 'land')
		]),
		place(t('Wallet'), 'wallet', [
			page('/wallet', t('Overview'), 'wallet'),
			page('/wallet/prices', t('Coins and prices'), 'price'),
			page('/stake', t('Staking'), 'stake'),
			page('/wallet/history', t('What happened'), 'history'),
			page('/wallet/donate', t('Donate'), 'heart'),
			page('/wallet/keys', t('Your wallets'), 'key')
		]),
		place(t('Assembly'), 'assembly', [
			page('/assembly', t('Proposals'), 'assembly'),
			page('/treasury', t('The treasury'), 'temple'),
			page('/juries', t('Juries'), 'juries'),
			page('/senate', t('Senate'), 'senate'),
			page('/common', t('Common life'), 'common')
		]),
		place(t('Mining and jobs'), 'pick', [
			page('/work', t('All work'), 'quests'),
			...(node ? [page('/work/mining', t('Mining'), 'pick', 'PoW')] : []),
			page('/work/pip', t('Pip and Beep'), 'robot', 'PoG'),
			page('/work/proofs', t('Proofs'), 'proof', 'ZK')
		]),
		...(node
			? [
					place(t('Validator'), 'node', [
						page('/node', t('My validator'), 'node'),
						page('/node/stake', t('Stake and pay'), 'stake', 'PoS'),
						page('/node/health', t('Health'), 'health'),
						page('/node/machines', t('Machines and backups'), 'machine'),
						page('/node/learn', t('How it works'), 'star')
					])
				]
			: []),
		place(t('Network'), 'network', [
			page('/network', t('The chain'), 'cubes'),
			page('/network/block', t('Inside a block'), 'history'),
			page('/network/validators', t('Validators'), 'node'),
			page('/invite', t('Invitations'), 'heart')
		]),
		node
			? place(t('Settings'), 'gear', [
					page('/settings', t('Look and messages'), 'star'),
					page('/settings/nodes', t('Set up nodes'), 'network'),
					page('/settings/home', t('At home'), 'home'),
					page('/settings/vps', t('A server (VPS)'), 'machine')
				])
			: { ...page('/settings', t('Settings'), 'gear'), pages: [] }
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
