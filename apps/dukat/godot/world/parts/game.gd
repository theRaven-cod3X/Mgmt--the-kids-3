extends Node
## Slovjacko: what the player sees and presses. dukat-wallet plays the game, and this shows it (docs/WORLD-DOORS.md).

enum Act { WAIT = 0, STRIKE = 9, GATHER = 10, CAMP = 11, BEFRIEND = 12, HOME = 13, CONQUER = 14 }

const WAYS := {
	Vector2i(0, -1): 1, Vector2i(1, -1): 2, Vector2i(1, 0): 3, Vector2i(1, 1): 4,
	Vector2i(0, 1): 5, Vector2i(-1, 1): 6, Vector2i(-1, 0): 7, Vector2i(-1, -1): 8,
}
const LEVELS: Array[String] = ["Škriatkovia live here", "Polkans live here and call each other", "Turoňs live here, and they are quick", "Lichos live here, and they are strong"]
const KINS: Array[String] = ["Škriatkovia", "Polkans", "Turoňs", "Lichos"]
const GUARD: Array[String] = ["Škriatok", "Polkan", "Turoň", "Licho"]
const TELLS := {
	"friend": "The animal comes with you.", "beaten": "Beaten.", "slain": "The monster is beaten. The labour counts once you are home.", "unguarded": "No guard is left on this land.", "wood": "One more piece of wood.",
	"stone": "One more stone.", "hurt": "You were hit.", "heart": "A heart came back.", "free": "Your camp stands.",
	"conquered": "The camp is conquered. It counts once you are home.",
}
const FAR := 6 # lands away, about as far as a trip can go and come back
const INK := Color("24130A")
const PAPER := Color("FFF6E3")

var doors := Doors.new()
var view: View
var sounds := Sounds.new()
var me := {}

var planets: Array = [] # all of them, the first one first
var paused := false
var busy := false
var glad := "" # what Pip says at the end of this trip
var next := -1 # an act that waits for the next tick
var push := Vector2i.ZERO # a direction from the pointer
var gathering := false
var clock := 0.0
var drag := {}

var root := Control.new()
var bar := HFlowContainer.new()
var hearts := Label.new()
var bag := Label.new()
var words := Label.new()
var under := Label.new()
var acts := HFlowContainer.new()
var sheet := PanelContainer.new()
var inside := VBoxContainer.new()
var title := Label.new()
var buttons := {}
var fonts := {}
var small := false # little room: short words, and only what can be pressed now


func _ready() -> void:
	add_child(doors)
	add_child(sounds)
	sounds.on = not doors.silent()
	view = View.new(doors)
	view.planet = doors.planet()
	get_window().content_scale_factor = maxf(1.0, DisplayServer.screen_get_scale())
	var layer := CanvasLayer.new()
	add_child(layer)
	layer.add_child(root)
	root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	root.add_child(view)
	view.gui_input.connect(_on_map)
	for name_: String in ["nunito-latin-ext", "nunito", "berkshire"]:
		var font := FontFile.new()
		font.data = await doors.file(name_ + ".woff2")
		if font.data.size():
			fonts[name_] = font
	# Letters such as the Š of Škriatok and the ň of Turoň lie in a file of their own.
	for name_: String in ["nunito", "berkshire"]:
		if fonts.has(name_) and fonts.has("nunito-latin-ext"):
			var others: Array[Font] = [_bold(fonts["nunito-latin-ext"])]
			fonts[name_].fallbacks = others
	_furnish()
	root.resized.connect(_fit)
	_fit()
	await meet()
	var timer := Timer.new()
	add_child(timer)
	timer.timeout.connect(look)
	timer.start(5.0)


# ---------- the furniture ----------

func _box(colour: Color, pad := 10) -> StyleBoxFlat:
	var box := StyleBoxFlat.new()
	box.bg_color = colour
	box.set_content_margin_all(pad)
	box.content_margin_left = pad + 4
	box.content_margin_right = pad + 4
	box.set_corner_radius_all(4)
	box.corner_detail = 1
	return box


func _bold(font: Font) -> FontVariation:
	var bold := FontVariation.new()
	bold.base_font = font
	bold.variation_opentype = {TextServerManager.get_primary_interface().name_to_tag("wght"): 700}
	return bold


func _furnish() -> void:
	var look_ := Theme.new()
	if fonts.has("nunito"):
		look_.default_font = _bold(fonts.nunito)
	look_.default_font_size = 17
	look_.set_color("font_color", "Label", PAPER)
	for state: String in ["normal", "hover", "pressed", "disabled", "focus"]:
		var box := _box({"normal": View.GOLD, "hover": Color("FFDB8F"), "pressed": Color("E0A63C"), "disabled": Color("6B5A45"), "focus": Color.TRANSPARENT}[state], 7)
		if state == "focus":
			box.border_color = Color.WHITE
			box.set_border_width_all(3)
			box.draw_center = false
		for kind: String in ["Button", "OptionButton"]:
			look_.set_stylebox(state, kind, box)
	for kind: String in ["Button", "OptionButton"]:
		for state: String in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color", "font_hover_pressed_color"]:
			look_.set_color(state, kind, INK)
		look_.set_color("font_disabled_color", kind, Color("C9B798"))
	look_.set_constant("modulate_arrow", "OptionButton", 1)
	look_.set_stylebox("panel", "PopupMenu", _box(Color("33406B")))
	look_.set_constant("h_separation", "HFlowContainer", 8)
	look_.set_constant("v_separation", "HFlowContainer", 8)
	look_.set_constant("separation", "VBoxContainer", 10)
	root.theme = look_

	var frame := MarginContainer.new()
	frame.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	frame.mouse_filter = Control.MOUSE_FILTER_IGNORE
	for side: String in ["left", "right", "top", "bottom"]:
		frame.add_theme_constant_override("margin_" + side, 12)
	root.add_child(frame)
	var all := VBoxContainer.new()
	all.mouse_filter = Control.MOUSE_FILTER_IGNORE
	frame.add_child(all)

	bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	all.add_child(bar)
	var purse := PanelContainer.new()
	purse.add_theme_stylebox_override("panel", _box(Color(INK, 0.86), 7))
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 14)
	purse.add_child(row)
	hearts.add_theme_color_override("font_color", Color("FF7A83"))
	row.add_child(hearts)
	row.add_child(bag)
	bar.add_child(purse)
	_press(bar, "closer", "+", func() -> void: _zoom(-1))
	_press(bar, "further", "−", func() -> void: _zoom(1))
	_press(bar, "planets", "Planets (L)", choose)
	_press(bar, "today", "Today (T)", today)
	_press(bar, "sound", "Sound off (M)", _sound)
	_press(bar, "rooms", "All rooms (R)", func() -> void: doors.rooms(view.planet))

	var gap := Control.new()
	gap.size_flags_vertical = Control.SIZE_EXPAND_FILL
	gap.mouse_filter = Control.MOUSE_FILTER_IGNORE
	all.add_child(gap)

	var news := PanelContainer.new()
	news.mouse_filter = Control.MOUSE_FILTER_IGNORE
	news.add_theme_stylebox_override("panel", _box(Color(INK, 0.86), 8))
	var lines := VBoxContainer.new()
	lines.add_theme_constant_override("separation", 0)
	news.add_child(lines)
	for line: Label in [words, under]:
		line.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		lines.add_child(line)
	under.add_theme_color_override("font_color", Color("DCC9A6"))
	under.add_theme_font_size_override("font_size", 15)
	all.add_child(news)
	all.add_child(acts)
	_press(acts, "begin", "Begin a trip (B)", begin)
	_press(acts, "gods", "Gods and labours (O)", labours)
	_press(acts, "strike", "Strike (Space)", func() -> void: next = Act.STRIKE)
	_press(acts, "gather", "Gather (hold G)", func() -> void: pass)
	buttons.gather.button_down.connect(func() -> void: gathering = true)
	buttons.gather.button_up.connect(func() -> void: gathering = false)
	_press(acts, "friend", "Meet the animal (E)", riddle)
	_press(acts, "camp", "Build a camp (C)", _settle)
	_press(acts, "home", "Go home (H)", func() -> void: next = Act.HOME)
	_press(acts, "pause", "Pause (P)", _pause)

	sheet.add_theme_stylebox_override("panel", _box(Color("33406B"), 22))
	var scroll := ScrollContainer.new()
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	scroll.follow_focus = true
	sheet.add_child(scroll)
	inside.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	inside.add_theme_constant_override("separation", 14)
	inside.minimum_size_changed.connect(_fit)
	scroll.add_child(inside)
	root.add_child(sheet)
	sheet.hide()


func _press(where: Container, name_: String, text: String, does: Callable) -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size = Vector2(44, 44)
	b.focus_mode = Control.FOCUS_NONE # each of them has a key
	b.pressed.connect(does)
	where.add_child(b)
	buttons[name_] = b
	return b


func _fit() -> void:
	if small != (root.size.x < 760 or root.size.y < 440):
		small = not small
		show_all()
	var most := root.size - Vector2(24, 24)
	var wide := minf(500, most.x)
	sheet.size = Vector2(wide, minf(inside.get_combined_minimum_size().y + 48, most.y))
	sheet.position = ((root.size - sheet.size) / 2).round()


## A sheet in the middle of the screen. Each choice is a text and what it does. The first one gets the keyboard.
func open(head: String, text: String, more: Array[Control], choices: Array) -> void:
	for old in inside.get_children():
		inside.remove_child(old)
		old.queue_free()
	title = Label.new()
	title.text = head
	title.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	title.add_theme_font_size_override("font_size", 32)
	title.add_theme_color_override("font_color", View.GOLD)
	if fonts.has("berkshire"):
		title.add_theme_font_override("font", fonts.berkshire)
	inside.add_child(title)
	if text:
		inside.add_child(_text(text))
	for one in more:
		inside.add_child(one)
	var row := HFlowContainer.new()
	inside.add_child(row)
	for c: Array in choices:
		var b := Button.new()
		b.text = c[0]
		b.custom_minimum_size = Vector2(44, 46)
		b.pressed.connect(c[1])
		row.add_child(b)
	sheet.show()
	_fit()
	doors.say(Say.sentence(head) + " " + text)
	if row.get_child_count():
		var first := row.get_child(0) as Button
		first.grab_focus()
		(inside.get_parent() as ScrollContainer).ensure_control_visible.call_deferred(first)
	show_all()


func _text(text: String) -> Label:
	var l := Label.new()
	l.text = text
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	return l


func close() -> void:
	sheet.hide()
	get_viewport().gui_release_focus()
	show_all()


func tell(text: String) -> void:
	words.text = text
	doors.say(text)


# ---------- who plays ----------

func meet() -> void:
	open("Slovjacko", "One big world for everybody, slowly flooded by the sea. Win animals over, free a land and come home. For adults with a wallet. Test coins only, and they are worth no money.", [], [
		["Connect Keplr", join], ["All rooms", func() -> void: doors.rooms(view.planet)]])
	await look()


func join() -> void:
	open("Look at Keplr", "It asks whether this page may see your address.", [], [])
	var got := await doors.connect_wallet()
	if got.has("error") or got.has("none"):
		open("Not connected", got.get("error", "This browser has no Keplr yet. Get it from keplr.app, make a wallet there, then load this page again."), [], [
			["Try again", join], ["Look at the map", close]])
		return
	me = got
	await look()
	if view.seen.get("away") != null: # the trip is on another planet
		_go_to(int(view.seen.away))
		await look()
	if view.trip:
		view.show_at(Vector2(view.trip.x, view.trip.y), 32)
		if view.trip.over:
			ended()
		else:
			paused = true
			close()
			tell("Your trip waited for you.")
	elif view.seen:
		begin()


func look() -> void:
	var who: String = me.get("address", "")
	var here := view.planet
	var got := await doors.ask("realm?planet=%d&address=%s" % [here, who])
	if who != me.get("address", "") or here != view.planet:
		return
	if got.has("error") and here and view.seen.is_empty():
		_go_to(0) # the address names a planet that is not on this chain
		await look()
		return
	if got.has("error"):
		if view.seen.is_empty() and title.text != "Not ready":
			open("Not ready", got.error, [], [["Try again", meet], ["Open the page version", func() -> void: doors.rooms(view.planet)]])
		return
	if int(got.get("doors", 1)) > Doors.KNOWN:
		open("The world has grown", "This frame is older than the world. The page version knows everything.", [], [["Open the page version", func() -> void: doors.rooms(view.planet)]])
		return
	var all := await doors.ask("planets?address=" + who)
	if here != view.planet:
		return
	planets = all.get("planets", [])
	if view.seen and view.seen.won != got.won:
		view.forget()
	view.seen = got
	_day(got)
	if not view.trip and got.trip:
		view.trip = got.trip
	elif not got.trip and view.trip and not busy:
		view.trip = {}
	show_all()
	view.refresh()


# ---------- today: Pip's tasks, the deer with golden antlers, Svetovit ----------

## What an answer brings besides the world. shell/day.js puts it there.
func _day(got: Dictionary) -> void:
	if got.has("hind"):
		view.hind = got.hind
	if got.get("glad"):
		glad = got.glad


func today() -> void:
	if view.seen.is_empty():
		return
	var day := doors.today()
	var more: Array[Control] = []
	var tasks := VBoxContainer.new()
	tasks.add_theme_constant_override("separation", 2)
	more.append(tasks)
	var heard := PackedStringArray()
	for t: Dictionary in day.get("tasks", []):
		var left := int(t.left)
		var line := _text(t.words + ". " + ("Done." if t.done else "New today." if left == 7 else "Last day." if left == 1 else "Open for %d days." % left))
		if t.done:
			line.add_theme_color_override("font_color", View.CYAN)
		tasks.add_child(line)
		heard.append(line.text)
	var hind: Variant = day.get("hind")
	if hind:
		more.append(_head("The deer with golden antlers"))
		more.append(_text("He grazes near the temple of %s, on %s. %s" % [hind.temple, Say.land(int(hind.land)), "He stays there until your trip ends." if view.walking() else "Within the next hour he moves on. Everybody sees him in the same place."]))
	if day.get("riddle"):
		more.append(_head("Svetovit of Arkona"))
		more.append(_text(day.riddle))
	var choices := [["Close", close], ["My sky and story", doors.sky]]
	if hind and not view.walking():
		choices.insert(1, ["Show the deer", func() -> void:
			view.show_at(Vector2(hind.x, hind.y), 256)
			close()])
	open("Today", "Pip’s tasks count when you come home. They earn no coins, and nothing is lost by staying away.", more, choices)
	for l in more:
		if l is Label:
			heard.append(l.text)
	doors.say("Today. " + ". ".join(heard).replace("..", "."))
	var scroll := inside.get_parent() as ScrollContainer
	scroll.set_deferred("scroll_vertical", 0) # there is much to read, from the top


func _head(text: String) -> Label:
	var l := _text(text)
	l.add_theme_font_size_override("font_size", 22)
	l.add_theme_color_override("font_color", View.GOLD)
	return l


# ---------- the patron and the twelve labours ----------

func labours() -> void:
	if view.seen.is_empty() or view.walking():
		return
	var all: Array = view.seen.get("labours", [])
	if all.is_empty():
		tell("This chain has no gods and labours yet.")
		return
	var did: Array = view.seen.did
	var lairs: Array = view.seen.lairs
	var god := int(view.seen.patron)
	var may := bool(view.seen.get("swears", false))
	var more: Array[Control] = []
	if god:
		var p: Dictionary = view.seen.patrons[god - 1]
		more.append(_text("%s is your patron on this planet. %s." % [p.god, p.gift]))
	else:
		more.append(_text("Choose a god as your patron. The gift is small, and the choice holds until the next age of this planet." if may else "After your first trip on this planet you can choose a god as your patron."))
	var done := did.count(true)
	more.append(_head("Twelve labours"))
	more.append(_text("All twelve are done. Even Lomidrevo needed three brothers and a good deal of milk." if done == all.size() else "%d of %d done on this planet. Each gives you a title. They are no coins and no NFTs." % [done, all.size()]))
	for i in all.size():
		var l: Dictionary = all[i]
		var at := int(l.beast) - 1
		var words_: String = l.name + ". "
		if did[i]:
			words_ += "Done. Your title: " + l.title + "."
		else:
			words_ += l.deed + "."
			if at >= lairs.size():
				words_ += " It has no lair on this planet."
			elif at >= 0 and lairs[at].asleep:
				words_ += " The sea has taken its lair."
		var line := _text(words_)
		if did[i]:
			line.add_theme_color_override("font_color", View.CYAN)
		more.append(line)
		if at >= 0 and at < lairs.size() and not lairs[at].asleep:
			var show_it := _choice("Show the lair: " + view.seen.beasts[at].name, func() -> void:
				view.show_at(Vector2(lairs[at].x, lairs[at].y), 512)
				close()
				tell("Here is the lair: %s. %s." % [view.seen.beasts[at].name, view.seen.beasts[at].does]))
			show_it.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
			more.append(show_it)
	open("Gods and labours", "", more, ([["Choose your patron", patrons]] if may else []) + [["Close", close]])
	var heard := PackedStringArray()
	for l in more:
		if l is Label:
			heard.append(l.text)
	doors.say("Gods and labours. " + " ".join(heard))
	(inside.get_parent() as ScrollContainer).set_deferred("scroll_vertical", 0)


func _choice(text: String, does: Callable) -> Button:
	var b := Button.new()
	b.text = text
	b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	b.custom_minimum_size = Vector2(minf(400, root.size.x - 90), 44)
	b.pressed.connect(does)
	return b


func patrons() -> void:
	var more: Array[Control] = []
	for i in view.seen.patrons.size():
		var p: Dictionary = view.seen.patrons[i]
		more.append(_choice(p.god + ": " + p.gift, func() -> void: _choose_god(i)))
	open("Who watches over you?", "Choose one god. You read it once more before Keplr opens.", more, [["Not now", close]])
	doors.say("Who watches over you? Choose one god. " + " ".join(PackedStringArray(view.seen.patrons.map(func(p: Dictionary) -> String: return "%s: %s." % [p.god, p.gift]))))
	(inside.get_parent() as ScrollContainer).set_deferred("scroll_vertical", 0)


func _choose_god(i: int) -> void:
	var p: Dictionary = view.seen.patrons[i]
	open(p.god, p.gift + ". This holds until the next age of this planet, and it costs only the network’s fee.", [], [
		["Open Keplr", func() -> void: _swear(i)], ["Another god", patrons]])


func _swear(i: int) -> void:
	var p: Dictionary = view.seen.patrons[i]
	var got := await _sign({"do": "patron", "planet": view.planet, "god": i + 1})
	if got.has("error"):
		open("Not chosen", got.error, [], [["Connect again", join] if got.get("other") else ["Try again", func() -> void: _swear(i)], ["Later", close]])
		return
	await look()
	open(p.god + " watches over you", "%s, on this planet. It is in block %s. The network’s fee was at most %s." % [p.gift, Say.count(int(got.result.height)), got.fee], [], [
		["Next trip", begin], ["Look at the map", close]])


func _sign(intent: Dictionary) -> Dictionary:
	open("Look at Keplr", "Read what it shows, then sign or say no.", [], [])
	return await doors.sign(intent, func() -> void: open("On its way", "The next block will have it in a moment.", [], []))


## The labours that are new since "had", in words.
func _titled(had: Array) -> String:
	var text := ""
	for i in had.size():
		if view.seen.did[i] and not had[i]:
			text += "Labour done: %s. You are now called “%s”. " % [view.seen.labours[i].name, view.seen.labours[i].title]
	return text


## The great monster close by, or nothing.
func _lurking() -> Dictionary:
	var t := view.trip
	for e: Dictionary in t.enemies if t.enemies else []:
		if int(e.kind) == 4 and maxi(absi(int(e.x) - int(t.x)), absi(int(e.y) - int(t.y))) <= 40:
			return e
	return {}


# ---------- planets ----------

func _go_to(planet: int) -> void:
	view.planet = planet
	view.seen = {}
	view.trip = {}
	view.show_at(Vector2(View.SIDE, View.SIDE) / 2.0, View.SIDE)
	doors.visit(planet)


## The first planet, then the own ones, then the newest.
func choose() -> void:
	if planets.size() < 2 or view.walking():
		return
	if _worth():
		ended()
		return
	var all := planets.duplicate()
	all.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
		if (int(a.id) == 0) != (int(b.id) == 0):
			return int(a.id) == 0
		return a.mine if a.mine != b.mine else int(a.id) > int(b.id))
	var which := OptionButton.new()
	which.custom_minimum_size.y = 46
	which.clip_text = true
	which.fit_to_longest_item = false
	for p: Dictionary in all:
		which.add_item(p.name + (" (yours)" if p.mine else ""), int(p.id))
	which.select(which.get_item_index(view.planet))
	open("Which planet?", "Each one is a world of its own, with its own lands, animals and sea. A finished game opens a new one.", [which], [
		["Go there", func() -> void:
			var to := which.get_selected_id()
			if to != view.planet:
				_go_to(to)
				await look()
			close()
			if view.seen:
				tell("This is %s." % view.seen.get("name", "the big world"))], ["Stay here", close]])


# ---------- a trip ----------

func _spots() -> Array[Dictionary]:
	var all: Array[Dictionary] = []
	for i in view.seen.gates.size():
		var g: Dictionary = view.seen.gates[i]
		all.append({"land": int(g.y) / View.LAND * View.LANDS + int(g.x) / View.LAND, "at": Vector2(g.x, g.y), "words": "Temple of " + view.seen.temples[i]})
	for l: Dictionary in view.seen.lands:
		if l.mine and not l.get("wet", false):
			all.append({"land": int(l.number), "at": Vector2(l.x, l.y), "words": "My camp on " + Say.land(int(l.number))})
	return all


## The camp that the next trip can attack: the one whose owner this player has challenged, in realm.html.
func _targets(from: int) -> Array[Dictionary]:
	var all: Array[Dictionary] = []
	if not int(view.seen.get("trips", 0)) or not view.seen.get("formations"):
		return all
	var far := func(l: Dictionary) -> int:
		var n := int(l.number)
		return maxi(absi(n % View.LANDS - from % View.LANDS), absi(n / View.LANDS - from / View.LANDS))
	for l: Dictionary in view.seen.lands:
		if not l.mine and not l.asleep and int(l.get("dare", 0)) > 0:
			all.append(l)
	all.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return far.call(a) < far.call(b))
	return all


func _defence(l: Dictionary) -> String:
	if l.asleep:
		return "Its camp sleeps under water."
	if not view.seen.get("formations"):
		return ""
	return "%s it. Formation: %s." % [Say.plural(int(l.defenders), "sworn guard defends", "sworn guards defend"), str(view.seen.formations[int(l.formation)].name).to_lower()]


func begin(from := -1) -> void:
	if view.seen.is_empty() or view.walking():
		return
	if me.is_empty():
		join()
		return
	if _worth():
		ended()
		return
	if not view.seen.get("reached", true):
		open("Across the ocean", "You can look at this planet, but to walk on it you have to sail here first. A ship and the way are in the harbour.", [], [
			["Go to the harbour", func() -> void: doors.harbour(view.planet)], ["Another planet", choose], ["Look at the map", close]])
		return
	var start := OptionButton.new()
	for s in _spots():
		start.add_item(s.words, s.land)
	if from >= 0:
		start.select(start.get_item_index(from))
	var along := OptionButton.new()
	along.add_item("Nobody", 0)
	for a: Dictionary in view.seen.animals if view.seen.animals else []:
		var s: Dictionary = view.seen.species[a.species]
		along.add_item(s.name + ": " + s.gift.to_lower(), int(a.id) + 1)
	var attack := OptionButton.new()
	var rival := _text("")
	var weigh := func() -> void:
		var all := _targets(start.get_selected_id())
		var l: Array[Dictionary] = all.filter(func(one: Dictionary) -> bool: return int(one.number) + 1 == attack.get_selected_id())
		rival.visible = l.size() > 0
		rival.text = _defence(l[0]) + " If you win and hand the trip in before your hour is over, your stake comes back and its harvest is yours for a week. The land stays with its owner." if l else ""
	var aim := func() -> void:
		attack.clear()
		attack.add_item("To explore", 0)
		for l in _targets(start.get_selected_id()):
			attack.add_item("To attack %s: %s" % [Say.land(int(l.number)), Say.plural(int(l.defenders), "sworn guard", "sworn guards")], int(l.number) + 1)
		attack.visible = attack.item_count > 1
		weigh.call()
	start.item_selected.connect(func(_i: int) -> void: aim.call())
	attack.item_selected.connect(func(_i: int) -> void: weigh.call())
	aim.call()
	for o: OptionButton in [start, along, attack]:
		o.custom_minimum_size.y = 46
		o.clip_text = true
		o.fit_to_longest_item = false
	open("Where do you begin?", "Walking is free. Only a new NFT, such as a land or an animal, costs %s and the network’s fee. You can still free %s." % [view.seen.mintFee, Say.plural(int(view.seen.room), "land", "lands")] + (" You have a trip on another planet. If you begin one here, it is gone." if view.seen.get("away") != null else ""),
		[start, _text("Who comes along?"), along, attack, rival], [
		["Set out", func() -> void: _set_out(start.get_selected_id(), along.get_selected_id(), attack.get_selected_id())], ["Look at the map", close]])


func _set_out(start: int, friend: int, attack: int) -> void:
	var got := await doors.ask("realm/begin", {"planet": view.planet, "address": me.address, "start": start, "friend": friend, "attack": attack})
	if got.has("error"):
		open("Not yet", got.error, [], [["Choose again", begin], ["Look at the map", close]])
		return
	glad = ""
	view.trip = got
	view.before = {}
	paused = false
	view.show_at(Vector2(got.x, got.y), 32)
	close()
	tell("You are on your way. Walk with the arrow keys, or press on the map and hold.")


func _way() -> Vector2i:
	var by := Vector2i.ZERO
	by.x = int(Input.is_key_pressed(KEY_RIGHT) or Input.is_physical_key_pressed(KEY_D)) - int(Input.is_key_pressed(KEY_LEFT) or Input.is_physical_key_pressed(KEY_A))
	by.y = int(Input.is_key_pressed(KEY_DOWN) or Input.is_physical_key_pressed(KEY_S)) - int(Input.is_key_pressed(KEY_UP) or Input.is_physical_key_pressed(KEY_W))
	return by if by != Vector2i.ZERO else push


func _process(delta: float) -> void:
	if fonts.is_empty() and sheet.get_parent() == null:
		return
	if not view.walking():
		if not sheet.visible and view.seen:
			var by := _way() if drag.is_empty() else Vector2i.ZERO
			if by != Vector2i.ZERO:
				view.middle += Vector2(by) * view.zoom * delta * 0.7
				view.hold()
		return
	clock += delta
	if clock < View.TICK or busy or paused or sheet.visible or not view.near():
		return
	clock = 0.0
	var act: int = next if next >= 0 else Act.GATHER if gathering or Input.is_key_pressed(KEY_G) else WAYS.get(_way(), Act.WAIT)
	next = -1
	await _play(act)


func _play(act: int, added: Array = []) -> Dictionary:
	busy = true
	var got := await doors.ask("realm/do", {"address": me.address, "act": act, "times": 1, "added": added})
	busy = false
	if got.has("error"):
		paused = true
		tell(got.error)
		show_all()
		return got
	var said: Array = got.said if got.get("said") else []
	_day(got)
	view.step(got)
	sounds.play(said)
	var all := PackedStringArray()
	if got.get("why"):
		all.append(Say.sentence(got.why))
		gathering = false
	else:
		for s: String in said:
			if TELLS.has(s) and not TELLS[s] in all:
				all.append(TELLS[s])
	if got.get("news"):
		all.append_array(PackedStringArray(got.news))
		sounds.play(["friend"])
	if all.size():
		tell(" ".join(all))
	show_all()
	if got.over:
		ended()
	return got


## Whether the player stands on the land that this trip attacks.
func _attacking() -> bool:
	var t := view.trip
	return t.get("raid") and not t.get("conquered") and int(t.land) == int(t.raid.land)


func _settle() -> void:
	next = Act.CONQUER if _attacking() else Act.CAMP


func _pause() -> void:
	paused = not paused
	show_all()


func _sound() -> void:
	sounds.on = not sounds.on
	doors.keep_sound(sounds.on)
	show_all()


func _zoom(by: int) -> void:
	view.closer(by)
	show_all()


# ---------- an animal ----------

func riddle() -> void:
	if not view.trip.get("near"):
		tell("No animal is close enough.")
		return
	var got := await doors.ask("realm/puzzle?address=" + me.address)
	if got.has("error"):
		tell(got.error)
		return
	var board := Puzzle.new(got)
	var left := _text(Say.plural(board.missing, "square", "squares") + " left to put back.")
	board.changed.connect(func(n: int) -> void:
		left.text = Say.plural(n, "square", "squares") + " left to put back."
		doors.say(left.text))
	var rows: PackedStringArray = got.target.split("/")
	var image := Image.create_empty(rows[0].length() + 2, rows.size() + 2, false, Image.FORMAT_RGBA8)
	image.fill(Color("0E182D"))
	for y in rows.size():
		for x in rows[y].length():
			if rows[y][x] == "o":
				image.set_pixel(x + 1, y + 1, View.CYAN)
	var goal := TextureRect.new()
	goal.texture = ImageTexture.create_from_image(image)
	goal.custom_minimum_size = Vector2(0, image.get_height() * 14)
	goal.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	goal.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	var who: String = view.seen.species[int(got.species)].name
	open("Help the " + who.to_lower(), "Its home lost %s. Put %s back, and the Game of Life has to settle into this shape. You can try as often as you like." % [Say.plural(board.missing, "square", "squares"), "it" if board.missing == 1 else "them"],
		[goal, board, left], [["Let it live", func() -> void: _try(board, left)], ["Leave it", close]])
	board.grab_focus()


func _try(board: Puzzle, left: Label) -> void:
	if board.runs:
		return
	left.text = "Life goes on …"
	await board.live(doors.calm)
	if not is_instance_valid(board) or not board.is_inside_tree():
		return
	var added := []
	for a in board.added:
		added.append([a.x, a.y])
	while busy:
		await get_tree().process_frame
	var got := await _play(Act.BEFRIEND, added)
	if not got.has("error") and not got.get("why"):
		paused = false
		if not got.over:
			close()
		return
	left.text = got.get("error", Say.sentence(got.get("why", "")) + " Try other squares.")
	doors.say(left.text)
	await get_tree().create_timer(0.9).timeout
	if is_instance_valid(board):
		board.again()


# ---------- the end of a trip ----------

func _worth() -> bool:
	var t := view.trip
	return not t.is_empty() and t.over and (t.finds or t.camps or t.get("conquered") or t.get("slain") or (int(t.friend) >= 0 and not t.fell))


func ended() -> void:
	var t := view.trip
	var pays := _worth()
	var text := ""
	if t.fell:
		text = ("%s found the way home, and the rest of this trip is lost. " % ("Two animals" if t.finds.size() > 1 else "One animal") if t.finds else "What this trip found is lost. ") + "All that you had before is safe. "
	text += "You beat " + Say.plural(int(t.beaten), "enemy", "enemies") + ". "
	if glad:
		text += glad + " "
	var home := PackedStringArray()
	for f: Dictionary in t.finds if t.finds else []:
		home.append(view.seen.species[int(f.species)].name + " from " + Say.land(int(f.land)))
	for c: Dictionary in t.camps if t.camps else []:
		home.append(Say.land(int(c.land)))
	if t.get("conquered"):
		home.append("the harvest of %s for a week" % Say.land(int(t.raid.land)))
	for i: float in t.get("slain", []):
		text += "You beat a great monster in its lair: %s. " % view.seen.beasts[int(i)].name
	if home:
		text += "You bring home: " + ", ".join(home) + ". "
	if not pays:
		text += "There is nothing to hand in, so it costs nothing."
	elif int(t.new):
		text += "The chain plays your trip again and makes %s. Each costs %s: half is burned, and half goes to Pip’s purse. The network’s fee comes on top. If somebody was quicker, you get and pay for what is left." % [Say.plural(int(t.new), "NFT", "NFTs"), view.seen.mintFee]
	elif t.get("conquered"):
		text += "The chain plays your attack again. It counts if it comes in before your hour is over. It costs the network’s fee."
	elif t.get("slain"):
		text += "The chain plays your fight again and writes the labour down. It costs the network’s fee."
	else:
		text += "Handing it in writes the trip into the story of what you own. It costs the network’s fee."
	var head := "You are home" if not t.fell else "Your time is over" if int(t.hearts) > 0 else "You fell"
	open(head, text, [], [["Open Keplr", hand_in], ["Later", close]] if pays else [["Done", func() -> void:
		view.trip = {}
		begin()]])


func hand_in() -> void:
	var had: Array = view.seen.get("did", [])
	var got := await _sign({"do": "trip"})
	if got.has("error"):
		open("Not handed in", got.error, [], [["Connect again", join] if got.get("other") else ["Try again", hand_in], ["Later", close]])
		return
	var r: Dictionary = got.result
	var home := PackedStringArray()
	if int(r.get("lands", 0)):
		home.append(Say.plural(int(r.lands), "land", "lands"))
	if int(r.get("animals", 0)):
		home.append(Say.plural(int(r.animals), "animal", "animals"))
	var raid: Variant = view.trip.get("raid") if view.trip.get("conquered") else null
	view.trip = {}
	view.forget()
	await look()
	var won := ""
	if r.get("conquered"):
		won = "Its harvest is yours for a week, and your stake is back. "
	elif raid:
		won = "The attack does not count, because the hour was over or the sea has taken the camp. "
	won += _titled(had)
	var next_ := [["Next trip", begin], ["All rooms", func() -> void: doors.rooms(view.planet)], ["Look at the map", close]]
	if view.seen.get("labours") and not int(view.seen.patron):
		won += "You can now choose a god as your patron here. "
		next_.insert(1, ["Choose your patron", patrons])
	open("Conquered: " + Say.land(int(raid.land)) if raid and r.get("conquered") else "Yours now: " + " and ".join(home) if home else "It is written down",
		won + ("Your camp has moved. " if r.get("moved") else "") + ("Somebody was quicker with %s. " % Say.plural(int(r.late), "thing", "things") if int(r.get("late", 0)) else "")
		+ "It is in block %s. The network’s fee was at most %s. Harvests, buildings and defence are in all rooms." % [Say.count(int(r.height)), got.fee], [], next_)


# ---------- what the player reads ----------

func _nearest(places: Array[Vector2i]) -> String:
	var at := Vector2i(int(view.trip.x), int(view.trip.y))
	var best := ""
	var far := 1 << 20
	for p in places:
		var d := maxi(absi(p.x - at.x), absi(p.y - at.y))
		if d < far:
			far = d
			best = Say.way(at, p)
	return best


func _back() -> String:
	var safe: Array[Vector2i] = []
	for s: Dictionary in view.seen.gates + (view.trip.camps if view.trip.camps else []):
		safe.append(Vector2i(int(s.x), int(s.y)))
	return "Go home. The nearest safe place is " + _nearest(safe) + "."


## The way of an attack.
func _march() -> String:
	var t := view.trip
	if t.get("conquered"):
		return "The harvest is yours once you go home." if t.safe else _back()
	var camp := _nearest([Vector2i(int(t.raid.x), int(t.raid.y))])
	if not _attacking():
		return "Walk to the rival’s camp on %s, %s." % [Say.land(int(t.raid.land)), camp]
	if not int(t.guards):
		return "No defender is left. The camp is " + camp + "." if t.get("seize") else "Conquer the camp."
	var men: Array[Vector2i] = []
	for e: Dictionary in t.enemies if t.enemies else []:
		if int(e.kind) == 3:
			men.append(Vector2i(int(e.x), int(e.y)))
	return "Beat the sworn guards. The nearest is " + _nearest(men) + "." if men else "Its camp is " + camp + "."


## What a player could do next.
func _goal() -> String:
	var t := view.trip
	var great := _lurking()
	if great:
		return "%s, %s. %s. Stay out of the red field, and strike while it rests." % [view.seen.beasts[int(great.beast)].name, Say.plural(int(great.hearts), "heart", "hearts"), view.seen.beasts[int(great.beast)].does]
	if t.get("raid"):
		return _march()
	var at := Vector2i(int(t.x) / View.LAND, int(t.y) / View.LAND)
	if t.near and not t.taken:
		return view.seen.species[int(t.near.species)].name + " is beside you. Meet it."
	if not t.finds and not t.camps:
		var free: Array[Vector2i] = []
		for y in range(maxi(0, at.y - 1), mini(View.LANDS, at.y + 2)):
			for x in range(maxi(0, at.x - 1), mini(View.LANDS, at.x + 2)):
				var who: Variant = view.home(y * View.LANDS + x)
				if who and who.habitats:
					for h: Dictionary in who.habitats:
						if int(h.kind) == 0 and not h.get("taken"):
							free.append(Vector2i(x * View.LAND + int(h.x), y * View.LAND + int(h.y)))
		var where := _nearest(free)
		return "The nearest animal is " + where + "." if where else "Walk on until you see a cyan shape that stands still."
	if t.camps:
		if t.safe:
			return "All of this is yours once you go home."
		return _back()
	if int(t.guards):
		var guards: Array[Vector2i] = []
		for e: Dictionary in t.enemies if t.enemies else []:
			if int(e.kind) == 1 and Vector2i(int(e.x) / View.LAND, int(e.y) / View.LAND) == at:
				guards.append(Vector2i(int(e.x), int(e.y)))
		return "Beat the guards of this land" + (". The nearest is " + _nearest(guards) if guards else "") + ". Or go home with your animal."
	return Say.sentence(t.camp) if t.camp else "This land is free. Build a camp."


func show_all() -> void:
	if buttons.is_empty():
		return
	var on := view.walking()
	var free := not sheet.visible
	for name_: String in ["strike", "gather", "friend", "camp", "home", "pause"]:
		buttons[name_].visible = on and free
	var texts := {"begin": ["Begin a trip", "B"], "strike": ["Strike", "Space"], "gather": ["Gather", "hold G"], "friend": ["Meet the animal", "E"], "camp": ["Conquer" if on and _attacking() else "Build a camp", "C"],
		"home": ["Go home", "H"], "pause": ["Go on" if paused else "Pause", "P"], "sound": ["Sound off" if sounds.on else "Sound on", "M"], "planets": ["Planets", "L"], "today": ["Today", "T"], "gods": ["Gods and labours", "O"], "rooms": ["Rooms" if small else "All rooms", "R"]}
	for name_: String in texts:
		buttons[name_].text = texts[name_][0] + ("" if small else " (%s)" % texts[name_][1])
	buttons.gods.visible = not on and free and not view.seen.is_empty() and view.seen.has("labours")
	buttons.begin.visible = not on and free and not view.seen.is_empty()
	buttons.closer.disabled = view.zoom == View.ZOOMS[0]
	buttons.further.disabled = view.zoom == View.ZOOMS[-1]
	buttons.planets.visible = planets.size() > 1 and not on
	hearts.visible = on
	words.get_parent().get_parent().visible = free
	bar.visible = free
	if on:
		var t := view.trip
		buttons.friend.disabled = not t.near or t.taken
		buttons.camp.disabled = not str(t.get("seize", "") if _attacking() else t.camp).is_empty()
		buttons.home.disabled = not t.safe
		for name_: String in ["friend", "camp", "home"]:
			buttons[name_].visible = free and not (small and buttons[name_].disabled)
		var left := ceili((int(t.maxTicks) - int(t.tick)) * View.TICK)
		hearts.text = "%d of %d hearts" % [int(t.hearts), int(t.most)]
		var time := "%d:%02d" % [left / 60, left % 60]
		bag.text = "Wood %d   Stone %d   Animals %d" % [int(t.wood), int(t.stone), t.finds.size() if t.finds else 0]
		if small:
			hearts.text = "%d of %d\nhearts" % [int(t.hearts), int(t.most)]
			bag.text = "%s   Wood %d\nStone %d   Animals %d" % [time, int(t.wood), int(t.stone), t.finds.size() if t.finds else 0]
		else:
			bag.text += "   " + time
		under.text = "Paused" if paused else "The trip waits while you look at the map" if not view.near() else _goal() + ("" if small else "  " + Say.land(int(t.land)) + ". " + ("A rival’s camp, %s left." % Say.plural(int(t.guards), "sworn guard", "sworn guards") if t.get("raid") and int(t.raid.land) == int(t.land) else LEVELS[int(t.level)] + "."))
	elif view.seen:
		var ages: Array = view.seen.ages
		bag.text = (str(view.seen.name) + ", age" if planets.size() > 1 and not small else "Age") + " of the " + str(ages[int(view.seen.age)]).to_lower()
		under.text = "Drag the map, or press on a land to hear about it."
	else:
		bag.text = "Test coins only"


# ---------- keys and fingers ----------

func _unhandled_key_input(event: InputEvent) -> void:
	if not event.pressed or event.echo or sheet.visible or buttons.is_empty():
		return
	match event.keycode:
		KEY_PLUS, KEY_EQUAL, KEY_KP_ADD: _zoom(-1)
		KEY_MINUS, KEY_KP_SUBTRACT: _zoom(1)
		KEY_L: choose()
		KEY_T: today()
		KEY_O: labours()
		KEY_M: _sound()
		KEY_R: doors.rooms(view.planet)
		KEY_B, KEY_ENTER: begin()
	if not view.walking():
		return
	match event.keycode:
		KEY_SPACE: next = Act.STRIKE
		KEY_E: riddle()
		KEY_C: _settle()
		KEY_H: next = Act.HOME
		KEY_P: _pause()


func _toward(at: Vector2) -> void:
	var by := at - view.size / 2
	push = Vector2i.ZERO if by.length() < 12 else Vector2i(Vector2.from_angle(roundf(by.angle() / (PI / 4)) * PI / 4).round())


func _on_map(event: InputEvent) -> void:
	if sheet.visible or view.seen.is_empty():
		return
	if event is InputEventMouseButton:
		if event.button_index in [MOUSE_BUTTON_WHEEL_UP, MOUSE_BUTTON_WHEEL_DOWN] and event.pressed:
			view.closer(-1 if event.button_index == MOUSE_BUTTON_WHEEL_UP else 1, event.position)
			show_all()
		elif event.button_index == MOUSE_BUTTON_LEFT and event.pressed:
			drag = {"from": event.position, "middle": view.middle, "walks": view.walking() and view.near(), "moved": false}
			if drag.walks:
				_toward(event.position)
		elif event.button_index == MOUSE_BUTTON_LEFT:
			if drag and not drag.walks and not drag.moved and not view.walking():
				_touch(view.square(event.position), event.position)
			drag = {}
			push = Vector2i.ZERO
	elif event is InputEventMouseMotion and drag:
		if drag.walks:
			_toward(event.position)
		elif drag.moved or event.position.distance_to(drag.from) > 6:
			drag.moved = true
			view.middle = drag.middle - (view.square(event.position) - view.square(drag.from))
			view.hold()


func _touch(at: Vector2, on_screen: Vector2) -> void:
	for s in _spots():
		if (view.size / 2 + (s.at - view.middle) * minf(view.size.x, view.size.y) / view.zoom).distance_to(on_screen) < 26:
			begin(s.land)
			return
	if not Rect2(0, 0, View.SIDE, View.SIDE).has_point(at):
		return
	var n := int(at.y) / View.LAND * View.LANDS + int(at.x) / View.LAND
	var l := await doors.ask("realm/land?planet=%d&number=%d&tide=%d" % [view.planet, n, view.tide()])
	if l.has("error"):
		tell(l.error)
		return
	var guards := 0
	var animals := 0
	for h: Dictionary in l.habitats if l.habitats else []:
		guards += int(int(h.kind) == 1)
		animals += int(int(h.kind) == 0 and not h.get("taken"))
	var who := ""
	for o: Dictionary in view.seen.lands:
		if int(o.number) == n:
			who = "It grew in the Game of Life and is the first land of this planet. " if view.seen.get("first") != null and int(view.seen.first) == n else ""
			who += "It is yours. " if o.mine else "It has an owner. "
			who += _defence(o)
			if o.get("held"):
				who += (" You hold" if o.get("prize") else " A rival holds") + " its harvest for " + Say.days(o.held) + "."
			if o.get("peace"):
				who += " Nobody can attack it for " + Say.days(o.peace) + "."
	var lairs: Array = view.seen.get("lairs", [])
	for i in lairs.size():
		if int(lairs[i].land) == n and not lairs[i].asleep:
			var b: Dictionary = view.seen.beasts[i]
			who = "Here is the lair: %s. %s. %s. Nobody can own this land." % [b.name, b.does, b.myth]
	if not who:
		who = "Nobody owns it. %s on guard. Each day it would give %s." % [Say.plural(guards, GUARD[int(l.level)], KINS[int(l.level)]), Say.goods(l.daily)] if l.ownable else "It is mostly water, so nobody can own it."
	tell(Say.land(n) + ". " + who + (" " + Say.plural(animals, "animal lives", "animals live") + " here." if animals else ""))
