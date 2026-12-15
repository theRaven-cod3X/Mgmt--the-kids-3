// The forum's rooms, one for each field of human life: the 27 seats of the DAO's Senate (SEATS in governance.js), so the
// people of a field find each other and the field's senator hears them. Each room opens with a question from Pip and the
// other side from Beep, written by AI to start the talk, and always shown as such. Beep's line is there on purpose: a room
// of one field should still hear the view not yet heard (the forum's other voice, server/other-voice.js).
// The forum is for adults, 18 and over. Kids and teenagers have talk corners on their own sites, which keep and send
// nothing (playground/kids-talk.html, playground/teens-talk.html). scripts/community-demo.mjs puts the rooms into
// public/forum.html and the seats into public/wiki.html.

/** @typedef {{ icon: string, ask: string, other: string }} Room */
/** @type {Readonly<Record<string, Room>>} */
export const ROOMS = Object.freeze({
  mathematics: { icon: '➗', ask: 'Which pattern in the Game of Life surprised you most, and can you say why it behaves the way it does?', other: 'Proofs are fine, but most players never read one. How would you explain a glider to someone who hates maths?' },
  physics: { icon: '🔭', ask: 'The rules of Life are local, like the laws of physics. What does a world of squares teach you about the real one?', other: 'Or does it teach nothing? A toy universe may only look like ours. Where does the comparison break?' },
  chemistry: { icon: '⚗️', ask: 'Cells that meet and make new cells: is the Game of Life closer to chemistry than to biology?', other: 'Real molecules do not live on a grid. What would a chemist change in the three rules?' },
  life: { icon: '🧬', ask: 'Life is in the game’s name. Which real living thing does a world remind you of, and why?', other: 'A biologist might say nothing in the game is alive at all. Is that fair?' },
  earth: { icon: '🌍', ask: 'Gaia’s room. How could a game like this help people care about the climate without preaching?', other: 'Every server uses energy. Should a game about life measure and show its own footprint?' },
  medicine: { icon: '🩺', ask: 'Asclepius’s room. Doctors model how illness spreads. What could the Game of Life show about it, and where must it stop?', other: 'The game never gives medical advice. Where is the line between explaining a model and advising a person?' },
  computing: { icon: '🤖', ask: 'Talos’s room. Beep is an AI that bets against you. What should an honest AI opponent be allowed to know?', other: 'Some say a game with AI players is less human. Should humans and machines ever share one leaderboard?' },
  engineering: { icon: '🛠️', ask: 'Hephaestus’s room. The game has no runtime dependencies and no build step. What would you build next, and how would you keep it that simple?', other: 'Simple can also mean slow to grow. When is a dependency worth its risk?' },
  economics: { icon: '⚖️', ask: 'Plutus’s room. The dukát is never sold and never earned by playing. What is a coin for, if not for that?', other: 'A coin nobody can buy may never have a market. Is that a feature or a flaw? Speak plainly; this room gives no financial advice.' },
  law: { icon: '🏛️', ask: 'Themis’s room. The Charter has promises no vote can change. Which one would you defend first, and why?', other: 'Entrenched rules protect, but they also bind the future. When should a community be free to change everything?' },
  politics: { icon: '🗳️', ask: 'Eunomia’s room. One member, one vote, no veto. What would make you trust a vote here?', other: 'Pure majorities can hurt minorities. What protects the few in this DAO?' },
  mind: { icon: '🧠', ask: 'Psyche’s room. Why do we feel so sure about a prophecy and still get it wrong?', other: 'The game shows no streaks to keep people calm. Is that kindness, or does it take away the thrill?' },
  society: { icon: '👥', ask: 'Worlds grow, crowd, and die out. What does the game say about how communities live together?', other: 'Squares are not people. Where do the game’s lessons about society stop being true?' },
  education: { icon: '🎒', ask: 'How would you teach the three rules in a classroom, in ten minutes?', other: 'Kids learn fastest by playing, not by being taught. Should the lesson have no teacher at all?' },
  philosophy: { icon: '🦉', ask: 'Athena’s room. If simple rules make complex worlds, is anything in a world really chosen?', other: 'Or is that the wrong question for a game? Make the case that prophecy is still a free act.' },
  history: { icon: '📜', ask: 'Clio’s room. The Game of Life is from 1970. What did people see in it then that we miss now?', other: 'History is written by those who keep records. Whose story of this game is still untold?' },
  languages: { icon: '🗣️', ask: 'Hermes’s room. The game speaks 35 languages, translated by machines for now. Which sentence reads wrong in yours?', other: 'A machine translation is better than none, some say. Is it? Who should decide when it is good enough?' },
  beliefs: { icon: '🕊️', ask: 'This room has no patron, on purpose: it stands for every faith and for none. What do life and death on a board mean to you?', other: 'Some will see nothing sacred in a game. How do we talk together with respect when we see it differently?' },
  literature: { icon: '📖', ask: 'Calliope’s room. Write a world as a story in three sentences: how it starts, what happens, how it ends.', other: 'A story needs a character who wants something. Do squares want anything?' },
  visual: { icon: '🎨', ask: 'Every world is a picture that moves. Which one would you hang on a wall, and why?', other: 'Is it art if the rules drew it, not you? Argue for the rules.' },
  music: { icon: '🎵', ask: 'Euterpe’s room. The game’s music is played by a tiny Game of Life. What would your world sound like?', other: 'Music made by rules can feel cold. What makes a tune human?' },
  stage: { icon: '🎭', ask: 'Terpsichore’s room. If a world were a dance, who would lead: the gliders or the still lifes?', other: 'Theatre needs an audience. Does a world that nobody watches still perform?' },
  architecture: { icon: '📐', ask: 'Still lifes, oscillators, gliders: which would you build a city from?', other: 'Good design is often invisible. Which part of the game’s design did you never notice, and should you have?' },
  games: { icon: '🏅', ask: 'Nike’s room. The game is about being right, not about being fast. What makes a win feel earned?', other: 'Without streaks and timers, will players come back? Make the case for calm games.' },
  food: { icon: '🌾', ask: 'Demeter’s room. A garden grows by rules too. What does planting seeds in Pip’s garden have in common with a real one?', other: 'Real farmers fight weather and pests. Is the game too gentle to teach anything about growing food?' },
  media: { icon: '📰', ask: 'How should news about this game, its coin and its DAO be told, so that nobody is misled?', other: 'Every project wants good press. Who here will write the critical story, and will we listen?' },
  future: { icon: '🧒', ask: 'This seat speaks for those who cannot vote yet. What would a child ask this DAO to promise?', other: 'Adults often decide what is good for children. How do we hear children without collecting anything about them?' },
});
