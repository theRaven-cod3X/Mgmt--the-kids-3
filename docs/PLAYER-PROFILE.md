# A player's profile on the chain

This is a plan. Nothing of it is built, and it needs an upgrade by vote of its own.

## What it is

One NFT for each player that shows the soul animal, which the game works out from the birth date (`page/soul.js`). Apps can draw a picture from it. It can't be sold or given away, because it says something about one person, and badges about a person must not become goods.

## What it holds

| Field | Meaning |
| --- | --- |
| `owner` | The address, one profile each |
| `animal` | 1 to 12, in the order of the race, from the rat to the pig |
| `height` | The block in which it was made |

There is no birth date, no year, no age group and no sign that somebody is an adult. The chain can't check any of it, and it can't erase what was once written.

## What the player is told before signing

- The profile is public. Everybody can see that this address chose this animal.
- The animal comes back every twelve years. Together with other facts it can hint at an age.
- Taking the profile away hides it from now on. Old blocks still contain it.
- Nobody needs it. The game, the costume and the gift work the same without it.

## What the chain needs

1. A message `MsgSetProfile { owner, animal }`, signed by the owner. A second one replaces the first. Anything outside 1 to 12 is refused.
2. A message `MsgRemoveProfile { owner }`.
3. A query for one address. No query lists all players with one animal, although anybody with the blocks could work that out.
4. A place in the genesis export and in `workshop carry`, and a step in the upgrade that adds the new store.
5. The fee of an ordinary message. Making a profile gives no coins, no votes and no rank.
6. The wallet explains the message in plain words before it signs, in the terminal, in the app and for Keplr.

## What the game reads from it

Only the animal, and only to save the player from typing the birth date again on a new device. The gift in the practice city never depends on the chain. The question whether somebody is 18 or older stays on the device and is asked there again.
