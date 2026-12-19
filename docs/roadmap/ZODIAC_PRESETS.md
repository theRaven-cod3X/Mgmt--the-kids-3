# 🐉 Zodiac presets: which animal each stage shows

> Written from [`crossroads/roadmap.js`](../../crossroads/roadmap.js) by `node scripts/roadmap.mjs`. Change that file and run the script; do not edit this page by hand. `test/roadmap.test.js` fails when the two differ.

The roadmap has twelve stages. Each one has a **permanent ID**, 01 to 12, and a **label**: the animal it shows. Different traditions name some of the twelve animals differently, so the label can change. The work cannot: switching labels never reorders the stages, moves a date, changes an owner, or resets progress.

## The rules

1. **Stage IDs are permanent.** 01 is always the first stage and 12 the last, whatever animal they show.
2. **Chinese is the default preset.** Every stage starts with its Chinese label.
3. **Vietnamese** shows 02 Water Buffalo and 04 Cat. **Japanese** shows 12 Wild Boar. Every other stage keeps its Chinese label.
4. **One stage can change on its own** (an override), on top of any preset.
5. **A set that matches no preset is called Custom**, and says the tradition of each label it changed.
6. **Only documented equivalents** can be chosen: the labels in the table below, and no others. Anything else is refused with a message naming the labels the stage can show.
7. **Labels change nothing else.** ID, window, dependencies, owner, status and evidence stay exactly as they were: the stage is the very same object in the code.
8. **There is no settings screen.** A preset is chosen in the code: `labelsFor({ preset, overrides })` in `crossroads/roadmap.js`. The page and these documents show the Chinese default.

## Every stage and the labels it may show

| ID | Stage | [Chinese](https://en.wikipedia.org/wiki/Chinese_zodiac) | [Vietnamese](https://en.wikipedia.org/wiki/Vietnamese_zodiac) | [Japanese](https://en.wikipedia.org/wiki/Chinese_zodiac) | Other documented labels |
|---|---|---|---|---|---|
| 01 | Identify the opportunity and define the problem | 🐀 [Rat](https://en.wikipedia.org/wiki/Rat_(zodiac)) | 🐀 [Rat](https://en.wikipedia.org/wiki/Rat_(zodiac)) | 🐀 [Rat](https://en.wikipedia.org/wiki/Rat_(zodiac)) |  |
| 02 | Build the foundation and set up ownership | 🐂 [Ox](https://en.wikipedia.org/wiki/Ox_(zodiac)) | 🐃 [Water Buffalo](https://en.wikipedia.org/wiki/Water_buffalo) | 🐂 [Ox](https://en.wikipedia.org/wiki/Ox_(zodiac)) |  |
| 03 | Test the riskiest assumption | 🐅 [Tiger](https://en.wikipedia.org/wiki/Tiger_(zodiac)) | 🐅 [Tiger](https://en.wikipedia.org/wiki/Tiger_(zodiac)) | 🐅 [Tiger](https://en.wikipedia.org/wiki/Tiger_(zodiac)) |  |
| 04 | Listen to users and remove friction | 🐇 [Rabbit](https://en.wikipedia.org/wiki/Rabbit_(zodiac)) | 🐈 [Cat](https://en.wikipedia.org/wiki/Cat) | 🐇 [Rabbit](https://en.wikipedia.org/wiki/Rabbit_(zodiac)) |  |
| 05 | Build the first convincing version | 🐉 [Dragon](https://en.wikipedia.org/wiki/Dragon_(zodiac)) | 🐉 [Dragon](https://en.wikipedia.org/wiki/Dragon_(zodiac)) | 🐉 [Dragon](https://en.wikipedia.org/wiki/Dragon_(zodiac)) |  |
| 06 | Review what is not working and simplify | 🐍 [Snake](https://en.wikipedia.org/wiki/Snake_(zodiac)) | 🐍 [Snake](https://en.wikipedia.org/wiki/Snake_(zodiac)) | 🐍 [Snake](https://en.wikipedia.org/wiki/Snake_(zodiac)) |  |
| 07 | Run a pilot and gather feedback | 🐎 [Horse](https://en.wikipedia.org/wiki/Horse_(zodiac)) | 🐎 [Horse](https://en.wikipedia.org/wiki/Horse_(zodiac)) | 🐎 [Horse](https://en.wikipedia.org/wiki/Horse_(zodiac)) |  |
| 08 | Refine the work with contributors | 🐐 [Goat](https://en.wikipedia.org/wiki/Goat_(zodiac)) | 🐐 [Goat](https://en.wikipedia.org/wiki/Goat_(zodiac)) | 🐐 [Goat](https://en.wikipedia.org/wiki/Goat_(zodiac)) | 🐑 [Sheep](https://en.wikipedia.org/wiki/Sheep) (the same Chinese sign, translated Sheep), 🐏 [Ram](https://en.wikipedia.org/wiki/Sheep) (the same Chinese sign, translated Ram) |
| 09 | Experiment and solve the remaining problems | 🐒 [Monkey](https://en.wikipedia.org/wiki/Monkey_(zodiac)) | 🐒 [Monkey](https://en.wikipedia.org/wiki/Monkey_(zodiac)) | 🐒 [Monkey](https://en.wikipedia.org/wiki/Monkey_(zodiac)) |  |
| 10 | Prepare the documentation and the release | 🐓 [Rooster](https://en.wikipedia.org/wiki/Rooster_(zodiac)) | 🐓 [Rooster](https://en.wikipedia.org/wiki/Rooster_(zodiac)) | 🐓 [Rooster](https://en.wikipedia.org/wiki/Rooster_(zodiac)) |  |
| 11 | Check trust, safety and readiness | 🐕 [Dog](https://en.wikipedia.org/wiki/Dog_(zodiac)) | 🐕 [Dog](https://en.wikipedia.org/wiki/Dog_(zodiac)) | 🐕 [Dog](https://en.wikipedia.org/wiki/Dog_(zodiac)) |  |
| 12 | Close the cycle, thank the contributors, and give the next cycle a starting point | 🐖 [Pig](https://en.wikipedia.org/wiki/Pig_(zodiac)) | 🐖 [Pig](https://en.wikipedia.org/wiki/Pig_(zodiac)) | 🐗 [Wild Boar](https://en.wikipedia.org/wiki/Wild_boar) |  |

## Worked example: stage 04, Rabbit to Cat

Change one label, `labelsFor({ overrides: { '04': 'cat' } })`, and the set is called **Custom**, because it matches no preset. It says where its changed label comes from: 04 Cat, Vietnamese. Everything else about the stage stays:

| | Before | After |
|---|---|---|
| ID | 04 | 04 |
| Label | 🐇 Rabbit | 🐈 Cat |
| Role | Listen to users and remove friction. | Listen to users and remove friction. |
| Window | 13 to 14 December 2026 | 13 to 14 December 2026 |
| Depends on | 03 | 03 |
| Owner | The coding agent | The coding agent |
| Status | verified | verified |

The Vietnamese preset with one Japanese label, `labelsFor({ preset: 'vietnamese', overrides: { '12': 'wild-boar' } })`, is also **Custom**: 02 Water Buffalo (Vietnamese), 04 Cat (Vietnamese), 12 Wild Boar (Japanese).

## Stage 12 closes the cycle under either label

Stage 12 is the Pig in the Chinese zodiac and the Wild Boar in the Japanese one. Under both, it is the stage that closes the cycle: Chinese, Pig: closes the cycle; Vietnamese, Pig: closes the cycle; Japanese, Wild Boar: closes the cycle. It thanks the contributors and gives the next cycle a starting point, and it never marks unfinished work done: open items are carried forward with an owner and a next step.

## Notes on the calendar

- The zodiac year begins at the [Lunar New Year](https://en.wikipedia.org/wiki/Lunar_New_Year), between late January and the middle of February, not on 1 January.
- Each animal comes back every 12 years. Joined with one of five elements, the same pair comes back every 60 years, in the [sexagenary cycle](https://en.wikipedia.org/wiki/Sexagenary_cycle): the Hong Kong Observatory names 2027 *Ding-wei, the year of the Goat*, and 2030 is the Year of the Metal Dog, the year of the handover.
- The year of one’s own animal is called *běnmìngnián*. By one custom, people wear red every day of that year for luck. Customs vary between families and places.
- Red stands for luck in many of these customs, which is why the page draws the year’s lanterns in red.
- These are cultural reference points. The roadmap does not use them as predictions or deadlines.

The links to Wikipedia explain the symbols. Its articles are shared under CC BY-SA; this page links to them and copies none of their text.

## Sources

- [Hong Kong Observatory: Gregorian-Lunar calendar conversion table of 2027 (Ding-wei, year of the Goat)](https://www.hko.gov.hk/en/gts/time/calendar/text/files/T2027e.txt)
- [The Met: Celebrating the Year of the Dog](https://www.metmuseum.org/exhibitions/listings/2018/year-of-dog)
- [V&A: The lunar zodiac](https://www.vam.ac.uk/articles/the-lunar-zodiac)
- [Kyoto National Museum: Boars Galore, celebrating the Year of the Wild Boar](https://www.kyohaku.go.jp/old/eng/project/inosisi_2018.html)
- [USC Digital Folklore Archives: Wear red during your zodiac year](https://folklore.usc.edu/wear-red-during-your-zodiac-year/)

R.P.T.P 🙏❤️
