// Writes docs/HANDBOOK.md from public/handbook.js, so the handbook in the game and the one on GitHub never drift apart.
// Change the words in public/handbook.js, then run:  node scripts/handbook.mjs
// (test/popups.test.js fails when the page on GitHub is older than the words in the game.)
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { HANDBOOK } from '../public/handbook.js';

/** @type {Record<string, string>} */
const ALT = {
  'screen-step-who.png': 'Step 1 of 10, Who is this player? Six picture tiles: a person, a cat, a dog, a snake, a mouse, and Planet Earth marked coming soon. An orange Back arrow and a green Next arrow at the bottom.',
  'screen-step-pin.png': 'Step 7 of 10, Choose your PIN: a padlock drawing and four empty squares, one for each digit. The green arrow shows a padlock until the PIN is typed.',
  'screen-chooser.png': 'Who is playing? Round faces of the players on this device: a person, a dog and a robot for an AI, and a tile with a plus for a new player.',
  'screen-draw.png': 'A drawing level: the board, and under it the orange arrow, the round green play button and a green arrow with a padlock',
  'screen-ready.png': 'The same level after the drawing was watched: the green arrow is open',
  'screen-pip-chat.png': 'The chat with Pip the Bot, open above the bottom bar',
  'screen-tip.png': 'A finger holds the round button, and a dark note above it says what the button does',
  'screen-tour.png': 'The tour: the page is dimmed, the round button is lit, and a card explains it',
  'screen-gallery.png': 'The gallery: a grid of mosaics, each with a small round play button; one of them is playing',
  'screen-worlds.png': 'Choose a board: finished worlds, each marked 32 to 64, ready to grow',
  'screen-friends.png': 'Pip’s heroes, the goal: seven rows, each with a round badge, a name and a line under it, and at the end of each row a gold star or a small heart drawn in orange dashes. Under the list: Reached, 0 of 6',
  'screen-hero.png': 'One hero shown large in front of the list: a big round badge inside a ring of orange dashes, a pink heart travelling round it, the name in big letters and a small label, On the way',
};

export function render() {
  const out = [
    '# 📖 The handbook: every button, explained',
    '',
    '<!-- Written by scripts/handbook.mjs from public/handbook.js. Do not edit this page by hand: change the words there and run the script. -->',
    '',
    'PIP the Bot LLM has few buttons, and every one of them can explain itself:',
    '',
    '- 👆 **Hold** your finger on a button (or rest the mouse on it) and a little note pops up. Holding never presses the button.',
    '- ❓ Open **Menu** and choose **Help** for a short tour of the current page.',
    '- 📖 This same handbook lives inside the game: in the little book, right after **How to play** (or open `#handbook`).',
    '',
    'New here? Start with the [README](../README.md). Grown-ups and builders: the [manual](MANUAL.md) has the rest.',
    '',
  ];
  for (const chapter of HANDBOOK) {
    out.push(`## ${chapter.art} ${chapter.title}`, '');
    if (chapter.pictures.length) out.push(chapter.pictures.map((file) => `<img src="images/${file}" width="230" alt="${ALT[file] || chapter.title}">`).join('\n'), '');
    out.push(chapter.intro, '', '| | Button | What it does |', '|:-:|---|---|');
    for (const item of chapter.items) out.push(`| ${item.icon} | **${item.name}** | ${item.text} |`);
    out.push('');
  }
  out.push(
    '## 🧰 For builders: how the pop-ups are made',
    '',
    'Every pop-up comes from one small file with no outside library, [`public/popups.js`](../public/popups.js):',
    '',
    '| Call | What it does |',
    '|---|---|',
    '| `installTips()` | Any element with a `data-tip` attribute shows its tip on hover, on keyboard focus, and when a finger holds a button down. |',
    '| `startTour(steps, labels)` | Dims the page, lights up one element per step and explains it on a card with an arrow. A step is `{ element, popover: { title, description, link? } }`. |',
    '| `say(text)` | A short message above the bottom bar that leaves by itself. |',
    '| `setAside(...keep)` | Puts the rest of the page out of reach (no clicks, no Tab key, not read aloud) while something covers it; returns the function that brings it back. |',
    '| `placeNear(anchor, size, screen)` | Plain arithmetic that decides where a pop-up goes and where its arrow points. Tested in `test/popups.test.js`. |',
    '',
    'The words of this handbook live in [`public/handbook.js`](../public/handbook.js). The game’s little book, the button tips and this page all read them from there.',
    '',
    'R.P.T.P 🙏❤️',
    '',
  );
  return out.join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(new URL('../docs/HANDBOOK.md', import.meta.url), render());
  console.log('docs/HANDBOOK.md written.');
}
