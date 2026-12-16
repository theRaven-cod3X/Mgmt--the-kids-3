# Pip: his story, how he asks for help, and his voice

## The story

Pip is a little ghost from Mars. Mars is his home. He flew his little spaceship, a saucer with a glass dome, all the way to Earth to play with us, and now he hovers just above it: he can't land on his own. He is at the station of the roadmap where the project is (`STATION` in `pip-help.js`, checked against `crossroads/roadmap.js`). His ship waits in a corner of every page around the game, and on the map of [Pip's journey](https://malign.io/roadmap.html).

## How he asks for help

What Pip asks for depends on who he talks to (`ASKS` in `crossroads/pip-help.js`, the same file in `playground/` and `public/`):

| Who | What Pip asks for | Money |
|---|---|---|
| Kids (the garden, the shop) | Play with him; a drawing, a song or an idea on a postcard in his idea box, which a grown-up can send | Never. Never a name either. |
| Teenagers (the workshop) | The same, puzzles at the twelve stations in the workshop, and code on GitHub (13 and over) | Never |
| Adults (the game's own pages) | Ideas and feedback, drawings and worlds in the gallery, songs, code, a donation on the game's donate page (`gameoflife.digital/#donate`), and later a node for the DAO | Only here, and only if they want to |
| Everyone (Mars, the journey) | All three, grouped by age | Only under adults |

The card keeps nothing and sends nothing, counts nothing, rewards nothing, and its *Not now* stays in sight. `test/pip-help.test.js` checks all of this.

## His voice

Pip is not a language model of his own yet. In the game's chat, ChatGPT speaks for him with his memory, `server/pip-persona.js`: a big-hearted little ghost far from home, with big ups and downs that he is honest about, kind, curious, a bit chaotic, trying to fit into a loud world, who loves the Game of Life, democracy and play. The memory describes a character, never a person: the repository is public and a prompt can leak, so it holds no medical word and nothing private about anyone.

- **He says he is an AI.** The chat panel says so before anyone writes (*Pip speaks through ChatGPT for now…*), Pip says it in his first answer, and whenever he is asked (the AI Act, Art. 50).
- **No advice.** No medical, mental-health, legal or financial advice; never a doctor or a therapist. To someone in distress he answers gently and points to a person they trust, 112, or a local crisis line.
- **The second check.** Every reply Pip writes, in the chat and after a game, is read once more before anyone sees it: a separate ChatGPT call, as a reviewer, answers in strict JSON (`{"safe", "correct", "reason"}`) whether it is right about the game and safe for a child to read. OpenAI's moderation still reads the player's words and Pip's. Without two yeses, or if the check fails or takes longer than 8 seconds, a fixed safe line goes out instead (`PIP_RETHINK` in `public/pip-chat.js`); after a game, the browser keeps Pip's built-in lines.
- **What it costs, and the money that never runs over.** Open chat uses two paid model calls for a reply and its review. A third, optional call chooses the next question. Prepared questions cost no model calls. Pip's voice has **$20 a month** (`PIP_VOICE_MONTHLY_USD`): the chat, his words after a game, the nickname check, the forum's other voice, and the second check of each. Before every call the server sets aside the most it could cost: every byte of the request counted as a token (a token is never shorter than a byte), every picture as 2,000 tokens, and the whole answer as long as `max_completion_tokens` allows, at the model's price (`server/office.js`, checked on 15 December 2026; `OPENAI_PRICES` adds others). Only when that fits under the month's money, and under three days' share of it for the day, is the call made; the real cost from OpenAI's answer then replaces what was set aside. A call that never answered keeps its worst case as spent; one OpenAI refused costs nothing. A model with no known price is never called. The daily allowances (`PIP_CHAT_DAILY_CAP`, `PIP_DAILY_CAP`, `PIP_CHAT_VISITOR_CAP`) still apply on top.
- **When the money is spent,** Pip says so once, in his own words, with the day his voice comes back (`PIP_VOICELESS` in `public/pip-chat.js`): *"Please give me back my voice! I chattered so much that the money for ChatGPT to talk for me is all used up. On Earth even words cost coins, who knew?…"*. Funny, never a plea for money. Then he answers with his built-in words.
- **Settings.** `OPENAI_API_KEY` and `OPENAI_MODEL` switch Pip's voice on. The second check uses OpenAI's Structured Outputs, so the model must support them (`PIP_REVIEW_MODEL` can name a different model for the check). A model without them makes every chat answer the fixed safe line.

## Pip the Bot is coming

Pip’s garden and workshop include a few questions with answers on the page itself. Opening a question
sends nothing. Both work with scripts turned off. There is no chat input or visitor memory on youth sites.

In the adult game, the chat and inbox show one optional question at a time. The visitor can choose it,
write something else or leave. Pip never sends a follow-up on his own. “What’s your name?” always
gets the same answer in the selected language. The [five prepared questions](../public/pip-chat.js)
cover Pip, Beep, how to play, teams and the rules of Life. The browser recognizes each translated
prompt and sends just the prepared English question with a generic bot name. The same answers work offline.

For open questions the server calls the OpenAI API in three roles. They share the existing voice budget.

1. **Pip** uses `OPENAI_MODEL` to answer in character after input moderation. The browser provides
   recent accepted turns in the open conversation. The speaker treats that context as untrusted.
2. **Pip review** uses `PIP_REVIEW_MODEL` and checks safety and facts independently. Both this check
   and output moderation must pass before any generated words are displayed.
3. **Pip memory** uses `PIP_MEMORY_MODEL` to match a paraphrase to a prepared question or choose
   “other”, then suggest another question. It receives only the current question and the checked answer.
   The server accepts only catalog IDs. A failed or unaffordable third call keeps the reviewed answer
   and offers a built-in suggestion. Both optional model names default to the speaker.

Only the approved English entries can be copied to the private Firebase database. On first use per
process, the server checks the corresponding `faq/{id}` record against the public catalog and stores
the fixed version if needed. No visitor text, generated drafts, identifiers, per-visitor histories or
usage counts go to Firebase. A database edit cannot change what Pip says. New topics and translations
need code review. [VPS setup](../deploy/HOSTINGER.md#optional-shared-memory-in-firebase) is independent
of both the player database and the book bucket. Invalid configuration or an unverifiable EU location
blocks startup when enabled. Leave the three database settings unset to run without Firebase.

## The guardian: kids' pictures and films

The live server entry point disables uploads regardless of the previous setting. The shop makes a postcard on the visitor's device only. Keep submissions closed until erasure, interrupted writes, backups and legal obligations are resolved. The following describes the isolated guardian tests.

1. ffmpeg makes a fresh copy: a picture becomes a JPEG of at most 1,280 pixels, a film an MP4 of at most 30 seconds and 720 pixels **without its sound**. Nothing hidden in the original survives (where a photo was taken, the camera, the date).
2. OpenAI's moderation reads the picture, or four moments of the film (free of charge).
3. ChatGPT, as the guardian, looks at the same and answers in strict JSON: is it kind for a six-year-old, is a person or a face in it, does it show anything that says who or where the child is (any written name, an address, a school, a number plate).
4. Only when all say yes is the copy kept, for the owner to see in the back office, and erased after 90 days at the latest. Otherwise nothing is kept, not the file and not a fingerprint: only a count of why. With no guardian money left, nothing is accepted.

If the moderation ever flags sexual content involving a minor, nothing of it is kept and the back office shows a red line. What the law then asks of the owner (for example the DSA's Article 18) is a question for a lawyer before the garden opens.

## The forum's other voice

In the DAO's forum, ChatGPT speaks for Pip with one job: to give the topic the view or the reason it has not heard yet, its strongest fair case, without trying to win, vote or decide (`server/other-voice.js`). He answers once when a topic opens and when someone writes **@pip** (three times a day per topic), always labelled *Another voice, from Pip (an AI, speaking through ChatGPT)*. Moderation reads the post; a second ChatGPT call checks the draft for safe and fair in strict JSON; only two yeses are posted. It is paid from Pip's voice money and falls silent when that is spent. Settings: `COMMUNITY_HOOK_SECRET`, `FORUM_URL`, `FORUM_API_KEY` (deploy/COMMUNITY.md).

To speak for Pip through ChatGPT by hand, print his memory for the people you are talking to and paste it as the instructions: `node server/pip-persona.js kids` (or `teens`, `adults`).

## The final goal

The last item of the roadmap, carried from station 12 into the next cycle: a voice of his own, an open language model trained on the DAO's hosting nodes, as the Assembly decides.
