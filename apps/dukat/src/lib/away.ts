// What happened while the app was closed: the last look before, held against the first one now.
import { t } from './tongue.ts';
import { nice, number, square } from './words.ts';

/** What is kept of a visit. */
export type Visit = { at: number; chain: string; height: number; address: string; balance: number; staked: number; members: number; worlds: number; side: number; carried: number; signers: number; proposals: number[] };
/** So long somebody has to be gone before the app tells. */
export const GONE = 3 * 3600;

export type News = { text: string; care?: true };

/** "made" is how many blocks this validator made meanwhile, and "more" says that there were too many to count. */
export function news(before: Visit, now: Visit, extra: { made: number; more: boolean; signs: boolean; missed: number; finds: string[] }): News[] {
	const all: News[] = [];
	if (before.chain !== now.chain) return all;
	const blocks = now.height - before.height;
	if (blocks > 0) all.push({ text: !extra.made ? t('The chain wrote {0|block|blocks}.', blocks) : t(extra.more ? 'The chain wrote {0|block|blocks}, and your validator made more than {1} of them.' : 'The chain wrote {0|block|blocks}, and your validator made {1} of them.', blocks, extra.made) });
	else all.push({ text: t('The chain stood still. No block was written.'), care: true });
	if (extra.signs && extra.missed) all.push({ text: t('Your validator missed {0|block|blocks} of the ones that count now.', extra.missed), care: true });
	if (extra.finds.length) all.push({ text: t('Your blocks left new fossils: {0}.', extra.finds.map((f) => t(f)).join(', ')) });
	if (before.address === now.address) {
		const coins = now.balance - before.balance;
		if (Math.abs(coins) >= 0.000001) all.push({ text: t(coins > 0 ? 'This wallet has {0} DUKT more than before.' : 'This wallet has {0} DUKT less than before.', nice(Math.abs(coins).toFixed(6).replace(/\.?0+$/, ''))) });
		if (now.worlds > before.worlds) all.push({ text: t('{0|new world is|new worlds are} yours.', now.worlds - before.worlds) });
		if (now.side > before.side && before.side) all.push({ text: t('Your biggest world grew from {0} to {1}.', square(before.side), square(now.side)) });
		if (now.carried > before.carried) all.push({ text: t('Your worlds carried {0|payment|payments}.', now.carried - before.carried) });
	}
	if (now.members > before.members) all.push({ text: t('The Assembly has {0|new member|new members}.', now.members - before.members) });
	if (now.signers !== before.signers) all.push({ text: t(before.signers === 1 ? '{0|validator signs|validators sign} now. Before it was one.' : '{0|validator signs|validators sign} now. Before it were {1}.', now.signers, before.signers) });
	const fresh = now.proposals.filter((id) => !before.proposals.includes(id)).length;
	if (fresh) all.push({ text: t('{0|new proposal waits|new proposals wait} in the Assembly.', fresh) });
	return all;
}

/** How long somebody was gone, in words. */
export function gone(seconds: number) {
	const hours = Math.round(seconds / 3600);
	return hours < 36 ? t('{0|hour|hours}', hours) : t('{0|day|days}', Math.round(hours / 24));
}
/** A number of dukáty as the chain writes it, without needless zeros. */
export const dukaty = (n: number) => String(Number(n.toFixed(n < 0.01 ? 6 : 4)));
export const coins = (text?: string) => Number(number(text)) || 0;
