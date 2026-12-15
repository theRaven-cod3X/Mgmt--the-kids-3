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
- **What it costs.** Each reply is two calls to OpenAI. Both count in the server's daily allowance (`PIP_CHAT_DAILY_CAP`, `PIP_DAILY_CAP`); a visitor's allowance (`PIP_CHAT_VISITOR_CAP`) counts messages, not calls. When there is no room for the check, nothing is written.
- **Settings.** `OPENAI_API_KEY` and `OPENAI_MODEL` switch Pip's voice on. The second check uses OpenAI's Structured Outputs, so the model must support them (`PIP_REVIEW_MODEL` can name a different model for the check). A model without them makes every chat answer the fixed safe line.

To speak for Pip through ChatGPT by hand, print his memory for the people you are talking to and paste it as the instructions: `node server/pip-persona.js kids` (or `teens`, `adults`).

## The final goal

The last item of the roadmap, carried from station 12 into the next cycle: a voice of his own, an open language model trained on the DAO's hosting nodes, as the Assembly decides.
