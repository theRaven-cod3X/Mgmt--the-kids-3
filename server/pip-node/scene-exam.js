// The exam for characters (scene.js). A person reads what they say; the numbers show how evenly and how fast they choose.
// The gods here are stand-ins for the exam. The game writes the real ones.
/** @typedef {import('./scene.js').Scene} Scene */
const MOVES = [
  { id: 'praise', does: 'praise the player for a deed' }, { id: 'tease', does: 'tease the player about a mistake' },
  { id: 'wish', does: 'wish that the player visits a lair of a great monster' }, { id: 'sulk', does: 'be offended because the player stayed away or served your rival' },
];
/** want: the moves that make sense most. @type {{ about: string, want: string[], who: string, remembers: string[] }[]} */
export const SCENES = [
  { about: 'Athena, a proud day', want: ['praise', 'wish'], who: 'Athena, goddess of wisdom. Calm, clever and proud. She likes plans and hates haste.', remembers: ['The player chose you as patron.', 'The player beat the Hydra of Lerna without losing a heart.'] },
  { about: 'Poseidon, neglected', want: ['sulk', 'tease'], who: 'Poseidon, god of the sea. Moody, loud and easily offended.', remembers: ['The player chose you as patron.', 'The player has not sailed for twenty days.', 'The player let the last ship sink in a storm.'] },
  { about: 'Hermes, a clumsy trip', want: ['tease', 'wish'], who: 'Hermes, messenger of the gods. Quick, cheeky and friendly.', remembers: ['The player carried so much wood that a harpy caught them.', 'The player came home with nothing.'] },
  { about: 'Artemis, a new friend', want: ['praise', 'wish'], who: 'Artemis, goddess of the wild. Few words, sharp eyes, loves animals.', remembers: ['The player won an owl and a hare.', 'The player never hurt a harpy.'] },
];
/** @param {(scene: Scene) => Promise<import('./scene.js').Played>} play @param {(line: string) => void} print */
export async function sitSceneExam(play, print) {
  const marks = { plays: 0, sensible: 0, spoken: 0, slowest: 0, seconds: 0 };
  for (const language of /** @type {Scene['language'][]} */ (['en', 'sk', 'cs'])) {
    print(`\n== ${language}`);
    for (const { about, want, who, remembers } of SCENES) for (let round = 0, last = ''; round < 3; round++) {
      // As the game should do: the move of last time is not on the menu again.
      const moves = MOVES.filter(move => move.id !== last);
      const began = performance.now(), got = await play({ who, remembers, moves, language }), seconds = (performance.now() - began) / 1000;
      last = got.move;
      marks.plays++; marks.seconds += seconds; marks.slowest = Math.max(marks.slowest, seconds);
      if (want.includes(got.move)) marks.sensible++;
      if (got.words) marks.spoken++;
      print(`[${about}] ${got.move}, ${seconds.toFixed(1)} s: ${got.words ?? `(written line instead, refused by ${got.no}: ${got.draft ?? ''})`}`);
    }
  }
  return marks;
}
