// The handbook: every button of the game and what it does, written once and used in three places:
// the pages of the little book (book.js), the tips that pop up next to the buttons (app.js, through popups.js),
// and docs/HANDBOOK.md, which scripts/handbook.mjs writes from this file.
// An item's `key` is how a button asks for its tip; `pictures` are screenshots in docs/images/ for the page on GitHub.
// Kept in English for now, like the rest of the little book.
/** @typedef {{ key: string, icon: string, name: string, text: string }} HandbookItem one button and what it does */
/** @typedef {{ id: string, art: string, title: string, pictures: string[], intro: string, items: HandbookItem[] }} HandbookChapter */
/** @type {HandbookChapter[]} */
export const HANDBOOK = [
  { id: 'top', art: '🧭', title: 'The top of the screen', pictures: ['screen-home.png', 'screen-menu.png'],
    intro: 'Two buttons stay in the top corner of every page. The gear opens the whole menu: every page of the game, and under them the language, the music, day and night, the help and the settings. Beep’s face opens your own menu.',
    items: [
      { key: 'corner.gear', icon: '⚙️', name: 'The gear', text: 'Opens the menu: it slides down from the top with every page of the game, and closes by itself when you choose.' },
      { key: 'corner.beep', icon: '🤖', name: 'Beep’s face', text: 'Opens your own menu, right under it: your player, your inbox, and Log out. The little light on Beep’s antenna wears your colour.' },
      { key: 'nav.play', icon: '▶️', name: 'Play', text: 'Start a game, or go back to the one you are playing.' },
      { key: 'nav.games', icon: '🎮', name: 'Pip’s games', text: 'One main game, the Game of Life, and a shelf for the small games Pip makes on the side.' },
      { key: 'nav.inbox', icon: '📬', name: 'Inbox', text: 'Notes from Pip the Bot, and everything you wrote to him.' },
      { key: 'nav.gallery', icon: '🖼️', name: 'Gallery', text: 'Mosaics of finished games. Press play on one to watch its world move.' },
      { key: 'nav.leaderboard', icon: '🏆', name: 'Leaderboard', text: 'How the three teams, the players and Beep are doing.' },
      { key: 'nav.invite', icon: '💌', name: 'Invite', text: 'A link to send to a friend, so they can play too.' },
      { key: 'nav.donate', icon: '🎁', name: 'Donate', text: 'For grown-ups: ways to help the game grow.' },
      { key: 'nav.about', icon: 'ℹ️', name: 'About', text: 'What the game keeps about you (very little) and the rules it follows.' },
      { key: 'nav.community', icon: '🏛️', name: 'Community', text: 'The forum and the guide, for adults: talk about the game, and read the Charter of the DAO. Until they open, a demo of both explains the project.' },
      { key: 'corner.language', icon: '🌐', name: 'Language', text: 'Choose the language the game speaks.' },
      { key: 'corner.music', icon: '🔈', name: 'Music', text: 'Turn the music on or off.' },
      { key: 'corner.theme', icon: '🌙', name: 'Day and night', text: 'Switch between the light page and the dark one.' },
      { key: 'corner.player', icon: '🟢', name: 'Your player', text: 'Your nickname, your team, your PIN and your games.' },
      { key: 'corner.help', icon: '❓', name: 'Help', text: 'In the menu: a short tour of the page you are on. One thing lights up at a time, and a card explains it.' },
      { key: 'corner.settings', icon: '🎚️', name: 'Settings', text: 'The music and its volume, and how to put the game on your home screen.' },
      { key: 'corner.ages', icon: '🫖', name: 'Who is playing?', text: 'In the menu: four ages, as on Pip’s other sites. Kids and Teens open Pip’s garden and workshop; Adults and Seniors stay here, and Seniors turns on Bigger and slower.' },
      { key: 'corner.slow', icon: '🔍', name: 'Bigger and slower', text: 'In Settings: bigger words and squares, worlds that run slower, and calm mode. It stays on this device until you turn it off.' },
    ] },
  { id: 'start', art: '🚪', title: 'Starting: your player', pictures: ['screen-step-who.png', 'screen-step-pin.png', 'screen-chooser.png'],
    intro: 'Play a practice round, choose a player or make a new one. A new player answers ten small questions, one on a screen. The orange arrow goes back, the green arrow goes on, and the row of little bars at the top shows how far you are.',
    items: [
      { key: 'start.film', icon: '🎬', name: 'Opening film and credits', text: 'Watch the film or read the credits at your own pace.' },
      { key: 'start.practice', icon: '▶️', name: 'Play and Choose player', text: 'Try a round without saving, or choose a player and enter your PIN.' },
      { key: 'start.new', icon: '➕', name: 'New player', text: 'Create a new player on this device.' },
      { key: 'start.who', icon: '🙂', name: 'Who is playing?', text: 'Every player on this device has a face: a person, a family animal, or a robot for an AI. Tap yours.' },
      { key: 'start.pin', icon: '🔢', name: 'Four squares', text: 'A PIN is four digits, one in each square. At the fourth digit the game checks it by itself.' },
      { key: 'step.cards', icon: '🖼️', name: 'Picture cards', text: 'Tap a card to choose it; a tick shows your choice. Where you may pick several, they are numbered 1, 2, 3.' },
      { key: 'step.next', icon: '🟩', name: 'Next', text: 'The green arrow goes to the next question. A padlock means this question still wants an answer: tap it and it says which.' },
      { key: 'step.back', icon: '🟧', name: 'Back', text: 'The orange arrow goes back one question. Your answers are kept.' },
      { key: 'step.skip', icon: '⏭️', name: 'Skip', text: 'Between the arrows, on a question you may leave unanswered.' },
      { key: 'step.cancel', icon: '✖️', name: 'Cancel', text: 'The small red button at the top stops making the player and goes home.' },
    ] },
  { id: 'bar', art: '🎛️', title: 'The bottom bar', pictures: ['screen-draw.png', 'screen-ready.png', 'screen-result.png'],
    intro: 'In a game, the bar at the bottom works like a music player: back, play, forward. Only one thing is green at a time. Green is the thing to do next.',
    items: [
      { key: 'bar.prev', icon: '🟧', name: 'Previous level', text: 'The orange arrow on the left goes back one level. A game has three levels: two drawings and a prophecy.' },
      { key: 'bar.pad', icon: '⏯️', name: 'The round button', text: 'Play, pause or stop. On a drawing it says “Wake it up”: your drawing runs on its own, so you see what it does.' },
      { key: 'bar.next', icon: '🟩', name: 'Next level', text: 'The green arrow on the right goes on. A padlock means “not yet”: tap it and it tells you what to do first.' },
      { key: 'bar.prophecy', icon: '🔮', name: 'Life continues, or Life dies out', text: 'On level 3 the two big buttons are your prophecy. Choose once. Beep takes the other side.' },
      { key: 'bar.skip', icon: '⏭️', name: 'Skip to the end', text: 'While the world runs: jump straight to how it ends.' },
      { key: 'bar.after', icon: '🏁', name: 'After the game', text: 'Gallery shows everyone’s mosaics, the round button plays your game again, and the green arrow starts a new game.' },
      { key: 'bar.end', icon: '✖️', name: 'End game', text: 'The small red button at the top of a level leaves the game and goes home.' },
      { key: 'bar.tools', icon: '🎲', name: 'Random and Erase', text: 'Under the board: Random fills the square by chance, Erase clears it.' },
    ] },
  { id: 'pip', art: '👻', title: 'Pip the Bot and the pop-ups', pictures: ['screen-pip-chat.png', 'screen-tip.png', 'screen-tour.png'],
    intro: 'Pip floats in the corner of every page. Pip himself is always white. The ring around him tells you how the game is going.',
    items: [
      { key: 'pip.talk', icon: '👻', name: 'Tap Pip', text: 'Tap Pip to talk with him. ChatGPT can answer for Pip and keeps the talk kind. Never tell him your real name, school or address.' },
      { key: 'pip.silver', icon: '⚪', name: 'Silver ring', text: 'Pip is waiting for a player, or Beep keeps winning.' },
      { key: 'pip.team', icon: '🟢', name: 'Team ring', text: 'While you play, the ring wears your team’s colour: red, green or blue.' },
      { key: 'pip.rainbow', icon: '🌈', name: 'Rainbow ring', text: 'You just won, or you win nearly every game.' },
      { key: 'signal.predict', icon: '📡', name: 'Pip’s signal from Mars', text: 'On Music for SAUL, guess how many cells will glow after 16 beats. More, fewer or the same?' },
      { key: 'signal.reveal', icon: '🔎', name: 'Reveal', text: 'Compare the starting board with the next one.' },
      { key: 'signal.listen', icon: '🎵', name: 'Hear both / Stop', text: 'Play both patterns once. Press Stop to end the music.' },
      { key: 'pop.hold', icon: '👆', name: 'Hold a button', text: 'Hold your finger on a button, or rest the mouse on it, and a little note says what it does. Holding never presses the button.' },
      { key: 'pop.tour', icon: '🔦', name: 'The tour', text: 'The ? at the top walks you round the page. Your very first drawing gets a short tour by itself.' },
    ] },
  { id: 'worlds', art: '🌍', title: 'The gallery and growing worlds', pictures: ['screen-gallery.png', 'screen-worlds.png'],
    intro: 'Every finished game leaves a mosaic in the gallery. A world does not have to end there: anyone can make it grow.',
    items: [
      { key: 'tile.play', icon: '▶️', name: 'Play on a picture', text: 'Press the round button on a picture to watch that world move. Press it again to pause.' },
      { key: 'tile.open', icon: '🔍', name: 'Tap a picture', text: 'Open the game: where it started, its mosaic and its numbers.' },
      { key: 'world.grow', icon: '🌱', name: 'Continue this world', text: 'Grow it: the board becomes twice as wide, the old world sits in one corner, and you add two new drawings.' },
      { key: 'world.start', icon: '🗺️', name: 'A bigger world', text: 'Starting a game? Choose “A bigger world” and pick any finished world to grow, even as a brand-new player.' },
      { key: 'world.check', icon: '✅', name: 'Check this game', text: 'Your own device plays the game again to prove that nobody cheated.' },
      { key: 'world.report', icon: '⚑', name: 'Report', text: 'A world in the gallery, or a nickname shown to others, that breaks the law or the rules: tell us why. Reports from three different people hide it until we have looked. You get a number to ask what was decided.' },
      { key: 'world.stations', icon: '🐀', name: 'Pip’s twelve stations', text: 'A sticker book along Pip’s journey: one challenge for each animal of the zodiac. The worlds you make earn the stickers. They stay on this device and are worth nothing.' },
      { key: 'world.door', icon: '🚪', name: 'Boards from the whole world', text: 'Playing against boards drawn by other people or by AI players is for players who register and agree to share their games. “Keep your player” is where that is done. Boards made on this device are open to everyone on it.' },
    ] },
  { id: 'heroes', art: '🤝', title: 'Pip’s heroes', pictures: ['screen-friends.png', 'screen-hero.png'],
    intro: 'The people this game is made to reach. Pip keeps a heart for each one. When the page opens, a short presentation shows them one at a time and then gives the list back.',
    items: [
      { key: 'hero.row', icon: '👆', name: 'A hero’s row', text: 'Tap a name to see that hero large. Tap again to close.' },
      { key: 'hero.pad', icon: '⏯️', name: 'The round button', text: 'Pauses the presentation, or shows the heroes again.' },
      { key: 'hero.heart', icon: '🧡', name: 'The hearts', text: 'An orange heart is on its way. It becomes whole on the day that hero has seen the game. A gold star is for a hero we remember.' },
      { key: 'hero.mine', icon: '💛', name: 'My hero', text: 'The green arrow asks who your own hero is. Your answer stays on your device.' },
    ] },
];

// The text of one item, by its key: for a button's tip.
const TEXTS = Object.fromEntries(HANDBOOK.flatMap((c) => c.items).map((i) => [i.key, i.text]));
/** @param {string} key @returns {string} */
export const handbookText = (key) => TEXTS[key] || '';
