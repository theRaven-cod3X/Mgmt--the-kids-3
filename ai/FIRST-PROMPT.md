# ChatGPT's first prompt (from the owner, 13 Dec 2026)

The owner's request, written as a task (the original message is kept privately):

## What to build
1. **The intro of the intros** (also the outro): the very first scene, before anything else, skippable at any moment.
   - Story, no words needed: a drone-human flies to the city, finds an empty flat, finds a girl living there, they fall in love; suddenly a dog flies down from heaven, and the whole house is happy.
   - Dedication: ask the owner for the exact words; do not invent a quote.
   - Two buttons: **Next** (green) for the curious; **Exit** (red): leave the game and forget everything (clear this device's game data after a confirm).
   - Reuse the existing scene style (`public/scenes.js`: SVG, CSS animation, `prefers-reduced-motion` gives a still version, screen-reader description). Play it again as the outro after the end credits.
2. **The notice and the consent screen**, right after it:
   - Notice: *We do not fingerprint you unless you say yes.*
   - Consent screen: explains why, in the owner's image: *a home is a family's fingerprint*: one family on one device, each person still their own player.

## The rules this must keep (EU law and the owner's own promises, see RULES.md)
- Today the game **does not fingerprint anyone**: players are told apart by a random ID and their own PIN. The About page and docs/MANUAL.md say so; keep that true for everyone who does not consent.
- Consent (GDPR Art. 4(11), 7; ePrivacy 5(3)) must be **freely given, specific, informed and unambiguous**: a clear "Yes" and an equally easy "No thanks"; **saying no must not stop anyone from playing** (consent cannot be a condition for a service that does not need it); it can be withdrawn as easily as given (a switch under Players, which deletes what was collected).
- Explain in plain words: what is read from the device, why, how long it is kept, where (on the device only, unless there is a real need), and who sees it. Prefer computing any fingerprint **on the device** and storing only a salted hash.
- No consent from under-16s: they never see this screen (the age gate comes first, or the screen is skipped for them).
- Update docs/MANUAL.md section 5, the About page list, `ai/RULES.md` and tests in the same change.
- Translate every new string into the 34 languages (see REVIEW.md, step 1).
