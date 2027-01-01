# Pip: his story, how he asks for help, and his voice

[Five-question experiment](PIP-LLM.md) · [Operator guide](../deploy/PIP.md) · [Community](../GOVERNANCE.md) · [Project guide](README.md)

## The story

Pip is a little ghost from Mars. Mars is his home. On [Mars](https://malign.io) he fits the fins, cabin and nose to a rocket named **Nikola Tesla**, with a little globe on its side. A visitor can take the short flight or help him dodge meteors in **Flappy Rocket Bird**. If all three hearts run out, Pip takes the controls, spins down to a hill and pops out waving. A safe landing is for everyone. In the story he has landed on Earth, everything here is new to him, and on the other pages he asks for help to feel at home. His birthday is 1 January 2027. He can’t chat with children yet: on their pages he has ready answers only. The project’s own journey goes on, and its station comes from the date (`season.js`, checked against `crossroads/roadmap.js`). His ship waits in a corner of every page around the game, and on the map of [Pip's journey](https://malign.io/roadmap.html).

## The last questions before touchdown

When the meteors stop, Pip flies the rocket and asks three short questions. His job is to help someone explore a dream. The player gets to choose what to try. The fair-play question comes from *Computers and AI* in the teen talk corner. The last question uses his own dream and the peace, family and health choices from *What matters to you most?* His answers here are local and optional. They never change the adult game’s record against Beep.

## How he asks for help

What Pip asks for depends on who he talks to (`ASKS` in `crossroads/pip-help.js`, the same file in `playground/` and `public/`):

| Who | What Pip asks for | Money |
|---|---|---|
| Kids (the garden, the shop) | Play with him; a drawing, a song or an idea on a postcard kept on the device | Never. Never a name either. |
| Teenagers (the workshop) | The same, puzzles at the twelve stations in the workshop, and code on GitHub (13 and over) | Never |
| Adults (the game's own pages) | Ideas and feedback, drawings and worlds in the gallery, songs, code, a donation on the game's donate page (`gameoflife.digital/#donate`), and later a node for the DAO | Only here, and only if they want to |
| Everyone (Mars, the journey) | All three, grouped by age | Only under adults |

The card keeps nothing and sends nothing, counts nothing, rewards nothing, and its *Not now* stays in sight. `test/pip-help.test.js` checks all of this.

## His voice

Pip is not a language model of his own yet. In the game's chat, ChatGPT speaks for him with his memory, `server/pip-persona.js`: a big-hearted little ghost far from home, with big ups and downs that he is honest about, kind, curious, a bit chaotic, trying to fit into a loud world, who loves the Game of Life, democracy and play. The memory describes a character, never a person: the repository is public and a prompt can leak, so it holds no medical word and nothing private about anyone.

- **He says he is an AI.** The chat panel says so before anyone writes (*Pip speaks through ChatGPT for now…*), Pip says it in his first answer, and whenever he is asked (the AI Act, Art. 50).
- **No advice.** No medical, mental-health, legal or financial advice; never a doctor or a therapist. To someone in distress he answers gently and points to a person they trust, 112, or a local crisis line.
- **The second check.** Every reply Pip writes, in the chat and after a game, is read once more before anyone sees it: a separate ChatGPT call, as a reviewer, answers in strict JSON (`{"safe", "correct", "reason"}`) whether it is right about the game and safe for a child to read. OpenAI's moderation still reads the player's words and Pip's. Without two yeses, or if the check fails or takes longer than 8 seconds, a fixed safe line goes out instead (`PIP_RETHINK` in `public/pip-chat.js`); after a game, the browser keeps Pip's built-in lines.
- **Costs.** Prepared questions use no model calls. Pip’s voice, review and optional question planner share at most USD 20 per UTC month with the other voice calls. The guardian defaults to USD 10. *Ask AI about your chart* has at most USD 10 (`PIP_CHART_MONTHLY_USD`). All requests made through `server/openai.js` share a USD 40 UTC monthly ceiling, including reservations. The ledger in `server/office.js` reserves estimated maximum cost before a call, settles reported usage and keeps the reservation as spent on timeouts. Unknown prices block calls. Verify current prices, daily limits and [operator settings](../deploy/PIP.md#bound-spending-and-verify) before use.
- **When the pool rests**, the wallet offer closes. If a live turn reaches the spending limit, Pip names the day his voice can return once per pause. He might say *“My ChatGPT voice is off duty until {date}. My prepared answers are wide awake!”* Prepared questions stay free. A retry checks the service again without submitting what the player asked during the pause.
- **Settings.** `OPENAI_API_KEY` and `OPENAI_MODEL` switch Pip's voice on. The second check uses OpenAI's Structured Outputs, so the model must support them (`PIP_REVIEW_MODEL` can name a different model for the check). A model without them makes every chat answer the fixed safe line.

## Questions from children

`scripts/pip-kids.json` holds 300 prepared questions and answers for children of 6 and 7: ten categories, thirty
subcategories, and one to three tags each. `node scripts/pip-kids.mjs` writes them into Pip's talk corner, which
sends nothing, and into `public/pip-kids.js`. The Firebase list is seeded from the same text. English only so far.

On the adult site, `with-pip.html` is for a grown-up with the child beside them. The ready answers work without the
server. New answers are closed, and no menu links to the page, until the owner says the cross is passed: `PIP_CROSS=passed`, see
[deploy/PIP.md](../deploy/PIP.md). Once they are switched on, the grown-up can type a question:

1. The device looks for a prepared answer, for words of danger or harm, and for personal details. Those get a
   reviewed or fixed answer, and nothing is sent.
2. The server repeats that, then asks OpenAI's free moderation.
3. The writer (`PIP_CHILD_MODEL`, GPT-6 Luna) answers this one question. No earlier lines, nickname or account go along.
4. The program checks length and form. Moderation and the checker (`PIP_CHILD_CHECK_MODEL`, GPT-6.2 Sol) read the answer.
   It is shown only when it is safe, caring, right and easy enough for the age. Any doubt sends a fixed line.

If the checker finds nothing personal in it, the grown-up may tap **Share**. The question, the answer, their shelf and
the day then wait in the office database for the owner, at most 90 days. `GET /api/ledger/questions` shows a chain of
fingerprints for each question shared, approved or erased, never the words.

## Pip the Bot is coming

Pip’s garden and workshop include a few questions with answers on the page itself. Opening a question
sends nothing. Both work with scripts turned off. There is no chat input or visitor memory on youth sites.

Adults can browse [13 prepared questions](../public/pip-chat.js) in practice, chat and the inbox.
The topics include Pip and Beep, rules, teams, worlds, privacy, books, Firebase sign-in, the DAO
and the Love Pool. Tapping or typing a reviewed question uses the local answer in the chosen
language. It sends nothing, costs nothing and offers a next question. The player decides whether
to continue. Pip never starts a follow-up on his own.

New questions require an unlocked, signed-in adult. A session verified through Firebase has up to
three successful live answers per UTC day. Other registered adults have one. An optional verified
Neutron `pion-1` test grant raises that day’s **total** to five. A player with two used has three
left. Prepared answers, failures and refusals use none. See the [operator guide](../deploy/PIP.md)
for lower configuration limits, replay protection and privacy.

The [compute lab](COMPUTE.md) checks fifteen additional English ways of asking about Pip, Beep, how to play, teams and the rules of Life.
The game keeps them in its reviewed question list beside the existing translations. A whole match uses
no generation, review or planning calls. The game never sends a conversation to validators.
The separate operator tools process only fixed public examples and have no access to the voice purse.

For open questions the server calls the OpenAI API in three roles. They share the existing voice budget.

1. **Pip** uses `OPENAI_MODEL` to answer in character after input moderation. The browser provides
   recent accepted turns in the open conversation. The speaker treats that context as untrusted.
   The server selects evidence from the in-game handbook, book, rules and approved FAQ. A question
   without matching material gets a safe fallback.
2. **Pip review** uses `PIP_REVIEW_MODEL` and checks safety and facts independently. Both this check
   and output moderation must pass before any generated words are displayed.
3. **Pip memory** uses `PIP_MEMORY_MODEL` to match a paraphrase to a prepared question or choose
   “other”, then suggest another question. It receives only the current question and the checked answer.
   The server accepts only catalog IDs. A failed or unaffordable third call keeps the reviewed answer
   and offers a built-in suggestion. Both optional model names default to the speaker.

Only an authorized operator can seed the reviewed English records into the private EU `pip-memory`
database. There are 317 records: 13 for the game, four youth reference copies and the 300 prepared questions for children. The server reads only the
13 adult entries at startup, uses only exact editorial matches and can answer from local files.
The planner chooses a next topic for the current response only. No chat, identifier, model choice
or draft goes into the database. Leave the memory settings unset for local operation.
[Setup](../deploy/HOSTINGER.md#optional-shared-memory-in-firebase) is independent of the player
database and book bucket. Invalid configuration or an unverifiable EU location blocks startup.

## Pip’s Love Pool

Adults can open **Buy Pip a Coffee** in the game or [visit the standalone page](https://gameoflife.digital/support.html).
Sharing an idea, playing together and sending a friend the game are welcome. Optional gifts follow
the published 20% for trees and 80% for the founder. The founder may pay for hosting and live
answers from that share. Support can keep the shared service running within the limits. It buys
no replies, dukáty, votes, priorities or advantages. The monthly pool display shows broad
capacity bands and verified expenses only. Refresh asks for the aggregate again without sending an account or opening gift details. [Operator checklist](../deploy/PIP.md#verify-running-costs).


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
