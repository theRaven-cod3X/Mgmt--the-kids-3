// The seven gaps mark a 700 km game course. Rank by whole km, then hearts remaining.
// The level is the gap currently being approached, capped at the seventh on landing.
/** @param {{progress:number, lives:number}} state */
export function flightResult({ progress, lives }) {
  const distance = Math.min(700, Math.max(0, Math.floor(700 * progress)));
  return { distance, level: Math.min(7, 1 + Math.floor(distance / 100)), score: distance * 10 + lives };
}
