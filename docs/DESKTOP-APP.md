# The dukát desktop app

**Test coins only.** One window for everything `dukat-wallet` and `dukat-laptop` do on a practice chain: wallets, staking, the Assembly, juries, worlds, and a validator of your own. It also lets other computers in your private network join your chain as validators. Linux on x86_64 for now. [Dukát on every device](DEVICES.md) is about Windows, phones, and going in with an invitation.

It uses the same wallets (`~/.dukat-wallet`) and the same chain (`~/.local/share/dukat-laptop`) as the terminal. You can use both, and taking the app away touches neither.

## Install it

| File | How | Needs |
| --- | --- | --- |
| `dukat-desktop-….tar.gz` | Unpack it and run `bash install.sh`. `bash install.sh remove` takes it away | No administrator password |
| `Dukat_…_amd64.AppImage` | Make it executable and open it | No administrator password |
| `Dukat_…_amd64.deb` | `sudo apt install ./Dukat_…_amd64.deb` | The administrator password |

The first and the last need WebKitGTK 4.1, which Ubuntu 24.04 and newer desktops have (`libwebkit2gtk-4.1-0`). The packages run on systems at least as new as the one they were built on. The app brings `dukatd` and checks it against the checksum of the tested one, so nothing has to be built.

## The rooms

The list on the left has six places: **Home**, **Create the block world**, **Worlds** (The Block Worlds, Planet, Testing grounds, World maker), **Wallet** (overview, Staking, What happened, Your wallets), **Assembly** (Proposals, Juries, Senate, Common life) and **Validator** (My validator, Network, Invitations). The open place unfolds its pages, and a closed one counts what waits inside. The creature above the list opens the quests and the museum, and the settings stand below the list. The order is in [rooms.ts](../apps/dukat/src/lib/rooms.ts), and a test checks that every page has its one spot.

| Room | What you do there |
| --- | --- |
| Home | Your world as it lived, with one button back into the game, what waits for you (votes, juries, ballots, honours, coins to collect, a missing backup), your coins, the Assembly and your validator at a glance, and what to try next. If your validator needs a hand, that stands on top |
| Create the block world | The main game. **Your worlds**: [the six boards](LIFE-MINING.md#1-play-the-six-boards) of the website's game, where you and Pip play against Beep, light lanterns and grow land. One signature begins a game and sets 27 groše aside. After that every drawing, every answer of Pip and Beep and every new board is a [transaction of its own](LIFE-MINING.md#1-play-the-six-boards), signed by a key that can do nothing else, and what is not used comes back. A practice game needs no signature. An unfinished game goes on where the chain has it. After the last round it is a world of yours, 256 × 256, as an NFT, on the same screen, with one next step. At every bigger board you draw again, [Pip with you and Beep against you both](LIFE-MINING.md#pip-and-beep-at-a-growth). Under *More*: watch a world's whole life or walk it one generation at a time, see a heat map of who held which square, make it grow with one button and one signature (*Grow it* asks for the bigger board, stakes behind the world and lets this computer look for it), and see [what the world carries and earns](PAYMENTS-IN-WORLDS.md), collect it, or let the world *grow automatically*. A world of 256 × 256 can [open its planet](REALM.md#planets) in the big world. **Help others grow**: search for somebody else's world or planet. **Payments**: how many the chain has carried, Pip's purse and the fees. You can also give a world away, see it in World maker, or bring one from the game. *Show me how to play* and *What do these buttons do?* lead through the screen, and each button that moves something explains itself when you point at it, reach it with the keyboard or rest a finger on it ([hint.ts](../apps/dukat/src/lib/hint.ts), with [driver.js](https://driverjs.com) and [Floating UI](https://floating-ui.com), both built into the app) |
| Wallet | Make a wallet or bring one back from its 24 words, send (also to your other wallets and to validators by name), receive, stake, collect. **What happened** lists what the wallet signed and was sent, up to the newest 25. **Your wallets** is where you change to another one, make or bring back one more, lock them, change the passphrase, or forget one |
| Staking | Stake with a validator, take it back, move it to another one, collect |
| Coins and prices | One coin with two names, what a world, a planet, its first land and a payment cost now, and who receives a growth fee and a gift. Prices that a later version of the chain will ask are marked *Planned* |
| Mining and jobs | **All work**: the four ways to do something for the chain, what each brings, how it stands, and what came in this week ([below](#mining-jobs-and-gifts)). **Mining** (Proof of Work): a switch that lets this computer find the bigger boards owners ask for, and hand them in, without a press ([below](#mining-by-itself)). **Pip and Beep** (Proof of Game): the two roles a validator can take, *Teach Pip* and *Play the part of Beep*, today's job and what was earned. **Proofs** (zero knowledge): what is being prepared. The chain cannot do it yet, and the page says so |
| Assembly | Propose, support, vote, hand a decision on, carry it out, ask a jury to stop one, or to hurry new code that cannot wait for two votes. Leave the DAO, or stay when the game's server gives notice. *Try it on a copy* shows what a proposal would change today, before it is sent or voted on: the node carries it out in its memory, and nothing is signed. The ten practice members are switched on and off here |
| Juries | Bring a case, draw the jury, seal an answer, open it once the time to seal is over, close, appeal, sit on a citizens' panel. What was sealed is worked out again from the wallet's key, so any computer with that wallet can open it |
| Senate | The 27 seats. Stand for one, back others, seal your ballot and open it, and see the count. Write to the Senate. Senators answer, publish, take a position and can pause the game's writes ([rules](../tools/dukat-chain/README.md#the-senate)) |
| Common life | The Games of Life with their mosaics, the grants, and your honours |
| Quests | Your level, what to try next, and everything you have done ([below](#quests-xp-and-levels)). Next to it the **Museum**: your worlds as moving pictures, the fossils from your blocks, and your first times |
| Testing grounds | Conway's Game of Life with nothing at stake. A free board: draw, run, go step by step, see where life was, save and open `.rle` files. The twelve zodiac animals and the best-known shapes are ready to put on it, and you can keep up to 24 drawings as templates of your own, on this computer. Beside it seven puzzles with up to three stars each, a duel with Pip that is new every day, and the six boards of the website's game, where you and Pip play every round against Beep and the world grows after it. Nothing of it goes to the chain |
| World maker | Grow a land from a seed or from one of your worlds, or a whole planet of 16,384 squares with continents and oceans, and save it for a Godot game ([LANDS.md](LANDS.md)). It needs no chain |
| The Block Worlds | The game itself, in this window. **Walk into the world** opens [Slovjacko](REALM.md), **Enter Kocúrkovo, your city** the [city for practice](REALM.md#a-city-to-try), and a third button the [harbour](REALM.md), where ships sail to other planets. *Whole screen* gives it the whole screen. The wallet chosen in the app plays ([how](#the-game-in-the-window)); without one you walk as a guest who keeps nothing. *Open it in the browser* opens the same pages where Keplr plays. If the package was made with Godot, the older drawing of the same world is at the end of the room ([how it is made](WORLD-DOORS.md#the-frame-made-with-godot)). The pages answer on this computer only and end with the app |
| Planet | The world that all validators grow together ([PLANET.md](PLANET.md)): its picture, the generation, the race for new ground, who found which, which validators sent false drawings and what that cost them, and whose worlds were planted. **Show me my world** points at the place on the picture where yours was planted, and at the next one if you have several there. From the second planet on you can also look at the finished ones. A chain that has no planet yet says so, and nothing else is there. The second view is [the world of the day](WORLD-OF-THE-DAY.md), where you can pick a colour before noon |
| My validator | Five pages. **My validator** begins with *the block that grows now*: the newest block of the chain that has a seed, whoever made it. A block has its seed, its own fingerprint, from the moment a validator proposes it. Its generations follow the clock of the chain, so the picture is never behind, also after another room or a closed window, and it comes to rest before the next block. Below it stands *the next block*, which has no seed yet: who proposes it and what waits to go in. *Finished blocks* is a list of its own with who made and signed them and what the newest ones left. The lighthouse and five hearts tell what the validator needs. **Stake and pay** shows who stands behind it, its terms, and its pay by the day. **Health** explains the hearts, how many blocks it may still miss, and what staying away or signing twice costs. A card of its own shows the search for your world, because a validator signs blocks and does not solve them. If [machines](MACHINES.md) run beside this validator, a list shows all of them, whether each signs, and whether the chain could do without one more. Each has *Start* and *Stop*. *End this chain and begin a new one* (`deploy/dukat-fresh.sh`) turns them into [machines that mine](MINERS.md), which join this validator's node and sign nothing. A list shows what each is doing and what it found and earned. One signature gives all of them their first coins, and *Send coins back* empties one. The first page also [opens the page for your phone](#your-validator-on-your-phone). **Machines and backups** has the numbers, the backups and the log. **How it works** explains a block step by step, lets you send validators to sleep, and ends in a short exam. Here you also begin a chain or join one, start, stop, back up, put a backup back, read the log, return after an absence, change the signing key, go on with a new version of the chain, begin again, put a chain away |
| Network | **The chain** at a glance: its newest block, members, worlds, validators and treasury, and what happens when a validator sleeps. **Validators** shows every one and how well it works |
| Settings | **Look and messages**: the language, the helpers, the messages, and what goes on in the background. **Set up nodes** shows your nodes and how they are joined. **At home** and **A server (VPS)** bring in one more, [step by step](#more-nodes-of-your-own) |
| Invitations | Go to somebody else's chain with an invitation, or let guests use yours from their own devices, and send them their first coins ([guide](DEVICES.md)) |

Every transaction is shown in words, with its fee and its chain, before you sign it. Ctrl and a digit from 1 to 9 open a place, in the order of the list. Pressed again, they go on to its next page. Ctrl+0 opens the quests.

### The game in the window

The room shows the pages of `dukat-wallet page` in a frame ([Game.svelte](../apps/dukat/src/lib/ui/Game.svelte)). The frame reaches nothing of the app, and nobody but the app may show these pages in one. There is no Keplr in it, so the page asks the app for two things: which wallet plays, and a signature ([in-app.js](../tools/dukat-chain/cmd/dukat-wallet/page/in-app.js)). `dukat-wallet` reads what is to be signed, takes only messages of the game, sets the fee itself and says in its own words what it is ([played.go](../tools/dukat-chain/cmd/dukat-wallet/played.go)). Then the app asks as it does for everything else. A payment or a vote cannot come from there.

The app keeps the city of this window, because the store of a frame is forgotten when the app closes. One begun in the browser stays in the browser.

## Groše

A groš is a hundredth of a dukát, and the same coin. The window shows every amount below 1 DUKT in groše (0.01 DUKT is 1 groš), and 1 DUKT and more as before. The chain, the wallets and the terminal go on counting in DUKT, so the form that you sign shows the fee both ways. The fields ask for DUKT and also take `50 groš`. Czech and Slovak bend the word, for the other languages it is a name. The code is `small` in `src/lib/tongue.ts`.

## Mining, jobs and gifts

*Mining and jobs* shows the four ways to do something for the chain, each with what it needs, what it brings and how it stands now: stake (Proof of Stake), mine boards (Proof of Work), teach Pip's model (the useful part of Proof of Game; playing never pays), or run a validator. A validator needs 1,000 DUKT of its own and a licence. With an invitation others can connect to it and mine through it, and it can mine as well. The jobs for Pip and Beep belong to a validator too, which may take none, one or several, under *Pip and Beep*. Whoever plays the part of Beep lets the computer's AI choose his plans for the next day, and sends what Pip and Beep decide in lantern games whose player has closed the app ([decider.go](../tools/dukat-chain/cmd/dukat-wallet/decider.go)). The app does the jobs by itself while it runs, with a key of their own ([chores.go](../tools/dukat-chain/cmd/dukat-wallet/chores.go)).

The chain keeps no history of a wallet's pay. So the app looks once a minute at what mining, jobs and staking have brought, and keeps the last 60 days on this computer (`src/lib/pay.ts`). The record begins on the day this version first runs. What came while the app was closed is shared out over those days.

*Donate* takes an idea to the Assembly, shows where time helps, and gives test coins. One message pays both parts of a gift: 80% to the treasury and 20% to the Founder. The page says so beside the button, and the form that is signed names both amounts. In the terminal it is `dukat-wallet donate WALLET AMOUNT`. The program makes the split (`donate.go`); no contract does it yet.

## Colours

The window has the indigo of Slovak blue print, by night and by day, with the cream of its flowers for the button to press. The kinds of work keep one colour each everywhere: orange for mining, green for jobs, blue for staking, violet for proofs. All of them are variables at the top of `src/app.css`. The game keeps its own night colours.

## Pictures that move

Every page has a banner in pixel art, and every large step has a picture of its own, for example each step of setting up a validator. They are drawn by code, so they cost no download and follow the width of the window.

- [pixels.ts](../apps/dukat/src/lib/pixels.ts) is the brush and the colours, [scenes.ts](../apps/dukat/src/lib/scenes.ts) holds the figures and pictures, and `ABOVE` in it says which banner belongs to which page. [animals.ts](../apps/dukat/src/lib/animals.ts) draws the spirit animals from the game's own models.
- Put a picture into a page with `<Banner is="name" />` from `src/lib/ui`. A picture is only decoration: screen readers skip it, so the text must say everything.
- They stand still when the system asks for less motion or "The pictures move" is off in the settings, and they rest while nobody sees them.
- `npm test` draws every picture at three widths and checks that every banner has its page.

## Quests, XP and levels

45 quests go through everything the app can do. Each level is a creature of the Game of Life, from the block to the galaxy, and it lives by the rule wherever it is shown. Beside the list of rooms it moves one generation with every block.

- A quest is done when the thing really happened: the app looks at the chain, at the node and at the board. What you did before counts too.
- XP is not a coin. It is worth nothing, is kept on this computer (in the window's own storage), and is sent nowhere.
- No quest pays for an amount of coins or for a way to vote, and none asks for a button that could cost a stake or a chain. A test checks the last two.
- Nothing is lost by staying away. There are no streaks, and the seven duels can be on any seven days.
- Pip, the seasons and the flying squares can be switched off under *Settings*. Nothing flies, falls or moves by itself for somebody who asked their system for less motion.

Five quests need a chain whose worlds carry payments. On an older chain the app says so and does not suggest them.

The rules are in `src/lib/quests.ts`, `src/lib/puzzles.ts` and `src/lib/exam.ts`, and `npm test` checks them, for example that every puzzle can be solved with three stars.

## Pip, the lighthouse and the fossils

- **Pip** sits in the corner. He says once what a room is for, and names first what needs a hand, such as a missing backup or a validator that sleeps. Press him to hear more, or *Be quiet* to send him away. He never says how to vote.
- **The keeper's log** tells the life of a validator as a story about a lighthouse, in nine chapters. A chapter opens when the thing in it really happened. The lamp burns while your validator signs.
- **While you were away** is a short film after three hours or more: blocks, coins, worlds, members and proposals that changed since the last visit. It invents nothing, and it stays away when nothing changed.
- **Fossils.** The fingerprint of a block has 256 bits, which make a board of 16 × 16. The app lets each block that your own validator made grow for up to 400 generations and counts what is left: 16 known shapes. The same block gives the same fossils on every computer. How rare each is was measured on 20,000 fingerprints, from the block (nearly every one) to the pulsar (one in about 1,050). They are pictures on this computer, never a coin or an NFT.
- **The seasons** fall behind the rooms by the date of this computer: snow, blossoms, leaves, and a party on Pip's birthday, 1 January.
- **Music.** *Play its tune* beside a world's film turns the board into notes: a column is a moment, a high square a high note, and each side has its own voice. It is off until you press it.

The code is in `src/lib/guide.ts`, `story.ts`, `away.ts`, `fossils.ts`, `season.ts` and `music.ts`.

## Language

The app starts in English. **Settings**, the last of the places, switches it to any of the 35 languages of the website, and this computer keeps the choice. Arabic, Hebrew, Persian and Urdu run from right to left. Boards, addresses and commands keep their direction.

- Each language is one file, `src/lib/tongues/xx.ts`, and the English text is the key. The window loads only the language it shows. `npm test` fails when a text is missing, left over or without its blanks.
- `{0|block|blocks}` is a number with its word. A language gives one, two or three words, as many as it needs. A word that begins with `~` touches the number.
- The message on the desktop comes from `src-tauri/alarms.json`.
- What the wallet program and the node say is translated by pattern. What no pattern knows is shown in English as it is, so nothing you sign is ever hidden.
- Digits are the same in every language. Where a comma marks the parts, an amount may be typed that way: `1 000,5`.
- For Chinese, Japanese, Korean, Thai, Arabic, Hebrew, Hindi and Bengali letters the app uses the fonts of the computer.

## A chain that already runs

The app works with older chains too. It asks the chain what it can do, and leaves out what is missing: on a chain from before 24 December 2026 no payments travel in worlds, boards end at 256 × 256, and there is no Senate. On a chain from before 25 December 2026 a jury answers in the open, and this app can no longer hand in such an answer.

The app brings a `dukatd` of its own, but a running chain keeps the program it has. There are two ways to a newer one.

**The same chain goes on** ([how it works](LAPTOP-CHAIN.md#when-the-program-changes)). If the chain knows upgrades and the app brings a newer version, **My validator** says so.

1. *Propose it* puts the version and the fingerprint of its program before the members. They vote in the **Assembly**, hand the decision on and carry it out.
2. The app then names the block at which the version begins, and about how long that is. The chain stops there by itself and waits, also overnight.
3. *Go on with it* writes a backup and starts the new program. If that cannot make its first block, the old one comes back, and the chain still waits.

If the chain was led to a new version without the app (`deploy/dukat-upgrade.sh`), the app goes on with it and never offers its own older program. An app that does not bring the program that was voted for says that you need a newer app. If the new version is broken, *Details*, *More*, *Refuse it* goes on without it. Every computer of the chain has to do the same. After an upgrade a new computer cannot join the chain yet, so let others in first.

**A new chain begins.** A chain from before upgrades existed, such as one that began before 25 December 2026, cannot go on with another version. *Details*, *More* can end it and begin a new one. That is never necessary, and it starts balances, stakes and worlds anew. So the app does not suggest it, names what is lost, and asks you to type the name of the chain.

## Updates and messages

- **A new version.** Installing does not touch a window that is open, so it goes on with the old version. It notices within seconds and offers *Open the new version* above the places. The version is written below them. Nothing is downloaded: the app does not look for updates.
- **A message on the desktop** says that the node stands still, that the chain waits for its new version, that it no longer counts the validator, or that no block comes, once it has lasted for 45 seconds and only while you look at another window. It uses `notify-send`, which most Linux desktops have.
- **In the background.** Closing the window hides it, and Dukát goes on: its searches, its practice members, the page for the phone. The first time, a message says so. *Open Dukát* in the symbol on the desktop's bar, or opening it again from the list of programs, brings the window back. Plain GNOME shows no such symbols, and the second way works there. Under *Settings* you turn this off, let Dukát start hidden after the login (off at first; it is one file, `~/.config/autostart/dukat-desktop.desktop`), or quit it completely. Only one Dukát runs at a time. The node is a service of its own and needs none of this. `install.sh` replaces a hidden Dukát and starts it hidden again, and refuses while its window is open. The code is `src-tauri/src/stay.rs`.
- <a id="mining-by-itself"></a>**Mining by itself.** Off at first. *Mining and jobs*, *Mining* makes a wallet of its own in `~/.dukat-wallet/mining/`, whose key is not behind a passphrase, because it signs while nobody is there. Your other wallets stay locked. You put a few coins in, and *Send everything back* returns them to your own wallet, and only there. While Dukát runs, also hidden, `dukat-wallet desktop` stakes the least amount behind a world whose owner asks for a bigger board, looks for the board, hands it in, takes the stake back and keeps two thirds of the fee. The validators get two ninths and the contributor pool one ninth, also when the world is your own. Your own worlds come first, then what others pay best. It never asks for a bigger board itself: you press *Grow it*, or let the world [grow automatically](PAYMENTS-IN-WORLDS.md), and the rest happens alone. The chain pays a stake out 7 days after it has left a world. *Send everything back* sends the rest at once, and what the chain still holds follows by itself when the app runs then. It uses one processor, or half of them if you say so, behind everything else on the computer. It rests on battery, and while a search runs that you began yourself. It looks for no planets. The code is [mine.go](../tools/dukat-chain/cmd/dukat-wallet/mine.go).
- **While the window is closed or hidden**, a timer of your own user (`dukat-watch.timer`, no administrator password) looks once a minute and says the same, once for each trouble, when three looks in a row found it. It is there only while this computer has a chain. A node that you stopped yourself is no trouble. It looks at your own node, sends nothing anywhere, and ends after a moment. One switch under *Settings*, below the list, turns off both, and taking the app away with `install.sh remove` takes the timer along.

## Join somebody's chain as a validator

Both computers have to be in one private network: the same home, or a network like Tailscale. The app refuses every other address, so the chain is never open to the internet, and a computer that was not let in is turned away.

| | On the computer that has the chain (A) | On the new computer (B) |
| --- | --- | --- |
| 1 | **Settings**, *At home*, *Open it* | **Wallet**, *Make a wallet* |
| 2 | | **My validator**, *Join one*. Send the card to A. It holds nothing secret |
| 3 | **Settings**, *At home*: paste the card, *Write the invitation*. Send the file to B | |
| 4 | *Propose them as a member*, then vote in the **Assembly**, hand the decision on and carry it out | **My validator**: pick the invitation. The node fetches every block |
| 5 | *Propose a licence*, and once more vote, hand on and carry out | |
| 6 | | *Begin my validator* with 1,000 DUKT. It signs from the next block but one |

A validator needs 1,000 DUKT of its operator's own stake, always. Taking or moving some of it away puts the validator out at once, so the app warns before you sign. It refuses this for the last validator of a chain, because no block would follow.

The chain gives a licence only to somebody who has been a member for 30 of the Charter's days. The talk and the vote about it last longer than that, so the licence can be proposed as soon as they are a member. It runs for three years, and the treasury sends B 1,001 test DUKT with it. On a quick practice chain each decision takes about 42 minutes: 21 of talk, 14 of vote and 7 of waiting.

**Two or three validators stop when one is away.** A block needs more than two thirds of the stake that counts. From four equal ones on, one may be missing.

**One key, one computer.** Two computers that sign with the same key lose 5% of the stake and the licence, for good. That is why a chain that other computers know refuses to put a backup back.

**After an upgrade the invitation is a bigger file**, `.tar.gz`. A new computer cannot read blocks that an older program made, so the file brings a copy of the chain as it is now, and the new node goes on from there. It holds no key. The node stands still for a few seconds while the copy is made, and both computers need the same version of the app. Send the file soon, because the way to the newest block grows with every day.

**No second computer at hand?** Up to six more validators can run [in containers on this one](MACHINES.md).

### More nodes of your own

**Settings**, *Set up nodes*, is for computers that are all yours. A new node first only follows the chain: it keeps every block and needs no coins. It becomes a validator later, with the steps above, if you want that.

- **At home**: the other computer has Dukát too, and the steps are those of the table.
- **A server (VPS)**: it has no screen. It needs Linux with systemd on x86_64, about 4 GB of memory, 20 GB of free disk, Tailscale, and a user who is not root. The app writes four lines, two for this computer and two for the server, and you run them. The first copies the program and `dukat-laptop.sh` through your own `ssh`. The second makes the signing key on the server and prints its public card, which you paste into the app. The third brings the invitation. The last asks for your password there, because without `loginctl enable-linger` a server stops your services when you log out, and then starts the node.

The app never signs in to the server and never asks for its password, a Tailscale key or recovery words. No key is copied. Lines appear only for an address that Tailscale gives (100.64.0.0/10). The wallet you pick owns the node. Once it has a licence, *Begin its validator* signs with that wallet on this computer. Do this only when `dukat-laptop status` on the server shows the same block as here, because a validator that lacks blocks misses them.

The app cannot see how far a node elsewhere is. It shows how many computers are connected. While this computer holds a third of the weight or more, the chain stands still when it sleeps.

In the terminal the same steps are `dukat-laptop open`, `card`, `let-in` and `accept`, and `dukat-laptop` without anything lists them.

## Where the secrets are

The window is a SvelteKit page with no way to the internet. It can call only the commands in [`src-tauri/src/lib.rs`](../apps/dukat/src-tauri/src/lib.rs). Rust passes them to two programs:

- `dukat-wallet desktop` holds the wallets and speaks to the node. The two talk over a pipe, so no port is open. The keys stay encrypted on the disk and never leave this program. The window gets back what a transaction does and a number, and only that one can then be signed. The wallets lock after ten minutes without a signature, and a new wallet whose words were not read back by then is forgotten. A passphrase has at least 12 characters, and the app offers four random words. Wallets from before version 0.20.0 keep opening with their older lock until you choose "Change the passphrase" under Your wallets.
- `dukat-laptop` runs the node as a service of your own user.

The 24 words are on the screen once, when you make a wallet. They cannot be copied, and nothing writes them to a file or a log. The words you type to bring a wallet back, and your passphrase, go through the window and Rust to `dukat-wallet`, and are kept nowhere else.

This is the one place outside the terminal where this project handles wallet keys. The owner chose it on 24 December 2026, for practice chains only: `dukat-wallet` refuses any chain whose name does not begin with `dukat-workshop-`.

## Build it

You need Node 22.13, Rust, Go 1.21, for the drawn world Godot 4.8 with its web export templates, and on Debian or Ubuntu the packages `libwebkit2gtk-4.1-dev`, `patchelf` and `python3`.

```sh
cd apps/dukat
npm ci
npm run package        # the finished files are in src-tauri/target/release/bundle
GODOT=path/to/godot npm run package    # the same, with the big world drawn with Godot (about 9 MB more)
```

`npm run check` checks the types, `npm test` checks the quests, puzzles, patterns, the translations and the walk through a world, and `cargo test` in `src-tauri` runs the Rust tests. The wallet's own tests are `go test ./cmd/dukat-wallet` in `tools/dukat-chain`.

## Ten practice members

*Begin a chain* has a tick for ten made-up members. They vote beside you, stand for the Senate and sit on juries, so one person can lose a vote or fill a Senate. They are a program and say so ([how each of them votes](PRACTICE-WALLET.md#practise-with-ten-made-up-members)). They work while the app runs, also in the background, and end with it, and the app remembers whether they were at work. Their test keys lie in `~/.dukat-practice-members`, apart from your wallets.

## Your validator on your phone

At the end of *My validator*, *Open the page* starts the [look-only page for a phone](PRACTICE-WALLET.md#look-at-your-validator-on-your-phone) and shows its address and a code of eight digits. The page answers inside your own Tailscale network only. It signs, sends and changes nothing. When a phone comes in, the window says so, and *Close the page* shuts every phone out. The page also ends with the app.

## Not there yet

- Windows and Mac. The node runs as a systemd service.
- Nobody has pressed every button on two real laptops. The tests ran the finished app on computers with separate networks inside one machine.
- The packages are not signed, and the app does not update itself.
- The translations reach the menu, Wallet, Staking, My validator, the Assembly, Juries, Senate, Common life, Network, the testing grounds, World maker, Museum, invitations, Create the block world with your worlds, their payments and the watch, the door to The Block Worlds, the introduction, and Quests with the settings. The pages of The Block Worlds in the browser and the node's log stay English.
- The translations were written by an AI, and no native speaker has read them yet.
