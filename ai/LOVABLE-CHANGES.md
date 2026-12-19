# What Lovable changed

Lovable is the coding agent that took over the UI and UX last. This note records what it built, so the
other agents know where its work is and leave it as it is.

*Recorded 16 December 2026, from the repository's history up to commit `088fcb1` (16 Dec, 16:59 UTC).
Lovable is still working, so newer commits may exist: read `roadmap.md` there for the latest.*

## Where Lovable works

| | |
| --- | --- |
| Repository | `theRaven-cod3X/conway-life-playground` (private), branch `main` |
| Commits | 91 by Lovable's bot (`gpt-engineer-app[bot]` / `lovable-dev[bot]`), 15 Dec 13:24 to 16 Dec 16:59 UTC; no other authors |
| Stack | TanStack Start + Vite + React + Tailwind/shadcn (Lovable's template) |
| Source of the import | the live Game of Life site (home page and Community page), captured as markup |
| Its own rules | `AGENTS.md` (Lovable block + "Website import" + "Design studio"), plan in `roadmap.md` and `.lovable/plan/` |

No Lovable commits, branches or files were found in `the-home`, `The-forum` or this repository: Lovable never
pushed here, as `ai/LOVABLE-INSTRUCTIONS.md` Part A asks. Its README links a published `lovable.app` preview; Part A
asked not to publish one, so the owner may want to unpublish it in Lovable.

## What it changed

1. **Imported the site** (`src/routes/index.tsx`, `src/routes/community[.]html.tsx`, captured styles in
   `src/styles/pages/`, notes in `.site-import/`). Fixed the welcome dismissal, a duplicate Community
   popup and the page links. The full game, player setup and hash screens were *not* imported: they need
   the original source.
2. **Polish layer** at the end of each page stylesheet, tokens `--ui-*` in `src/styles.css`: card and
   button radius, 17 px body, clearer headings, menu grouping, phone spacing, readable Community.
3. **Playful sketch look**, tokens `--ui-fun-*`: sun, mint, lilac, sky and coral fills, 26 px rounded
   cards with a 3 px ink edge and a hard "sticker" drop shadow; Pip wears a violet shadow and halo.
4. **Night theme fixes**: readable night buttons, "View: Adults" button, empty Life cells with visible
   edges (3.57:1).
5. **Accessibility**: Community help is a real modal (focus in, Tab trapped, Escape returns focus); skip
   links; crumbs and "Back one step up"; the menu says where you are; tappable "Not now" on phones.
6. **Pattern guide** on Community (`src/components/PatternGuide.tsx`, `src/lib/life.ts`,
   `src/data/pattern-guide.json`): six Life patterns with play/stop, one step, start again; the wording
   was drafted once offline and ships as fixed text, so pages make no AI calls.
7. **Rename**: every mention now reads "Silent Night X" (since renamed to PIP the Bot LLM) (titles, social preview, header,
   homepage letters, Community back link).
8. **Design studio for porting by hand**: `port-src/*.html` + `src/vn.css`, built by
   `node scripts/build-port.mjs` into `public/port/` (never edited by hand). Screens: style sheet, view
   drawer, views details, pattern guide, and the kids' **garden** with zodiac seeds and a bookshelf of
   nine books (Book 1 is Pip's, opens after the 6.5 age answer; the other addresses come from the owner,
   an empty address shows "on its way"). Hand-over bundle "hand-over-2026-12-16" with seven open
   questions for the owner in its `HAND-OVER.md`.
9. **Tests**: 26 Vitest tests (`src/test/`), including that port files stay self-contained.

## Lovable's style, for everyone else to match

The reference is `src/vn.css` (plain CSS, meant to be copied into the framework-free sites):

- **Day colours**: marble `#FBF6EA` page, sand `#EFE6D2` cards, ink `#1E2A44` text and edges, sea
  `#1F5FA8` links and focus, gold `#E39B1C`, go green `#1F7A45`, wine `#7A1F3D`.
- **Night colours**: page `#0F1B3D`, cards `#22305C`, text `#F4F1E6`; button fills stay the same, only the
  edges turn light.
- **Type**: headings Fredoka 600, body Nunito 17 px / 1.5.
- **Shapes**: 3 px ink borders, 16–18 px radius (26 px in the playful look), 48 px minimum targets,
  pill chips, hard offset shadows instead of soft blur.
- **Focus**: one 3 px sea-blue ring everywhere.
- **Rules**: no outside fonts or imports in port files, no AI calls from pages, nothing a child types is
  stored or sent.

Green still means yes/positive and red (wine) means no/negative, as the project's shared rule says.

## What was ported into this repository (16 Dec 2026, Claude, on the owner's go)

Ported by hand, as Part D of `ai/LOVABLE-INSTRUCTIONS.md` says; Lovable's own repository was not changed.

| Lovable's port file | Real files here | What changed |
| --- | --- | --- |
| `view-drawer.html` (task 1) | `crossroads/shell.js`, `shell.css` (copied to `playground/`) | The view drawer is now a bottom sheet over a dimmed page: a modal dialog (page behind inert, Tab kept inside, Escape, Close or a tap outside closes it, focus back on the button), title *Who's flying?*, a wine Close, four sand cards with a hard shadow, the age you are in in gold, locked ages dashed with a padlock and the line *Grown-ups go through Mars first.* The targets (`MATCH`) are unchanged. |
| `views-details.html` (task 2) | `public/views.css`, `scripts/community-demo.mjs` (pages rebuilt) | The no-script switch on the forum, guide, community, books and patrons' pages has the same look: gold pill, sand cards, gold for the page you are on, logical properties for right to left. The seniors' card says *bigger and slower* on both. |
| `style-sheet.html` / `src/vn.css` | (reference) | The palette and fonts were already the game's; the drawer and switch now use its edges, radii and shadows. |

**Not ported yet**, waiting for the owner's go one screen at a time (Lovable's `roadmap.md`):
- `garden.html` (task 8, the garden with zodiac seeds and a nine-book shelf): a new feature for `playground/kids.*`; the book addresses and titles are the owner's to give.
- `pattern-guide.html` (Community pattern guide on gameoflife.digital): its sentences are English only, and every new sentence there must go into all 34 languages (`public/i18n.js`) first.
- Tasks 3 to 7 and 9 to 12: Lovable has not made them yet.

## Rules for other agents

- **Do not edit Lovable's files or rewrite its history** (no force-push, rebase or amend on its
  `main`): Lovable syncs from that branch. Ask the owner to change Lovable's work in Lovable's editor.
- When our own pages differ from this style, change *our* pages to match `src/vn.css`, not the other way.
- Screens move into the real site one at a time, only on the owner's go (see Lovable's `roadmap.md`).
