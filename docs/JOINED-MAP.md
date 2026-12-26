# One map for all planets

Every planet lies on one map of squares, side by side, with Slovjacko in the middle. The chain keeps it. The page `map.html` of `dukat-wallet page` shows it to a connected wallet. Without one, it is a practice map with players who are made up, and nothing of that goes to the chain.

The rule is written twice, in [`public/planet-atlas.js`](../public/planet-atlas.js) for the page and in [`realm/atlas.go`](../tools/dukat-chain/realm/atlas.go) for the chain, and a test lets both draw the same 150 planets. The chain's part is in [`realm/joined.go`](../tools/dukat-chain/realm/joined.go), the cube in [`public/planet-cube.js`](../public/planet-cube.js).

## Who lies where

- **A world from the lantern game joins at once.** When its six boards are recorded, it becomes a continent on the map, beside the world that was recorded before it. Which of the free sides, the hash of the transaction and of the block after it decide. If there is no free side, it is the nearest free place. So the worlds of blocks that follow each other lie near each other. The map shows the block of each.
- **Its land is the land of the game**, 64 times as wide each way. The lanterns and the traces of life are its mountains, islands and coasts, and small Games of Life draw the rest ([`mining/shape.go`](../tools/dukat-chain/mining/shape.go), [`realm/shape.go`](../tools/dukat-chain/realm/shape.go), and the same in [`public/planet-map.js`](../public/planet-map.js)).
- **Whoever held the ground decides its nature.** Your ground becomes meadows with animals, Pip's forests and temples, and Beep's rock and swamp with guards and monsters ([how it is counted](#who-holds-the-ground)).
- **Deep ocean lies along every edge**, at least 768 squares wide on each planet, so at least 1,536 between two. Nobody can walk or swim there, in any age. Lanterns stand so far from the edge of a board that no island is cut off.
- **An older world joins when its board is finished**, 16,384 squares each way. It keeps its place for good.
- **For such a world three places are offered, and its owner picks one.** *Home* lies beside a player's planet in the nearer half of the map, *Frontier* beside one in the farther half, and *Middle* beside a planet that nobody owns. If no such place is free, the middle one is a place that brings a common planet to life right beside it.
- **Three planets around a gap** make a common planet there, which nobody owns.
- **Another planet of the same owner** is offered up to three free sides of those they have.
- **Only a ship crosses** from one planet to the next. If nobody has been where it goes, it finds a common planet there.

For these rules a place has four sides, and corners don't count. The offer follows from the map and one line of text, in whole numbers. On the chain that line comes from the state of the block before, which nobody knows when they ask.

## A continent from the lantern game

The chain settles one new continent in each block, in the order in which the games were recorded. It gets a ready name, and its owner has a camp on its first land. On the map its owner may give it a name of their own, once, for the network's fee. The board behind it can go on growing: a continent keeps its place and its coasts, and only its wild ground can [change hands](#who-holds-the-ground).

## Who holds the ground

A planet has 64 × 64 lands, and each comes from 4 × 4 squares of the 256 × 256 ground of a lantern game. The chain counts whose life has been there: every living square at the end of each half of all six rounds counts once, and a lantern counts twelve for whoever lit it. Life nearby counts too, less the farther away it is, up to seven lands. Whoever has the most holds the land. If life never came near, nobody does, and chance decides its nature.

| Holder | The ground | Who is there |
| --- | --- | --- |
| The player | Meadows, with a wood where much rain falls | About a third more animals and half as many guards. The owner's first land lies here if one is fit for it |
| Pip | Nearly all forest | Most of the temples, where his forests have room for them |
| Beep | More than half rock and swamp | About a third of the animals, and the monsters' lairs before all other ground |

The holder never moves a coast or a mountain with snow. Those come from the lanterns and the traces of life. A planet that Beep holds wholly still has its temples, and places to begin in every age. That is tested.

The planet's seed says it in a third part, `seed~shape~holders`, a digit for each land. A planet whose seed has only two parts was made before the version `land-and-life` and keeps its land. If a new chain makes Slovjacko from the founder's first game, it gets this nature too. The code is [`mining/holders.go`](../tools/dukat-chain/mining/holders.go) and [`realm/nature.go`](../tools/dukat-chain/realm/nature.go), and for the page [`public/world-seed.js`](../public/world-seed.js) and [`public/planet-map.js`](../public/planet-map.js).

**The boards from 512 × 512 on count too.** Each covers the whole planet, and a [round on it](LIFE-MINING.md) is played for a part of that: all 64 × 64 lands at 512 squares, 32 × 32 at 1,024, and so on down to 2 × 2 at 16,384. When the round ends, those lands go to whoever holds them then, by the same count. Where nothing lives nearby, the holder stays. The change is there with the next block.

- **Nothing changes near a camp.** A land with a camp, or one where an animal was won, stays as it is, and so do the lands up to three away. So does every city.
- **Temples, lairs and coasts never move**, and neither do the places where chance sets somebody down.
- **A trip that is under way can still be handed in**, unless the lands changed twice since it began.
- **On the website's game** the planet keeps the land of its six boards.

## How an older board joins

1. The owner of a [finished board](LIFE-MINING.md#on-to-the-size-of-a-planet) opens the map and gives the planet a **name**. It stays on the chain for good, and the page says so before anything is signed. *Another name* suggests a ready one. A name may be [for adults only](#names-for-adults). Joining costs 0.01 dukát for the NFT of the first land.
2. The chain looks for the planet's land, at 40 seeds a block, until one has six continents with room for 150 lands each. The seed follows from the board, and what is alive on the board says who lives where, as on a [shared planet](PLANET.md#the-finished-board-makes-the-land).
3. It draws three places. They stay the same for a week, so asking again changes nothing. If somebody else takes one of them, the owner may ask for new ones at once.
4. The owner picks one. The planet lies there from that block on, and the owner has a camp on its first land. Common planets that this brings to life appear in the same block.

A planet that was opened from a board of 256 × 256 stays as it is, outside the map. So does a chain's older planet. What captains had found around Slovjacko before the upgrade `joined-map` becomes common planets on the map.

When a [shared planet](PLANET.md) is finished, it waits. The next common planet that comes to life or is found is that one.

## The first planet

Every chain's first planet is called **Slovjacko**, and its name never changes. The chain's founder, who runs its first validator, makes the land: the first world they record there, which is six boards of the [lantern game](LIFE-MINING.md), becomes Slovjacko, in the way in which any other world becomes a continent (`realm/first.go`). Until then nobody can walk there. Others can already play and record worlds, and these wait for their places on the map in the order in which they came.

It is made once. `dukat-fresh.sh` takes the land along, so every later practice chain begins with it. `dukatd workshop genesis --ready-world` begins a chain with a built-in land instead, for rehearsals.

## Names for adults

An owner can mark a name as one for adults (18+) when they give it. The chain then keeps two names: a ready one, made from the world itself, which every page shows, and the owner's own. The own name appears only after somebody switches on *Show me 18+ names of planets* on the map. That is off at first, and holds for all pages of the wallet program on that computer.

The page marks names with rude words by itself, and also names with words for drugs and stripping (`adultName` in `public/nickname.js`, in the game's 35 languages). The owner can take the second kind of mark away again. The page knows words and no meanings, so it asks the owner plainly. A rude name that somebody signed elsewhere without the mark shows as "Planet 27" on the map. The mark is no lock: the chain is public, so whoever asks a node directly can read both names.

A name has 2 to 24 letters, digits, spaces, hyphens and apostrophes. Vowel signs, as in Hindi and Thai, count as part of their letter, up to three on each.

## Eight around you

A player stands on a base, at first their own planet, and sees only the eight places around it, corners too. Everything else is dark.

- **Conquering a place** means to sail there, beat the guards of one land and build a camp. Then the player's flag stands there. The planet stays with its owner, and nothing is taken from anybody. On the practice map one press does it. On the real one it is a trip that brings a land home. A player's own planets count as conquered.
- **Open sea** has to be sailed first, and then there is a common planet to conquer. A corner is two crossings away.
- **With all eight conquered** the player may move on to one of them. It becomes the base, and the places around it come out of the dark. Three of them are new if it lies to the side, and five at a corner. What was seen before stays on the map. The way back to an own planet or an earlier base is always open.
- **A player without a planet** begins on Slovjacko.

The chain keeps to this. It refuses a voyage to a place that is out of reach and a move before all eight are conquered. What `dukat-wallet` tells a player leaves out the planets they cannot see. The chain itself is public, so whoever asks a node directly can read them all.

## The cube

From far away a planet is a cube with round edges, full of ocean. It shows the planet in front and its four neighbours on the sides. An empty place is open sea, and so is the back, because a planet has four neighbours and not five.

## Planets on the website

A finished shared world on the website is a planet too. It shows as a cube with the sea all around, and *See the map* goes closer. The player can give it a name and save it, up to 24 of them, and find them again under *Your planets* in the game menu.

| Who plays | Where a planet is saved |
| --- | --- |
| With a wallet, in the wallet's own pages | On the blockchain, for everyone to see and for good |
| An adult who is signed in to a game account | On that account. Only they can see it |
| Everyone else, and always children and teenagers | On this device only. Nothing is sent |

A planet on the website has no place on the map of all planets. That takes a board of 16,384 squares each way.

## What was measured

A program let made-up players join who pick evenly among their three places. With 100 of them, about 33 common planets were born, and with 1,000 about 430. In fewer than 1 of 100 offers no middle place was there, and a second *Home* took its turn. The average planet of 1,000 was 18 crossings from the middle.

## Not there yet

A way to hide a hurtful name that somebody signed without our page and without the mark for adults: the map then shows "Planet 27", but other pages still show the name. Nobody but its makers has tried the map, and no board has grown to the full size on a real chain, which takes about 25 hours of searching.
