# A wallet's main profile on the chain

Its first part is built: the spirit animal (`tools/dukat-chain/realm/spirit.go`). The picture, the NFT around it and everything else that a profile may hold one day are a plan.

## The spirit animal

The game in the browser asks for the birth date (`page/soul.js`). It works out the animal and the element of that year in the Chinese calendar and whether the player is 18 or older, and forgets the date. The player takes that animal, any other of the twelve, or lets chance pick one. Whoever wants to can then record the choice in the profile of their wallet.

| Field | Meaning |
| --- | --- |
| `animal` | One of the twelve, from `rat` to `pig` |
| `element` | `wood`, `fire`, `earth`, `metal` or `water`, of the year in which the player was born. Empty if they gave no date |
| `own` | The player says that it is the animal of that year |

There is no field for a birth date, and the chain refuses any other word in these. That the rabbit goes about as a cat, as in Vietnam, is only a look and stays in the browser.

- `MsgKeepSpirit { owner, spirit }` is signed by the wallet and costs a groš, also to change it. Half goes to the validators' purse and half is burned, like the fee of an NFT.
- The query `Spirit` answers for one address.
- It belongs to the wallet and can't be sold or given away, because it says something about one person. It gives no coins, no votes and no rank.

## What the player is told before signing

- Everybody can see that this wallet plays as this animal.
- An animal and its element come back together only every sixty years. Marked as the own one, they tell in which Chinese year the player was born, and the page names that year.
- What was once written can't be erased. A change hides the old choice from the query, and old blocks still contain it.
- Nobody needs it. The costume and the gifts in the practice city work the same without it.

## What the game reads from it

A city on the chain takes in the animal of its owner a few days of the city after a save, and from then on its gift counts there in every year. The animal of the own year also makes every home 3 more content, the same for all twelve. The chain can't check whose year it is, so this is worth only a little and never coins. Whether somebody is 18 or older stays on the device.

## What a full profile still needs

1. The NFT with its picture, drawn from the record, one for each wallet. It should take in the record `Spirit` as it is, under the same address.
2. A message that takes the record away.
3. A place in `workshop carry` for a chain that carries its state to a new one.
