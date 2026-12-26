# The world's doors

How a game client talks to [Slovjacko](REALM.md). The page **Lanterntide** (`realm.html`) uses these doors. A Godot web build and the desktop app can use the same ones and show the same game.

This is agreement **1**, the number `doors` in `GET /api/realm`. New fields may come at any time, so a client ignores what it does not know. If a question or an answer changes its meaning, the number goes up. A client that finds a higher number than it knows says so and opens `realm.html` instead.

## Who does what

| Part | Job |
| --- | --- |
| Every validator | Plays a trip again and makes the NFTs |
| `dukat-wallet page`, next to the node | The live game: enemies, puzzles, harvests, prices, the log of a trip |
| A client, also called a shell | Draws, plays sounds, and sends what the player does |
| Keplr | Holds the keys and signs |

A client keeps no rules of its own. It does not work out the ground, a hit, a price or who may build. It asks. It never sees a key or secret words, and has no field for them.

A client says plainly that these are test coins, and never shows a harvest, an animal or a trip as money. It is for adults with a wallet only.

## Where it runs

`dukat-wallet page` answers at `http://127.0.0.1:8119`, on this computer only. The doors take questions from a page at that address and refuse all others. So a client's web build is served from there too:

```sh
dukat-wallet page --game path/to/build    # then open http://127.0.0.1:8119/shell/
```

The folder needs an `index.html`. The browser runs WebAssembly there, and nothing from another address. It also refuses scripts and styles written inside the HTML, so the build needs an HTML shell that keeps them in files.

The desktop app opens `http://127.0.0.1:8119/realm.html` in the person's own browser, because that is where Keplr is.

## Questions

Answers are JSON. An error has status 400 and `{"error": "why, in plain words"}`, ready to show. `POST` needs a JSON body. Places count in squares of the whole world, from 0 to 16,383, `x` to the right and `y` down. A land's number is `row * 64 + column`. Bytes come as Base64.

| Question | Answer |
| --- | --- |
| `GET /api/planets?address=` | All `planets`: `id`, `name`, `tide`, `mine` when this wallet opened it, and `world`, the game it came from. A planet grows by parts, which are in the same list: `of` is the planet's number, `east` and `south` say how many parts it lies from the first one, and `found` is true when this wallet's ship found it. `endless` is false on a chain whose planets do not grow. Planets with `joined` lie on the [map of all planets](JOINED-MAP.md): `of` is 0, `east` and `south` are their place, and those the wallet cannot see are left out |
| `GET /api/map?address=` | The map of all planets. `spots` are the planets this wallet can see: `planet`, its place `e` and `s`, `kind` (`player` or `common`), `seed`, `name`, `mine` and `found`. `base` is where the player stands, `around` the eight places with `conquered`, `seen` the earlier bases, `own` the own planets. `ready` are finished boards without a place, `joining` those that wait, with their three `offers`. Without an address it tells only what everybody sees |
| `GET /api/realm?address=` | The world, everyone's lands, and with an address the player's own things and the trip under way. Ask it first, and again every five seconds |
| `GET /api/realm/map?x=&y=&step=&tide=` | 256 × 256 points in rows, each `step` squares apart: `tiles` and `heights`. `step` is 1, 2, 4 up to 64. `x` and `y` are multiples of `256 * step` |
| `GET /api/realm/land?number=&tide=` | `habitats`, `ownable`, `daily` harvest, `level` from 0 to 3 |
| `POST /api/realm/unseen` `{address, planet, x, y, helper}` | Makes the proof of a hidden walk towards a place, at most 224 steps. Answers `{making: true, steps}` until it is ready, so ask the same again every second or two. Then the wish `{do: 'walk_hidden', planet}` signs it. `setOut.unseen` in the answer about the world says how many walks were made and are left. With `helper`, the operator's address of one in `setOut.unseen.helpers`, the walk is sealed for that validator's computer instead, which learns it, and the wish asks for the proof. `setOut.unseen.wish` is there while it works, and `{do: 'drop_proof', planet}` takes the wish back once its `again` is 0. `told` names the helper that knows the place. `found.signs` are places from which something can be taken, the nearest first, and `found.good` is what lies beside the player now: `{do: 'take_find', planet}` puts it into the secret store. `setOut.store` is that store, and `{do: 'open_store', planet, goods}` brings goods out. When `store.lost` is there, another computer knows what is in it, and only `fresh: true` in `take_find` begins a new one |
| `POST /api/realm/begin` `{address, start, friend, attack, guest}` | Begins a trip and forgets the last one. `start` is the number of a temple's land or of an own land. `friend` is an own animal's ID **plus one**, or 0. `attack` is the number of a rival's land whose owner the player has challenged **plus one**, or 0 for a peaceful trip. `guest` is true when the address came from `/api/realm/guest`: then nothing is written down |
| `GET /api/realm/guest` | An `address` without a key, for a walk without a wallet. It works in all the questions about trips, and nobody can hand such a trip in |
| `GET /api/realm/echoes?start=` | `echoes`: up to six trips of others that began within 600 squares of the land `start`. Each has `ticks`, its length, and `path`, a list of `[tick, x, y]` for each square it moved to. Show them see-through, at the same tick as the player's own trip. They touch nothing |
| `POST /api/realm/do` `{address, act, times, added}` | The trip after 1 to 10 ticks of one act |
| `GET /api/realm/puzzle?address=` | The puzzle of the animal that is close enough |
| `POST /api/realm/bridge` `{address, planet, age, added}` | The wallet's own puzzle for the bridge of an age, in the form of `puzzle`. With `added`, the squares put back as `[x, y]`, it answers only `solved` |
| `POST /api/realm/scene` | What a character does next, if a Pip runs on this computer. Ask with `who`, `remembers`, `moves` (2 to 6 of `id` and `does`; three work best) and `language`, and if you like `says`, up to three lines of the character's own as a model of its voice. The answer has `move` and perhaps `words`, or it is empty, and then the game picks by its own rule. Seven seconds at most |
| `GET /api/ships?address=` | The harbour: `planets`, what a ship costs, and with an address the player's `ships` and `voyage`, or `null` |
| `POST /api/ships/sail` `{address, ship, to}` | Begins a voyage of an own ship to the planet `to`, and forgets the last one. With `beyond` instead of `to` it sails past an edge of the planet: 1 north, 2 east, 3 south, 4 west. The voyage's `goal` is the name of the place |
| `POST /api/ships/steer` `{address, way, times}` | The voyage after 1 to 10 ticks: `way` 0 waits, 1 to 8 steer as in a trip |

**Planets.** `GET /api/realm`, `/map` and `/land` take `planet=`, a number from `/api/planets`, and `begin` takes `planet` in its body. So do the intents `harvest`, `build`, `drill`, `banner`, `challenge`, `give_land`, `give_animal`, `help_bridge` and `leave_bridge`. Without it they mean 0, Slovjacko. Ask `/api/realm` or `/api/planets` before a planet's map. A wallet has one trip under way at a time, whatever the planet, so `do` and `puzzle` need no number.

The map never changes for the same `x`, `y`, `step` and `tide` of one `seed`, so a client keeps it. During a trip use the trip's `tide`.

| Number | Ground (`tiles`) | | Number | Who (`kind`) |
| --- | --- | --- | --- | --- |
| 0 | Deep sea | | 0 | Animal |
| 1 | Shallow sea | | 1 | Guard |
| 2 | Beach | | 2 | Harpy |
| 3 | Grass | | 3 | Hoplite, who defends a camp |
| 4 | Forest | | | |
| 5 | Swamp | | | |
| 6 | Rock | | | |
| 7 | Snow | | 4 | A great monster, only among a trip's `enemies` |

### What the world tells

- `planet` and its `name`, `founded` when this wallet opened it, `first`, the number of the land that came from the Game of Life (the first planet has none), and `away`, the planet on which this wallet has a trip, when it is another one.
- `tide`, `age`, `ages`, `nextAge` (seconds until it, 0 in the last one), `gates` with their `temples` in the same order, `species` with `name`, `gift` and `myth`, `buildings` with `name` and `does`, `mintFee`, `landsEach`.
- `lands`: `number`, `x` and `y` of the camp, `mine`, `asleep`, and the defence: `defenders` in all, of them `hoplites` drilled and `helpers` from neighbours, and `formation`. `peace` is for how many seconds no banner can go up, `banner` for how many a red banner flies, and `open` says that the land can be challenged now. Then a rival's land has `stake`, how many goods a challenge sets aside. `dare` is for how many seconds the player's own challenge there is still open, and the defence is then the one to beat. `held` is for how many a rival has the harvest, and `prize` says that this rival is the player. Then they have `daily` and `waiting` too. Own ones also have `rival` (seconds for which a rival's challenge is open), `wet` (no trip can begin there), `buildings` (five sizes, 0 to 3), `costs` of each next size (`null` at size 3), `swaps`, what is paid instead with `swap`, `daily`, `waiting`, `full`, and `sleeps`, the seconds until the sea comes.
- `animals` of the player: `id`, `species`, `land`, `trips`, `beaten`, `farthest`.
- `formations` with `name` and `does`, `hopliteCost`, `mostHoplites`, `watch` (hoplites every camp has), and `holds`, the seconds for which the player has a challenge open or a rival's harvest, and challenges nobody.
- **Names.** `temples`, `ages`, `species`, `patrons`, `beasts`, `labours` and `formations` come with the older Greek names that the chain still has. The page gives them their Slavic ones with `dress` in `/names.js`, in the same order, and keeps the first name as `art`, the name of the picture. A client should do the same, so that everybody hears the same story.
- `patrons` with `god` and `gift`, and `patron`, the player's, from 1, or 0. `swears` says that the player may choose a god now. `beasts` with `name`, `does`, `myth` and `hearts`, and in the same order `lairs` with `x`, `y`, `land` and `asleep` when the sea is there. `labours` with `name`, `deed`, `title` and `beast` (its monster, from 1, or 0), and `did`, one true or false for each.
- `bridges`, on a chain that has them: `age`, `span` (`x`, `y`, `long` squares, going `east` or south, and one square more on each side), `land`, `builders` with `role` from 1 and `name`, `mine`, and `goods` that come back when the wallet leaves, and `stands`. `bridge` is the age of the one that can be built now. `roles` are the three in order, with `cost`, `swap` (what the wallet pays if it lacks something), `with` (the own land or ship it would use) and `why` it cannot take the role. They are missing when the wallet has a role or the bridge stands. `votes` says whether the wallet's vote counts
- `room` (how many lands the player can still free), `trips`, `goods`, and `trip` or `null`.
- Goods are `wood`, `ore`, `fish` and `grain`. One that is missing is 0.

### A trip

| `act` | What |
| --- | --- |
| 0 | Wait |
| 1 to 8 | A step, clockwise from the top: up, up right, right, down right, down, down left, left, up left |
| 9 | Strike |
| 10 | Gather |
| 11 | Build a camp |
| 12 | Befriend. `added` holds the squares put back, as `[[x, y], …]` in the puzzle |
| 13 | Go home |
| 14 | Conquer the camp this trip attacks |

Time passes only when a client asks. `realm.html` sends one act every 150 milliseconds and draws in between. When the window is hidden, it stops, and so does the world. A client keeps that, so nobody needs to be faster than the page's players.

An act that is not possible gives status 200, the unchanged trip, and `why`. `said` holds what happened, one word each. The trip has `x`, `y`, `hearts` of `most`, `wood`, `stone`, `tick` of `maxTicks`, `enemies` (with `raised`, the ticks until the blow falls, or 0, `reach`, how many squares away it still hits, and `beast`, a monster's place among the `beasts`), `slain` (the monsters beaten on this trip), `finds`, `camps`, `near` (an animal in reach, `taken` if somebody has it), `guards` left on this land, `camp` (why no camp can be built here, or empty), `raid` (the attacked `land`, its camp's `x` and `y`, and its defence, or null), `seize` (why it cannot be conquered now, or empty), `conquered`, `safe` (one can go home from here), `new` (NFTs it would make), `over` and `fell`.

`dukat-wallet` keeps a trip until it is handed in or another one begins, also when the program stops and starts again. After a reload it is in `trip` again. A guest's trip lives in memory only.

### A voyage

A trip on a planet begins only when `reached` in `GET /api/realm` is true. Otherwise `begin` answers with an error, and the client sends the player to the harbour, `sail.html#to=` and the planet's number.

A voyage has the `ship`, its `name`, `from` and `to`, the sea's size as `wide` and `length`, `x` and `y` with the other coast at the top, `planks` of `most`, `tick` of `maxTicks`, the `wind` (the way it blows to, 1 to 8), `takes` (the ticks a square takes, by the way), `arrived` and `over`. `storms` is one bit for each square, row by row, the lowest bit of a byte first. `said` holds `wind`, `storm` (new ones ahead), `hit`, `broken`, `late` and `arrived`. Its time passes as a trip's does, one tick every 150 milliseconds.

## Signing with Keplr

A web client uses the file the page uses, `/sign.js`. It draws nothing.

```js
import { account, sign } from '/sign.js';

const me = await account();          // Keplr asks the player; null when this browser has no Keplr
const { result, fee } = await sign(me, { do: 'trip' }, () => showWaiting());
```

`sign` also gives `free`, which is true when the treasury pays the fee. `result` has the block's `height` and what came of it. An error is ready to show. One named `OtherAccount` means that Keplr shows another account now.

| `do` | With | What it does |
| --- | --- | --- |
| `trip` | | Hands in the trip that is over. After an attack `result.conquered` |
| `harvest` | `lands: [805]` | Collects from own and conquered lands. `result.goods` |
| `build` | `land`, `building` from 0, `swap` | One size more. With `swap` whatever the store lacks is paid with the good this land gives most of, two for one. `result.size` |
| `drill` | `land`, `hoplites` more, `formation` from 0, `orders` | Changes the defence. `orders` is a formation to seal, from 1, or 0 for none. `result.hoplites` |
| `show_orders` | `land` | Opens that seal while a land has `opens`, for `settles` seconds after a challenge |
| `banner` | `land` | Raises the red banner over an own land for a week |
| `challenge` | `land`, `base`, the own land under a banner | Sets the stake aside and opens an hour for the attack |
| `patron` | `god` from 1 | Chooses the player's god on the planet, once in each age. Not while a trip or a voyage from there waits |
| `help_bridge` | `age`, `role` from 1, `name` for the stone, `swap`, and for the mayor `land`, for the ferryman `ship`, for the puzzle master `answer`: one byte for each square, `x + 16 * y`, in base64 | Takes a role. `result.finished` when it was the third |
| `leave_bridge` | `age` | Leaves a bridge that does not stand. `result.goods` |
| `give_land` | `land`, `to` | Gives the land's NFT away |
| `give_animal` | `animal`, `to` | Gives the animal's NFT away |
| `launch` | `planet`, `name` | Builds a ship from the goods there |
| `sail` | | Hands in the voyage that has arrived. `result.first` when the player can walk there from now on |
| `give_ship` | `ship`, `to` | Gives the ship's NFT away |
| `join_map` | `world`, `name` | Names a finished board's planet and asks for three places. Warn the player first: the name is public and stays |
| `take_place` | `world`, `offer` from 1, `east`, `south` | Takes one of the three. The place is given too, so that nobody signs for another one |
| `move_on` | `east`, `south` | Makes that planet the base |

`dukat-wallet` writes the transaction and a sentence for it, and Keplr shows both before anybody signs. A client never writes one itself.

In Godot, `JavaScriptBridge.get_interface` reaches a small script file next to the build that imports `/sign.js`. `JavaScriptBridge.eval` does not work here, because the page refuses it.

## The frame made with Godot

[`apps/dukat/godot/world`](../apps/dukat/godot/world) is a client for these doors, made with Godot 4.8 in GDScript. It has all planets, the map from the whole planet down to 32 squares, a full trip with its fights, puzzles and camp, and can attack a rival's camp, and hands the trip in through Keplr. It draws the great monsters and their lairs, with a red field where a blow will fall. The sheet *Gods and labours* shows the twelve labours and where each monster lives, and lets the player choose a patron. The sheet *Today* has [Pip's tasks, the golden hind and the Oracle's riddle](REALM.md), and the stars, the story and the vases of the page version grow here too, because both remember them in the same browser. Harvests, buildings, drilling hoplites and gifts are in `realm.html`, one button away. For a planet that the player has not reached, it opens the harbour, `sail.html`.

```sh
GODOT=path/to/godot apps/dukat/godot/world/export.sh build    # needs Godot 4.8 and its web export templates
dukat-wallet page --game build
```

| File | What it does |
| --- | --- |
| `parts/game.gd` | What the player sees and presses, and the tick |
| `parts/view.gd`, `ground.gdshader` | Draws the world |
| `parts/puzzle.gd` | The board of an animal |
| `parts/doors.gd`, `shell/shell.js` | The questions, Keplr, and words for a screen reader |
| `shell/day.js` | Pip's tasks, the deer with golden antlers, the riddles and the stars. It uses the page's own `/today.js` and `/sky-book.js`, and the game goes on without them if they are missing |
| `parts/art.gd`, `pictures.png` | The pictures of the page version on one sheet. `scripts/godot-pictures.cjs` paints it anew after a change in `page/fine.js` |
| `parts/sounds.gd`, `say.gd` | Sounds and words |

- **No threads.** They need headers that `dukat-wallet` does not send.
- **Ask through the browser.** Godot's own `HTTPRequest` takes several frames for one answer, too slow for seven ticks a second. So `shell.js` asks.
- In the Godot editor there is no Keplr. Run the scene with an address after `--` to look and to walk. Signing needs the browser.
- The browser's console shows one refused picture at the start. It is the engine's own icon and changes nothing.

## Everybody can play it

A client works with the keyboard alone, tells a screen reader what happens, and fits 320 × 640 and 568 × 320. A canvas cannot do all of that by itself. What it leaves out stays reachable in `realm.html`, and the client links there.
