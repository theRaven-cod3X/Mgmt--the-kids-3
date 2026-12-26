# One map for all planets

Every planet lies on one map of squares, side by side, with Slovjacko in the middle. **Today this is a practice map**: the page `map.html` of `dukat-wallet page`, with players who are made up. Nothing of it goes to the chain yet. The rule is in [`public/planet-atlas.js`](../public/planet-atlas.js), the cube in [`public/planet-cube.js`](../public/planet-cube.js).

## Who lies where

- **A planet joins when its board is finished**, 16,384 squares each way. It keeps its place for good.
- **Three places are offered, and its owner picks one.** *Home* lies beside a player's planet in the nearer half of the map, *Frontier* beside one in the farther half, and *Middle* beside a planet that nobody owns. If no such place is free, the middle one is a place that brings a common planet to life right beside it.
- **Three planets around a gap** make a common planet there, which nobody owns.
- **Another planet of the same owner** is offered up to three free sides of those they have.
- **Only a ship crosses** from one planet to the next. If nobody has been where it goes, it finds a common planet there.

For these rules a place has four sides, and corners don't count. The offer follows from the map and one line of text, in whole numbers. On the chain that will be the hash of the block after the request.

## Eight around you

A player stands on a base, at first their own planet, and sees only the eight places around it, corners too. Everything else is dark.

- **Conquering a place** means to sail there, beat the guards of one land and build a camp. Then the player's flag stands there. The planet stays with its owner, and nothing is taken from anybody. On the practice map one press does it.
- **Open sea** has to be sailed first, and then there is a common planet to conquer. A corner is two crossings away.
- **With all eight conquered** the player may move on to one of them. It becomes the base, and the places around it come out of the dark. Three of them are new if it lies to the side, and five at a corner. What was seen before stays on the map.

## The cube

From far away a planet is a cube with round edges, full of ocean. It shows the planet in front and its four neighbours on the sides. An empty place is open sea, and so is the back, because a planet has four neighbours and not five.

## What was measured

A program let made-up players join who pick evenly among their three places. With 100 of them, about 33 common planets were born, and with 1,000 about 430. In fewer than 1 of 100 offers no middle place was there, and a second *Home* took its turn. The average planet of 1,000 was 18 crossings from the middle.

## Not there yet

The chain's part, the voyage itself on this map, and names that are kept anywhere but in the browser. Nobody but its makers has tried the map.
