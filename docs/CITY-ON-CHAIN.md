# The city on the chain

The owner of a land can build a Slovak city on it (`tools/dukat-chain/realm/town.go`). The browser plays it at once, and the chain has the last word. In the city's page, under “Your cities”, “Show my lands” lists the lands of a wallet. The four practice cities stay in the browser and need no wallet.

**Nothing is believed.** The page writes down each move with the time that went by before it (`page/moves.js`). A save hands in this log, `MsgSaveCity { owner, planet, land, number, log }`. Every validator plays it again by the same rules (`realm/city`) and keeps what comes out. A log with a move that was not possible is refused as a whole.

**What costs a groš.** Each save. Whatever is built, made bigger or taken away must be the last thing in a log, and alone, so each building is a transaction of its own that a block takes in. A piece of road or wall drawn in one go counts as one. Everything else, such as research, expeditions and feasts, goes along with the next save. One save holds at most ten days of the city.

**The page** (`page/chain-room.js`) never waits for a block. Each building goes in as a transaction of its own, in the order of the player, and the city plays on. The button on the picture says how many steps are on their way. If the chain refuses one, the page goes back to the city before it, with everything that was played after it, and says so. If the wallet says no, the player tries again or takes the building back. If it is not clear whether a block has a step, the page looks before it sends anything twice. At most twenty steps wait at once. What comes after the last save stays in the browser. If the chain has a newer city, that one counts. `node scripts/check-lands.cjs` tries all this with a stand-in for the chain.

**One signature a day** (`cmd/dukat-wallet/mayors.go`). With the first step the wallet also lets a new key on this computer hand in the next ones. That key lies open in the wallet's folder, under `cities`, and holds no coins. For 24 hours it may send `MsgSaveCity` for this wallet and spend up to 0.2 DUKT of the wallet's coins on network fees, and nothing else. Whoever takes the key could only save cities at a groš each until the day is over. No code of ours guards this: it is `x/authz` and `x/feegrant` of the Cosmos SDK 0.55.2 (Apache 2.0), unchanged.

**The ground** follows from the world alone (`realm/city/land.go`). It is the land around the camp, three squares for each plot. Where it lacks room or soil it is completed, so that a great temple can stand on every land.

**Chance.** Visitors, troubles and weather come from a number. A save draws a new one from its block, if none is waiting already. It counts from a midnight on that is three to four days of the city later, and until then the old one does (`Turn` in `realm/city/city.go`). So the page can play on before the block is there, and still come to the same city. It stands still only if that midnight comes and no block has answered yet. Nobody can save again and again until a number suits.

**A city belongs to its land** and goes along when the land is given away. The spirit animal of its owner joins with each new number ([the main profile](PLAYER-PROFILE.md)).

**Equal in every digit.** The page is JavaScript and the chain is Go. Both use the same IEEE fractions, and Go rounds each product by itself (`x` in `realm/city`), because some processors would otherwise join two steps into one. `realm/city/tables.json` holds the numbers and `testdata/logs.json` whole games. After a change of a rule or a number run `node scripts/city-tables.mjs` and `node scripts/city-logs.mjs`. `test/city-chain.test.js` and `go test ./realm/city` play the games in both languages.

**The work of a save** is charged as gas before it is done. Ten days of a big city take 1 to 5 million of the 40 million gas in a block.

**The room.** City saves belong to the Groš room, like trips and hidden walks. The land under a city belongs to the Dukát room.
