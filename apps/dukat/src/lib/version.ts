// The proposal that asks the members about a new version of the chain's program.
import type { Drafted, Look } from './types.ts';

/** New code is decided like a change to the Charter. */
export const forVersion = (offer: { name: string; program: string }, title: string, summary: string): Drafted => ({ kind: 'charter', title, summary: summary.trim(), action: 'upgrade', who: offer.name, text: offer.program });

/** When a version can begin at the earliest if it is proposed now: 21 of the Charter's days of talk, 14 to vote, 30 between, 14 to vote, 14 to wait, and one until the chain stops. */
export const versionFrom = (look: Pick<Look, 'daySeconds'>, now: number) => now + (21 + 14 + 30 + 14 + 14 + 1) * look.daySeconds;
