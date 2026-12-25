class_name View
extends Control
## Draws the world from above: the ground, who lives there, and the trip. It knows no rules. Everything comes from the doors.

const SIDE := 16384
const LAND := 256
const LANDS := 64
## Squares across the shorter side.
const ZOOMS: Array[int] = [32, 64, 128, 256, 512, 1024, 2048, 4096, 8192, 16384]
## Beyond this one looks at a map, and the trip waits.
const FARTHEST := 256
const TICK := 0.15
const GROUND: Array[Color] = [Color("183462"), Color("2D689E"), Color("E8D59E"), Color("7CAC58"), Color("3A7442"), Color("5C7A5C"), Color("8B8377"), Color("F0F3F5")]
const CYAN := Color("19C6D8")
const GOLD := Color("FFC857")
## How many squares wide the things on the ground are.
const WIDE := {"cypress": 1.9, "olive": 1.75, "ruin": 2.4, "stone": 1.05, "reed": 1.2}
const KIN: Array[String] = ["satyr", "centaur", "minotaur", "cyclops"]
const BUILT: Array[String] = ["farm", "workshop", "wall", "watchtower", "shrine"]
const AROUND: Array[Vector2i] = [Vector2i(-4, 0), Vector2i(4, 0), Vector2i(0, 4), Vector2i(3, -4), Vector2i(-3, -4)]

signal touched(at: Vector2)

var doors: Doors
var seen := {}
var trip := {}
## Where the deer with golden antlers grazes in this hour, or nothing.
var hind: Variant = null
## Which planet is shown.
var planet := 0
## The middle of what is shown, in squares.
var middle := Vector2(SIDE / 2.0, SIDE / 2.0)
var zoom := SIDE
## How far the last tick is walked, from 0 to 1.
var part := 1.0
var before := {}

var _pieces := {} # by sea, distance and place
var _homes := {} # who lives on a land, by sea and number
var _asking := 0
var _ground := Control.new()
var _plants := Control.new()
var _over := Control.new()
var _planted := Rect2i() # the squares whose plants are drawn
var _planted_as := ""
var _plant_size := 1.0
var _left := false # the player looks to the left
var _shown := float(SIDE) # the zoom on its way to "zoom"
var _bits: Array[Dictionary] = []
var _struck := 0.0
var _shake := 0.0


func _init(way: Doors) -> void:
	doors = way
	clip_contents = true
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	var paint := ShaderMaterial.new()
	paint.shader = preload("res://parts/ground.gdshader")
	paint.set_shader_parameter("ground", PackedColorArray(GROUND))
	paint.set_shader_parameter("waves", 0.0 if doors.calm else 1.0)
	_ground.material = paint
	_ground.draw.connect(_draw_ground)
	_over.draw.connect(_draw_over)
	_plants.draw.connect(_grow)
	for layer: Control in [_plants, _over]: # the pictures have smooth lines, the ground has dots
		layer.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	for layer: Control in [_ground, _plants, _over]:
		layer.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
		layer.mouse_filter = MOUSE_FILTER_IGNORE
		add_child(layer)
	resized.connect(refresh)


func walking() -> bool:
	return not trip.is_empty() and not trip.over


func near() -> bool:
	return zoom <= FARTHEST


func tide() -> int:
	return int(trip.tide) if walking() else int(seen.get("tide", 0))


func refresh() -> void:
	_ground.queue_redraw()
	_over.queue_redraw()
	_plant()


## Shows the next tick of the trip, and lets everybody walk there from where they were.
func step(now: Dictionary) -> void:
	var was := trip
	before = {}
	if not doors.calm and not was.is_empty():
		before.me = Vector2(was.x, was.y)
		before.all = was.enemies
	if not was.is_empty() and int(now.x) != int(was.x):
		_left = int(now.x) < int(was.x)
	trip = now
	part = 0.0 if before else 1.0
	var said: Array = now.get("said", []) if now.get("said") else []
	if "strike" in said:
		_struck = 0.12
	if "slain" in said:
		burst(Vector2(now.x, now.y), GOLD, 60)
	if "beaten" in said and not was.is_empty():
		for one: Dictionary in was.enemies:
			if maxi(absi(int(one.x) - int(now.x)), absi(int(one.y) - int(now.y))) <= 3:
				burst(Vector2(one.x, one.y), GOLD, 14)
				break
	if "hurt" in said:
		burst(Vector2(now.x, now.y), Color("D9434A"), 12)
		_shake = 0.0 if doors.calm else 0.25
	if "wood" in said or "stone" in said:
		burst(Vector2(now.x, now.y), Color("C98F55") if "wood" in said else Color("9AA3AD"), 5)
	if "friend" in said or "free" in said or "conquered" in said:
		burst(Vector2(now.x, now.y), CYAN if "friend" in said else GOLD, 40)
	refresh()


func burst(at: Vector2, colour: Color, n: int) -> void:
	if doors.calm:
		return
	for i in n:
		_bits.append({"at": at + Vector2(0.5, 0.5), "by": Vector2.from_angle(randf() * TAU) * randf_range(1.5, 5.0), "left": randf_range(0.3, 0.7), "colour": colour})


func closer(by: int, at := size / 2) -> void:
	var to := ZOOMS[clampi(ZOOMS.find(zoom) + by, 0, ZOOMS.size() - 1)]
	var off := (at - size / 2) / minf(size.x, size.y)
	middle += off * (zoom - to)
	zoom = to
	if zoom == SIDE and not walking():
		middle = Vector2(SIDE / 2.0, SIDE / 2.0) # all of it
	if doors.calm:
		_shown = zoom
	hold()


func show_at(at: Vector2, squares: int) -> void:
	middle = at
	zoom = squares
	_shown = squares
	refresh()


func hold() -> void:
	middle = middle.clamp(Vector2.ZERO, Vector2(SIDE, SIDE))
	refresh()


## Which square of the world lies under a place on the screen.
func square(at: Vector2) -> Vector2:
	return middle + (at - size / 2) / _one()


## How large one square is on the screen.
func _one() -> float:
	return minf(size.x, size.y) / _shown


func _process(delta: float) -> void:
	var moves := false
	if part < 1.0:
		part = minf(1.0, part + delta / TICK)
		moves = true
	if not is_equal_approx(_shown, zoom):
		_shown = exp(lerpf(log(_shown), log(zoom), 1.0 - exp(-delta * 14.0)))
		if absf(_shown / zoom - 1.0) < 0.01:
			_shown = zoom
		moves = true
	if _struck > 0.0 or _shake > 0.0 or _bits.size():
		_struck -= delta
		_shake = maxf(0.0, _shake - delta)
		for b in _bits:
			b.at += b.by * delta
			b.by *= exp(-delta * 4.0)
			b.left -= delta
		_bits = _bits.filter(func(b: Dictionary) -> bool: return b.left > 0.0)
		moves = true
	if walking() and near():
		middle = _me() + Vector2(0.5, 0.5)
	if moves:
		refresh()
	elif near() and not doors.calm:
		_ground.queue_redraw() # the water moves


func _me() -> Vector2:
	var at := Vector2(trip.x, trip.y)
	return before.me.lerp(at, part) if part < 1.0 and before.has("me") else at


# ---------- what is asked for ----------

func _keep(all: Dictionary, key: String, most: int, load_it: Callable) -> Variant:
	if all.has(key):
		var have: Variant = all[key]
		all.erase(key) # the last used stay
		all[key] = have
		return have
	if _asking >= 4:
		return null
	all[key] = null
	if all.size() > most:
		all.erase(all.keys()[0])
	_asking += 1
	_fetch(all, key, load_it)
	return null


func _fetch(all: Dictionary, key: String, load_it: Callable) -> void:
	var got: Variant = await load_it.call()
	_asking -= 1
	if got == null:
		all.erase(key)
		await get_tree().create_timer(1.0).timeout # and then it is asked for again
	elif all.has(key):
		all[key] = got
	refresh()


func piece(x: int, y: int, step_: int) -> Variant:
	var sea := tide()
	var on := planet
	return _keep(_pieces, "%d,%d,%d,%d,%d" % [planet, sea, step_, x, y], 120, func() -> Variant:
		var got := await doors.ask("realm/map?planet=%d&x=%d&y=%d&step=%d&tide=%d" % [on, x, y, step_, sea])
		if got.has("error"):
			return null
		var dots := Marshalls.base64_to_raw(got.tiles)
		var tiles := dots.duplicate()
		dots.append_array(Marshalls.base64_to_raw(got.heights))
		return {"picture": ImageTexture.create_from_image(Image.create_from_data(LAND, LAND * 2, false, Image.FORMAT_R8, dots)), "tiles": tiles})


func home(n: int) -> Variant:
	var sea := tide()
	var on := planet
	return _keep(_homes, "%d,%d,%d" % [planet, sea, n], 80, func() -> Variant:
		var got := await doors.ask("realm/land?planet=%d&number=%d&tide=%d" % [on, n, sea])
		return null if got.has("error") else got)


## Somebody took an animal or a land, so who lives where is asked again.
func forget() -> void:
	_homes.clear()
	refresh()


# ---------- drawing ----------

func _draw_ground() -> void:
	_ground.draw_rect(Rect2(Vector2.ZERO, size), Color.BLACK)
	if seen.is_empty():
		return
	var one := _one()
	var corner := middle - size / 2 / one
	var step_ := maxi(1, zoom / LAND)
	(_ground.material as ShaderMaterial).set_shader_parameter("dot_size", float(step_))
	var span := LAND * step_
	for y in range(maxi(0, floori(corner.y / span) * span), mini(SIDE, ceili(corner.y + size.y / one)), span):
		for x in range(maxi(0, floori(corner.x / span) * span), mini(SIDE, ceili(corner.x + size.x / one)), span):
			var p: Variant = piece(x, y, step_)
			if p:
				var from := ((Vector2(x, y) - corner) * one).round()
				var to := ((Vector2(x + span, y + span) - corner) * one).round()
				_ground.draw_texture_rect_region(p.picture, Rect2(from, to - from), Rect2(0, 0, LAND, LAND))


func _draw_over() -> void:
	if seen.is_empty():
		return
	var one := _one()
	var corner := middle - size / 2 / one
	if _shake > 0.0:
		corner += Vector2(sin(_shake * 90.0), cos(_shake * 70.0)) * _shake * 0.5
	var end := corner + size / one
	var place := func(at: Vector2) -> Vector2: return ((at - corner) * one).round()
	# A picture on a square, or bigger when the square is small. From close by, the feet stand on the square.
	var stamp := func(name_: String, at: Vector2, least: float, flip := false, lift := 0.0, wide := 1.8) -> void:
		var s := maxf(one * wide, least)
		var mid: Vector2 = place.call(at + Vector2(0.5, 0.5))
		if at.x < corner.x - 40 / one - 2 or at.y < corner.y - 40 / one - 2 or at.x > end.x + 40 / one or at.y > end.y + 40 / one:
			return
		Art.stamp(_over, name_, Rect2(mid - Vector2(s, s) / 2 - Vector2(0, lift * one + (maxf(0.0, s - one) / 2 if s > least else 0.0)), Vector2(-s if flip else s, s)))
	var lives: Array[Dictionary] = []
	if zoom <= 512:
		for y in range(maxi(0, floori(corner.y / LAND)), mini(LANDS, ceili(end.y / LAND))):
			for x in range(maxi(0, floori(corner.x / LAND)), mini(LANDS, ceili(end.x / LAND))):
				var here := Vector2(x * LAND, y * LAND)
				_over.draw_rect(Rect2(place.call(here), Vector2(LAND, LAND) * one), Color(1, 1, 1, 0.3), false, 1)
				var who: Variant = home(y * LANDS + x)
				if not who:
					continue
				for h: Dictionary in who.habitats if who.habitats else []:
					var colour := Color(CYAN, 0.4) if h.get("taken") else CYAN
					for c: Array in h.cells:
						_over.draw_rect(Rect2(place.call(here + Vector2(c[0], c[1])), Vector2(maxf(1, one), maxf(1, one))), colour)
					lives.append({"kind": int(h.kind), "species": int(h.species), "taken": h.get("taken", false), "level": int(who.level), "at": here + Vector2(h.x, h.y)})
	for l: Dictionary in seen.lands:
		var box := Rect2(place.call(Vector2(int(l.number) % LANDS, int(l.number) / LANDS) * LAND), Vector2(LAND, LAND) * one)
		if zoom > 512:
			_over.draw_rect(box, Color(GOLD, 0.27) if l.mine else Color(1, 1, 1, 0.2))
		_over.draw_rect(box, Color("FF5A5A") if l.get("held") else GOLD if l.mine else Color.WHITE, false, 3 if l.mine or l.get("prize") else 2)
	for g: Dictionary in seen.gates:
		stamp.call("gate", Vector2(g.x, g.y), 26, false, 0.0, 2.4)
	for l: Dictionary in seen.lands:
		var at := Vector2(l.x, l.y)
		if l.mine or zoom <= 2048:
			stamp.call("asleep" if l.asleep else "camp", at, 20)
		if l.mine and zoom <= 512 and l.get("buildings"):
			for i in BUILT.size():
				if int(l.buildings[i]):
					stamp.call(BUILT[i], at + Vector2(AROUND[i]), 14)
	var lairs: Array = seen.get("lairs", [])
	for i in lairs.size():
		var l: Dictionary = lairs[i]
		if not l.asleep: # on a trip its monster is among the enemies
			stamp.call("lair" if walking() else Art.BEASTS[i], Vector2(l.x, l.y - (1 if walking() else 0)), 20, false, 0.0, 3.6)
	if hind:
		stamp.call("hind", Vector2(hind.x, hind.y), 22)
	if near():
		for a in lives:
			if a.kind == 0 and not a.taken and not _found(a.at):
				stamp.call(seen.species[a.species].get("art", seen.species[a.species].name), a.at, 18)
			elif a.kind != 0 and not walking():
				stamp.call(foe(a), a.at, 18)
	if trip.is_empty():
		return
	for c: Dictionary in trip.camps if trip.camps else []:
		stamp.call("camp", Vector2(c.x, c.y), 18)
	var bob := 0.0 if doors.calm else absf(sin(part * PI)) * 0.16
	if near():
		var enemies: Array = trip.enemies if trip.enemies else []
		for e: Dictionary in enemies:
			if int(e.raised): # where its blow falls
				var far := int(e.get("reach", 1))
				_over.draw_rect(Rect2(place.call(Vector2(int(e.x) - far, int(e.y) - far)), Vector2(2 * far + 1, 2 * far + 1) * one), Color(1, 0.25, 0.25, 0.4))
		for i in enemies.size():
			var e: Dictionary = enemies[i]
			var at := Vector2(e.x, e.y)
			var flip: bool = at.x > trip.x
			# Nobody has a number, so one that was a step away before is taken for the same.
			if part < 1.0 and before.has("all") and before.all and i < before.all.size():
				var was := Vector2(before.all[i].x, before.all[i].y)
				if maxf(absf(was.x - at.x), absf(was.y - at.y)) <= 2.0:
					at = was.lerp(at, part)
			var great := int(e.kind) == 4
			stamp.call(foe(e), at, 20 if great else 18, flip, 0.2 if int(e.raised) else 0.0, 3.4 if great else 1.8)
			if great:
				var over: Vector2 = place.call(at + Vector2(0.5, -2.5))
				for h in int(e.hearts):
					_over.draw_rect(Rect2(over + Vector2((h - int(e.hearts) / 2.0) * 8, -6), Vector2(6, 6)), Color("FF7A83"))
	if not walking():
		return
	var me := _me()
	if _struck > 0.0:
		var r := 2 if int(trip.friend) == 7 else 1
		_over.draw_rect(Rect2(place.call(Vector2(int(trip.x) - r, int(trip.y) - r)), Vector2(2 * r + 1, 2 * r + 1) * one), Color(1, 1, 1, 0.45))
	stamp.call("player", me, 26 if zoom > FARTHEST else 16, _left, bob if before.has("me") and before.me != Vector2(trip.x, trip.y) else 0.0)
	for b in _bits:
		_over.draw_rect(Rect2(place.call(b.at), Vector2(0.22, 0.22) * one), b.colour)


static func foe(e: Dictionary) -> String:
	return KIN[int(e.level)] if int(e.kind) == 1 else "hoplite" if int(e.kind) == 3 else Art.BEASTS[int(e.beast)] if int(e.kind) == 4 else "harpy"


func _found(at: Vector2) -> bool:
	return (trip.get("finds") if trip.get("finds") else []).any(func(f: Dictionary) -> bool: return int(f.x) == int(at.x) and int(f.y) == int(at.y))


## Plants stand still, so they are drawn once for a wider piece, and then only moved.
func _plant() -> void:
	_plants.visible = zoom <= 64 and not seen.is_empty()
	if not _plants.visible:
		return
	var one := _one()
	var corner := middle - size / 2 / one
	var sees := Rect2i(Vector2i(corner.floor()), Vector2i((size / one).ceil()) + Vector2i.ONE)
	var known := "%d %d %d" % [planet, tide(), _pieces.values().filter(func(p: Variant) -> bool: return p != null).size()]
	if not _planted.encloses(sees) or known != _planted_as or not is_equal_approx(one, _plant_size):
		_planted = sees.grow(12)
		_planted_as = known
		_plant_size = one
		_plants.queue_redraw()
	_plants.position = ((Vector2(_planted.position) - corner) * one).round()


## What grows and lies on the ground, seen from close by. It is only to look at.
func _grow() -> void:
	var here := _planted.intersection(Rect2i(0, 0, SIDE, SIDE))
	var one := Vector2(_plant_size, _plant_size)
	for y in range(here.position.y, here.end.y):
		for x in range(here.position.x, here.end.x):
			var p: Variant = _pieces.get("%d,%d,1,%d,%d" % [planet, tide(), x / LAND * LAND, y / LAND * LAND])
			if not p:
				continue
			var luck := ((((x + 7) * 0x9E3779B1) ^ ((y + 13) * 0x85EBCA77)) & 0xFFFFFFFF) >> 8
			var what := ""
			match int(p.tiles[y % LAND * LAND + x % LAND]):
				4: what = "cypress" if luck % 5 < 2 else "olive" if luck % 5 == 2 else ""
				3: what = "ruin" if luck % 700 == 0 else "olive" if luck % 90 == 1 else ""
				6: what = "stone" if luck % 6 == 0 else ""
				5: what = "reed" if luck % 7 == 0 else ""
				2: what = "stone" if luck % 23 == 0 else ""
			if what:
				# Each has its own size, and stands with its foot on the square.
				var s: float = _plant_size * WIDE[what] * (0.85 + (luck >> 7) % 4 * 0.1)
				var foot := (Vector2(Vector2i(x, y) - _planted.position) + Vector2(0.5, 1.0)) * one
				Art.stamp(_plants, what, Rect2(foot - Vector2(s / 2, s * 0.96), Vector2(s, s)))
