// "Which animal comes next?": the little game for kids on Pip's journey. Three animals of the zodiac in their order,
// then a question mark, and three to choose from. The animals and their order come from the roadmap's labels
// (roadmap.js), and the round goes on after the twelfth: after the Pig comes the Rat again.
// Pure: nothing is kept, nothing is sent, nothing is counted.

/**
 * A question: `start` is where the three shown animals begin. Never the same start as `avoid`, so the next question is
 * always a new one. `rand` is there so a test can choose.
 * @template {{ name: string, emoji: string }} Animal
 * @param {readonly Animal[]} animals in the zodiac's order @param {{ avoid?: number, rand?: () => number }} [options]
 * @returns {{ start: number, shown: Animal[], answer: Animal, choices: Animal[] }}
 */
export function nextQuestion(animals, { avoid = -1, rand = Math.random } = {}) {
  const n = animals.length;
  if (n < 6) throw new Error('The game needs the whole parade of animals.');
  let start = Math.floor(rand() * n) % n;
  if (start === avoid) start = (start + 1 + Math.floor(rand() * (n - 1))) % n;
  const shown = [0, 1, 2].map((k) => animals[(start + k) % n]);
  const answer = animals[(start + 3) % n];
  const others = animals.filter((a) => a !== answer && !shown.includes(a));
  /** @type {Animal[]} */
  const choices = [answer];
  while (choices.length < 3) choices.push(others.splice(Math.floor(rand() * others.length) % others.length, 1)[0]);
  for (let i = choices.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)) % (i + 1); [choices[i], choices[j]] = [choices[j], choices[i]]; }
  return { start, shown, answer, choices };
}
