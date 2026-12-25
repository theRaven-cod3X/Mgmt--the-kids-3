// The introduction: its steps in order, for each of the three ways in. The page draws them (src/routes/begin).

export type Way = 'invited' | 'own' | 'look';
export type Step = 'hello' | 'what' | 'way' | 'invitation' | 'wallet' | 'chain' | 'coins' | 'first' | 'end';

const AFTER: Record<Way, Step[]> = {
	invited: ['invitation', 'wallet', 'coins', 'first', 'end'],
	// The chain gives its first coins to the wallet that begins it, so the wallet comes before it.
	own: ['wallet', 'chain', 'first', 'end'],
	look: ['end']
};
export const steps = (way: Way): Step[] => ['hello', 'what', 'way', ...AFTER[way]];

/** Where to go on after the app was closed in the middle: nothing that is done is asked again. */
export function resume(way: Way, at: Step, is: { wallet: boolean; chain: boolean; coins: boolean }): Step {
	const all = steps(way);
	let i = Math.max(0, all.indexOf(at));
	const done = (s: Step) => (s === 'wallet' && is.wallet) || ((s === 'invitation' || s === 'chain') && is.chain) || (s === 'coins' && is.coins);
	while (i < all.length - 1 && done(all[i])) i++;
	return all[i];
}

const KEEP = 'dukat-begun';
export type Kept = { way: Way; at: Step };
export function kept(): Kept | null {
	try {
		const k = JSON.parse(localStorage.getItem(KEEP) ?? 'null');
		return k && Object.hasOwn(AFTER, k.way) && steps(k.way).includes(k.at) ? k : null;
	} catch {
		return null;
	}
}
export const keep = (now: Kept) => localStorage.setItem(KEEP, JSON.stringify(now));
/** The app opens the introduction by itself only for somebody who has no wallet and has never been through it. */
export const isNew = (wallets: number) => !wallets && kept()?.at !== 'end';
