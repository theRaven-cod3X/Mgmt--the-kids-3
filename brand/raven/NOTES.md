# Raven avatar: design log

For the next round. Written by the worker who drew it ("Odin").

## Brief in one breath
Profile picture for `theRaven-cod3X` on GitHub and X. Same world as Pip in PIP THE BOT LLM: thick navy outlines (#1E2A44), flat fills, round friendly shapes, few colours. Shown in a circle, often at 40 and 20 px, on white, #0d1117 and black. Original, no text, no Pip, no protected symbols.

## Concepts tried (see `concepts.png`)
1. **c1 stargazer bust**: big head in profile in front of a moon, looking up at a gold cell star. **Chosen.**
2. c2 whole raven standing on a small planet: nice story, but at 40 px the bird is a thin scribble.
3. c3 front-facing, two big eyes on gold: cute but reads as an owl or a penguin, not a raven.
4. c4 raven made of Game of Life cells: clever, but at 20 px it is noise, and it is cold next to Pip.
5. c5 flying raven on sky blue: wing shapes turn into a blob when small; light background fights white pages.
6. c6 standing raven with cream outline: the body is a tall egg and reads as a penguin.

Why c1: biggest silhouette for the size, dark bird on a light moon gives the strongest contrast at 20 px, the eye and beak sit near the centre (safe in the circle), and "the raven looking up at a star" fits "the raven looking for his Odin" without words.

## Rounds
- r1, r2 (before the restart): moved the glider from the sky onto the moon as faint marks, turned the head up 30 to 45 degrees, tried 4-step throat feathers.
- r3: 3 bigger throat feathers instead of 4 small steps, eye r 35 -> 38, glider marks a bit stronger. Kept.
- r4: head scale 0.95 -> 1.0, star 46 -> 50, head turn -41 degrees, moon r 210. The beak now points at the star. Kept. (Head 1.03 pushed the beak tip off the moon: rejected.)
- r5: hooked tip on the upper beak (more raven, less crow/finch), lower beak a shade darker so the two halves read; glider flipped so it flies up-right toward the star. Kept. Tried a nasal-bristle stroke above the beak: looked like a stray line, rejected.
- r6: moon centre 236 -> 240, r 212 so the hooked tip stays inside the moon.
- r7 (final): throat feathers drawn with curves (scallops) instead of straight zigzag; slightly rounder hook. Softer and closer to the round sticker style.

## The final, by numbers (viewBox 0 0 512 512)
- Sky #0F1B3D full square. Moon #FDF3C8 circle (240, 300) r 212.
- Glider cells #ECD796, 18 px, pitch 22, top-left at (112, 120).
- Star #E39B1C, 50 px square, rx 8.5, centre (380.4, 122.4), rotated 14 degrees. About 183 px from centre: inside the circle crop.
- Raven body #2E3A70, wing #3A4A8A, beak #46506A / #3B4560, outline #1E2A44 at 16 px.
- Head group: translate(198 318) rotate(-41), head radius 104. Eye at head-local (30, -28) r 38; pupil (38, -34) r 18; square glint.

## How to re-render
Scripts lived in the scratch folder and may be gone. Any SVG -> PNG works; what was used: Playwright Chromium, page with `<img src="data:image/svg+xml;base64,...">` at the target size, `page.screenshot`. Preview = the 460 PNG shown with `border-radius:50%` at 460/184/64/40/20 on the three page colours. Always look at 20 and 40 px before keeping a change.

## Not happy with yet
- At 20 px it is "dark bird head on a moon with an orange dot". It reads, but the eye is only a 2 px light dot and the beak merges with the head.
- The head is a near-perfect circle: friendly, but a real raven has a flatter crown and a heavier beak that flows from the forehead. Right now the beak looks stuck onto the ball.
- The lower body and wing are mostly cut away by the circle; the wing is just a lighter band.
- On #0d1117 and black the navy sky almost merges with the page, so at small sizes the avatar shrinks to the moon disc. Fine, but the edge is soft.
- The glider is near invisible below 184 px (on purpose), so the game nod only shows at large sizes.

## Ideas for the next round
1. Reshape the head: flatter crown sloping into a longer, thicker beak in one line (keep it round and friendly). Test at 20 px first.
2. Make the eye read at 20 px: larger cream eye ring or a slightly lighter head colour (#34407A) so the outline and the eye separate.
3. Try a thin lighter ring (#1F2E5C) at the circle edge, or a slightly lighter sky, so the avatar has a crisp edge on dark pages.
Smaller: give the wing one or two feather scallops so it reads as a wing; try the glider in gold at very low opacity instead of cream.
