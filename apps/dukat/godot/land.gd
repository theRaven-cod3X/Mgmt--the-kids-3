# A land from the dukát desktop app, for Godot 4. docs/LANDS.md describes the file.
#
#   var land := Land.open("res://land-pip-128.json")
#   if land.tile_at(3, 4) == Land.Tile.GRASS: ...
class_name Land
extends RefCounted

enum Tile { DEEP_SEA, SEA, SAND, GRASS, FOREST, SWAMP, ROCK, SNOW }

const VERSION := 1

var seed_text: String
var side: int
var sea_level: int
## A dry square on the biggest piece of land, to begin on.
var start: Vector2i
var tiles: PackedByteArray
var heights: PackedByteArray
var life: PackedByteArray


## Reads a saved land. Gives null, and says why in the console, if the file is not one.
static func open(path: String) -> Land:
	var file: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	if not file is Dictionary or file.get("format") != "dukat-land" or int(file.get("version", 0)) != VERSION:
		push_error("%s is no land of version %d" % [path, VERSION])
		return null
	var land := Land.new()
	land.seed_text = file.seed
	land.side = int(file.side)
	land.sea_level = int(file.sea_level)
	land.start = Vector2i(int(file.start[0]), int(file.start[1]))
	land.tiles = Marshalls.base64_to_raw(file.tiles)
	land.heights = Marshalls.base64_to_raw(file.heights)
	land.life = Marshalls.base64_to_raw(file.life)
	for layer: PackedByteArray in [land.tiles, land.heights, land.life]:
		if layer.size() != land.side * land.side:
			push_error("%s is damaged" % path)
			return null
	return land


## Where a square is in the three lists. The land has no edges, so every x and y is on it.
func index(x: int, y: int) -> int:
	return posmod(y, side) * side + posmod(x, side)


func tile_at(x: int, y: int) -> Tile:
	return tiles[index(x, y)] as Tile


## From 0 to 255. Below sea_level is water.
func height_at(x: int, y: int) -> int:
	return heights[index(x, y)]


func is_water(x: int, y: int) -> bool:
	return height_at(x, y) < sea_level


## Something lives here: a place for a coin, a tree or a creature.
func is_alive(x: int, y: int) -> bool:
	return life[index(x, y)] == 1
