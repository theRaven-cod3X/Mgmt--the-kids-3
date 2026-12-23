// Writes docs/roadmap/ROADMAP.md and docs/roadmap/ZODIAC_PRESETS.md from crossroads/roadmap.js, so the roadmap on
// GitHub, the one on malign.io/roadmap.html and the one in the code never drift apart.
// Change the roadmap in crossroads/roadmap.js, then run:  node scripts/roadmap.mjs
// (test/roadmap.test.js fails when the pages on GitHub are older than the roadmap in the code.)
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  STAGES, STATUS_MEANS, VERSIONS, NOW, NEXT_ACTIONS, PIP_BORN, BLOCKERS, DECISIONS, NO_DECISIONS, CALENDAR, LABELS, PRESETS, TRADITIONS,
  TRADITION_WIKI, WIKI, FOUNDING_TERM, labelsFor, labelled, versionName, changedLabels, closesCycle, progress, dateWords,
} from '../crossroads/roadmap.js';

export const SOURCES = Object.freeze([
  ['Hong Kong Observatory: Gregorian-Lunar calendar conversion table of 2027 (Ding-wei, year of the Goat)', 'https://www.hko.gov.hk/en/gts/time/calendar/text/files/T2027e.txt'],
  ['The Met: Celebrating the Year of the Dog', 'https://www.metmuseum.org/exhibitions/listings/2018/year-of-dog'],
  ['V&A: The lunar zodiac', 'https://www.vam.ac.uk/articles/the-lunar-zodiac'],
  ['Kyoto National Museum: Boars Galore, celebrating the Year of the Wild Boar', 'https://www.kyohaku.go.jp/old/eng/project/inosisi_2018.html'],
  ['USC Digital Folklore Archives: Wear red during your zodiac year', 'https://folklore.usc.edu/wear-red-during-your-zodiac-year/'],
]);
const PAGE = 'https://malign.io/roadmap.html';
const HEADER = (/** @type {string} */ name) => [
  `> Written from [\`crossroads/roadmap.js\`](../../crossroads/roadmap.js) by \`node scripts/roadmap.mjs\`. Change that file and run the script; do not edit ${name} by hand. \`test/roadmap.test.js\` fails when the two differ.`,
];
const stageOf = (/** @type {string} */ id) => /** @type {(typeof STAGES)[number]} */ (STAGES.find((s) => s.id === id));
const animal = (/** @type {string} */ id) => { const l = labelsFor()[id]; return `${l.emoji} ${l.name}`; };
/** A label with its quick link to Wikipedia. @param {{ emoji: string, name: string, wiki: string }} l */
const labelLink = (l) => `${l.emoji} [${l.name}](${l.wiki})`;
const animalLink = (/** @type {string} */ id) => labelLink(labelsFor()[id]);
const mythLink = (/** @type {string} */ id) => { const m = stageOf(id).myth; return `[${m.name}](${m.wiki})`; };
const WIKI_NOTE = 'The links to Wikipedia explain the symbols. Its articles are shared under CC BY-SA; this page links to them and copies none of their text.';
const link = (/** @type {string} */ file) => `[\`${file}\`](../../${file})`;
const provisional = (/** @type {boolean} */ p) => (p ? ' *(provisional)*' : '');
/** a, b and c @param {readonly string[]} list */
const words = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : list.join(''));

export function renderRoadmap() {
  const { done, total, at } = progress();
  const out = [
    '# 🛸 Pip’s journey: the roadmap',
    '',
    ...HEADER('this page'),
    '',
    `Pip flew from Mars to Earth and has landed. The project’s journey goes on. On the way there are twelve stations, one for each animal of the [Chinese zodiac](${WIKI.chineseZodiac}), and beside each animal walks a story from Greek myth. The game itself is built on [Conway’s Game of Life](${WIKI.gameOfLife}). The animals make the journey easy to follow. The work behind them is serious, and every stage names the files that show where it stands. The same journey, drawn: [${PAGE.replace('https://', '')}](${PAGE}).`,
    '',
    `Four dates were set by the Founder: **Alpha 0.1 goes live on Christmas Day 2026**, **the official Alpha comes to the main Cosmos chain after the [Lunar New Year](${WIKI.lunarNewYear}) of 2027**, **the founding term begins on ${dateWords(FOUNDING_TERM.from)}**, and **the handover to the DAO is on ${dateWords(FOUNDING_TERM.to)}**, in the Year of the Metal Dog. Building the community takes about three years, so the whole journey, stage 01 to stage 12, ends by the handover. The other dates follow the milestones, not the stars.`,
    '',
    '## Where we are',
    '',
    NOW.said,
    '',
    `Station ${at} of ${total}. ${done} stages verified. Pip’s birthday is ${dateWords(PIP_BORN)}.`,
    '',
    '| Stage | Animal | Greek story | Phase | Status |',
    '|---|---|---|---|---|',
    ...STAGES.map((s) => `| ${s.id} | ${animalLink(s.id)} | ${mythLink(s.id)} | ${s.phase === 'A0' ? 'A0' : `${s.phase} ${s.versions.join(', ')}`} | ${s.id === NOW.stage ? `**${s.status}**` : s.status} |`),
    '',
    '### What the statuses mean',
    '',
    ...Object.entries(STATUS_MEANS).map(([k, v]) => `- **${k}**: ${v}`),
    '- *provisional*: a date or an owner nobody has confirmed yet.',
    '',
    '## The next three actions',
    '',
    ...NEXT_ACTIONS.map((a, i) => `${i + 1}. **${a.who}**, by ${dateWords(a.by)}${provisional(a.provisional)}: ${a.what}`),
    '',
    '## What blocks the way',
    '',
    ...BLOCKERS.map((b) => `- ${b.what} Blocks stage ${b.blocks}. Owner: ${b.owner}.`),
    '',
    '## Decisions only the Founder can make',
    '',
    ...(DECISIONS.length ? DECISIONS.map((d, i) => `${i + 1}. ${d}`) : [NO_DECISIONS]),
    '',
    '## The versions',
    '',
    `The letters of the [Greek alphabet](${WIKI.greekAlphabet}) name the road ahead: Alpha, Beta, Gamma, Omega. The versions run inside them.`,
    '',
    '| Version | Phase | Stage | What | When |',
    '|---|---|---|---|---|',
    ...VERSIONS.map((v) => `| ${v.version} | ${v.phase} | ${v.stages.length > 1 ? `${v.stages[0]} to ${v.stages[v.stages.length - 1]}` : `${v.stages[0]} ${animal(v.stages[0])}`} | ${v.name} | ${v.when}${provisional(v.provisional)} |`),
    '',
    '## Why these animals and myths',
    '',
    'Each stage has an animal and a story, chosen because they say what the stage is for.',
    '',
    '| Stage | Animal | Greek story | Why they fit |',
    '|---|---|---|---|',
    ...STAGES.map((s) => `| ${s.id} | ${animalLink(s.id)} | ${mythLink(s.id)} | ${s.symbol} |`),
    '',
    WIKI_NOTE,
    '',
    '## The twelve stages',
    '',
  ];
  for (const s of STAGES) {
    out.push(
      `### ${s.id}. ${animal(s.id)}: ${s.role.replace(/\.$/, '')}`,
      '',
      `*${mythLink(s.id)}.* ${s.myth.line}`,
      '',
      `**Why the ${labelsFor()[s.id].name}:** ${s.symbol}`,
      '',
      `- **Phase:** ${s.phase === 'A0' ? 'A0, the preparation' : `${s.phase}, version${s.versions.length > 1 ? 's' : ''} ${words(s.versions)}`}`,
      `- **Status:** ${s.status}${s.id === NOW.stage ? ' (Pip is here)' : ''}`,
      `- **Goal:** ${s.goal}`,
      `- **Deliverable:** ${s.deliverable}`,
      `- **Owner:** ${s.owner}${provisional(s.ownerProvisional)}`,
      `- **Depends on:** ${s.dependsOn.length ? s.dependsOn.map((d) => `${d} ${animal(d)}`).join(', ') : 'nothing: it is the first'}`,
      ...(s.needs.length ? [`- **Waits for:** ${s.needs.join('; ')}`] : []),
      `- **Window:** ${s.window.text}${provisional(s.window.provisional)}`,
      `- **Done when:** ${s.doneWhen}`,
      `- **Evidence:** ${s.evidence.map(link).join(', ')}`,
      ...s.carried.map((c) => `- **Carried to ${closesCycle(s) && c.to === "01" ? "the next cycle’s stage 01" : `stage ${c.to}`}, not done:** ${c.what} Owner: ${c.owner}.`),
      '',
    );
  }
  out.push(
    '## Labels never move the work',
    '',
    `The animals are labels. Stage IDs 01 to 12 never change, and a stage can show the animal of another tradition without anything else changing. The presets, Chinese (the default), Vietnamese and Japanese, are described in [ZODIAC_PRESETS.md](ZODIAC_PRESETS.md).`,
    '',
    '## The calendar, for reference',
    '',
    `Cultural reference points, not deadlines and not predictions. The zodiac year changes at the [Lunar New Year](${WIKI.lunarNewYear}), not on 1 January, and the animals with their elements make a [sixty-year cycle](${WIKI.sexagenaryCycle}).`,
    '',
    '| Year | From | To | Why it is here |',
    '|---|---|---|---|',
    ...CALENDAR.map((c) => `| ${c.sign} | ${dateWords(c.from)} | ${c.to ? dateWords(c.to) : ''} | ${c.note} |`),
    '',
    '## Sources',
    '',
    ...SOURCES.map(([title, url]) => `- [${title}](${url})`),
    '',
    'R.P.T.P 🙏❤️',
    '',
  );
  return out.join('\n');
}

export function renderPresets() {
  const traditions = /** @type {(keyof typeof PRESETS)[]} */ (Object.keys(PRESETS));
  const example = { overrides: { '04': 'cat' } };
  const before = stageOf('04'), after = /** @type {ReturnType<typeof labelled>[number]} */ (labelled(example).find((x) => x.stage.id === '04'));
  const mixed = { preset: /** @type {'vietnamese'} */ ('vietnamese'), overrides: { '12': 'wild-boar' } };
  const out = [
    '# 🐉 Zodiac presets: which animal each stage shows',
    '',
    ...HEADER('this page'),
    '',
    'The roadmap has twelve stages. Each one has a **permanent ID**, 01 to 12, and a **label**: the animal it shows. Different traditions name some of the twelve animals differently, so the label can change. The work cannot: switching labels never reorders the stages, moves a date, changes an owner, or resets progress.',
    '',
    '## The rules',
    '',
    '1. **Stage IDs are permanent.** 01 is always the first stage and 12 the last, whatever animal they show.',
    '2. **Chinese is the default preset.** Every stage starts with its Chinese label.',
    `3. **Vietnamese** shows ${Object.entries(PRESETS.vietnamese).map(([id, key]) => `${id} ${LABELS[id].find((l) => l.key === key)?.name}`).join(' and ')}. **Japanese** shows ${Object.entries(PRESETS.japanese).map(([id, key]) => `${id} ${LABELS[id].find((l) => l.key === key)?.name}`).join(' and ')}. Every other stage keeps its Chinese label.`,
    '4. **One stage can change on its own** (an override), on top of any preset.',
    '5. **A set that matches no preset is called Custom**, and says the tradition of each label it changed.',
    '6. **Only documented equivalents** can be chosen: the labels in the table below, and no others. Anything else is refused with a message naming the labels the stage can show.',
    '7. **Labels change nothing else.** ID, window, dependencies, owner, status and evidence stay exactly as they were: the stage is the very same object in the code.',
    '8. **There is no settings screen.** A preset is chosen in the code: `labelsFor({ preset, overrides })` in `crossroads/roadmap.js`. The page and these documents show the Chinese default.',
    '',
    '## Every stage and the labels it may show',
    '',
    `| ID | Stage | ${traditions.map((p) => `[${TRADITIONS[p]}](${TRADITION_WIKI[p]})`).join(' | ')} | Other documented labels |`,
    `|---|---|${traditions.map(() => '---').join('|')}|---|`,
    ...STAGES.map((s) => {
      const shown = traditions.map((p) => labelLink(labelsFor({ preset: p })[s.id]));
      const others = LABELS[s.id].filter((l) => !traditions.some((p) => labelsFor({ preset: p })[s.id].key === l.key)).map((l) => `${labelLink(l)} (${l.note})`);
      return `| ${s.id} | ${s.role.replace(/\.$/, '')} | ${shown.join(' | ')} | ${others.join(', ')} |`;
    }),
    '',
    '## Worked example: stage 04, Rabbit to Cat',
    '',
    `Change one label, \`labelsFor({ overrides: { '04': 'cat' } })\`, and the set is called **${versionName(example)}**, because it matches no preset. It says where its changed label comes from: ${changedLabels(example).map((c) => `${c.id} ${c.label}, ${c.tradition}`).join('; ')}. Everything else about the stage stays:`,
    '',
    '| | Before | After |',
    '|---|---|---|',
    `| ID | ${before.id} | ${after.stage.id} |`,
    `| Label | ${animal('04')} | ${after.label.emoji} ${after.label.name} |`,
    `| Role | ${before.role} | ${after.stage.role} |`,
    `| Window | ${before.window.text} | ${after.stage.window.text} |`,
    `| Depends on | ${before.dependsOn.join(', ')} | ${after.stage.dependsOn.join(', ')} |`,
    `| Owner | ${before.owner} | ${after.stage.owner} |`,
    `| Status | ${before.status} | ${after.stage.status} |`,
    '',
    `The Vietnamese preset with one Japanese label, \`labelsFor({ preset: 'vietnamese', overrides: { '12': 'wild-boar' } })\`, is also **${versionName(mixed)}**: ${changedLabels(mixed).map((c) => `${c.id} ${c.label} (${c.tradition})`).join(', ')}.`,
    '',
    '## Stage 12 closes the cycle under either label',
    '',
    `Stage 12 is the Pig in the Chinese zodiac and the Wild Boar in the Japanese one. Under both, it is the stage that closes the cycle: ${traditions.map((p) => { const x = /** @type {ReturnType<typeof labelled>[number]} */ (labelled({ preset: p }).find((y) => y.stage.id === '12')); return `${TRADITIONS[p]}, ${x.label.name}: ${closesCycle(x.stage) ? 'closes the cycle' : 'does not'}`; }).join('; ')}. It thanks the contributors and gives the next cycle a starting point, and it never marks unfinished work done: open items are carried forward with an owner and a next step.`,
    '',
    '## Notes on the calendar',
    '',
    `- The zodiac year begins at the [Lunar New Year](${WIKI.lunarNewYear}), between late January and the middle of February, not on 1 January.`,
    `- Each animal comes back every 12 years. Joined with one of five elements, the same pair comes back every 60 years, in the [sexagenary cycle](${WIKI.sexagenaryCycle}): the Hong Kong Observatory names 2027 *Ding-wei, the year of the Goat*, and 2030 is the Year of the Metal Dog, the year of the handover.`,
    '- The year of one’s own animal is called *běnmìngnián*. By one custom, people wear red every day of that year for luck. Customs vary between families and places.',
    '- Red stands for luck in many of these customs, which is why the page draws the year’s lanterns in red.',
    '- These are cultural reference points. The roadmap does not use them as predictions or deadlines.',
    '',
    WIKI_NOTE,
    '',
    '## Sources',
    '',
    ...SOURCES.map(([title, url]) => `- [${title}](${url})`),
    '',
    'R.P.T.P 🙏❤️',
    '',
  ];
  return out.join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(new URL('../docs/roadmap/', import.meta.url), { recursive: true });
  writeFileSync(new URL('../docs/roadmap/ROADMAP.md', import.meta.url), renderRoadmap());
  writeFileSync(new URL('../docs/roadmap/ZODIAC_PRESETS.md', import.meta.url), renderPresets());
  console.log('docs/roadmap/ROADMAP.md and docs/roadmap/ZODIAC_PRESETS.md written.');
}
