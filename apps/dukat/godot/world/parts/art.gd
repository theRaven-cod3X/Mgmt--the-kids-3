class_name Art
## The pictures of everybody and everything in the world. They are painted from the page version (fine.js of dukat-wallet) by
## scripts/godot-pictures.cjs, side by side on one sheet, so a whole forest is drawn in one go. The names are the first ones.

const SHEET := preload("res://parts/pictures.png")
const CELL := 96
const GAP := 8
const ACROSS := 8
## The drawings that the sheet was made from.
const MADE_FROM := "60fe9e7cf0c838ee"
const NAMES: Array[String] = [
	"player", "satyr", "centaur", "minotaur", "cyclops", "harpy", "hoplite", "gate",
	"camp", "cypress", "olive", "ruin", "stone", "wave", "reed", "farm",
	"workshop", "wall", "watchtower", "shrine", "asleep", "Tortoise", "Bee", "Hare",
	"Seal", "Goat", "Frog", "Ant", "Owl", "Raven", "hind", "lion",
	"hydra", "boar", "bird", "bull", "cerberus", "lair",
]

## The great monsters among them, in the chain's order.
const BEASTS: Array[String] = ["lion", "hydra", "boar", "bird", "bull", "cerberus"]

static var _place := {}


static func _static_init() -> void:
	for i in NAMES.size():
		_place[NAMES[i]] = Rect2(Vector2(i % ACROSS, i / ACROSS) * (CELL + GAP) + Vector2(GAP, GAP) / 2, Vector2(CELL, CELL))


## Draws one on a canvas. A width below zero turns it around.
static func stamp(on: CanvasItem, name: String, at: Rect2) -> void:
	on.draw_texture_rect_region(SHEET, at, _place[name])
