// What this computer and this wallet earned on each day. The chain only knows sums, so the app holds each sum against the
// one before and writes down what came on top. It is kept on this computer and sent nowhere.
export type Kind = 'mining' | 'jobs' | 'stake';
/** Sums as the chain has them now. Stakes have one for each validator, named "stake:" and its address. Machines that mine have one each, "mining:" and the name. */
export type Sums = Record<string, number>;
/** "at" is when the sums were last looked at, in milliseconds. */
export type Diary = { since: string; at: number; seen: Sums; days: Record<string, Partial<Record<Kind, number>>> };

const KEPT = 60;
/** A longer gap than this and nobody watched, so what came is shared out over the time in between. */
const GAP = 10 * 60_000;
/** A day of the person's own calendar, as 2026-12-26. */
export const dayOf = (at: Date) => [at.getFullYear(), at.getMonth() + 1, at.getDate()].map((n) => String(n).padStart(2, '0')).join('-');

/** The days between two moments, each with its part of the time. */
function between(from: number, to: number): [string, number][] {
	if (to - from <= GAP) return [[dayOf(new Date(to)), 1]];
	const parts: [string, number][] = [];
	for (let at = from; at < to; ) {
		const d = new Date(at);
		const next = Math.min(to, new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime());
		parts.push([dayOf(d), (next - at) / (to - from)]);
		at = next;
	}
	return parts.slice(-KEPT);
}

/** The diary after one more look. The first look only sets the mark, because nobody knows when those coins came. */
export function noted(diary: Diary | null, sums: Sums, now: Date): Diary {
	const to = now.getTime();
	if (!diary) return { since: dayOf(now), at: to, seen: sums, days: {} };
	const days = { ...diary.days };
	const when = between(diary.at, to);
	for (const [name, sum] of Object.entries(sums)) {
		const before = diary.seen[name] ?? 0;
		// A sum that shrank was collected in between, and what stands there now is new.
		const more = sum < before ? sum : sum - before;
		const kind = name.split(':')[0] as Kind;
		if (more > 0) for (const [day, part] of when) days[day] = { ...days[day], [kind]: (days[day]?.[kind] ?? 0) + more * part };
	}
	return { since: diary.since, at: to, seen: { ...diary.seen, ...sums }, days: Object.fromEntries(Object.entries(days).sort().slice(-KEPT)) };
}

/** The last days up to today, oldest first, also those on which nothing came. */
export function lately(diary: Diary | null, today: Date, many: number) {
	return Array.from({ length: many }, (_, i) => {
		const at = new Date(today.getFullYear(), today.getMonth(), today.getDate() - many + 1 + i);
		return { at, ...(diary?.days[dayOf(at)] ?? {}) } as { at: Date } & Partial<Record<Kind, number>>;
	});
}
