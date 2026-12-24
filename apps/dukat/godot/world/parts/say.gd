class_name Say
## Words and numbers, as a person says them.

const GOODS: Array[String] = ["wood", "ore", "fish", "grain"]
const ARROWS: Array[String] = ["right", "down and right", "down", "down and left", "left", "up and left", "up", "up and right"]


static func sentence(text: String) -> String:
	if text.is_empty():
		return "Something went wrong."
	return text[0].to_upper() + text.substr(1) + ("" if text[-1] in ".!?" else ".")


static func count(n: int) -> String:
	var text := str(absi(n))
	for at in range(text.length() - 3, 0, -3):
		text = text.insert(at, ",")
	return ("-" if n < 0 else "") + text


static func plural(n: int, one: String, more: String) -> String:
	return count(n) + " " + (one if n == 1 else more)


static func goods(g: Dictionary) -> String:
	var all := PackedStringArray()
	for k in GOODS:
		if int(g.get(k, 0)):
			all.append(count(int(g[k])) + " " + k)
	return ", ".join(all) if all.size() else "nothing"


static func land(n: int) -> String:
	return "Land %d · %d" % [n % 64, n / 64]


## "3 days", "5 hours", "12 minutes"
static func days(seconds: float) -> String:
	if seconds > 172800:
		return plural(roundi(seconds / 86400), "day", "days")
	if seconds > 7200:
		return plural(roundi(seconds / 3600), "hour", "hours")
	return plural(maxi(1, roundi(seconds / 60)), "minute", "minutes")


## "12 squares up and left"
static func way(from: Vector2i, to: Vector2i) -> String:
	var turn := roundi(Vector2(to - from).angle() / (PI / 4))
	return plural(maxi(absi(to.x - from.x), absi(to.y - from.y)), "square", "squares") + " " + ARROWS[posmod(turn, 8)]
