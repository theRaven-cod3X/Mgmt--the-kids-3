/** The chain goes on while validators with more than two thirds of the weight are there. */
export const goesOn = (total: number, away: number) => 3 * (total - away) > 2 * total;

/** How the chain takes it that so much is away: it stands still, it needs everybody who is left, or one more may go. */
export const standing = (total: number, away: number, heaviest: number): 'still' | 'tight' | 'safe' =>
	!goesOn(total, away) ? 'still' : goesOn(total, away + heaviest) ? 'safe' : 'tight';
