class_name Doors
extends Node
## The way to dukat-wallet, which plays the game, and to Keplr, which signs. docs/WORLD-DOORS.md is the agreement.
## An answer is always a Dictionary. If something went wrong it has "error", ready to show.

const KNOWN := 1

## Where dukat-wallet answers. In a browser it is the page's own address.
var base := "http://127.0.0.1:8119"
## Who asked for less motion sees less.
var calm := false

var _page: JavaScriptObject
var _kept: Array[JavaScriptObject] = [] # a callback lives only as long as somebody holds it
var _free: Array[HTTPRequest] = []


func _init() -> void:
	if OS.has_feature("web"):
		base = JavaScriptBridge.get_interface("location").origin
		_page = JavaScriptBridge.get_interface("doors")
		calm = _page.calm()


func ask(path: String, body: Variant = null) -> Dictionary:
	if _page:
		return await _answer(func(done: JavaScriptObject) -> void: _page.ask(path, "" if body == null else JSON.stringify(body), done))
	var http: HTTPRequest = _free.pop_back()
	if http == null:
		http = HTTPRequest.new()
		http.timeout = 30
		add_child(http)
	var error: Error
	if body == null:
		error = http.request(base + "/api/" + path)
	else:
		error = http.request(base + "/api/" + path, ["Content-Type: application/json"], HTTPClient.METHOD_POST, JSON.stringify(body))
	if error != OK:
		_free.append(http)
		return {"error": "This question could not be sent."}
	var back: Array = await http.request_completed
	_free.append(http)
	if back[0] != HTTPRequest.RESULT_SUCCESS:
		return {"error": "dukat-wallet no longer answers. Start \"dukat-wallet page\" again."}
	var got: Variant = JSON.parse_string((back[3] as PackedByteArray).get_string_from_utf8())
	if not got is Dictionary:
		return {"error": "dukat-wallet gave an answer that makes no sense."}
	if got.has("error"):
		got.error = Say.sentence(got.error)
	elif back[1] != 200:
		got.error = "Something went wrong."
	return got


## A file of the page, such as a letter shape. Empty if there is none.
func file(path: String) -> PackedByteArray:
	var http := HTTPRequest.new()
	add_child(http)
	http.request(base + "/" + path)
	var back: Array = await http.request_completed
	http.queue_free()
	return back[3] if back[1] == 200 else PackedByteArray()


## Asks Keplr who the player is: "address" and "name", or "none" when this browser has no Keplr.
func connect_wallet() -> Dictionary:
	if _page:
		return await _answer(func(done: JavaScriptObject) -> void: _page.join(done))
	# In the editor there is no Keplr. An address after "--" is enough to look and to walk, but not to sign.
	var given := OS.get_cmdline_user_args()
	return {"address": given[0], "name": "Editor"} if given.size() else {"none": true}


## Keplr shows it and signs it. Gives "result" and "fee" once a block has it.
func sign(intent: Dictionary, sent: Callable) -> Dictionary:
	if not _page:
		return {"error": "Only a browser with Keplr can sign."}
	var told := JavaScriptBridge.create_callback(func(_args: Array) -> void: sent.call())
	_kept.append(told)
	var got := await _answer(func(done: JavaScriptObject) -> void: _page.sign(JSON.stringify(intent), done, told))
	_kept.erase(told)
	return got


signal _answered(id: int)
var _last := 0


func _answer(start: Callable) -> Dictionary:
	_last += 1
	var id := _last
	var back := []
	var done := JavaScriptBridge.create_callback(func(args: Array) -> void:
		back.append(args[0])
		_answered.emit(id))
	_kept.append(done)
	start.call(done)
	while back.is_empty():
		await _answered
	_kept.erase(done)
	return JSON.parse_string(back[0])


## For somebody who listens to the page.
func say(words: String) -> void:
	if _page:
		_page.say(words)


## Everything that is not drawn here is on the page version.
func rooms(planet: int) -> void:
	if _page:
		_page.rooms(planet)
	else:
		OS.shell_open(base + "/realm.html#planet=%d" % planet)


## Where ships sail to a planet that this player has not reached yet.
func harbour(planet_: int) -> void:
	if _page:
		_page.harbour(planet_)
	else:
		OS.shell_open(base + "/sail.html#to=%d" % planet_)


## Pip's tasks, the deer with golden antlers and Svetovit's riddle: "tasks", "hind" and "riddle". Empty in the editor.
func today() -> Dictionary:
	return JSON.parse_string(_page.today()) if _page else {}


## Whether the player wants sound is remembered by the browser.
func silent() -> bool:
	return _page.silent() if _page else false


func keep_sound(on: bool) -> void:
	if _page:
		_page.sound(on)


## The player's stars, story and painted eggs.
func sky() -> void:
	if _page:
		_page.sky()
	else:
		OS.shell_open(base + "/sky.html")


## The planet that the page's address names. 0 is the first.
func planet() -> int:
	return int(_page.planet()) if _page else 0


func visit(planet_: int) -> void:
	if _page:
		_page.visit(planet_)
