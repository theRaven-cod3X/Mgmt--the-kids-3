// The twenty badges of the five elements. Each is earned by something the pilot really did in Pip's games, read from the
// passport's stamps and stars: never by a birth chart. Every pilot can earn all of them. Nothing new is counted or kept.
import { INTRO_STAMPS, NO_MARK } from './passport-core.js';

/** @typedef {import('./passport-core.js').Passport} Passport */
/** @typedef {{ name: string, how: string, way: string, got: (passport: Passport) => boolean }} Badge */
/** @param {import('./passport-core.js').Stamp} stamp */
const stamp = (stamp) => (/** @type {Passport} */ passport) => passport.stamps.includes(stamp);

/** @type {Readonly<Record<import('./bazi-signs.js').Element, readonly Badge[]>>} */
export const BADGES = Object.freeze({
  wood: [
    { name: 'Explorer', how: 'Find a hidden star.', way: 'map.html', got: (one) => one.found.length > 0 },
    { name: 'Gardener', how: 'Grow a pattern in the Game of Life.', way: './', got: stamp('life') },
    { name: 'Creator', how: 'Draw a badge of your own.', way: 'passport.html', got: (one) => one.mark !== NO_MARK },
    { name: 'Apprentice', how: 'Answer Pip’s six questions.', way: './', got: stamp('thinker') },
  ],
  fire: [
    { name: 'Innovator', how: 'Try Pip’s small games.', way: './', got: stamp('games') },
    { name: 'Performer', how: 'Play Bonnie’s Beat.', way: 'music.html#tap', got: stamp('beat') },
    { name: 'Challenger', how: 'Fly the rocket to the end.', way: './', got: stamp('flyer') },
    { name: 'Spark', how: 'Join the seven stars of an animal.', way: './', got: stamp('animal') },
  ],
  earth: [
    { name: 'Builder', how: 'Build the rocket.', way: './', got: stamp('builder') },
    { name: 'Steward', how: 'Play Balanced Family.', way: 'family.html', got: stamp('family') },
    { name: 'Collaborator', how: 'Visit Pip’s heroes.', way: 'heroes.html', got: stamp('heroes') },
    { name: 'Foundation Keeper', how: 'Earn all six stamps of the first flight.', way: './', got: (one) => INTRO_STAMPS.every((each) => one.stamps.includes(each)) },
  ],
  metal: [
    { name: 'Strategist', how: 'Find out which animal comes next.', way: 'roadmap.html#next-title', got: stamp('journey') },
    { name: 'Craftsman', how: 'Try the shop’s game on the landing tour.', way: './', got: stamp('shop') },
    { name: 'Puzzle Master', how: 'Play the quiz on the landing tour.', way: './', got: stamp('quiz') },
    { name: 'Guardian', how: 'Lock the hatch with a PIN.', way: './', got: stamp('pilot') },
  ],
  water: [
    { name: 'Scholar', how: 'Open the books on the landing tour.', way: './', got: stamp('books') },
    { name: 'Navigator', how: 'Land on Earth.', way: './', got: stamp('landed') },
    { name: 'Storyteller', how: 'Fly in another language.', way: './', got: stamp('words') },
    { name: 'Knowledge Keeper', how: 'Meet six animals in the zodiac game.', way: 'roadmap.html#zodiac', got: (one) => one.met.length >= 6 },
  ],
});
