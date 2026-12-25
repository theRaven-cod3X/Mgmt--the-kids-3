// Numbers, times and stages in words. They match the wallet page's (tools/dukat-chain/cmd/dukat-wallet/page).
import { count, date, nice, t, typed } from './tongue.ts';
import type { Case, Intent, Look, Mail, Proposal, Ride, Tried } from './types.ts';

export { count, nice };

export const number = (text = '0 DUKT') => text.replace(' DUKT', '');
export const nothing = (text?: string) => Number(number(text)) === 0;
export const plural = (n: number, one: string, more: string) => count(n) + ' ' + (n === 1 ? one : more);
export const square = (n: number) => count(n) + ' × ' + count(n);
export const day = (seconds: number) =>
	date(new Date(seconds * 1000), { day: 'numeric', month: 'long', year: 'numeric' });
export const moment = (seconds: number) =>
	date(new Date(seconds * 1000), { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
export const short = (address: string) => address.slice(0, 12) + '…' + address.slice(-6);

/** What a person typed, with every amount the way the chain reads it. */
export function written(intent: Intent): Intent {
	const p = intent.proposal;
	const proposal = p && { ...p, amount: typed(p.amount), grants: p.grants?.map((g) => ({ ...g, amount: typed(g.amount) })) };
	return { ...intent, amount: typed(intent.amount), keeps: typed(intent.keeps), ...(proposal && { proposal }) };
}

/** The node's words with names for the addresses it knows, and amounts in DUKT the way people read them. */
export const called = (text: string, names: Map<string, string>) =>
	text
		.replace(/dukat(?:valoper)?1[02-9ac-hj-np-z]{38,}/g, (at) => names.get(at) ?? short(at))
		.replace(/\b(\d+) ?udukat\b/g, (_, n: string) => Number(n) / 1e6 + ' DUKT')
		.replace(/\b\d+(?:\.\d+)? DUKT\b/g, (n) => nice(n) + ' DUKT');
/** One tried change in three parts: what, before and after. A sentence that is built in another way stays whole. */
export function sides({ what, says }: Tried['changes'][number]) {
	const [, name, before, after] = says.match(/^(.*?): (.*), then (.*)$/s) ?? [];
	return after ? { what: name, before, after } : { what, before: says, after: '' };
}

export function until(then: number, now: number) {
	const s = Math.max(0, Math.round(then - now));
	if (s < 90) return t('{0} seconds', s);
	if (s < 5400) return t('{0} minutes', Math.round(s / 60));
	if (s < 172800) return t('{0} hours', Math.round(s / 3600));
	return t('{0} days', Math.round(s / 86400));
}

/** From when any member may hand a passed proposal over in the Founder's place: 14 of the Charter's days after the count. */
export const anyMemberFrom = (p: Proposal, look: Look) => (p.rounds.at(-1)?.closes ?? 0) + 14 * look.daySeconds;

/** How a payment travelled (docs/PAYMENTS-IN-WORLDS.md). */
export const rode = ({ world = '', how }: Ride) =>
	how === 'common' ? t('The common world carried it') : how === 'waits' ? t('Its fee waits for world {0} to grow. The coins arrived at once', world.slice(0, 6)) : t('World {0} carried it', world.slice(0, 6));
/** The group of payments that an amount belongs to. */
export const groupOf = (mail: Mail, amount: number) => mail.groups.find((g) => !g.upTo || amount <= Number(number(g.upTo))) ?? mail.groups[mail.groups.length - 1];

export type Road = { stages: string[]; at: number; says: string; over?: boolean };

/** The road of a proposal: each stage, where it is now, and what the next thing is. */
export function road(p: Proposal, look: Look, now: number): Road {
	const twice = p.rounds.length > 1;
	const acts = p.actions.length > 0;
	const stages = p.secret ? [t('Talk'), t('Sealed vote'), t('Ballots open'), ...(acts ? [t('Wait'), t('Done')] : [t('Decided')])] : [t('Talk'), twice ? t('First vote') : t('Vote'), ...(twice ? [t('Pause'), t('Second vote')] : []), ...(acts ? [t('Wait'), t('Done')] : [t('Decided')])];
	const last = stages.length - 1;
	switch (p.state) {
		case 'initiative':
			return { stages, at: -1, says: t('{0} of {1} members support it. Then the talk begins.', p.endorsements, p.endorsements_needed) };
		case 'deliberation':
			return { stages, at: 0, says: t('The vote opens in {0}.', until(p.rounds[0].opens, now)) };
		case 'voting':
			return { stages, at: p.round === 2 ? 3 : 1, says: t('The vote is open for {0} more.', until(p.rounds[(p.round || 1) - 1].closes, now)) };
		case 'opening':
			return { stages, at: 2, says: t('The vote is closed. Everyone opens their own ballot within {0}. One that stays closed does not count.', until(p.secret?.until ?? now, now)) };
		case 'gap':
			return { stages, at: 2, says: t('It passed once. The second vote opens in {0}.', until(p.rounds[1].opens, now)) };
		case 'passed': {
			if (!acts) return { stages, at: last, over: true, says: t('It passed.') };
			const anyone = anyMemberFrom(p, look);
			return {
				stages,
				at: last - 1,
				says: !look.founding
					? t('It passed. Any wallet can hand it to the timelock.')
					: anyone > now
						? t('It passed. The Founder hands it to the timelock. In {0} any member may.', until(anyone, now))
						: t('It passed. The Founder or any member can hand it to the timelock.')
			};
		}
		case 'review':
			return { stages, at: -1, says: t('A jury looks at it. Everything about it waits for the verdict.') };
		case 'stopped':
			return { stages, at: -1, over: true, says: t('A jury found that it would break a promise of the Charter. It ends here.') };
		case 'rejected':
			return { stages, at: -1, over: true, says: t('It did not pass.') };
		case 'queued':
			if (p.wait?.done) return { stages, at: last, over: true, says: t('It passed and was carried out.') };
			if (p.wait && p.wait.ready_at > now) return { stages, at: last - 1, says: t('It passed. It can be carried out in {0}.', until(p.wait.ready_at, now)) };
			return { stages, at: last - 1, says: t('It passed and the wait is over. Anyone can carry it out.') };
		default:
			return { stages, at: -1, says: t('The chain calls its state “{0}”.', p.state) };
	}
}

type Verdicts = { true: string; false: string; contested: string };
/** What the three answers mean for each kind of case. */
export function answers(x: Case): Verdicts {
	if (x.matter.fact) return { true: 'It is true', false: 'It is false', contested: 'In between' };
	if (x.matter.review) return { true: 'It breaks one', false: 'It breaks none', contested: 'In between' };
	if (x.matter.double) return { true: 'One person', false: 'Several people', contested: 'In between' };
	if (x.matter.panel) return { true: 'We recommend it', false: 'We advise against it', contested: 'In between' };
	if (x.matter.grant) return { true: 'The work is done', false: 'It is not done', contested: 'In between' };
	if (x.matter.honour) return { true: 'It happened', false: 'It did not', contested: 'In between' };
	if (x.matter.mosaic) return { true: 'It keeps the rules', false: 'It breaks them', contested: 'In between' };
	return { true: 'Yes', false: 'No', contested: 'In between' };
}

export function sitting(x: Case, now: number): Road {
	const stages = ['Lot', 'Jury', 'Verdict'];
	switch (x.state) {
		case 'lot':
			return {
				stages,
				at: 0,
				says: x.round_at > now ? `The number that draws the jury comes in ${until(x.round_at, now)}. Nobody knows it before.` : 'The number is out. Anyone can draw the jury with it.'
			};
		case 'open':
			return { stages, at: 1, says: `The jury answers for ${until(x.closes ?? now, now)} more. ${x.needed} of ${x.seats} must agree.` };
		case 'ready':
			return x.seats
				? { stages, at: 2, says: 'The outcome is certain or the time is over. Anyone can close the case.' }
				: { stages, at: 0, says: 'Nobody drew the jury in time. Anyone can close the case.' };
		case 'lapsed':
			return { stages, at: -1, over: true, says: 'It ended without a verdict, because no jury was drawn.' };
		case 'decided':
			return {
				stages,
				at: 2,
				over: true,
				says: x.verdict === 'contested' ? 'The jury did not agree.' : `The jury says: ${answers(x)[x.verdict as 'true' | 'false'].toLowerCase()}.`
			};
		default:
			return { stages, at: -1, says: `The chain calls its state “${x.state}”.` };
	}
}
