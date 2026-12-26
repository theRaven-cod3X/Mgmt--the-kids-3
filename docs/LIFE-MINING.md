# Playing Pip and mining worlds

**For adults with a wallet, on a practice chain with test coins.** The game itself needs none of this: anyone can play it without a wallet. The children's and teenagers' pages never send a transaction.

A game of the six boards, or a game against Pip, can become an NFT. Its owner can then ask for a bigger board, and other people's computers look for one that lives long enough. All validators also grow [one shared planet](PLANET.md) from everybody's worlds. The rules are in [`tools/dukat-chain/mining`](../tools/dukat-chain/mining). Worlds also [carry the chain's payments](PAYMENTS-IN-WORLDS.md) and earn from it.

## 1. Play the six boards

"Create the block world" is the same game as [One shared world](MANUAL.md) on the website: you and Pip play against Beep on six boards, from 8 to 256 squares wide, with lanterns to light and land to grow. The page and the app use the website's own files for it. Both show one and the same page around it, `lantern-page.js` and `lantern-page.css` in the wallet's `page` folder: the night colours, the letters and keys, the board as large as the window allows, and this week's world first. It stands in a shadow root, so no style of the app or the wallet can change it. Everything else on that screen comes below the game. A world that is on the chain stands on the same screen, [kept-world.js](../tools/dukat-chain/cmd/dukat-wallet/page/kept-world.js): its board, land and lanterns, you and Pip against Beep, the rounds and stars, and one key for what comes next. *Grow the world* leads back to the drawing board. The wallet's program plays the drawings again and says where life has been, and on every wider board this is the first land, in its corner.

**The chain chooses the world.** *Begin on the chain* asks for the game's one signature (`MsgOpenLanterns`). The hash of that transaction and the hash of the block after it give the world's number, and with it the animal and where the lanterns stand on every board. Each player has one open game, and a new one ends it. Without a signature you can play a *practice game* in any world. It is yours to enjoy, and it cannot be put on the chain.

**How Beep plays.** He has four plans: chase your squares, go for the lanterns, spread over the whole board, or go after Pip. The game says which one it is before you draw. The validators' local AI picks the plans a day ahead, one for each of the twelve animals, and the chain uses what more than half of them agree on ([the job `beep`](../tools/dukat-chain/README.md#jobs-for-pips-model)). Without an agreed answer, chance picks. An AI never plays inside a block: from the plan on, a fixed rule places the squares, so every validator gets the same board. Beep also adapts to each player. Who won five or six rounds of a recorded game meets a Beep with an eighth more squares next time, who won two or fewer meets one with an eighth fewer, always between six and ten eighths of his usual number ([beep.go](../tools/dukat-chain/mining/beep.go)). On the website and in a practice game he has no plan and his usual number.

**Every decision is a transaction.** They follow one another on each board, and the chain takes them in no other order ([moves.go](../tools/dukat-chain/mining/moves.go)):

| Transaction | What it says | How often in a game |
|---|---|---|
| `MsgOpenLanterns` | I begin, in this colour, and this key makes my moves | 1 |
| `MsgDrawLanterns` | My squares, before the round and at half-time | 12 |
| `MsgDecideLanterns` | Pip answers, or Beep answers. It names no squares: every validator works them out | 24 |
| `MsgGrowLanterns` | The round is over, the next board opens. After the sixth the world becomes an NFT | 6 |

*End this game* sends `MsgLeaveLanterns`. Anyone may send the answers of Pip and Beep, because nothing in them can be chosen. Usually the player's own program does it while the board already runs. If it is closed, a validator's computer with the job `beep` does it after a few seconds, and the game pays the fee from what it set aside. It pays only for a move that is due, with the gas that the move needs.

**Chance.** After each drawing Pip and Beep get a number to choose by, the seed. It comes from the hash of the drawing's transaction and the hash of the block after it, and it is fixed the moment that block begins ([chance.go](../tools/dukat-chain/mining/chance.go)). So your drawing is written down before anybody knows the answer, and you cannot look at the answer and draw again. It would not be enough to use the drawing's own block: whoever disliked the number could let the transaction fail and try once more. All twelve seeds are kept with the world, so everybody can play the game again.

**What it costs.** The boards cost 1, 2, 3, 4, 5 and 6 groše, 21 for a whole game. Each is paid when it opens: two thirds to the validators and one third to the contributors' pool. The last groš of the sixth is the NFT's fee, and it is burned when the world is recorded. 27 groše are set aside at the beginning, because the network's fees of all moves are paid from them too, at most 6 groše. What is left comes back at the end, and also when you end the game early. A whole game in the tests cost 25.1 groše. A new game ends the old one, so whoever begins again until a world suits them pays the first board each time.

**The game's key.** Your wallet signs once. That transaction names a second key, which `dukat-wallet` makes for this game and keeps in its folder `games`. It holds no coins, and the chain takes nothing from it but the moves of its own game. Whoever stole it could spoil that game and could not touch your wallet. If the page or the app closes, the game goes on where the chain has it: the boards follow from the drawings and the seeds. On another computer the key is missing, so there you can only end the game.

**Nobody can cheat.** The chain works out every board itself and refuses a move that is not due, too many squares, a square inside the dashed lines, a pattern that was not yet earned, and any move for somebody else's game. When the sixth board is over, every validator plays the whole game once more from its drawings and seeds and compares it with what it had step by step ([lantern.go](../tools/dukat-chain/mining/lantern.go)). [One test](../tools/dukat-chain/app/moves_test.go) plays a game and tries about twenty ways to cheat, and [another](../tools/dukat-chain/mining/lantern_test.go) compares every square with the website's rules.

**What you win.** A world of 256 × 256 as an NFT, with your rounds and lanterns written on it, and no coins. The world also becomes a continent on the [map of all planets](JOINED-MAP.md), with the land that you made, meadows where you held the ground, forests where Pip did, rock and swamp where Beep did, beside the world recorded before it. The next bigger board, 512 × 512, has to be found by a search, as below. Then [its lanterns](#the-same-game-on-every-wider-board) are played.

**What chance does not do.** Whoever makes a block has a little choice in its hash. With only points to win, that is not worth much. It would not be good enough for coins. Once a seed is known, a program can work out how the round will end, but then the drawing is already on the chain.

**Where it belongs.** For now there is one chain, with its parts sorted so that they can part later. The open lantern game, its moves and their waiting list belong to the games: `MsgOpenLanterns`, `MsgDrawLanterns`, `MsgDecideLanterns`, `MsgGrowLanterns` and `MsgLeaveLanterns`, and the store numbers `0x11`, `0x16`, `0x20` and `0x22`. The finished world, its land and the chance of its growth belong to the worlds (`0x01`, `0x14`, `0x15`, `0x21`). The last `MsgGrowLanterns` is the only step from the one to the other.

**No cryptography of our own.** Hashes are SHA-256 from Go's standard library, version 1.26. The game's key is an ordinary secp256k1 key of the Cosmos SDK 0.55 (Apache License 2.0), and the chain checks it like any other signature. There are no zero-knowledge proofs in this game yet.

This needs a chain with the version `lantern-moves`. On an older chain the page and the app let you practise only.

### The same game on every wider board

Since the version `wide-rounds` a world from the six boards goes on by the same rules until it is a planet: lanterns stand ready, you draw, Pip and Beep answer, life runs, half-time, once more, and the world can grow. After every growth, at 512, 1,024, 2,048, 4,096, 8,192 and 16,384, one round waits, and nobody can ask for the next board before it is played ([rounds.go](../tools/dukat-chain/mining/rounds.go)).

- **Where it is played.** On 512 × 512 squares of the world itself, with what lives there. The chance of the first transaction picks the place, and on boards from 1,024 it touches new ground.
- **Lanterns.** Up to ten. The same chance places them, where nothing lives within eight squares.
- **The round.** Up to 768 squares before it and again at half-time, 4,096 generations, and a lantern waits for 512 of them. When it is over, its squares go back into the world, in their colours.
- **The transactions.** `MsgOpenLanterns` names the world and its board, and then come two drawings, four answers and one `MsgGrowLanterns`, each as on the small boards, with the same chance and a new game key.
- **What it costs.** 7, 8, 9, 10, 11 and 12 groše for the six wide boards, shared out as before. Another 5 groše are set aside for the fees of the moves, and what is left comes back. The search between the boards keeps its own fee.
- **What you win.** The round, its lanterns and up to three stars are written on the NFT. Points only.
- **How even it is.** Patterns laid without a plan won 208 of 360 rounds in a trial of our own, on crowded and on nearly empty ground.
- **While a round waits, the world stands still.** It carries no payments, so that nothing moves between your look at the board and your drawing.

The owner of such a world no longer draws when asking for a bigger board. The drawing has its place in the round. Anyone can play a finished round again from the squares it began with. The film of a world shows the one on 512 × 512.

### The older match with Pip

The chain still knows the match that was played before, and the terminal still offers it. The page and the app no longer do.

You draw on two boards, *now* with 8 × 8 squares and *next* with 16 × 16, and press what you foretell: far fewer squares at the end, about as many, or clearly more. That is one transaction. In the next block the chain gives Pip his squares on the *next* board, lets him make his own prophecy, runs the world for up to 24 generations and writes down who won. There are 10 points for a right prophecy, 10 shared by the squares left, and for each side up to 5 for how much of its own life survived.

**Why it is still a contest.** Anyone can work out a game of Life in advance, so something has to be unknown when you guess. That is Pip's squares: they follow the hash of the block after yours. Neither they nor his prophecy ever read yours. He foretells what came out most often in his first three ideas, so he can be wrong about the one he plays.

**Fair for both.** Since the version `fairer-pip` the question has three answers: far fewer squares than at the start (less than two thirds), about as many, or clearly more (over a quarter more). Pip gets points for his surviving squares as you do, and the board of the present is the player's alone. Pip answers only on *next*, with as many squares as you drew on both boards, or up to 5% fewer. You draw at most 32 squares now and 96 next, so that he has room. Matches from before keep the points they had.

**A close match.** Since the version `close-matches` Pip does not look for the biggest lead. He has 24 ideas, many of them your own shapes, turned and moved, plays each to its end in his head and takes the one that ends closest to even, a few points for one side or the other ([pip.go](../tools/dukat-chain/mining/pip.go)). Before that, three squares in a corner of the first board and the word "same" won every match, and a beginner won 30 of 100. Now a beginner wins about 45. A [test](../tools/dukat-chain/mining/fair_test.go) looks for the strongest drawing by itself, plays 29 kinds that somebody thought of, and keeps every one at 70 of 100 or below. The best one it found wins 64. The website plays the same match (`public/duel.js`), and another test compares the two square for square.

**Older chains.** The wallet, its page and the app ask the chain which version it has (`hand` in its rules). On an older one they show the earlier question, whether anything still lives, with 12 to 128 squares. So they can be installed before the vote or after it.

**When Pip wins.** Nothing is taken. The world is the player's NFT either way, it can grow either way, and no stake is touched. Only the result and both sides' points are written on it.

**What you win.** Points on the NFT, and no coins. They cannot be spent, staked or lost. Coins on a prophecy would be betting.

A finished 32 × 32 game that was played without Pip can become an NFT too (`mint`). Either way it costs the Charter's fee of 0.01 dukát, which is burned.

## 2. Ask for a bigger board

The owner opens the world and sets a fee aside. Up to 256 × 256 the new board is twice as wide. It has to be **still developing after 9 times as many generations** as the world has lived so far (3 × 3).

A world that lived for all 24 generations grows like this:

| Board | Generations | Tries it took in our test | One check | Fee |
|---|---:|---|---:|---:|
| 64 × 64 | 216 | 1: the first try always worked | 2 ms | 0.0006 dukát |
| 128 × 128 | 1,944 | about 2 | 3 ms | 0.0074 dukát |
| 256 × 256 | 17,496 | about 2,400 | 25 ms | 0.1482 dukát |

So the first two steps are quick and the third is real work. A world that lived for fewer generations is easier at every step.

### Drawing on the next board

This is for worlds from before the lantern game. Since the version `fairer-pip` the owner may draw up to 48 squares on the next board when they ask for it (`drawing` in `MsgOpenWorld`), at every size. The field is 64 × 64 squares around the corner where the old board ends, and nobody draws on the old board. The drawing joins the hashed ones, so any drawing can be solved. The answers in the same field follow from the solver's number, so nobody knows them while drawing. In a world from the six boards the transaction that asks for the board and the block after it add their chance to the hashed squares, so a search begins one block later. That part is fixed before anybody searches.

Pip answers with as many squares as the owner or up to 5% fewer. A world from the six boards has no drawing here since the version `wide-rounds`. Its new ground still holds hashed squares of all three, and Beep's part is as big as yours and Pip's together. Its game goes on [on every wider board](#the-same-game-on-every-wider-board).

- **It does not make growing easy.** With r-pentominoes, blocks, gliders or one square, 98 to 100% of the tries worked at 64 × 64 (100% without a drawing), 59 to 60% at 128 × 128 (56%), and 3 to 5% at 256 × 256 with 9,000 generations (5%). A [test](../tools/dukat-chain/mining/hand_test.go) holds that.
- **Nobody loses a stake over it.** An answer names the drawing it belongs to. If the owner closed the round and opened it with another drawing, the answer is refused and costs nothing.
- **It stays.** The drawing is part of the world's history and of its head, and *Watch its life* shows your squares, Pip's and Beep's in their colours.

### On to the size of a planet

A world of 256 × 256 from before the lantern game can also [open a planet](REALM.md#planets) of 16,384 × 16,384 squares in the big world. That is another search with its own fee, and changes nothing here.

After 256 × 256 comes 512 × 512, where life has to go on developing for 18,000 **more** generations. From there on the board keeps doubling until it is 16,384 × 16,384, as wide as a planet. Each step has a name: Islands (256), Continent (512), Continents (1,024), Pangea (2,048), Ocean (4,096), Half a planet (8,192) and Planet (16,384). Each is **opened** by the owner's transaction, **mined** by a computer that searches for squares that live long enough, and **checked by the validators**, who all play the board themselves before it counts. There is no vote on it. A step begins only when the owner presses *Grow the world*:

| Board | An answer develops for | Tries, estimated | Search on three processors | The chain then plays | In blocks | Fee |
|---|---:|---:|---:|---:|---:|---:|
| 512 × 512 | 18,000 | 2,500 | 1 minute | nothing more | | 0.74 dukát |
| 1,024 × 1,024 | 20,400 | 10,000 | 4 minutes | 2,000 | 2 | 1.01 dukát |
| 2,048 × 2,048 | 22,800 | 40,000 | 18 minutes | 2,000 | 8 | 1.70 dukát |
| 4,096 × 4,096 | 25,200 | 160,000 | 1 hour | 2,000 | 32 | 4.28 dukát |
| 8,192 × 8,192 | 27,600 | 640,000 | 5 hours | 2,000 | 125 | 14.41 dukát |
| 16,384 × 16,384 | 30,000 | 2,560,000 | 19 hours | 2,000 | 500 | 54.74 dukát |

**Finding and playing are two things here.** Nobody could replay a board of 268 million squares inside one transaction. So:

1. *The search* stays on 512 × 512 squares of the world, with a hashed drawing of 256 × 256 among them. One check takes about 0.2 seconds at every step. Each step asks for 2,400 generations more than the one before, which makes the search about four times as long.
2. *The new ground.* The old board keeps its place, in the top left quarter of the new one. What was found goes into the middle of the new bottom right quarter. Hashed squares, three in eight alive, fill the rest.
3. *The playing.* Every validator plays the whole board for 2,000 generations, a little in every block: at most 1.1 billion squares, or four generations of the widest board. That one takes about 42 minutes. For a world from the six boards the chain also plays whose each square is. The widest board then takes up to half a second of each block of five seconds on four processors, or 1.2 seconds on one. The fee is shared out when the answer is accepted. The world is wider when the playing is done, and until then its owner can neither close it nor give it away. The game page shows how far it is.

Which 512 × 512 squares of a wide board are searched follows from the world's history. Several boards wait for one another: the chain plays one at a time.

**At 16,384 × 16,384 the board is finished.** It stays as it is, it stays its owner's, and nobody can ask for more of it. A world from the lantern game has been on the [map of all planets](JOINED-MAP.md) since its game was recorded. The owner of an older one gives it a name and a place there now. Both can begin another world with a new game.

**It is not the shared planet.** All validators grow [one planet together](PLANET.md), and no player's own board becomes a second one. A world is planted there with its first 512 × 512 squares at most, so that everybody finds room.

**What the chain keeps** is a wide board in pieces of 256 × 256, one for each [land](LANDS.md) of a planet. A piece without life takes no room. The widest board is up to 32 MB, on every node, for as long as the chain runs.

**Worlds that had later rounds at 512 × 512.** Until the program version `boards-to-planets` a world kept that width and could have round after round there. Those worlds keep their age and their history, and their next step is 1,024 × 1,024.

**Why not 9 times again.** We played 14,952 boards of 512 × 512. One in 19 was still developing after 10,000 generations, one in 200 after 14,000 and three of them after 18,000. About half of the rest settles every 1,200 generations. Nine times 17,496 generations is out of reach for any computer.

The tries are estimates from those boards. Luck decides each one: a search can take several times longer, or end at once. In our test the steps to 512, 1,024 and 2,048 took 743, 5,208 and 4063 tries. No test has searched the three widest boards to the end. The times are from one cloud computer with four processors.

The fee is 0.0001 dukát for every million squares the validators play, for the check and for the board after it. The owner gets it back by closing the world before somebody solves it. Pip's purse pays a part of it, if the world has [carried payments](PAYMENTS-IN-WORLDS.md).

## 3. Solve it

- **Proof of stake.** A solver first puts at least 1 dukát behind the world. When they leave, it comes back seven days later. A stake that waits can go behind another world at once, so a solver moves from world to world with the same dukát. A false answer burns 5% of it. Three false answers within 30 days put the solver to rest for 30 days, on every world, and the Assembly can ban an address for good by vote. `dukatd query mining solver ADDRESS` shows how an address stands.
- **Proof of work.** The solver's computer tries numbers. Each number is hashed into a small and a big drawing, which join the old world on the new board as in the game. From 1,024 × 1,024 on one big drawing joins 512 × 512 squares of the world. Most boards settle too early.
- **Proof of game.** Every validator replays the answer once by the rules of Life. A true one grows the NFT, and the owner's fee is shared in nine parts: six for the solver, two for the validators, who replay the answer and play the wide board, and one for the contributor pool. No new coins are made, and nobody can win another player's stake.

## What stops cheating

| Trick | Why it fails |
|---|---|
| Handing in blinkers, gliders and other shapes that repeat for ever | Every cell has to be more than part of a rhythm. Each is compared with itself 1 to 60 generations later and 1 to 10 board widths later. Comparing whole boards would not be enough: a test holds a board of six common shapes that takes 7,680 generations to come round |
| Drawing a clever board by hand | The drawings come out of a hash, so nobody chooses them |
| Copying somebody's answer while it is on its way | The solver's address is part of the hash. For anyone else the number gives another board |
| Making the validators work for nothing | The replay is paid before it starts, true or false, and has a fixed ceiling |

## The match against Beep

Beep plays from the first board on, and at [every growth](#pip-and-beep-at-a-growth). This is an extra match with other rules, on a piece of a wide world. The chain hands out such pieces from 1,024 × 1,024 on (`BEEP_FROM` in [beep.js](../tools/dukat-chain/cmd/dukat-wallet/page/beep.js)), and the match stands under *More*.

Anybody can practise it: the testing grounds, on the page and in the app, open the same match on a ready piece (`readyGround`). It needs no world, no wallet and no chain, and its result is kept nowhere.

- **The board** is a copy of a real piece of your world, 64 × 64 squares, with what lives there. The wallet looks for pieces with a little life on them, and you can ask for another one.
- **Two boards.** *Now* is the piece as it is. *Next* is what it becomes 24 generations later, and it changes while you draw on the first. You draw up to 36 squares on each. A square of yours whose place is taken when its time comes is lost.
- **Two answers.** Pip and Beep draw on *next* only, each with as many squares as you used on both boards, or up to 5% fewer. Pip plays after you and near your squares. Beep comes last and wants chaos: he looks for the drawing that leaves you and Pip the least, most of all whoever leads.
- **Three draws.** After each one the piece lives for 72 generations before you draw again. After 216 generations whoever has the most living squares wins: you, Pip or Beep. What lived there before counts for nobody.
- **No luck.** The same drawing on the same piece always ends the same way. The shapes are those of the website's game ([world-rules.js](../public/world-rules.js)), and [a test](../test/beep.test.js) keeps every known shape from being a sure way to win.
- **Nothing can be lost.** It is played on your computer. The world, its NFT and all coins stay as they are, and the result is kept only there. You can always leave, and the world grows on whether you play or not.
- **No sure way to win.** In 96 matches each on real pieces, three in a row won 27%, blocks 16%, a line of ten 42%, r-pentominoes 65%, and a player who tried six drawings each time and kept the best 72%. Drawing by chance won 24%. A test keeps five such shapes at 85% or below.

## Try it

**What you draw with.** On the six boards and at a growth: the patterns of the game, with those your rounds won. In the extra match against Beep one menu stands below the boards: single squares, the twelve zodiac animals, Conway's shapes, seeds (one of them made by chance, a new one with each press) and your own templates, which the testing grounds share. A shape goes down where you press. Single squares also draw lines. *Adjust* opens any shape on a small board, where you change it square by square, name it and save it as a template. *Save as template* does the same with what you drew.

**Looking closer.** A board of 16 squares and more can be pinched with two fingers, up to 8 squares across, and moved with two fingers. The buttons + and −, the same keys, and the wheel with Ctrl do that too. A pinch never draws. The zoom changes nothing in the drawing. Somebody who only watches sees the whole board.

**Colours.** You choose one of eight colours or mix your own, as long as it is not nearly Pip's or Beep's. The colour stays on your computer, and the chain gets the nearest of its three. The code is `palette.js`, `easel.js` and `shape-menu.js` in the [page](../tools/dukat-chain/cmd/dukat-wallet/page), and the app uses the first two as they are.

**Drawing at a growth.** The game's drawing board then shows the next board as a close-up of 64 × 64 squares around the corner where the old board ends, for up to 48 squares on the new ground. They offer it only when the chain says that it takes drawings (`hand` in the wallet's answer).

**On a page, with Keplr.** Set up [the practice wallet](PRACTICE-WALLET.md), run `dukat-wallet page` and open <http://127.0.0.1:8119/game.html>. You play the six boards and put the world on the chain. The page keeps an unfinished game in the browser, so you can close it and go on later. Then the page shows one world of yours on the game's screen, with one next step, and the rest under *More about this world*. *Grow the world* on your own world lets you draw, and then needs one signature: it asks for the bigger board, stakes 1 dukát behind the world and starts looking on your computer. When the board is found, *Finish growing* makes the world grow, and the fee comes back to you as the solver. The search keeps its place in `search.json` in the wallet's folder, which holds no key. When you close the desktop app or `dukat-wallet` and open it again, it goes on from there by itself, and a found board waits until you sign it. The app and the page share one search. *Watch its life* plays a world's whole life again: its rounds, then each wider board up to 512 × 512. A long history takes a while the first time, because the program plays all of it. This program works it out from the history on the chain and shows it only if every hash agrees. Pause it to walk one generation at a time, with the next six beside it. The *heat map* shows who held each square longest, and for how much of the time it was alive: the player in the chosen colour, Pip in orange, Beep in violet. On long boards it counts about 240 generations, evenly spaced. For a world from the six boards the chain keeps whose each living square is, at every width ([colors.go](../tools/dukat-chain/mining/colors.go)). For older worlds it keeps only which cells live, so their colours follow from the game's own rule. Pip draws there too: the small drawing counts as his while the world gets wider, and the left half of the new drawing in a later round at 512 × 512. In a world from the six boards, half of all the new squares are Beep's, and the rest are yours, whoever solved it. In an older world the rest has the solver's colour, or yours if you solved it. This changes only the picture, not the search, the fee or the chain's rules. Wider boards are shown as a picture of 512 × 512 points, the brighter the more lives there: in the three colours for a world from the six boards, and in one colour for an older one. Your computer looks for an answer with half of the processors, behind everything else that runs, checks it, and hands it in only when you approve it in Keplr. The desktop app can also do all of that alone, with [a wallet of its own](DESKTOP-APP.md#mining-by-itself).

**A world you already finished in the game.** On the website, open a finished world of your own and choose **Export world replay**. It needs an adult profile that answered the wallet questions. On the game page here press **Bring a finished world**, pick that file, look at the board and approve it in Keplr. The 32 × 32 board it began with becomes your NFT, and the bigger ones are kept as its history. The game's server never sends a world and holds no key for this chain: only you can, with your own wallet. **The drawings and your address then stay on the chain for good.** Erasing yourself in the game cannot take them back.

**In the terminal, with a [practice wallet](PRACTICE-WALLET.md).** Each command says what it does and what it costs, and waits for your `yes`.

```sh
dukat-wallet world play my-first blue more            # draws for you; or add your own two drawings
dukat-wallet world bring my-first pip-world-replay.json
dukat-wallet world list                               # every world; the first letters of an ID are enough below
dukat-wallet world open my-first 3fa9                 # ask for a bigger board; then somebody has to look for it
dukat-wallet world join my-second 3fa9 1              # one dukát behind the world
dukat-wallet world mine my-second 3fa9                # looks for an answer and hands it in; the owner may do this too
dukat-wallet world leave my-second 3fa9               # takes the stake from behind the world; it is back after 7 days
```

**In the terminal, with any other wallet.** `dukatd` holds no wallet key. Every command prints a transaction to sign with your own wallet, and `dukatd broadcast` sends it. ADDRESS is a public address.

```sh
dukatd world play ADDRESS SMALL BIG 3 more     # 64 and 256 characters, 0 or 1; blue
dukatd query mining worlds                      # every world, and what its owner asks for
dukatd world open ADDRESS ID 1000000            # the most you agree to pay, in micro-dukáty
dukatd world join ADDRESS ID 1000000            # one dukát behind the world
dukatd world mine ADDRESS ID                    # looks for an answer with all processors but one
dukatd query mining world ID                    # its owner, its history and its board
```

`dukatd query mining rules` shows the numbers. The factor 9, the price, the fee, the smallest stake and the penalty are settings the Assembly's address may change within fixed bounds.

## Known limits

- **Wide boards come by vote.** A running chain takes them with the program version `boards-to-planets` ([how](../tools/dukat-chain/README.md#a-new-version-of-a-running-chain)). Before that its worlds stop at 512 × 512 on the game page.
- **The coasts do not grow with the board.** A world's continent on the [map](JOINED-MAP.md) has the coasts and mountains of its six boards. A round on a wider board only changes who holds its wild ground, and so [what grows there](JOINED-MAP.md#who-holds-the-ground).
- **Correct play is checked by playing it again, and not by a proof.** Each validator plays every board again, about 80 seconds of work for a planet. Zero-knowledge proofs of correct play are a question for later. In a trial with the open source library gnark 0.16.5 (PLONK over BN254, on 4 processors), the board of 8 took 15 seconds, 16 took 11, 32 took 40, and a quarter of the 216 generations of the board of 64 took 82 seconds and 7.3 GB of memory. Checking a proof takes 3 milliseconds. So the four small boards would need 6 to 7 minutes. By the same measure the board of 128 would need more than 3 hours, one of 256 about 5 days, and a planet years. Such a proof would show an outsider that life grew by the rules, without playing it again. It would not show that Pip and Beep chose their squares by the rules.
- **A node that starts again** while a wide board is played works it out again from what the chain keeps. The chain writes it down every 400 generations, so that is never more than those.
- **A new chain.** A chain that already runs does not have this part, or has the older rules that ended at 256 × 256. If its program knows no upgrades, it has to start again from a new genesis, and its worlds, coins and stakes are then gone. Until then, keep the `dukatd` and the `dukat-wallet` that belong to it.
- **Moving.** `workshop carry` does not take these NFTs or stakes to a new chain yet. Take stakes back first.
- **Signing.** A match, a request for a bigger board, a stake and an answer have been signed in the finished Keplr extension (0.13.53, Chrome). The tests sign the same text with throwaway keys. Keplr does not know these messages, so the page hands them over as text it can show: a sentence in the memo, such as *Stake 1 DUKT behind world 89d262*, and every field by name. Amounts in the fields are in millionths. The sentence stays on the chain with the transaction. Leave Keplr's memo and fee as they are, or the page stops.
- **A page on your own computer only.** The website's game does not send these transactions. You carry a finished world over yourself, as a file. A match against Pip on the website cannot be saved that way yet.
- **The Assembly's vote.** The timelock contract has no action for these settings yet, so today they come from the genesis.
- **The last word on a block.** The validator who makes the next block could try several blocks to give Pip worse squares. With only points to win that is harmless. It would not be if coins ever depended on a match.
- **An owner who changes their mind.** The owner may close a world while somebody is still searching. That solver's work is then unpaid.
- **Rare slow spaceships.** A shape that takes more than ten board widths to come round would count as developing. A player would have to place one in the first game, and it would have to survive every hashed drawing after that. It could only cost the owner their own fee.
- **Same drawing, first come.** A finished game does not say who drew it, so whoever mints it first owns it.
- **Before real money.** Paying for computing and selling NFTs need legal advice (MiCA) and an outside review. Nobody outside the project has looked at this code.
