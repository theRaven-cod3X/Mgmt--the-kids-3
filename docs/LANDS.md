# Lands

The desktop app's **World maker** grows a land out of Conway's Game of Life and saves it as a file that a game can read. The engine is [`apps/dukat/src-tauri/src/land.rs`](../apps/dukat/src-tauri/src/land.rs). Nothing about it goes to the chain. The chain has a [big world](REALM.md) of its own, with the same kinds of ground.

## How a land is made

A land needs three things: a seed of 1 to 100 letters, a side of 64, 128 or 256 squares, and a shape (`islands`, `mainland` or `highlands`).

1. The seed fills several boards by chance, from 8 or 16 squares wide up to half the side of the land.
2. Each board lives for 16 generations. Squares that were often alive become high.
3. The boards are laid on top of each other, the small ones strongest. They give the shape of the coasts, and the big ones the detail.
4. The squares are ranked, so every shape has its own share of water, whatever the seed.
5. Three more boards say where it rains, and with that where forests and swamps are.
6. One last board as big as the land lives for 200 generations. What is still alive on sand, grass, forest or swamp lives on the land.

All of it is counted in whole numbers, so a seed gives the same land on every computer. A world on the chain has a land too: **Show it in World maker** takes the world's ID as the seed.

## A planet

The biggest size, 16,384 squares wide, is a whole planet with 3 to 8 continents and oceans between them. It follows the rules of the chain's [big world](REALM.md) in its first age, so the seed `Pip` gives the first planet of a new chain. The window works it out with [`planet-map.js`](../public/planet-map.js), the same file that shows a planet on the website, and never holds more than the piece on the map. *Another one* looks for a seed with few or many continents that lie far apart.

A planet does not go into one file. **Save this map for Godot** saves the piece that is on the map, 256 points wide. Look closer first, down to single squares, to save the ground of one land.

## The file

`land-pip-128.json` is JSON:

| Field | What it is |
| --- | --- |
| `format`, `version` | `dukat-land` and `1`. If the lands of old seeds change, the version goes up |
| `seed`, `side`, `kind` | What the land is made from |
| `wraps` | `true`: the left edge meets the right one, and the top meets the bottom. `false` for a piece of a planet, which has edges |
| `sea_level` | Heights below this are under water |
| `tile_names` | The names of the tiles 0 to 7: deep sea, sea, sand, grass, forest, swamp, rock, snow |
| `tiles` | The tile of each square |
| `heights` | The height of each square, 0 to 255 |
| `life` | 1 where something lives, otherwise 0. A piece of a planet has only 0 |
| `start` | `[x, y]`: a dry square on the biggest piece of land, near the middle |
| `islands` | How many separate pieces of land there are |
| `planet` | Only for a piece of a planet, whose `kind` is `planet`: `side` of the planet, the corner `x` and `y` of the piece, and `step`, how many squares lie between two of its points (64, 16, 4 or 1) |

`tiles`, `heights` and `life` hold one byte for each square as base64, row by row from the top left. The square at x, y is byte `y * side + x`.

## In Godot 4

Copy the land and [`land.gd`](../apps/dukat/godot/land.gd) into your project:

```gdscript
var land := Land.open("res://land-pip-128.json")
var begin := land.start
if land.tile_at(begin.x + 1, begin.y) == Land.Tile.FOREST:
	print("Trees to the right, at height ", land.height_at(begin.x + 1, begin.y))
```

`is_water` and `is_alive` tell the rest. Tried with Godot 4.5.1. There is no game yet, only this door to one.
