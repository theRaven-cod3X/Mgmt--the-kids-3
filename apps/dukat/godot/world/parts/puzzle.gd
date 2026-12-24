class_name Puzzle
extends Control
## The board of an animal that lost some squares. It takes the finger, the mouse, or the arrow keys and the space bar.
## It shows how life goes on from there. Whether that was right, dukat-wallet and the chain say.

const SIZE := 12

signal changed(left: int)

var cells := {} # as Vector2i, what is given
var added: Array[Vector2i] = []
var missing := 0
var steps := 0
var runs := false

var _alive := {}
var _at := Vector2i(SIZE / 2, SIZE / 2)


func _init(riddle: Dictionary) -> void:
	for c: Array in riddle.cells:
		cells[Vector2i(int(c[0]), int(c[1]))] = true
	missing = int(riddle.missing)
	steps = int(riddle.steps)
	custom_minimum_size = Vector2(252, 252)
	size_flags_horizontal = SIZE_SHRINK_CENTER
	focus_mode = FOCUS_ALL
	focus_entered.connect(queue_redraw)
	focus_exited.connect(queue_redraw)


func put(at: Vector2i) -> void:
	if runs or cells.has(at) or not Rect2i(0, 0, SIZE, SIZE).has_point(at):
		return
	if at in added:
		added.erase(at)
	else:
		if added.size() >= missing:
			added.pop_front() # the oldest moves
		added.append(at)
	queue_redraw()
	changed.emit(missing - added.size())


func live(calm: bool) -> void:
	runs = true
	_alive = cells.duplicate()
	for a in added:
		_alive[a] = true
	for t in steps:
		queue_redraw()
		if not calm:
			await get_tree().create_timer(0.12).timeout
		if not is_inside_tree():
			return
		var near := {}
		for c: Vector2i in _alive:
			for y in range(-1, 2):
				for x in range(-1, 2):
					var n := c + Vector2i(x, y)
					if (x or y) and Rect2i(0, 0, SIZE, SIZE).has_point(n):
						near[n] = near.get(n, 0) + 1
		var next := {}
		for n: Vector2i in near:
			if near[n] == 3 or (near[n] == 2 and _alive.has(n)):
				next[n] = true
		_alive = next
	queue_redraw()


func again() -> void:
	runs = false
	queue_redraw()


func _gui_input(event: InputEvent) -> void:
	if event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT:
		_at = Vector2i(event.position / (size / SIZE))
		put(_at)
		accept_event()
	elif event is InputEventKey and event.pressed:
		var by: Vector2i = {KEY_LEFT: Vector2i.LEFT, KEY_RIGHT: Vector2i.RIGHT, KEY_UP: Vector2i.UP, KEY_DOWN: Vector2i.DOWN}.get(event.keycode, Vector2i.ZERO)
		if by != Vector2i.ZERO and Rect2i(0, 0, SIZE, SIZE).has_point(_at + by):
			_at += by
			queue_redraw()
			accept_event()
		elif event.keycode == KEY_SPACE and not event.echo:
			put(_at)
			accept_event()


func _draw() -> void:
	var one := size / SIZE
	draw_rect(Rect2(Vector2.ZERO, size), Color("0E182D"))
	for y in SIZE:
		for x in SIZE:
			var at := Vector2i(x, y)
			var colour := Color(1, 1, 1, 0.07)
			if runs:
				if _alive.has(at):
					colour = View.CYAN
			elif cells.has(at):
				colour = View.CYAN
			elif at in added:
				colour = View.GOLD
			draw_rect(Rect2(Vector2(at) * one + Vector2.ONE, one - Vector2(2, 2)), colour)
	if has_focus() and not runs:
		draw_rect(Rect2(Vector2(_at) * one, one), Color.WHITE, false, 2)
