# Deucalion's world

Big worlds for everybody on the practice chain. Each is a planet of 16,384 × 16,384 squares with continents and oceans, grown by Conway's Game of Life and slowly flooded by the sea. The first is Deucalion's. A finished game of 256 × 256 squares [opens another one](#planets). A player walks in from a temple, wins animals over, beats the guards of a land, builds a camp and goes home. The chain plays the whole trip again before it makes an NFT. Test coins only, and for adults only: it needs a wallet.

The page is **World** in `dukat-wallet page` ([guide](PRACTICE-WALLET.md)). The rules are in [`tools/dukat-chain/realm`](../tools/dukat-chain/realm).
Other clients, such as one made with Godot, use [the same doors](WORLD-DOORS.md).

These parts are built: **one full trip**, **the map room** with harvests and buildings, **rivals and defence**, **planets from finished games**, **voyages**, and **monsters, patrons and labours**. What comes later is [at the end](#not-there-yet).

## The world

Nobody stores the world. It follows from a seed, that of the first planet in the genesis, in whole numbers only, so every computer works out the same squares. The map shows from 32 squares to the whole part of 16,384, and then the other parts around it. These are steps of one zoom into the same world.

The world has 64 × 64 lands of 256 × 256 squares. Three to eight continents grow around as many middles, which the seed places, and straits part them. The sea is a part of the world: in the first age of the world "Pip" about 1,800 of the 4,096 lands have dry ground, and about 1,500 have enough of it to be owned, which is a quarter.

### The rising sea

Zeus floods the world, as he did in the days of Deucalion and Pyrrha. The ground never changes. The sea rises by one step every six and a half days, and 14 steps make an age of three months.

| Age | Lands that can be owned in "Pip" | Temples still dry |
| --- | --- | --- |
| Highlands | 1,493 | 15 |
| Mainland | 1,101 | 13 |
| Wetlands | 863 | 11 |
| Islands | 595 | 10 |
| Atolls | 281 | 8 |
| Last peaks | 93 | 3 |

The counts look at every 16th square. After the last age begins, the sea stands still.

When the sea reaches a camp, the camp sleeps under water. The land stays with its owner. A new camp higher up on the same land wakes it.

## Planets

A world of the [game against Pip](LIFE-MINING.md) that has grown to 256 × 256 squares can open a planet. Its board becomes the planet's **first land**, and its seed grows the rest.

1. The owner chooses "Open its planet" on the page **Game**, gives the planet a name and sets 1 dukát aside. The NFT of the first land costs its usual 0.01 dukát. Until the planet opens, the owner can stop and take the dukát back, but not the 0.01.
2. The owner's own computer looks for the planet. It tries number after number. Each number, together with the chain, the game, its board and the owner's address, gives a seed, and that seed gives a planet. It is an answer when at least **six continents** have room for 150 lands each.
3. The owner hands the number in. The chain draws the planet's rough map once to check it, which takes about 10 milliseconds. The owner pays the gas for that also when the number is wrong. Half of the dukát is then burned, and half goes to Pip's purse. Nobody earns anything by the search.
4. The planet opens in the same block. The owner of the game is its founder and owns the first land, with peace for a week.

About one number in 1,200 is an answer. An ordinary computer finds one in seconds to a minute.

What is alive on the board, and lasts, are the first land's habitats. The chain keeps the board as it was when the owner asked. If the game grows on to 512 × 512 before that, its middle 256 × 256 squares count. A game opens one planet, once, and lives on as before.

Every planet is a world of its own, with its own lands, animals, stores and trips. Its sea begins to rise on the day it opens. Everyone can play on every planet, once they have [sailed there](#voyages). Nobody can sell or change a planet, and the founder has no say in its game.

On such a planet a new NFT costs the same 0.01 dukát, half burned and half for Pip's purse, as everywhere. The founder gets no part of it. What a founder has is an honour: the planet's name, its first land, and a place in its story that the chain keeps.

## A planet has no end

A planet begins with one part of 16,384 × 16,384 squares, with open sea around it. A ship that [sails](#voyages) past the northern, eastern, southern or western edge finds the next part, which is as big. So a planet grows where people go, and nobody sets a limit to it.

- The first captain who hands in such a voyage is kept as the part's finder. That is an honour without any payment.
- What a part looks like follows from the planet's seed and its place. Everybody who sails that way finds the same one. It has at least three continents with room for 100 lands each. The chain looks at one to three seeds for that, about 10 milliseconds each, and the voyage pays the gas.
- A part is stored as a planet of its own, with its own number, lands, animals, stores, patrons and trips. A wallet can have four lands on each. Its sea begins to rise on the day it is found, so there is always young land somewhere.
- Lands, animals and buildings on the older parts keep their numbers and places. A new NFT costs the same everywhere.
- From one part to the next the sea is 256 squares long, and 64 longer for each part between, up to 512.

On the map, zoom out past the whole part to see its neighbours. A question mark is a place where nobody has been. A running chain learns this with the upgrade `endless-planets`, and nothing stored has to change.

## Voyages

One endless ocean lies between the planets, and only a ship crosses it. Everybody can walk on Deucalion's world. A trip on another planet begins only after a ship of the player's has arrived there once, or if the player opened the planet or owns a land on it.

**A ship** takes 200 wood and 40 fish from the player's store on one planet, and the usual 0.01 dukát for a new NFT. It is built in the map room and lies at that planet. It keeps its name, who built it, its voyages, how often a storm hit it, and its longest way. Its owner can give it away, and it may lie anywhere. No goods and no NFTs travel with it.

**The sea** is 64 squares wide. It is 256 squares long to the next planet by number, 64 longer for each planet between, and at most 512. The page **Harbour** (`sail.html`) shows it from above:

- **The storms are alive.** Every third tick they follow the rules of the Game of Life. Every 60 ticks three fresh gliders come from ahead. The page draws pale the squares where a storm begins next.
- **The wind** blows one of eight ways and turns a little every 90 ticks. A square with the wind takes 1 tick, across it 2, against it 3.
- **A ship has five planks.** A storm on its square breaks one, and then nothing can hit it for 12 ticks. When the last one breaks, or after 2,000 ticks (five minutes), the voyage is over. The ship is whole again in its old harbour, and nothing is lost.

Sailing is free. When the ship arrives, the player signs once. The chain sails the voyage again from the log of the player's steering, which takes a few milliseconds and up to about 300,000 gas, and then the ship lies at the other planet. The storms follow from both planets, the player, the ship and the number of its voyage, so a second try begins in the same sea with the same winds, and practice helps.

## Who lives where

Each land has its own small Game of Life, which lives for 600 generations. What is left are its habitats, the cyan shapes on the map. The shape decides who lives there:

| Shape | Who |
| --- | --- |
| Stands still | An animal. The rarer the shape, the rarer the animal |
| Blinks | A guard: satyrs near the temples, then centaurs, minotaurs and cyclopes |
| Travels | A harpy |

Nobody sets how many there are. Everybody can count them.

| Animal | Its gift on a trip | Its myth |
| --- | --- | --- |
| Tortoise | One more heart | Hermes made the first lyre from its shell |
| Bee | A heart comes back now and then | Bees fed the young Zeus with honey |
| Hare | Enemies notice you later | It runs with Artemis |
| Seal | Swims in shallow water | Old Proteus herds the seals of Poseidon |
| Goat | Climbs snow, and rock is no slower | Amalthea the goat raised Zeus |
| Frog | Swamp is no slower | Leto turned unkind farmers into frogs |
| Ant | Gathers twice as fast | Zeus made the Myrmidons out of ants |
| Owl | A strike reaches two squares | It belongs to Athena |
| Raven | Brings one more animal home if you fall | Apollo's messenger |

An animal is won by a puzzle. Its shape has lost one or two squares, and with the right ones put back the Game of Life settles into the shape. There are 60 puzzles for each animal, turned eight ways. A test solves every one.

## A trip

- It begins at one of the 16 temples or at an own camp, with at most one own animal.
- It lasts up to 6,000 ticks, about a quarter of an hour, and wakes up to 24 lands.
- You have five hearts. A strike reaches the squares around you. An enemy raises its arm for three ticks before it hits. A guard takes two strikes, a harpy one, and near the cyclopes each takes one more.
- A camp takes 8 wood and 4 stone, on rock and snow three times as much. All guards of the land have to be beaten first.
- You go home from where you began, from any temple or from a camp you built. If you fall or the time is over, the first animal you won over still finds the way home. What else this trip found is lost, and nothing that you had before.

**Before a wallet.** Somebody without Keplr can try a walk too. `dukat-wallet` gives them an address without a key, so nobody can hand that trip in and the chain never hears of it.

**The compass.** Before a trip the player chooses where it points: a monster, the golden hind, an own camp or the nearest safe place. The page picks the nearest start and says how far it is. On the way an arrow and a sentence show the direction, and once the player was there it points home. The ∞ in the middle of the pad, or R, keeps the player walking the same way until somebody notices them, a blow hits or the way is blocked.

**Echoes.** Players do not meet, but they see where others went: a see-through walker beside them repeats a trip that somebody handed in. `dukat-wallet` reads the newest 60 trips from the blocks and plays them again. An echo has no name, sees nobody and changes nothing. A trip whose beginning cannot be worked out any more is left out. Echoes set out with the player's first step.

A wallet frees at most four lands in a world and never owns more than four. It brings up to three animals home from one trip.

## The map room

It opens on the page after the first trip that was handed in. There a player collects harvests and builds. A touch on any land of the map says who guards it and what it would give.

### Harvests

A land gives its harvest by its ground: wood from forest, ore from rock and snow, fish from shallow water and swamp, grain from grass. Beach and grass also hold a little ore. A land gives roughly 100 to 200 goods a day, and at least 4 of each. The sea changes the ground, so a harvest changes with the ages.

- It waits for 14 days. Then no more comes in until the owner collects it. Nothing that waits is lost by being late.
- A camp that sleeps under water gives nothing, and what waited there is gone. The page says how long the sea still needs.
- One signature collects from all own lands. It costs the network's fee and nothing else.
- Goods belong to the wallet, pay for buildings and cannot be sold, given away or turned into coins. What a player gathers on a trip stays on that trip, so a program that walks all day fills no store.

### Buildings

| Building | Size 1 costs | What each size does |
| --- | --- | --- |
| Farm | 40 wood, 40 grain | The land gives a quarter more |
| Workshop | 60 wood, 30 ore | Trips from here begin with 4 wood and 2 stone more |
| Wall | 20 wood, 80 ore | The camp stays awake about a month longer when the sea comes |
| Watchtower | 60 wood, 40 ore | On trips from here enemies notice you one square later |
| Shrine | 40 ore, 40 fish, 40 grain | Trips from here begin with one more heart |

Each has three sizes. Size 2 costs four times as much as size 1, and size 3 nine times. On rock and snow everything costs three times as much.

What the store lacks can be paid with the good that this land gives most of, two pieces for one. So two weeks of harvest pay for all five buildings at size 1 on every kind of ground. Without that only 6 of 107 lands in the test would do it, because most have little rock. Buildings are part of the land's NFT and go with it when it is given away.

A wall keeps the camp awake, but the squares outside it are flooded all the same. No trip can begin there any more.

## Monsters, patrons and labours

### Great monsters

Six monsters live in lairs, at least four lands from every temple. Where follows from the seed, and the map shows it. A walk there and back from the nearest temple takes about six minutes without a stop. A lair belongs to everyone, as a temple does, so nobody can own its land, and the monster is there again on every trip. A strike does not stop its blow. The page paints the squares red where that blow will fall.

| Monster | Hearts | How it fights |
| --- | --- | --- |
| Lion of Nemea | 6 | Almost as quick as the player |
| Hydra of Lerna | 8 | Slow, reaches two squares, and a head grows back after 30 ticks without a strike |
| Boar of Erymanthos | 5 | As quick as the player, takes two hearts, then rests for 14 ticks |
| Birds of Stymphalos | 4 | See the player from 16 squares, and their feathers reach two |
| Bull of Crete | 8 | Takes two hearts |
| Cerberus | 10 | Hardly rests between its bites |

Each lair lies on ground that stays dry for long, but the sea takes one after another. Then its monster is gone.

### Patron gods

After the first trip on a planet a player chooses one god as patron there. When a new age of the sea begins, they may choose again, once in each age. It costs the network's fee.

| God | Gift on this planet |
| --- | --- |
| Athena | The arm rests one tick less after a strike |
| Artemis | Enemies notice the player one square later |
| Hermes | Six pieces more before the load slows the player down |
| Demeter | A camp takes a quarter less wood and stone |
| Asclepius | One more heart on every trip |
| Poseidon | Ships have one plank more when they leave from here |
| Hephaestus | Buildings take a tenth less |
| Pan | Four animals can come home at once |

#### A patron with a will of their own

The god watches the player's trips and wants something. After each trip they have two to six fair moves: praise, comfort, tease, tell a memory, ask for a favour, wait for a promise or let it go, or show a secret place. The move they made last time is left out. The player answers, and the god's mood follows: cross, curious, fond, or a friend. A kept promise and a memory become lines in the player's story.

If a Pip runs on this computer, his language model picks the move and finds the words (`POST /scene`, on 127.0.0.1 only). The wallet asks him through `POST /api/realm/scene` and waits seven seconds at most. Without him the seed of the world picks the move, and the god says the line that is written for it in `page/patron.js`. The page tells which words come from a model.

- A god gives no goods, no NFT and no advantage. The chain knows only which patron was chosen, and never sees a word of this.
- The favour itself is always written by the game, whatever the model says around it. It counts when it is done on a trip that ends at home. There is no time limit, and staying away changes nothing.
- The model hears the game's own words about the last ten things that happened. No address, no coin and no name that somebody typed is among them.
- Everything is kept in this browser.

### Twelve labours

Each follows one of Heracles and gives a title. The chain marks it for the player and the planet. A labour is no coin and no NFT, and the page shows a player only their own.

| Labour | Deed |
| --- | --- |
| Lion, hydra, boar, birds, bull, Cerberus | Beat the monster and come home |
| Hind of Ceryneia | Lead animals of five kinds home |
| Stables of Augeas | Make a building as big as it gets |
| Mares of Diomedes | Give an animal one won over to somebody else, or conquer a rival's camp |
| Belt of Hippolyta | Free a land where cyclopes live |
| Cattle of Geryon | Reach this planet on an own ship |
| Apples of the Hesperides | Bring in 500 goods with one harvest |

### Pip's tasks, the golden hind and the Oracle

`page/today.js` works these out from the calendar, the world and the player. Nothing is sent, nothing is on the chain, and none of it earns coins or NFTs.

- **Pip's tasks.** One comes each day (UTC) and stays open for a week, so seven are open at a time. A task counts when the player comes home from the trip on which it was done. There are no streaks, and nothing is lost by staying away.
- **The golden hind** visits one temple a day, and each hour another land beside it. Everybody sees her in the same place. Whoever comes within three squares has a line in their story and her picture on the vase. During a trip she stays where she was when it began.
- **The Oracle of Delphi** gives each player riddles of their own, one after another: a temple, the way from there told by the homes of the four winds, and an animal told by its myth. Whoever stands beside that animal's home hears the next of twelve verses about Deucalion and Pyrrha. After those the riddles go on without verses.

### The sky, the story and the vases

Three things only the player's own browser remembers. They are not on the chain, are no NFTs and are worth nothing.

- **The sky of shapes** (`sky.html`). Whoever walks within six squares of a shape of the Game of Life for the first time lights its star. Nineteen named shapes make four constellations: the Lyre, the Argo, the Chariot and the Star of Hermes. Everything rarer joins the river of milk, and there are hundreds of those. A star stays lit when the chain begins again.
- **The story** has a line for each meeting with the golden hind, each riddle and each task. The browser keeps the last 300.
- **The painted vases.** Each trip on which the player met, beat or built something gets one, painted from what happened. It carries no address and no coin. The player can save its picture or break it. The browser keeps the last 60.

## Rivals and defence

Rivalry is only for those who want it. An owner can raise the **red banner** over a land. It flies for a week and then comes down by itself, so nobody is at war who has stopped playing. Only a land under a banner can be attacked, and only from an own land under a banner can one attack.

**A challenge.** The rival first challenges the owner. The chain then

1. sets as many of the rival's goods aside as the land gives in a week, first of those they have most of,
2. keeps the defence as it is at that moment, and
3. gives the rival one hour.

In that hour the rival walks there, beats the hoplites, conquers the camp, goes home and hands the trip in. The owner need not be there.

| | The rival | The owner |
| --- | --- | --- |
| The attack succeeds | Has the stake back, and the harvest of the next 7 days | Loses the harvest of those 7 days and the drilled hoplites |
| It fails, or the hour goes by | Loses the stake | Has the stake with the next harvest |

So both risk the same. The land's NFT, its buildings and what waited to be collected always stay with the owner. The owner cannot build there until the 7 days are over, but can drill a new defence.

**Who defends.**

| Hoplites | How many |
| --- | --- |
| The watch, at every camp and for free | 2 |
| Drilled by the owner, 5 ore, 10 fish and 10 grain each | Up to 10 |
| Sent by neighbours: one for each land beside it that somebody owns and that is awake, but not the attacker's own | Up to 4 |

A hoplite takes three strikes and holds his place. A strike does not stop his blow. The owner chooses how they stand: in a ring, as a phalanx close together, or in an ambush farther out. A change does not count for a challenge that is already open.

**What keeps it fair.**

- A new land has peace for 7 days, a land that was challenged for 7 days, and a conquered one for 14. No banner can go up in that time.
- A player has one challenge or one conquered harvest at a time. So no program can take a whole world.
- If the sea takes the camp within the hour, the stake goes back.
- Whoever gets a land as a gift gets it without a banner, and no land can be given away while a challenge is open.
- Everyone sees every defence, on the map and before a challenge.
- The page shows rivals up to 6 lands away.

## Nine times finer

From close by, the page draws every square of the world as 9 by 9 fine ones: grass with flowers, sand, cracked rock, foam along the coast. The edges between two kinds of ground wander a little, so that a coast is no staircase, but the middle of every square always shows its own ground. Animals, enemies, monsters, gods, trees and buildings are pictures with smooth lines, sharp at every size, and the big map asks for up to sixteen pieces to a screen. All of it is in `page/fine.js` and changes only what one sees. The chain, the walk and the fights count in the big squares, and `ART` in `page/art.js` keeps the small pictures for the vases and for the world drawn with Godot.

## A city to try

`city.html` is a first piece of the city game to come: a city on 32 by 32 squares of the world, drawn at a slant. It is there to find out if building is fun. The browser keeps the city. The chain knows nothing of it, it is worth nothing, and its goods are not the goods of the map room. All its numbers are proposals. They are in `page/city-rules.js`, and `page/city-draw.js` draws the picture.

**Nine by nine.** Here every square of the world is 9 by 9 fine squares, so that land and buildings can be drawn in detail. A whole planet of 16,384 squares would be 147,456 fine ones wide. They exist only in pictures and cities. The chain, its lands, trips and fights still count in the big squares. Building goes by plots of 3 by 3 fine squares:

| On the land | Plots | Fine squares |
| --- | --- | --- |
| Road | 1 by 1 | 3 by 3 |
| Stakes, wall, customs post, gate tower | Width set by the item or the rules | 3 fine squares per plot along each side |
| Home, food market, watch house | 3 by 3 | 9 by 9 |
| Workshops, granary, shrine, mines, quay | 4 by 4 | 12 by 12 |
| Farm, vineyard, olive grove, pasture | 5 by 5 | 15 by 15 |
| Great market | 6 by 6 | 18 by 18 |
| Theatre | 7 by 7 | 21 by 21 |
| Great temple | 10 by 10 | 30 by 30 |

A building needs level ground, and at least half of it the right ground. Near the place that somebody means, it moves up to what stands there already. A city saved before this becomes a new camp, with its goals and up to 300 of each good.

**The rule of the streets.** It is the Game of Life. A home counts the homes that touch it, corners too. With two or three it is content. With fewer it is lonely, with more it is crowded. A well makes up for a missing neighbour, and a garden for one too many. Signs above the roofs say what is wrong, so nobody has to tell colours apart.

**Food.** Sellers set out from the great market and from every food market with a road to it. They walk 42 plots of road and turn back, not always the same way, and fill the larders of homes up to three plots from the road. They carry everything a home uses up, from bread to vases. So the player's roads decide who eats. At a signpost sellers, guards and players turn back, and carts go on.

**Homes grow and decay.**

| Home | People | Needs, besides what the ones before it need |
| --- | --- | --- |
| Shack | 3 | nothing |
| Cottage | 5 | grain |
| House | 7 | bread, and a well up to twelve plots away |
| Town house | 8 | fish and cloth |
| Villa | 10 | olive oil, content people and a shrine nearby |
| Mansion | 12 | wine, painted vases and players from a theatre at the door |

Half a day with everything the next one needs, and a home grows a step. A whole day without something it needs, and it falls back one. Without food the people leave, and an empty shack falls to pieces until food comes by again.

**Anger and taxes.** Hungry, crowded or heavily taxed homes become unhappy. Then somebody goes out, angers the neighbours and damages a work for half a day. A guard from a watch house brings them home. Taxes come in at midnight as gold, most of it from content people in fine homes. Gold is a good, not a coin.

**Citizens with a name.** From ten people on, somebody with a name moves in now and then: Nikias the potter, Myrto the baker, ten in all, in an order that differs from city to city. Each has a character, a wish that suits them, friends, and others they don't get on with. About every ten hours of the city one of them decides what to do next: ask for something, remind, thank, bring friends along, lend a hand, hold a small feast, make a friend, quarrel, make peace, speak up for somebody, grumble, leave or come back. Only moves that make sense at that moment are on the menu, and nobody does the same thing again and again. The player answers in a few words. A wish that comes true brings a small gift or new neighbours, and somebody glad to live here helps more. A promise makes the wish count double. Silence costs nothing, and only unhappy people leave.

Who picks the move? The seed of the city, so the same city has the same life. If a Pip runs on this computer, his language model picks from the same menu and finds the words, through the same door as the patron gods (`docs/WORLD-DOORS.md`). The page then says whose words they are. The game's own rules decide what a move does, and only the game's own sentences are remembered, never the model's. The city is for trying and the chain knows nothing of it, so here a decision may change something. The rules are in `page/folk.js`.

**Goods in steps.** There are twenty. What grows or is dug out goes through a workshop before homes and fine buildings can use it:

| From | Workshop | Becomes |
| --- | --- | --- |
| Grain | Bakery | Bread |
| Lumber | Sawmill | Planks |
| Wool | Weavery | Cloth |
| Clay | Pottery | Vases |
| Grapes | Winepress | Wine |
| Olives | Oil press | Oil |
| Copper | Forge | Bronze |
| Iron and planks | Smithy | Tools, with which all work goes a quarter faster |

Fish, stone, marble and gold need no workshop. Marble, copper, iron and gold lie in the mountains, where the work is slower. Works need hands and room in the granary. The great temple's blessing makes everything that grows give a quarter more.

**Carrying.** Goods count once they are in the market or a granary. A cart runs where road leads all the way. Without one a worker carries them on foot, which takes longer:

| Way | Minutes for a square of the world | Load |
| --- | --- | --- |
| Cart on a road | 5 | 12 |
| On foot over grass | 15 | 6 |
| On foot over a slope or beach | 20 | 6 |
| On foot through forest or over rock | 30 | 6 |
| On foot between homes | 40 | 6 |

Every step up or down in height costs five minutes more on foot.

**Merchants.** At a quay with a road to the market they swap goods for goods, never for coins, three times a day at most. A fifth of the worth stays with them.

**Growing.** Camp, village with 30 people, town with 80, city with 160. Each step opens buildings and adds a team of builders. A home takes 35 minutes, the great temple two days. On this page time can run faster. Eighteen goals bring a gift in goods, once each and in no hurry.

**Getting started.** Pip suggests one thing at a time. Press the first tip to see a farm on fertile soil. The card shows the cost. Pick another place if you like, then press **Build here** or close the card to spend nothing. Next come lumber, stone and homes in squares of four. If a family goes hungry, the tip can take you to their door. Press × beside the tip to put it away and **Tip** to see it again. The city remembers this choice with the other settings.

**The screen.** The picture fills the screen. The slim bar holds the menu, town hall, goals and speed of time. Press the goods just below it to open **Stores** for quantities, room and estimated hourly changes. Buildings are below in six groups. Draw a road by moving along. The menu leads to the other pages, settings, citizens and a list of buildings. Logging out stops the pages opening Keplr by themselves. Starting over asks before replacing the city.

**The year.** Spring, summer, autumn and winter each last seven days on the city clock. Winter days have less daylight. Trees, fields, roofs and the light change with the season. Switch off **Day and night** in Settings for steady daylight. The seasons affect only the picture. The seed and the site give a building its materials and details. As the camp grows, look for paved streets, shaded porches and busier yards.

**At the border.** Each section has a square footprint. The drawing takes its side length in plots from the item (`wide` or `w`) when supplied, then from `wide(kind)` in the rules. Until a kind has either, it occupies one plot. The sample widths of 1, 2, 4 and 8 plots show how the pictures scale. The final widths are still open.

A longer section adds stones or stakes. Each side meets every neighbouring section at the middle of the edge they share, so several short sections can meet a long one. In the drawing, sharpened stakes lean out along wooden rails. A stone wall turns at corners and meets the customs post and gate tower. Look for a blinker in the wall and a glider above the gate. The street runs under both gates. A raised bar or a chain hanging down one side leaves the way open. When the gate is shut, the bar or chain stretches across the street. Unfinished sections stand half high. Snow settles on the stone and wood in winter, and a lamp marks each finished gate at night.

**In the streets.** A festival puts pennants above the market, flags on roofs and dancers on the roads. People can still be hungry or angry. Raised arms and an exclamation mark show anger, footprints follow a troublemaker and crossed boards mark a damaged work. The map and town hall give the counts in words. The signs stay legible after dark.

**The view.** It turns to four sides, and the compass shows where north is. North is up at first, and a press on the compass goes back to it. There are five distances, three slants and a mini map. With the map in focus, use the arrows to move, Enter to build, Escape to put a building down and P to pause or resume. Reduced motion stops animation, including construction effects. The clock still runs until paused.

**Checking the picture.** `page/city-view.js` reads the existing city for the light, street report and tips. No new fields are saved in the city. The renderer keeps terrain, models and the mini map between frames. Run `node --test test/city-view.test.js` for the display logic and paint counts. With Playwright and `CHROMIUM_PATH` set, run `node scripts/check-city.cjs pictures 390x844` for one size. The other sizes are `320x640`, `568x320` and `1280x800`. Omit the size for all four. Each process uses a free loopback port and sample cities. It checks both themes at a 20 px root size, reduced motion, keyboard placement, overflow, target sizes, idle drawing and frame time.

The light theme shows the sample border from two directions. The overviews (`borders-0` and `borders-1`) show all sixteen wall joins and four building sites. Four pairs of close-ups (`borders-1plots` through `borders-8plots`) show the open and shut gates together at each width, with smaller neighbours along the larger sections. This sample goes straight to the renderer, independent of the building and save rules.

## What the chain does

`dukat-wallet`, next to the node, is the live game. It moves the enemies and writes a log of what the player did, usually 150 to 200 bytes. When the player hands it in with Keplr, every validator plays the log again and comes to the same end, or refuses it. Whoever is first gets a land or an animal.

`dukat-wallet` also writes each wallet's newest trip and voyage into its own folder (`trips/`, `voyages/`), at most two seconds behind. When it stops and starts again, it plays that log and the player goes on from there. The files hold no secret. A walk without a wallet is not written down.

| Message | What it does |
| --- | --- |
| `MsgTrip` | Plays a trip again and makes its NFTs |
| `MsgCollect` | Brings the harvest of own and conquered lands into the store |
| `MsgBuild` | Builds on an own land, or makes a building one size bigger |
| `MsgDrill` | Adds hoplites to an own land, or changes how they stand |
| `MsgBanner` | Raises the red banner over an own land for a week |
| `MsgChallenge` | Sets a stake aside, fixes the defence and opens the hour for an attack |
| `MsgPatron` | Chooses the player's god on a planet, once in each age |
| `MsgGiveLand`, `MsgGiveAnimal` | Give an NFT to somebody else |
| `MsgAskPlanet` | Sets a fee aside and keeps the finished board, so that the owner can look for its planet |
| `MsgDropPlanet` | Stops that and gives the fee back |
| `MsgFindPlanet` | Hands in a number. If it is an answer, the planet opens. Only the owner of the game can |

While the Senate or the Assembly has paused the game, trips, harvests, buildings, drills, banners, challenges and planets wait. Giving an NFT away and taking a planet's fee back still work.

An NFT keeps its story: who found it and when, how many trips it was on, how many enemies were beaten and how far it went.

Walking is free. Each new NFT costs 0.01 dukát. Half is burned, and half goes to [Pip's purse](PAYMENTS-IN-WORLDS.md). The network's fee comes on top. Playing pays no coins, and there is nothing to bet on.

**Never for coins.** Lands, animals and ships are never sold. The chain has no message for it, the pages show no price, and nothing is ranked by worth. Players give them to each other, and later swap one for another.

A usual trip takes about 1.4 million gas and 40 to 60 milliseconds to play again. Gas is taken before the work, so nobody can make the validators work for nothing.

## Test it

```sh
cd tools/dukat-chain
go test ./realm                          # the world, the ages, the puzzles, the monsters, false logs, a fall
go test ./app -run 'ATrip|AHarvest|ARival|AGod' # NFTs, fees, limits, giving, a sea that rises, attacks, gods and labours
go test ./app -run ItsPlanet              # a finished game, the search, the first land, where the fee goes
go test ./rehearse -run TheBigWorld      # a real node and the page, from a temple to the NFT
go test ./rehearse -run ItsPlanet        # the same, from a finished game to a trip on its planet
go test ./rehearse -run CrossesTheOcean  # a ship, there and back, on a dukatd whose harvest days last a second
```

`TestTheWorldIsTheSameFromEverywhere` holds a sum of two lands. If it fails, the world that people know has changed. A running chain must never get that.

## Known limits

- A program can play instead of a person. The chain sees only that a trip was possible, not who walked it. The tests do exactly that. So a trip earns no coins, and the number of lands is small.
- A program also fights better than a person. The tests beat a middling defence with one. The peace and the limit of one conquest hold it back.
- One person with two wallets can challenge themselves. It moves goods from one wallet to the other, a week's harvest at most each time.
- The live game is on the player's own node. Players do not see each other yet, and nobody knows that a land is taken until the trip is handed in or the page is loaded again.
- A trip lives in the memory of `dukat-wallet`. If that program stops, the trip is gone.
- The sea may rise by one step during a trip. The chain still takes that trip until the sea rises again.
- The first trip on a planet after a node starts takes up to a second longer, because the node looks for the lairs once.
- The monsters were beaten by a program. Nobody knows yet how hard they are for a person.
- Every planet stays on the chain for good. It takes about 8 kilobytes for the board, and 0.01 dukát at least.
- It needs a new chain. A chain that already runs does not have this module.
- Tried with a stand-in for Keplr, not with the real extension.

## Not there yet

Chosen, and not built: swaps with a daily limit, seasons, and laying a grown world on a land of one's choice.
