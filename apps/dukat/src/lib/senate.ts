// The Senate and the common life in words: the road of an election, a ballot paper, and the small texts around them.
// The numbers behind them are the chain's (tools/dukat-chain/cmd/dukat-wallet/senate.go).
import type { Candidate, Election, Grant, Holder, Senate, Stance } from './types.ts';
import { t } from './tongue.ts';
import { moment, plural, until, type Road } from './words.ts';

/** Why an election is held, in English. The pages translate it. */
export const OCCASIONS: Record<string, string> = { term: 'The election of a whole Senate', empty_seat: 'A by-election for an empty seat', censure: 'The election after a censure' };

/** Whose name the Senate knows, or a short form of the address. */
export function nameOf(address: string, senate: Senate) {
	if (address === senate.founder) return t('the Founder');
	const names = [...senate.seats.map((s) => s.holder), ...senate.elections.flatMap((e) => e.candidates)].filter((x): x is Holder | Candidate => Boolean(x));
	return names.find((x) => x.addr === address)?.name ?? address.slice(0, 12) + '…' + address.slice(-6);
}

export const running = (e: Election, seat: number) => e.candidates.filter((c) => c.seat === seat && !c.stood_down);
export const onPaper = (e: Election, seat: number) => {
	const two = e.vote === 2 ? (e.results.find((r) => r.seat === seat)?.runoff ?? []) : null;
	return running(e, seat).filter((c) => (two ? two.includes(c.number) : c.endorsements >= c.needed));
};
/** The seats that a ballot of the vote now, or of the one just closed, can name. */
export const seatsOnPaper = (e: Election) => e.seats.filter((s) => onPaper(e, s).length > 0);

/** An election goes on until its winners sit down. */
export const goesOn = (e: Election, now: number) => e.state !== 'counted' || (e.takes_seat ?? 0) > now;
/** Who won this seat, once the ballots are counted. */
export const winner = (e: Election, seat: number) => {
	const r = e.results.find((x) => x.seat === seat);
	return e.state === 'counted' && r?.state === 'won' ? e.candidates.find((c) => c.number === r.won) : undefined;
};

export type Marks = Record<number, number[]>;
/** "3=1,4;14=": seat 3 approves candidates 1 and 4, and seat 14 nobody. A seat that is not named is left out. */
export const writeBallot = (marks: Marks) =>
	Object.keys(marks)
		.map(Number)
		.sort((a, b) => a - b)
		.map((s) => `${s}=${[...new Set(marks[s])].sort((a, b) => a - b).join(',')}`)
		.join(';');
export const readBallot = (text = ''): Marks =>
	Object.fromEntries(text.split(';').filter(Boolean).map((part) => [Number(part.split('=')[0]), (part.split('=')[1] ?? '').split(',').filter(Boolean).map(Number)]));

export function election(e: Election, now: number): Road {
	const second = e.results.some((r) => (r.runoff ?? []).length > 0) || e.vote === 2;
	const stages = [t('Candidates'), t('Vote'), t('Ballots open'), ...(second ? [t('Runoff'), t('Its ballots open')] : []), t('Count')];
	const last = stages.length - 1;
	switch (e.state) {
		case 'soon':
			return { stages, at: -1, says: t('Candidates can stand in {0}, on {1}.', until(e.opens, now), moment(e.opens)) };
		case 'nominations':
			return { stages, at: 0, says: t('Members stand for a seat and back each other for {0} more. Then the vote opens.', until(e.closes, now)) };
		case 'voting':
			return e.vote === 2
				? { stages, at: 3, says: t('The runoff between the two best is open for {0} more.', until(e.runoff_ends, now)) }
				: { stages, at: 1, says: t('The vote is open for {0} more. Nobody can see what is on a ballot until the vote is closed.', until(e.votes_end, now)) };
		case 'opening': {
			const end = e.vote === 2 ? e.runoff_opened_by : e.opened_by;
			return { stages, at: e.vote === 2 ? 4 : 2, says: t('The vote is closed. Everyone opens their own ballot within {0}. One that stays closed does not count.', until(end, now)) };
		}
		case 'ready':
			return { stages, at: last, says: t('The outcome is certain. Anyone can have it counted.') };
		case 'counted':
			return { stages, at: last, over: true, says: e.takes_seat > now ? t('Counted. The winners sit down in {0}.', until(e.takes_seat, now)) : t('Counted.') };
	}
}

export const STANCES: Record<Stance, string> = { for: 'For it', against: 'Against it', amended: 'For it with other words', interest: 'Has an interest and stays out' };

export function grantRoad(g: Grant, now: number): Road {
	const stages = [t('First half'), t('Published'), t('Second half')];
	switch (g.stage) {
		case 'working':
			return now > g.due
				? { stages, at: 1, says: t('The year is over and no work was published. Anyone can send the second half back to the treasury.') }
				: { stages, at: 0, says: t('The first half is paid. The work is due in {0}.', until(g.due, now)) };
		case 'published':
			return (g.objections_until ?? 0) > now
				? { stages, at: 1, says: t('The work is published. Members may object for {0} more. If nobody does, the second half follows.', until(g.objections_until!, now)) }
				: { stages, at: 2, says: t('Nobody objected. Anyone can have the second half paid.') };
		case 'judged':
			return { stages, at: 1, says: t('A jury looks at whether the work was done.') };
		case 'paid':
			return { stages, at: 2, over: true, says: t('The work is done and paid.') };
		default:
			return { stages, at: -1, over: true, says: t('The second half went back to the treasury.') };
	}
}

/** The colours of a mosaic, the same by day and by night. 0 is an empty square. */
export const COLOURS = ['Red', 'Orange', 'Yellow', 'Green', 'Turquoise', 'Blue', 'Violet', 'Pink', 'White'];
export const INKS = ['#E5484D', '#F2A33A', '#FFD84D', '#3E9B5F', '#3CC7C0', '#5A6BF0', '#9B5BD6', '#E86FB4', '#FBF6FF'];

export const terms = (n: number) => (n === 0 ? t('the founding term') : t('term {0}', n));
