// What happened while the app was closed: the last look before, held against the first one now.
import { count, nice, number, plural, square } from './words.ts';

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
	if (blocks > 0) all.push({ text: `The chain wrote ${plural(blocks, 'block', 'blocks')}${extra.made ? `, and your validator made ${extra.more ? 'more than ' : ''}${count(extra.made)} of them` : ''}.` });
	else all.push({ text: 'The chain stood still. No block was written.', care: true });
	if (extra.signs && extra.missed) all.push({ text: `Your validator missed ${plural(extra.missed, 'block', 'blocks')} of the ones that count now.`, care: true });
	if (extra.finds.length) all.push({ text: `Your blocks left new fossils: ${extra.finds.join(', ')}.` });
	if (before.address === now.address) {
		const coins = now.balance - before.balance;
		if (Math.abs(coins) >= 0.000001) all.push({ text: `This wallet has ${nice(Math.abs(coins).toFixed(6).replace(/\.?0+$/, ''))} DUKT ${coins > 0 ? 'more' : 'less'} than before.` });
		if (now.worlds > before.worlds) all.push({ text: `${plural(now.worlds - before.worlds, 'new world is', 'new worlds are')} yours.` });
		if (now.side > before.side && before.side) all.push({ text: `Your biggest world grew from ${square(before.side)} to ${square(now.side)}.` });
		if (now.carried > before.carried) all.push({ text: `Your worlds carried ${plural(now.carried - before.carried, 'payment', 'payments')}.` });
	}
	if (now.members > before.members) all.push({ text: `The Assembly has ${plural(now.members - before.members, 'new member', 'new members')}.` });
	if (now.signers !== before.signers) all.push({ text: `${plural(now.signers, 'validator signs', 'validators sign')} now. Before it ${before.signers === 1 ? 'was one' : `were ${count(before.signers)}`}.` });
	const fresh = now.proposals.filter((id) => !before.proposals.includes(id)).length;
	if (fresh) all.push({ text: `${plural(fresh, 'new proposal waits', 'new proposals wait')} in the Assembly.` });
	return all;
}

/** How long somebody was gone, in words. */
export function gone(seconds: number) {
	const hours = Math.round(seconds / 3600);
	return hours < 36 ? plural(hours, 'hour', 'hours') : plural(Math.round(hours / 24), 'day', 'days');
}
export const coins = (text?: string) => Number(number(text)) || 0;
