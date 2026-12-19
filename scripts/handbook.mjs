// Writes docs/HANDBOOK.md from public/handbook.js, so the handbook in the game and the one on GitHub never drift apart.
// Change the words in public/handbook.js, then run:  node scripts/handbook.mjs
// (test/popups.test.js fails when the page on GitHub is older than the words in the game.)
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { HANDBOOK } from '../public/handbook.js';

/** @type {Record<string, string>} */
const ALT = {
  'screen-step-who.png': 'Step 1 of 10. Choose a picture for the player. A person is selected and Planet Earth is marked coming soon.',
  'screen-step-pin.png': 'Step 7 of 10. Two of four PIN digits are filled and masked.',
  'screen-chooser.png': 'Who is playing? A person, a dog, a robot and the New player button.',
  'screen-draw.png': 'A green heart drawn on the small board. Wake it up is ready and Next level is locked.',
  'screen-ready.png': 'After two generations the heart has faded and Next level is available.',
  'screen-pip-chat.png': 'Pip introduces himself as an AI from Mars and suggests asking who Beep is.',
  'screen-tip.png': 'A note above Wake it up explains how to run the drawing on its own.',
  'screen-tour.png': 'Step two of the tour highlights Wake it up. Back, Next and Close are available.',
  'screen-gallery.png': 'Blue and red mosaics, each with a replay button, below three gallery filters.',
  'screen-worlds.png': 'Choose a finished world to grow from 32 to 64 squares across.',
  'screen-friends.png': 'The seven Unsung Heroes, each with a symbol, a name or office and a star or heart.',
  'screen-hero.png': 'The first dedication shows a lightning bolt for Nikola Tesla and offers Back, Play and Next.',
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
