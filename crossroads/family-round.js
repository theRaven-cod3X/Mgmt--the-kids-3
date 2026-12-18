// A round has three seats and an ordered list of gifts. No names, dates or player records.
/** @typedef {{ from: number, to: number }} Heart */
/** @typedef {{ companion: 'child' | 'pet', hearts: Heart[] }} Round */

/** @param {'child' | 'pet'} [companion] @returns {Round} */
export function newRound(companion = 'child') {
  if (companion !== 'child' && companion !== 'pet') throw new RangeError('Choose a child or a pet.');
  return { companion, hearts: [] };
}

/** @param {Round} round @param {number} from @param {number} to @returns {Round} */
export function giveHeart(round, from, to) {
  if (from === to || ![0, 1, 2].includes(from) || ![0, 1, 2].includes(to)) throw new RangeError('Choose two different seats.');
  return { companion: round.companion, hearts: [...round.hearts, { from, to }] };
}

/** @param {Round} round @returns {Round} */
export function undoHeart(round) {
  return { companion: round.companion, hearts: round.hearts.slice(0, -1) };
}

// Find a possible next pair even after repeated gifts to the same seat. To finish with n gifts
// each, a seat must have enough partners for every gift it could still give or receive. With
// three seats and no self-gifts, that means n is at least the number of gifts between the other two.
/** @param {Round} round */
export function familyStatus(round) {
  const given = [0, 0, 0], received = [0, 0, 0];
  for (const { from, to } of round.hearts) { given[from]++; received[to]++; }
  const total = round.hearts.length;
  const balanced = total > 0 && [...given, ...received].every(count => count === given[0]);
  const order = [0, 2, 1];
  const pairs = given.map((count, i) => total - count - received[i]);
  const goal = Math.max(1, ...given, ...received, ...pairs) + Number(balanced);
  for (const from of order) {
    for (const to of order) {
      if (from === to || given[from] >= goal || received[to] >= goal) continue;
      const third = 3 - from - to; // Seat numbers are 0, 1 and 2.
      if (pairs[third] < goal) return { given, received, balanced, next: { from, to } };
    }
  }
  throw new Error('No available pair.');
}
