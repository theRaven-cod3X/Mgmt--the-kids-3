# Lanterntide

Big worlds for everybody on the practice chain. Each is a planet of 16,384 × 16,384 squares with continents and oceans, grown by Conway's Game of Life and slowly flooded by the sea. The first is Slovjacko, a lost empire under the sea. A finished game of 256 × 256 squares [opens another one](#planets). A player walks in from a temple, wins animals over, beats the guards of a land, builds a camp and goes home. The chain plays the whole trip again before it makes an NFT. Test coins only, and for adults only: it needs a wallet.

The page is **Lanterntide** in `dukat-wallet page` ([guide](PRACTICE-WALLET.md)). The rules are in [`tools/dukat-chain/realm`](../tools/dukat-chain/realm).
Other clients, such as one made with Godot, use [the same doors](WORLD-DOORS.md).

These parts are built: **one full trip**, **the map room** with harvests and buildings, **rivals and defence**, **planets from finished games**, **voyages**, and **monsters, patrons and labours**. What comes later is [at the end](#not-there-yet).

## One game

The wide world and the city are one game, **Lanterntide** (`realm.html`). Slovjacko is its first land, and Kocúrkovo is the player's own city. One look, that of the city, holds everywhere, and the figure, its looks, the dog and the voices are the same on both sides.

**In and out.** One press on **Walk into the world** begins a trip, with a wallet or as a guest. A town stands around every temple, and its gate with the red K leads into Kocúrkovo (`city.html`), on foot. **Out into the world** leads back to the same square, where the trip has waited. On a walk the world fills the window. **Lands, animals and labours** in the menu shows the rest of the page, and **Back to your walk** closes it again.

**How it is drawn.** Up to 64 squares from side to side the page shows the land at a slant, in steps of four heights, with trees, houses and creatures made of small blocks (`page/country.js`, `page/wild.js`). It turns to four sides with the compass, Q and X, and N puts north back. The keys and the pad lead where they point on the screen. Trees and houses that stand before the player, an enemy or an animal become clear. Further away it is the flat map as before.

**Towns.** `page/towns.js` works a town out from the place of its temple: 6 to 14 homes, a market, a well, a gate, and in larger ones a field, a brewhouse or a granary. Where the sea has come, there is no house. People and strays walk its streets, one pair of a dog and a cat up to four, and only there. **They follow a fixed program, and no player steers them.** The chain knows the temple and nothing else of a town: it gives nothing, and only this page keeps the figure from walking through its houses. So a trip is still checked by the same rules.

**Roles out here.** `page/outside.js` holds tasks in the world for the same five roles, the cat with a stolen fish, and a quarrel a day for a judge. This browser keeps them, they are worth nothing, and the chain knows nothing of them. What an answer from that store may hold is checked when it is read.

`node --test test/block-worlds.test.js` covers the towns, the streets, the roles and the models. `node scripts/check-worlds.cjs pictures 390x844` plays the way through world, gate, city and back in a real browser; without a size it does all four.

## Names

The surface is Slavic, and the bones are Greek: every god, monster, animal and labour does what its older Greek counterpart did, so no rule changed. The chain's own tables still have the Greek names, because they are a part of the chain program. The pages put the Slavic ones in their place, in the same order (`page/names.js`), and so does the world drawn with Godot. A direct question to the chain on the command line still answers with the old ones.

How sure is this? Perun, Veles, Mokoš, Dažbog and Svarog are named in old chronicles, and so are Svetovit of Arkona, Jarovit, Živa and the boar of Retra. Lada, Kupala, Devana, Domovik, Leší, Vodník, Morana and the Poludnica come from later writers or from customs and tales. Lomidrevo, Ježibaba, the Čudo-Judo, Bujan and the Firebird are from folk tales of several Slavic peoples. The tales that the patrons tell are the game's own, with older ones showing through. Somebody who studies folklore should read all of it before anything is public.

## The world

Nobody stores the world. It follows from a seed, that of the [first planet](JOINED-MAP.md#the-first-planet), which the chain's founder makes, in whole numbers only, so every computer works out the same squares. The map shows from 32 squares to the whole part of 16,384, and then the other parts around it. These are steps of one zoom into the same world.

The world has 64 × 64 lands of 256 × 256 squares. Three to eight continents grow around as many middles, which the seed places, and straits part them. The sea is a part of the world: in the first age of the world "Pip" about 1,800 of the 4,096 lands have dry ground, and about 1,500 have enough of it to be owned, which is a quarter.

### The rising sea

Perun has called the rivers, as on the day when the old empire drowned. The ground never changes. The sea rises by one step every six and a half days, and 14 steps make an age of three months.

| Age | Lands that can be owned in "Pip" | Temples still dry |
| --- | --- | --- |
| Highlands | 1,493 | 15 |
| Mainland | 1,101 | 13 |
| Wetlands | 863 | 11 |
| Islands | 595 | 10 |
| Atolls | 281 | 8 |
| Last peaks | 93 | 3 |

The counts look at every 16th square. After the last age begins, the sea stands still.

When the sea reaches a camp, the camp sleeps under water. The land stays with its owner. A camp built again higher up on the same land wakes it. This is the only way in which a camp ever moves.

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

**Slovjacko lies on the [map of all planets](JOINED-MAP.md)**, and past its edges lie other planets. The rest of this chapter is about planets outside that map, which are those opened from a board of 256 × 256.

Such a planet begins with one part of 16,384 × 16,384 squares, with open sea around it. A ship that [sails](#voyages) past the northern, eastern, southern or western edge finds the next part, which is as big. So a planet grows where people go, and nobody sets a limit to it.

- The first captain who hands in such a voyage is kept as the part's finder. That is an honour without any payment.
- What a part looks like follows from the planet's seed and its place. Everybody who sails that way finds the same one. It has at least three continents with room for 100 lands each. The chain looks at one to three seeds for that, about 10 milliseconds each, and the voyage pays the gas.
- A part is stored as a planet of its own, with its own number, lands, animals, stores, patrons and trips. A wallet can have four lands on each. Its sea begins to rise on the day it is found, so there is always young land somewhere.
- Lands, animals and buildings on the older parts keep their numbers and places. A new NFT costs the same everywhere.
- From one part to the next the sea is 256 squares long, and 64 longer for each part between, up to 512.

On the map, zoom out past the whole part to see its neighbours. A question mark is a place where nobody has been. A running chain learns this with the upgrade `endless-planets`, and nothing stored has to change.

## Voyages

One endless ocean lies between the planets, and only a ship crosses it. Everybody can walk in Slovjacko. A trip on another planet begins only after a ship of the player's has arrived there once, or if the player opened the planet or owns a land on it.

On the [map of all planets](JOINED-MAP.md) a ship reaches the eight places around the player's base. The sea is 256 squares long to the next one, and 64 longer for each crossing more.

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
| Blinks | A guard: Škriatkovia near the temples, then Polkans, Turoňs and Lichos |
| Travels | A Poludnica, the whirl of dust at noon |

Nobody sets how many there are. Everybody can count them. On a planet from a lantern game, whoever [held the ground](JOINED-MAP.md#who-holds-the-ground) changes it: two of three guards and whirls stay away from the player's lands, and two of three animals from Beep's.

| Animal | Its gift on a trip | Its tale |
| --- | --- | --- |
| Hedgehog | One more heart | It knows the herb that opens every lock |
| Bee | A heart comes back now and then | Its honey becomes mead |
| Hare | Enemies notice you later | It runs before Devana |
| Otter | Swims in shallow water | It swims with the Vodník |
| Goat | Climbs snow, and rock is no slower | It dances with the masks at carnival |
| Frog | Swamp is no slower | It may be an enchanted princess |
| Ant | Gathers twice as fast | Ants picked up spilled grain for somebody kind |
| Little owl | A strike reaches two squares | At night it calls “poď, poď”: come, come |
| Raven | Brings one more animal home if you fall | It fetches the water of life |

An animal is won by a puzzle. Its shape has lost one or two squares, and with the right ones put back the Game of Life settles into the shape. There are 60 puzzles for each animal, turned eight ways. A test solves every one.

## A trip

- It begins at one of the 16 temples, at an own camp or [where chance sets the player down](#set-down-by-chance), with at most one own animal.
- It lasts up to 6,000 ticks, about a quarter of an hour, and wakes up to 24 lands.
- You have five hearts. A strike reaches the squares around you. An enemy raises its arm for three ticks before it hits. A guard takes two strikes, a Poludnica one, and near the Lichos each takes one more.
- A camp takes 8 wood and 4 stone, on rock and snow three times as much. All guards of the land have to be beaten first.
- The first camp of a wallet on a planet costs 20 groše when the trip is handed in, and each one after it twice as much as the one before: 40, 80 and 160. A groš is a hundredth of a dukát. A camp on dry ground can't be moved.
- You go home from where you began, unless that was at sea, from any temple or from a camp you built. If you fall or the time is over, the first animal you won over still finds the way home. What else this trip found is lost, and nothing that you had before.

**Before a wallet.** Somebody without Keplr can try a walk too. `dukat-wallet` gives them an address without a key, so nobody can hand that trip in and the chain never hears of it.

### Beep's idea of the day

Once a day Beep may do something to Slovjacko. It is the same for every player and holds for each trip that begins on that day, counted in UTC (`realm/event.go`). He tells it on the page and in the app.

| Beep says | What it does |
| --- | --- |
| My guards played cards all night. Today they notice you late. | Everybody who guards or wanders notices a player two squares later |
| I gave my guards coffee. Today they notice you early. | Two squares sooner |
| A storm threw down my best trees. Take two pieces of wood along. | A trip begins with two pieces of wood more |
| I am thinking. Nothing happens today. Don’t get used to it. | Nothing |

The AIs of the validators who do Beep's job choose one of the four the day before, with [the day's question](../tools/dukat-chain/README.md). It counts if more than half of them chose the same. Otherwise nothing happens. No event brings coins, and other planets have none.

### Set down by chance

A wallet can ask chance for a place to begin that nobody else learns (`realm/setout.go`). It costs a groš, at most once a day on each planet.

1. `dukat-wallet` makes a secret of 32 random bytes, keeps it in its own folder (`starts/`, readable for its user only) and signs `MsgSetOut` with the secret's SHA-256.
2. When the next block begins, the chain adds its half: a SHA-256 over the chain's name, the wallet, the seal and that block's hash. The wallet could not know that block when it signed, so it cannot pick a place. The proposer of the block does not know the secret, so they cannot either.
3. Secret and chance together are the place: a land at most five lands from a temple, with easy ground and a wood. One time in eight the player begins on a raft, near a coast. The raft crosses any water until the player steps ashore, and then it stays there.
4. The trip brings the secret. The chain checks the seal, works the place out and plays the trip again from there. From then on everybody can know the place, and no other trip begins at it.

If the sea reaches the place before the trip, the same secret leads to another one. When only peaks are left above the sea, chance finds no place, and the chain says so before it takes the groš. A secret that is lost, for example with the computer, costs a day and a new groš, and nothing else.

What stays open to see: that a wallet asked, when, and whether it has begun. The walk itself is hidden only until it is handed in. SHA-256 is that of Go's standard library; this part has no cryptography of its own. The sealed places belong to the Groš room, the lands and camps to the Dukát room.

### Go on unseen

A trip is played again by everybody, so it cannot stay hidden. The way to its beginning can. On Slovjacko a wallet may ask chance for a hidden start, always on foot, and then walk on without telling anybody where it is (`realm/unseen.go`, `realm/hidden`). A hidden start costs a groš, and so does each hidden walk. There are at most 16 from one start.

1. The chain keeps a **note**: a hash of the place and of a random number that only the player's computer knows.
2. For a walk, that computer makes a **zero-knowledge proof**: "I know the place behind the old note. I went from it over at most 224 squares, each beside the one before and all of them open ground, and the new note holds the place where I am." The chain checks the proof and learns nothing else, not even how far the walk was.
3. The first proof also shows that the walk began at the one of 4,096 places that the secret and the block's chance lead to. So nobody picks a start, as above.
4. A trip from the end of the way names that place and its number. From then on everybody knows this place. The way there and the start stay hidden for good.

A proof is bound to the chain, the wallet, the planet and the number of the walk, so nobody can use another's or the same one twice. The sea and snow are closed, and so is the edge of the planet. One walk can touch 13 blocks of 16 by 16 squares, which is about 200 squares straight on.

**The map.** The chain keeps two hashes of a planet's map, one of its ground and one of the 4,096 starts. To work them out a computer has to look at every one of the 268 million squares, which is too slow for a block. So it is a job of the day that validators can choose, `maps` ([all jobs](../tools/dukat-chain/README.md#jobs-for-pips-model)). What more than half of them agree on counts from the next day. Until a chain has its first map, nobody can walk unseen, and the page offers only the ordinary start.

**A helper.** A player with a slow computer can pick a validator whose computer makes the proof (`realm/helper.go`). Validators offer that with the job `proofs`, and the page lists them by name.

1. The player's program seals the walk for this one computer and signs `MsgAskProof` with the sealed end. Two groše leave the wallet: the groš for the walk, and one for the helper. Both wait in the module's account.
2. The helper's computer opens the walk, makes the proof and hands it in with `MsgHandProof`. When the chain accepts it, the validator gets its groš, and the player stands at the new place.
3. If no proof comes for ten minutes, `MsgDropProof` gives the player both groše back. Until then the player begins no trip and no other walk there.

**The helper learns the whole walk**: where it began, every step and where it ended. The page says so before the player signs, and afterwards it names the helper beside each place that it knows. The helper cannot lead the player elsewhere, because the end is settled first, and no other computer can take its groš. It could tell others what it learned, and nothing on the chain can stop that. So the player's own computer is the first choice on the page. The program that validators run keeps nothing of a walk and does not write it in its log. The treasury pays the network's fee for a helper's messages, at most 100 a day for each computer.

**Finds.** In each land of 256 by 256 squares lies one find: 5 pieces of wood, ore, fish or grain (`realm/find.go`). It gives no coins, and every kind is worth the same. The page marks the finds within reach of the next walk.

1. After a hidden walk the player's computer proves: "I stand within 16 squares of a find that I have not taken on this way. I put what lies there into my secret store." The chain checks that and learns neither the place nor the find nor what it was.
2. **Private chance.** The kind follows from the secret that the player sealed first and from the block that came after it. So the player could not choose it, the validators cannot know it, and the proof shows that the player did not make it up. New tries for other luck cannot be bought: the kinds are settled for the whole way, and chance sets a wallet down once a day.
3. Each find leaves a mark that is the same if somebody tries it twice on one way, and otherwise says nothing. A wallet can take one find for each walk, so at most 16 on a way. It costs only the network's fee.
4. **The secret store.** The chain keeps one hash for it. To use the goods, the player brings some out with another proof: "There was at least so much in it." Everybody sees what came out, and nobody sees what stays.

What stays open here: where the finds lie follows from the planet's seed, so a program can list them all, and the page's marks are only a convenience. When a wallet takes one, everybody knows that it stands near one of the 4,096 finds, which is a small part of the planet. A helper that made the first walk's proof knows the secret of that way and can work out what was found on it. If the wallet's own folder is lost, so is what was in the secret store, and the player can begin a new one. The stock of a city stays open to all, because hiding it would mean proving the whole game of a city, which today's computers cannot do in a sensible time. Animals and camps become NFTs with a place that everybody can read, so they are no finds either.

**What was measured** on a computer with four processor cores: the map 17 seconds, the first proof 18 to 31 seconds (it makes its keys and reads the map once), each later proof 2 to 5 seconds, checking 1.3 to 1.4 thousandths of a second. A proof has 584 bytes. For a find the proof takes 0.2 seconds, for opening the secret store 0.05, and each has 520 bytes. In a rehearsal the chain had a helper's first proof 22 seconds after the player asked. A sealed walk has 1,317 bytes, however far it goes.

**What it rests on.** No part of the cryptography is our own.

| Library | Version | Licence | What for | Reviewed by others |
| --- | --- | --- | --- | --- |
| [gnark](https://github.com/Consensys/gnark) | 0.16.5 | Apache 2.0 | The proofs: PLONK over the curve BN254 | [Nine audits](https://github.com/Consensys/gnark/blob/v0.16.5/README.md#audits) from 2022 to 2024. One of June 2024, by OpenZeppelin, is about the PLONK prover and verifier. All are older than this version |
| [gnark-crypto](https://github.com/Consensys/gnark-crypto) | the commit that gnark 0.16.5 names | Apache 2.0 | The curve, and the hash Poseidon2 | BN254 by Kudelski in 2022, its commitments (KZG) by Sigma Prime in 2024. Its makers call it “not fully audited” |
| [Go's own `crypto/hpke`](https://pkg.go.dev/crypto/hpke) | the one of the Go version that builds the program, 1.26 or newer | BSD, 3 clauses | Seals a walk for a helper, by the public standard [RFC 9180](https://www.rfc-editor.org/rfc/rfc9180.html). Its key is a pair, X25519 and ML-KEM-768, because the chain keeps letters for good and a quantum computer may one day break the first | The parts below it (both kinds of keys, AES-GCM and HKDF) were in [the audit by Trail of Bits](https://go.dev/blog/tob-crypto-audit) in 2025. We know of none of this package itself, which is younger |
| [gnark-ignition-verifier](https://github.com/Consensys/gnark-ignition-verifier) | 0.1.0 | Apache 2.0 | Checks the public numbers below, once, on a developer's computer | None that we know of |

PLONK needs public numbers that somebody once made with a secret. They come from Aztec's Ignition ceremony of 2019 with 176 participants. They are safe if one of these threw their secret away. `realm/hidden/ceremony` downloads the first file, checks its checksum, that all points are on the curve and that they are the powers of one number. We did not check the whole chain of participants, 1.1 terabytes.

**What stays open.**

- The rules themselves (`circuit.go` and `find.go` in `realm/hidden`) are ours, a few hundred lines on top of the library. Their tests try forbidden walks, but **nobody outside has reviewed them**. That has to happen before they guard anything of worth.
- If more than half of the computers with the job `maps` agreed on a false map, somebody could prove a walk over water, until the next day's map. Every wallet works the map out itself and signs nothing if the chain's is another one. With one computer on the job nobody compares.
- Everybody sees that a wallet walks unseen, when and how often. The end of the way shows roughly how far away the start may have been.
- The makers of gnark do not promise that a program beside it on the same computer learns nothing from how long it works.
- The secrets lie in the wallet's own folder (`starts/`). Without them the way and what is in the secret store are lost, and nothing else.

The proofs, the hidden walks, the finds, the secret stores and the wishes for a helper belong to the Groš room, which jobs a validator offers to the main room, the map of the planet to the Dukát room.

**The compass.** Before a trip the player chooses where it points: a monster, the deer with golden antlers, an own camp or the nearest safe place. The page picks the nearest start and says how far it is. On the way an arrow and a sentence show the direction, and once the player was there it points home. The ∞ in the middle of the pad, or R, keeps the player walking the same way until somebody notices them, a blow hits or the way is blocked.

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
| Vlkolak | 6 | Almost as quick as the player |
| Drak with nine heads | 8 | Slow, reaches two squares, and a head grows back after 30 ticks without a strike |
| Boar of Retra | 5 | As quick as the player, takes two hearts, then rests for 14 ticks |
| Raroh birds | 4 | See the player from 16 squares, and their feathers reach two |
| Tur, the wild ox | 8 | Takes two hearts |
| Čudo-Judo | 10 | Hardly rests between its bites |

Each lair lies on ground that stays dry for long, but the sea takes one after another. Then its monster is gone.

### Patron gods

After the first trip on a planet a player chooses one god as patron there. When a new age of the sea begins, they may choose again, once in each age. It costs the network's fee.

The page shows the eight in three groups: order (Mokoš, Svarog, Bohyňa), chaos (Veles, Vodník, Leší) and the middle (Devana, Živa). The groups are made up for this game, only help to choose, and change nothing on the chain.

| God | Gift on this planet |
| --- | --- |
| Mokoš | The arm rests one tick less after a strike |
| Devana | Enemies notice the player one square later |
| Veles | Six pieces more before the load slows the player down |
| Živa | A camp takes a quarter less wood and stone |
| Bohyňa, a healer and no goddess | One more heart on every trip |
| Vodník | Ships have one plank more when they leave from here |
| Svarog | Buildings take a tenth less |
| Leší | Four animals can come home at once |

#### A patron with a will of their own

The god watches the player's trips and wants something. After each trip they have two to six fair moves: praise, comfort, tease, tell a memory, ask for a favour, wait for a promise or let it go, or show a secret place. The move they made last time is left out. The player answers, and the god's mood follows: cross, curious, fond, or a friend. A kept promise and a memory become lines in the player's story.

If a Pip runs on this computer, his language model picks the move and finds the words (`POST /scene`, on 127.0.0.1 only). The wallet asks him through `POST /api/realm/scene` and waits seven seconds at most. Without him the seed of the world picks the move, and the god says the line that is written for it in `page/patron.js`. The page tells which words come from a model.

- A god gives no goods, no NFT and no advantage. The chain knows only which patron was chosen, and never sees a word of this.
- The favour itself is always written by the game, whatever the model says around it. It counts when it is done on a trip that ends at home. There is no time limit, and staying away changes nothing.
- The model hears the game's own words about the last ten things that happened. No address, no coin and no name that somebody typed is among them.
- Everything is kept in this browser.

### Twelve labours

Each follows Lomidrevo, the boy who pulled up trees, and gives a title. Underneath are the twelve labours of Heracles. The chain marks it for the player and the planet. A labour is no coin and no NFT, and the page shows a player only their own.

| Labour | Deed |
| --- | --- |
| Vlkolak, Drak, boar, Raroh birds, Tur, Čudo-Judo | Beat the monster and come home |
| The deer with golden antlers | Lead animals of five kinds home |
| Ježibaba's yard | Make a building as big as it gets |
| Ježibaba's mares | Give an animal one won over to somebody else, or conquer a rival's camp |
| The belt of Vlasta | Free a land where Lichos live |
| The herd beyond Bujan | Reach this planet on an own ship |
| The golden apples of the Firebird | Bring in 500 goods with one harvest |

### Pip's tasks, the deer with golden antlers and Svetovit

`page/today.js` works these out from the calendar, the world and the player. Nothing is sent, nothing is on the chain, and none of it earns coins or NFTs.

- **Pip's tasks.** One comes each day (UTC) and stays open for a week, so seven are open at a time. A task counts when the player comes home from the trip on which it was done. There are no streaks, and nothing is lost by staying away.
- **The deer with golden antlers** visits one temple a day, and each hour another land beside it. Everybody sees him in the same place. Whoever comes within three squares has a line in their story and his picture on the egg. During a trip he stays where he was when it began.
- **Svetovit of Arkona** gives each player riddles of their own, one after another: a temple, the way from there told by who lives there (Morana's ice in the north, the Poludnica's fields in the south, the two gates of the sun in the east and west), and an animal told by its tale. Whoever stands beside that animal's home hears the next of twelve verses about the flood and the two people who were left. After those the riddles go on without verses.

### The sky, the story and the painted eggs

Three things only the player's own browser remembers. They are not on the chain, are no NFTs and are worth nothing.

- **The sky of shapes** (`sky.html`). Whoever walks within six squares of a shape of the Game of Life for the first time lights its star. Nineteen named shapes make four constellations: the Gusle, the Boat, the Great Cart and the Star of Veles. Everything rarer joins the river of milk, and there are hundreds of those. A star stays lit when the chain begins again.
- **The story** has a line for each meeting with the deer, each riddle and each task. The browser keeps the last 300.
- **The painted eggs.** Each trip on which the player met, beat or built something gets a kraslica, painted from what happened (`page/egg.js`). It carries no address and no coin. The player can save its picture or break it. The browser keeps the last 60.

### Puzzles by players

`puzzles.html` is a room for puzzles that players make for each other. It works like winning an animal over: squares are missing, and with the right ones back the Game of Life settles into the shape in the picture. Nothing here is on the chain, and nothing is won but the fun.

- **Drawing.** The board has 12 by 12 squares. A drawing has to stand still within 60 steps. Then the maker takes one, two or three squares away. The page says how it ends and, for one or two squares, how many ways there are to solve it. A puzzle that ends the same without them is refused.
- **Solving.** Any squares that lead to the same shape count, also when it lies elsewhere or is turned. One can try as often as one likes, and a square is shown on request. There is no clock and no count of attempts.
- **Codes.** A puzzle goes to a friend as a short text (`dukat-puzzle-1.….`), which the player sends. It holds the squares, the answer and a name of up to 40 letters, and nothing about the maker. A code may come from anybody, so `page/puzzles.js` checks every number, plays the board and opens only a puzzle that can be solved. The name is shown as plain text.
- **Keeping.** The browser keeps up to 40 puzzles and which ones are solved. Cities, stories and the sky are not touched. Six puzzles of the game are always there.

`node --test test/puzzles-by-players.test.js` covers the rules and the codes. `node scripts/check-puzzles.cjs pictures` plays the page in a browser at four sizes.

## Bridges for three

In each age of a planet's sea, three members of the Assembly can build one bridge together. It is the first work in the game that nobody can finish alone.

| Role | Gives | Needs |
| --- | --- | --- |
| Mayor | 200 wood and 100 ore | An own land on the planet whose camp is awake |
| Ferryman | 120 fish | An own ship that lies at the planet |
| Puzzle master | The two squares that hold the middle, a puzzle of the Game of Life | An animal led home on the planet |

- **Three people.** A wallet has one role in a bridge, and only a member whose vote counts can help. The chain asks the members' contract for that. On a practice chain the practice members count as well.
- **Goods and time, never coins.** Only the network's fee is paid. The bridge earns nothing and belongs to nobody. What a store lacks can be paid with whatever it has most of, two for one.
- **Leaving.** Until the bridge stands, everybody can leave it and gets all goods back. That works after the age is over and while the game is paused, too.
- **The puzzle** follows from the planet, the age and the wallet, so nobody can hand in what somebody else found.
- **The place** follows from the planet and the age. The program looks for a strip of 8 to 40 squares of water on a coast near a temple, where the way round is long or there is none. The bridge is three squares wide and goes on over the banks, so that its ends stay dry for long.
- **When it stands**, everybody can walk over the water there, on trips that begin afterwards. It stays when the sea rises. No camp can be built on it.
- **The stone** beside its first square keeps the three names for good. They are chosen for the game, and the page asks for no real name.
- A planet has six ages, so it has six bridges at most.

The page shows the bridge on the map, under “A bridge for three” and as a goal of the compass (`page/bridge.js`). The rules are in `realm/bridge.go`. The costs, the size and the puzzle's difficulty are proposals and can change with a new version.

## Rivals and defence

Rivalry is only for those who want it. An owner can raise the **red banner** over a land. It flies for a week and then comes down by itself, so nobody is at war who has stopped playing. Only a land under a banner can be attacked, and only from an own land under a banner can one attack.

**A challenge.** The rival first challenges the owner. The chain then

1. sets as many of the rival's goods aside as the land gives in a week, first of those they have most of,
2. keeps the defence as it is at that moment, and
3. gives the rival one hour.

In that hour the rival walks there, beats the sworn guards, conquers the camp, goes home and hands the trip in. The owner need not be there.

| | The rival | The owner |
| --- | --- | --- |
| The attack succeeds | Has the stake back, and the harvest of the next 7 days | Loses the harvest of those 7 days and the drilled guards |
| It fails, or the hour goes by | Loses the stake | Has the stake with the next harvest |

So both risk the same. The land's NFT, its buildings and what waited to be collected always stay with the owner. The owner cannot build there until the 7 days are over, but can drill a new defence.

**Who defends.**

| Sworn guards | How many |
| --- | --- |
| The watch, at every camp and for free | 2 |
| Drilled by the owner, 5 ore, 10 fish and 10 grain each | Up to 10 |
| Sent by neighbours: one for each land beside it that somebody owns and that is awake, but not the attacker's own | Up to 4 |

A sworn guard takes three strikes and holds his place. A strike does not stop his blow. The owner chooses how they stand: in a ring, as a shield wall close together, or in an ambush farther out. A change does not count for a challenge that is already open.

**A sealed formation.** Because everybody sees how the guards stand, a rival could pick the camp that suits them best. So the owner can seal a second formation beside the open one (`realm/orders.go`).

1. The chain keeps only the seal, a SHA-256 of the formation and a secret. Everybody sees that there is one, and nobody which.
2. A rival who challenges the owner has set the goods aside and cannot turn back. Now the owner has ten minutes to open the seal, and the guards stand like that. The rival's trip counts only after that is settled, and there is still a whole hour for it.
3. An owner who is away loses nothing: after ten minutes the open formation counts, as without a seal.

So each side is bound before it knows the other's move. The owner still has one choice more, to open the seal or not. This needs no zero-knowledge proof, because in the end everything may be seen. The secret lies in the wallet's own folder, and without it only the open formation is left. The seals belong to the Dukát room, like the lands.

**What keeps it fair.**

- A new land has peace for 7 days, a land that was challenged for 7 days, and a conquered one for 14. No banner can go up in that time.
- A player has one challenge or one conquered harvest at a time. So no program can take a whole world.
- If the sea takes the camp within the hour, the stake goes back.
- Whoever gets a land as a gift gets it without a banner, and no land can be given away while a challenge is open.
- Everyone sees every defence, on the map and before a challenge, and whether another formation is sealed.
- The page shows rivals up to 6 lands away.

## Nine times finer

From close by, the page draws every square of the world as 9 by 9 fine ones: grass with flowers, sand, cracked rock, foam along the coast. The edges between two kinds of ground wander a little, so that a coast is no staircase, but the middle of every square always shows its own ground. Animals, enemies, monsters, gods, trees and buildings are pictures with smooth lines, sharp at every size, and the big map asks for up to sixteen pieces to a screen. All of it is in `page/fine.js` and changes only what one sees. The chain, the walk and the fights count in the big squares, and `ART` in `page/art.js` keeps the first small pictures. The world drawn with Godot shows the fine ones too, from one sheet.

## A city to try

`city.html` is a first piece of the city game to come: a city on 32 by 32 squares of the world, drawn at a slant. It is there to find out if building is fun. The browser keeps the city. The chain knows nothing of it, it is worth nothing, and its goods are not the goods of the map room. All its numbers are proposals. `page/city-rules.js` holds the rules for homes, goods and time, `page/polis.js` those for borders, laws and trouble, and `page/city-draw.js` draws the picture.

**The name.** The city is called Kocúrkovo. That is the proverbial town in Slovak where everything goes the wrong way round, best known from Ján Chalupka's comedies, the first from 1830. The city here is marked as practice. It stays open while the shared planet grows. Later only its building plan is meant to move to the planet, and that is not built yet.

**The story.** Long ago an empire of painted houses lay in these valleys. The sea took it. Now the water has gone back a little, and a few families put up a camp on the dry land. The surface is Slavic, after the villages of Slovácko. Underneath are the bones of the Greek stories: free cities, their laws, two schools of thought. Beer takes the place of wine.

**Bigger houses.** One plot of the city is one square of the world, and is drawn from 9 by 9 fine squares. They exist only in pictures and cities. The chain, its lands, trips and fights still count in the big squares.

| On the land | Plots | Fine squares |
| --- | --- | --- |
| Road, dike, spikes, stone wall | 1 by 1 | 9 by 9 |
| Well, orchard | 2 by 2 | 18 by 18 |
| Home, toll place, gate tower | 3 by 3 | 27 by 27 |
| Works, granary, shrine, landing place | 4 by 4 | 36 by 36 |
| Field, flax field | 5 by 5 | 45 by 45 |
| Market square, moot under the linden | 6 by 6 | 54 by 54 |
| Ring of masks | 7 by 7 | 63 by 63 |
| Great temple | 10 by 10 | 90 by 90 |

A building needs level ground, and at least half of it the right ground. Near the place that somebody means, it moves up to what stands there already. A city saved before this becomes a new camp, with up to 300 of the goods that still exist.

**The rule of the streets.** It is the Game of Life. A home counts the homes that touch it, corners too, and changes with them. There is no ladder from hut to palace, and nobody has to be sent away for a finer house.

| Homes that touch it | It becomes | People |
| --- | --- | --- |
| None or one | A hut under turf | 3 |
| Two or three | A painted house | 8 |
| Four or more | A crowded house | 5 |

A well that touches a lonely home counts as one neighbour more. An orchard gives a painted house room for two more people. So six homes in a ring around an orchard hold more than a block of four. Signs above the roofs say what is wrong, so nobody has to tell colours apart. Each morning the rule may propose something: a family wants to build where exactly three homes meet, or a lonely one wants to move. The player says yes or no, and a no costs nothing.

**Supply.** A home at most three plots from a road that leads to the market square gets everything. Without a road it gets grain only, if the market square or a granary is near. New people come one at a time, every three hours, or two at a time where a landing place has a road, and only while the store holds food for twelve hours. With less than two hours of food people leave, one at a time, but the last ten always stay, so every city can begin again. The house stays.

**Goods.** Grain, beer, flax, fish, timber, stone, iron, amber and meat are there for everybody. Homes use up the first four. Beer is made from three parts of grain, iron from the dark rock below the mountain. Amber lies on the beach, most of all after high water. Meat comes from wild game at a lodge beside a forest, never from animals that help, strays or the own dog. Flour, bread, boards, tools, fruit and cakes need research first; smoked food needs a smokehouse with meat or fish. After “The watch” there are arms and travel food too. None of the eighteen is a coin.

**From grain to bread.** A mill makes three flour from four grain, a bakehouse three bread from three flour. One bread feeds as much as one and a half grain. Homes eat bread before grain but leave 30 bread to the academy and the sports hall while there is grain. After “Grafting” orchards give fruit, and a bakehouse can bake cakes instead. Makers leave the last 30 grain and 30 timber in the store, a sawmill the last 40 timber, so that nobody goes hungry and building goes on.

**Research.** A village can build an academy beside a road. It learns one of eight steps at a time (`STEPS` in `page/craft.js`): Water wheel, Oven, Saw, Smithing, Grafting, Games, The watch, Maps. A step costs goods and six to twelve hours of the city clock. While they learn, they eat 10 bread a day, or 15 grain. Without it they wait, and nothing is lost. Every city can learn everything, and a ship that founds a city takes the knowledge along. Nothing makes it faster for money.

**Tools and the sports hall.** A smithy makes axes, picks and sickles from iron and boards. While there are some in store, timber yards, quarries, iron works and fields go a quarter faster and wear them. Iron alone speeds nothing up any more. The sports hall uses 12 bread and 6 smoked food a day. Then homes up to 18 plots away are more content and builders work a tenth faster; without the food it is closed.

**The world map.** “World map” in the city shows the whole first planet, 256 × 256 fields of 64 squares each, drawn like the city (`page/world-view.js`, rules in `page/world.js`). The planet is worked out in the browser from the seed with the shared rules of `public/planet-map.js`, so it is the same planet that the chain has, and nothing has to be asked for. Four cities lie on four fixed fields.

- *Fog.* Every field is hidden until somebody has been near it. What was seen once stays on the map, a little darker where nobody looks at the moment. The four cities and the player's own walk in `realm.html` share one map in the browser's store (`dukat-atlas`). Other planets have maps of their own. The fog is a matter of the page alone: the chain answers every question about the land, so it hides nothing from somebody who asks the node.
- *People on the way.* The player chooses a field, who goes and what for: look around, build an outpost, or go to a place that was found (a town, old walls, raiders, game, a high stone). Then the company follows its own program; nobody can steer it or call it back. Ten people are enough for volunteers. Two companies at most are out at one time. They take food for the way there and back, turn round when the bags are empty, and nobody is hurt.
- *Areas.* A city pushes with 5, 1.5 more for each size, and a little for towers, the moot, the shrine, the academy and the temple. An outpost pushes with 4, more with a watchtower, a yard or a shrine beside it. Each push gets weaker by one with every field. The strongest push on a field owns it, so borders move when either side grows, and nobody fights. A town that was visited pushes less, raiders nearby make an area smaller. A field of the area gives a little of what grows there every morning, up to what the store can hold.
- *In the city* a chosen building shows the ground it reaches in gold, with the number of homes on it.

All of this is practice: no coins, nothing on the chain.

**Expeditions.** After “The watch” an armoury makes arms from iron and boards, a provisions house packs travel food from bread and smoked food, and a training yard turns people of the city into units of five: scouts, spear guards or riders. A unit costs arms and one to three days of training, in which the yard uses 10 bread and 5 smoked food a day. A city can have one unit for every 25 people, six at most. At home they work like everybody else, and healthy spear guards keep raiders away from the stores. The player chooses one of four places (`PLACES` in `page/journey.js`), who goes, spare food and one order: turn back early, play it safe, or go on to the goal. After that the company follows its own program. Nobody can steer it, call it back or make it faster, and the same trip goes the same way after loading. Storms ask how well it finds the way, wolves and raiders how well it holds. Before it leaves, the page shows how strong it is, what the place asks for and everything the place holds, so nothing is a surprise box. Who goes on boldly brings a third more if all goes well. If a fight goes badly, a third of the load is lost, people are hurt, and a unit may stay behind in a village that made it welcome, so it has to be trained again. Food and gifts that were not needed come home. Nobody dies, no animal is killed and no village is robbed: hurt people rest at home for two days, and two of the places take a gift. The company can be seen on its way through the city, and its story stands under “Expeditions”.

Spare grain goes along first: what lies above half of the store, three pieces for one travel food (`SPARE_GRAIN` in `page/balance.js`). Travel food makes up the rest. When the store is nine tenths full, Pip and the box of the stores say that a company can take some along.

**Twelve guests.** The animals of the Chinese zodiac come to a town by themselves, in the order of the old race, at most one every two days, and only once the place that each likes is there (`page/guests.js`, models in `page/zodiac.js`). They are preprogrammed: nobody steers, catches, owns or buys them. A press on one gives a true and useful hint, such as the good that runs out first, or the trouble that comes in two days. A year of the city has 28 days and belongs to one animal, the first to the rat, and brings a small gift: stores, fields or builders are a tenth better, or wolves stay away. When all twelve are here, a ring of small wooden figures stands beside the moot. The places, characters and gifts are made up for the game, the race is the old tale. There is no fortune telling and no luck in it.

**Spirit animal.** At the first start the game asks for the birth date (`page/soul.js`). It works out the animal and the element, wood, fire, earth, metal or water, by the first day of the Chinese year, and whether the player is 18 or older, because this game is for adults, and then forgets the date: it is neither saved nor sent. The player takes that animal, chooses another of the twelve, or lets chance pick one. The rabbit can go as a cat, as in Vietnam. A player can also say that they are 18 or older and choose without a date, or go on without an animal. Who plays as an animal wears its costume, with a scarf in the colour of the element, and its gift counts in every year of the city. With the animal of the own year every home is also 3 more content (`OWN` in `page/balance.js`). No code for friends contains any of this. What somebody types is not checked, so this is a statement and no proof of age. A wallet can record the animal and the element on the chain ([the main profile](PLAYER-PROFILE.md)).

**Balance.** `page/balance.js` holds the pace: the sizes, what each work wins and makes, what a land is good at, newcomers, repairs, idle hands, the weight of a trouble, feasts, the parts of the temple, the cart from the world and the council. Costs of buildings stand in `KINDS` (`page/city-rules.js`), of crafts in `STEPS` and `LEFT` (`page/craft.js`), of expeditions in `UNITS`, `PLACES`, `FOOD` and `PACK` (`page/journey.js`), and what a wish of the council asks in `WANTED` (`page/council.js`). `node scripts/try-city.mjs [days] [land] [law] [spirit animal] [stays]` lets a player do nothing but what Pip says, on every coast, and prints the day of each step. At the calm pace a day is 96 seconds, and the temple is meant to stand after about an hour of play. `test/city-balance.test.js` keeps the results: whoever follows Pip becomes a town on every coast, and nobody goes hungry.

**Animals.** They are friends, not tools. Where a work goes on for a while, an animal joins: an ox, a horse, a goat, an otter, a hare, a raven or an owl. The work goes a fifth faster. The first one comes on the first day.

**Carrying.** Goods count once they are in the market square or a granary. An ox cart on a road carries 12 and goes three times as fast as a worker across the grass, who carries 6. Slopes, forest, rock and every step up or down take longer on foot.

**Borders.** Spikes keep wolves out. A stone wall keeps everybody out. A gate tower stands across a road and may take the place of a piece of wall; its gate closes with a press. A ring with one gap keeps nobody out, and the page says how many homes can be reached. Spikes and walls need a little timber and stone every day. A toll place counts when there is no free way around it. The player picks no toll, a fair one in iron or a high one in amber, and with a high one half of the travellers stay away.

**One trouble a week.** High water, wolves, raiders, dry wind or a quarrel at the well, announced a day before, and none in the first days. Each has at least two good answers: prepare for it, or let it come and pay a little. A ring, a well, a moot or a dike from slope to slope is an answer that lasts. Nothing burns down, nobody dies, and nothing happens while the page is closed.

**High water.** A press shows where it reaches. It comes over the beach and the low ground, never over the slopes. A dike without a gap holds it.

**Laws.** From a village on, the people want a law, and it can change every 14 days, under the middle way every 7.

| Law | Better | Worse |
| --- | --- | --- |
| Of the full store (Stoic) | Stores hold half as much again, bad days weigh less, and a trouble well met makes everybody proud | Building takes longer |
| Of the light bag (Cynic) | People use up a quarter less, building is faster, and a home that is taken away gives everything back | Smaller stores, a little less work done |
| Of the middle way | A little of both, and the next law can come after a week | Nothing very much |

Each law also has one deed that only it can do, once a week (`page/deeds.js`, the button is under **The law**). The Stoic opens the store to a neighbour in need: it takes 40 grain, homes are proud of it for two days, and the nearest town that nobody has visited yet comes onto the map and makes room at the border. The Cynic holds a feast for a day without goods. The middle law invites both advisers, and people work a tenth more for two days. A player who does only what Pip says has the great temple, on average over the four lands, after 28 to 30 days under each of the three laws, so none of them is clearly best.

**A mosaic of your own world.** In the menu, or on the card of the market square, one of the player's grown worlds can be laid in stone there (`page/mosaic.js`). Its 26 by 26 stones are the liveliest part of a small board, or a wide board seen from far away: blue for the owner's squares, gold for Pip's, red for those of the people who grew it. The page asks the chain for the worlds of the connected wallet and offers only those, also from “Lay it in your city” on the page of the game. The city keeps the stones, so the mosaic stays without the chain. It is there to be looked at and changes no rule and nothing on the chain. An example is there for a city without a wallet. A code for a visit does not carry the mosaic.

Two people give advice at a few moments: Dobrava, who thinks like a Stoic, and Kubo, who thinks like a Cynic. Each says one sentence, once. Neither is right or wrong, and nothing is scored. Once per size of the city the people say what they think of their mayor, praise and what they miss. A sign over the map waits until the player looks. It costs nothing, and the book of the city keeps it.

**Citizens with a name.** From ten people on, somebody with a name moves in now and then: Bohuš, Milka, Radim, ten in all, in an order that differs from city to city. Each has a character, a wish that suits them, friends, and others they don't get on with. About every ten hours of the city one of them decides what to do next: ask for something, remind, thank, bring friends along, lend a hand, hold a small feast, make a friend, quarrel, make peace, speak up for somebody, grumble, leave or come back. Only moves that make sense at that moment are on the menu, and nobody does the same thing again and again. The player answers in a few words. A wish that comes true brings a small gift or new neighbours, and somebody glad to live here helps more. A promise makes the wish count double. Silence costs nothing, and only unhappy people leave.

Who picks the move? The seed of the city, so the same city has the same life. If a Pip runs on this computer, his language model picks from the same menu and finds the words, through the same door as the patron gods (`docs/WORLD-DOORS.md`). The page then says whose words they are. The game's own rules decide what a move does, and only the game's own sentences are remembered, never the model's. The city is for trying and the chain knows nothing of it, so here a decision may change something. The rules are in `page/folk.js`.

**Stray dogs and cats.** They live only in cities and towns, never in the open country. Every city has one of each from the first camp on, and one pair more for every 45 people, up to six pairs. They belong to nobody and do what they like: sleep in the sun, chase and tease each other, follow somebody through the streets, or carry off a fish. When the player walks, the dog may come along. A press on one says what it is up to, and so does the list of the city. The animals in the picture are only to look at (`page/strays.js`), and the saved city knows nothing of them. In a paused city, or with movement turned off, they stay where they are. The player's figure has a dog of its own with a red collar. It follows on the walk, sits down when the figure stops, and falls asleep if that takes long. Six colours are free to choose from, and the choice is saved apart from the city.

**Mischief.** From a village on, something falls over now and then by day (`page/mischief.js`). A stall on its side takes 3 from the content of every home for 5 hours. A cat takes three fish. A game in the street makes works with a cart do a tenth less for 4 hours. An hour brings mischief with a chance of 20 in 1,000 for each pair. A well for every 60 people takes a third off that, and a moot another third. There are two good answers. The player's own dog ends it at once, brings two of the fish back, and keeps the city quiet for a day. Or it ends by itself, and a cat leaves four fish, four flax or one amber. No animal is hurt, nothing is destroyed, and the same city always tells the same story. All numbers are first proposals.

**The Dog and the Cat.** Order and chaos are two characters, and the player hears them only through Pip, who puts on a costume. A press on a stray calls him, and so does mischief. All they say, and the story of how it all began, stands in `page/lines.js`, which is the one source of these lines. Each has a voice, a moment and a number that is never used again. The story and the two characters are made up for the game and are no old folklore. The page decides who speaks. A Pip on the same computer may pick one of the written lines through `POST /scene`; any words of his own are ignored, and without him the lines come one after another. “Be quiet” closes the window, and a setting turns the voices off.

**Roles.** In each city the player can be mayor, ferryman, puzzle master, cat catcher or judge (`page/roles.js`), and change at any moment. A role shows in the hand of the figure and has a few tasks and a title. What was done counts in every role. A title belongs to the city, is worth nothing and changes no rule. The cat that took the fish runs away twice before she lets go of it, and nobody hurts her. A judge hears a small quarrel between two people with a name, one a day at most. No answer is wrong, and some end with a handshake.

**Your own figure.** The player is the mayor and can walk through the city. A press on the face beside the small map begins the walk, a press on a place or a building shows the figure where to go, and it finds the way, faster on roads. The arrow keys walk along the streets. Walls, spikes, the sea and closed gates stop it. Whoever lives or works beside it says a line, homes with a named citizen can be visited, and at night it carries a lantern. In the menu, under **Your figure**, are skin, hair, beard, clothes and hat, all made for this game. Everything is free from the first minute, none of it can be bought or sold, and none of it changes a rule. There are no photos. The look lies in this browser apart from the city (`page/looks.js`), because one figure is meant to be mayor of several cities. The walk itself is not saved and changes nothing (`page/mayor.js`).

**Four lands.** One mayor can have a city on each of four lands (`LANDS` in `page/city-rules.js`). Lipina is where everybody begins and has a little of everything. Jantarina has wide beaches and much amber, but low ground and hardly any iron. Medvedia has iron mountains and a deep forest, but little good soil. Sokolina is a headland with the sea on two sides. A finished landing place with a road sends the first ship. It takes 120 grain, 160 timber and 90 stone, exactly what the new camp then has in its store. Once a day a boat carries 40 of one good from a city with a landing place to another own one. No time goes by in a city while the player is away from it, so nothing there can go wrong. Each city is saved by itself in this browser.

**Visits.** In the menu, under **Visits**, the player gives the city away as a short code or a file. A friend who opens it walks through it as a guest: the buildings stand as they were, only the sun moves, and the figure of its mayor waits at the market square. A guest can build, swap or change nothing, and the own city waits meanwhile. One flower or one line may stay behind. That is a code too, and it fits only the city it was made in. The mayor pastes it, sees who it is from by the figure, and can take it away again. A city holds 24 gifts. The page sends nothing by itself.

A code holds numbers only: places, kinds, a few signs such as “under repair”, which citizens live where, and the looks of the figure. Goods, talks, the book of the city, the lines of other guests and names stay at home. `page/visit.js` builds the visited city anew from those numbers. One number out of range, a house in the sea or on another house, an unknown word or a code that unpacks to more than 250,000 characters refuses the whole code. All that people say on a visit is written in the game. The line of a guest is the only text that gets in: up to 80 letters, without hidden signs, shown as plain text.

**Turning back.** A company told to turn back at the first trouble brings its food and gift home, picks a little fruit and can try again at once. A bold trip pays most, but even a strong company loses a unit in about one of ten trips over the pass.

**After the temple.** While a large city waits, Pip proposes something that can be done again: a trip, a visit to an animal of the year, a talk, a swap, training, a feast or a walk. Each rests for some days after it was done, the crowded home for a week. Nothing is lost by leaving them. The list is `chores` in `page/city-view.js`.

**Travellers.** At a landing place with a road to the market square they swap goods for goods, never for coins, three times a day at most. A fifth of the worth stays with them. A feast takes 40 beer for up to 90 people, and more for more. For a day every home feels as if it had good neighbours. A great feast, after “Grafting”, takes 60 cakes, 40 beer and 30 smoked food and lasts three days.

**Growing.** Camp, village with 30 people, town with 90 and two crafts, stronghold with 180 and four crafts. The city hall shows both conditions. A size that was reached stays, whatever happens later. Each step opens buildings and adds a team of builders. A home takes 45 minutes, the great temple two days. On this page time can run faster. Twenty-one goals bring a gift in goods, once each and in no hurry.

**The great temple** is built in three parts: the stone foot, posts and walls, the high roof. Each part takes stone, boards, tools or amber, and is paid when it begins. The picture grows with it. A temple that was begun before there were parts is finished without paying again.

**Upkeep.** From a village on, homes and works take a little timber and stone each morning. The last 20 of each stay with the builders. If something is missing, everything looks worn and works do a tenth less until it is there. Nothing falls down. When more than a quarter of the people have no work, that weighs on every home, and Pip names a work that helps. A maker stops when there is enough of its good in store.

**The council.** Every stronghold has a council (`page/council.js`). It names three works for the common good, one that Dobrava likes, one that Kubo likes and one more, and the player picks one or none. A wish has no end date and costs nothing to leave. For somebody who follows Pip each takes about three to nine days (`node scripts/try-city.mjs 60 1 mixed wishes` measures them): goods leave in four loads, one a day at most, and other wishes ask for something on several days. When it comes true, a banner, a carved post, a lantern or a wreath stands on the market square for everybody to see, and the book of the city keeps it. It never brings coins or anything by chance. It meets every seven days, or on the morning after a wish that took longer. Pip names the next real step for a wish that was picked.

**Market day.** Once a week, and a second time in a week when the store is still more than nine tenths full, neighbours take the grain above two fifths of the store (`page/fair.js`) and leave one of four decorations on the market square. It is never coins, goods or luck, and a city with nothing to spare loses nothing.

**Waiting.** While a camp or a village can only wait, Pip proposes something small, once each: say hello to the first people, take a walk, choose a role, look at the stores. It is never a duty, and nothing depends on it.

**A cart from the world.** Wood and stone that are left when a player comes home from a trip go to the city as practice goods (`page/haul.js`): 10 timber or 10 stone for a piece, 60 in all, one cart a day. The browser carries them over. The chain knows nothing of it, and the city gives nothing back to the world.

**Getting started.** Pip suggests one thing at a time. Press the first tip to see a field on fertile soil. The card shows the cost. Pick another place if you like, then press **Build here** or close the card to spend nothing. Next comes the road from there to the market square, which Pip draws whole and one press builds. Then timber, stone and three homes that close a ring, with room for an orchard inside. Press × beside the tip to put it away and **Tip** to see it again. The city remembers this choice with the other settings.

**The screen.** The picture fills the screen. The slim bar holds the menu, the council under the linden, goals and speed of time. Press the goods just below it to open **Stores** for quantities, room and estimated hourly changes. Buildings are below in six groups. Draw roads, walls and dikes by moving along. The menu leads to the other pages, settings, citizens and a list of buildings. Logging out stops the pages opening Keplr by themselves. Starting over asks before replacing the city.

**The year.** Spring, summer, autumn and winter each last seven days on the city clock. Trees, fields, roofs and the light change with the season. Switch off **Day and night** in Settings for steady daylight. The seasons affect only the picture.

**The view.** It turns to four sides, and the compass shows where north is. North is up at first, and a press on the compass goes back to it. There are five distances, three slants and a mini map. With the map in focus, use the arrows to move, Enter to build, Escape to put a building down and P to pause or resume. Reduced motion stops animation, including construction effects. The clock still runs until paused.

**The models.** Buildings, animals and trees are made of small blocks: `page/blocks.js` draws them, `page/slavic.js`, `page/slavic-works.js` and `page/slavic-crafts.js` hold the plans. Each is drawn once for a zoom and a side, then kept. New ones are drawn a few at a time, so the picture never waits for all of them.

**Checking.** `node --test test/city-*.test.js test/slavic-works.test.js` covers the rules, borders, citizens, display logic and models. With Playwright and `CHROMIUM_PATH` set, run `node scripts/check-city.cjs pictures 390x844` for one size. The other sizes are `320x640`, `568x320` and `1280x800`. Omit the size for all four. It uses sample cities and checks both themes at a 20 px root size, reduced motion, keyboard placement, overflow, target sizes, idle drawing and frame time.

## What the chain does

`dukat-wallet`, next to the node, is the live game. It moves the enemies and writes a log of what the player did, usually 150 to 200 bytes. When the player hands it in with Keplr, every validator plays the log again and comes to the same end, or refuses it. Whoever is first gets a land or an animal.

`dukat-wallet` also writes each wallet's newest trip and voyage into its own folder (`trips/`, `voyages/`), at most two seconds behind. When it stops and starts again, it plays that log and the player goes on from there. A trip from a sealed place holds that place's secret, and the files hold no other. A walk without a wallet is not written down.

| Message | What it does |
| --- | --- |
| `MsgSetOut` | Seals a wish to be set down by chance. The next block draws the place |
| `MsgWalkHidden` | Goes on from a hidden start with a proof that shows neither the way nor its end |
| `MsgTakeFind` | Puts what lies beside a wallet on its hidden way into its secret store, with a proof that shows neither the place nor the good |
| `MsgOpenStore` | Brings goods out of the secret store, with a proof that they were in it |
| `MsgAskProof` | Asks the computer of a validator for the proof of such a walk, sealed for it |
| `MsgDropProof` | Takes that wish and its price back when no proof came for ten minutes |
| `MsgOfferProofs`, `MsgHandProof` | A validator's computer gives its key for sealed walks, and hands in a proof |
| `MsgTrip` | Plays a trip again and makes its NFTs |
| `MsgCollect` | Brings the harvest of own and conquered lands into the store |
| `MsgBuild` | Builds on an own land, or makes a building one size bigger |
| `MsgDrill` | Adds sworn guards to an own land, or changes how they stand |
| `MsgShowOrders` | Opens the sealed formation of a camp whose owner was challenged |
| `MsgBanner` | Raises the red banner over an own land for a week |
| `MsgChallenge` | Sets a stake aside, fixes the defence and opens the hour for an attack |
| `MsgPatron` | Chooses the player's god on a planet, once in each age |
| `MsgHelpBridge` | Takes one of the three roles in this age's bridge. The third finishes it |
| `MsgLeaveBridge` | Gives the role up and takes the goods back, until the bridge stands |
| `MsgGiveLand`, `MsgGiveAnimal` | Give an NFT to somebody else |
| `MsgAskPlanet` | Sets a fee aside and keeps the finished board, so that the owner can look for its planet |
| `MsgDropPlanet` | Stops that and gives the fee back |
| `MsgFindPlanet` | Hands in a number. If it is an answer, the planet opens. Only the owner of the game can |
| `MsgJoinMap` | Names a finished board's planet and asks for three places on the [map](JOINED-MAP.md) |
| `MsgTakePlace` | Takes one of the three |
| `MsgMoveOn` | Makes a planet the player's base, once all eight around the last one are conquered |
| `MsgSaveCity` | Plays the moves in a land's [city](CITY-ON-CHAIN.md) again and keeps what comes out |
| `MsgKeepSpirit` | Records the wallet's spirit animal in its [main profile](PLAYER-PROFILE.md) |

While the Senate or the Assembly has paused the game, trips, harvests, buildings, drills, banners, challenges, planets and help for a bridge wait. Giving an NFT away, leaving a bridge and taking a planet's fee back still work.

An NFT keeps its story: who found it and when, how many trips it was on, how many enemies were beaten and how far it went.

Walking is free. Each new NFT costs 0.01 dukát, and a camp from a trip 0.2, 0.4, 0.8 and 1.6. Half is burned, and half goes to [Pip's purse](PAYMENTS-IN-WORLDS.md). The network's fee comes on top. Playing pays no coins, and there is nothing to bet on.

**Never for coins.** Lands, animals and ships are never sold. The chain has no message for it, the pages show no price, and nothing is ranked by worth. Players give them to each other, and later swap one for another.

A usual trip takes about 1.4 million gas and 40 to 60 milliseconds to play again. Gas is taken before the work, so nobody can make the validators work for nothing.

## Test it

```sh
cd tools/dukat-chain
go test ./realm                          # the world, the ages, the puzzles, the monsters, false logs, a fall
go test ./app -run 'ATrip|AHarvest|ARival|AGod' # NFTs, fees, limits, giving, a sea that rises, attacks, gods and labours
go test ./app -run ChanceSets             # a sealed place, its secret, the first camp's price
go test ./app -run ItsPlanet              # a finished game, the search, the first land, where the fee goes
go test ./rehearse -run TheBigWorld      # a real node and the page, from a temple to the NFT
go test ./rehearse -run ItsPlanet        # the same, from a finished game to a trip on its planet
go test ./rehearse -run CrossesTheOcean  # a ship, there and back, on a dukatd whose harvest days last a second
```

`go test ./app -run ABridge` and `go test ./rehearse -run ThreeWallets` build a bridge with three wallets, and show that one alone and one without a vote cannot. `node scripts/check-worlds.cjs pictures` also plays its forms and walks over it in a browser.

`TestTheWorldIsTheSameFromEverywhere` holds a sum of two lands. If it fails, the world that people know has changed. A running chain must never get that.

## Known limits

- A program can play instead of a person. The chain sees only that a trip was possible, not who walked it. The tests do exactly that. So a trip earns no coins, and the number of lands is small.
- A program also fights better than a person. The tests beat a middling defence with one. The peace and the limit of one conquest hold it back.
- One person with two wallets can challenge themselves. It moves goods from one wallet to the other, a week's harvest at most each time.
- The live game is on the player's own node. Players do not see each other yet, and nobody knows that a land is taken until the trip is handed in or the page is loaded again.
- A trip goes on after `dukat-wallet` was stopped and started again, but the last two seconds before the stop can be lost. A walk without a wallet is not written down, so that one is gone.
- The sea may rise by one step during a trip. The chain still takes that trip until the sea rises again.
- A trip says on which day it began, and the chain knows Beep's ideas of the last 14 days. A changed program could name another of these days and get two pieces of wood that way.
- The first trip on a planet after a node starts takes up to a second longer, because the node looks for the lairs once.
- Three wallets are not always three people. Whoever has several members' wallets can build a bridge with them.
- The first look at a planet in a new age takes up to a second longer, because the program looks for the bridge's place once.
- The monsters were beaten by a program. Nobody knows yet how hard they are for a person.
- Every planet stays on the chain for good. It takes about 8 kilobytes for the board, and 0.01 dukát at least.
- It needs a new chain. A chain that already runs does not have this module.
- Tried with a stand-in for Keplr, not with the real extension.

## Not there yet

Chosen, and not built: swaps with a daily limit, seasons, and laying a grown world on a land of one's choice.
