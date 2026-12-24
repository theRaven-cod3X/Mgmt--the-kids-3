class_name Art
## The small pictures, eight by eight dots each. They are the same as on the page version (art.js of dukat-wallet).

const INK := {
	"k": Color("#24130A"),
	"w": Color("#FFFFFF"),
	"g": Color("#3E9B5F"),
	"G": Color("#8FD07A"),
	"b": Color("#8A5A33"),
	"B": Color("#C98F55"),
	"y": Color("#FFC857"),
	"o": Color("#F2A33A"),
	"r": Color("#D9434A"),
	"R": Color("#7E1F2B"),
	"s": Color("#9AA3AD"),
	"S": Color("#5C6670"),
	"v": Color("#7B4FC9"),
	"V": Color("#B9C8F0"),
	"p": Color("#F0B7A4"),
	"t": Color("#1F8A96"),
	"u": Color("#2B2A3A"),
}
const ROWS := {
	"player": "..rrrr../.rykkyr./..kppk../..pppp../.wwwwww./.pwyywp./..wwww../..b..b..",
	"satyr": ".y....y./.bbbbbb./.bpkpkb./..pppp../.pppppp./.pppppp./..bbbb../..b..b..",
	"centaur": ".bbb..../.pkp..../.ppp..../.rrr..../.BBBBBBb/.BBBBBB./.B.BB.B./.k.kk.k.",
	"minotaur": "w......w/ww.bb.ww/.bbbbbb./.brbbrb./..bppb../bbbkkbbb/.bbbbbb./.bb..bb.",
	"cyclops": "..BBBB../.BBBBBB./.BwwwwB./.BwkkwB./.BBBBBB./BBBrrBBB/B.bbbb.B/..B..B..",
	"harpy": "...uu.../..uppu../v.pkkp.v/vv.pp.vv/VvvVVvvV/VVvVVvVV/...VV.../..y..y..",
	"hoplite": "..rrr.../..yyy..y/..ykk..y/.rrpp..y/ryyyrppy/ryryr..y/ryyyr..y/.rr.b..y",
	"gate": "...ww.../..wwww../.wwyyww./wwwwwwww/.w.ww.w./.w.ww.w./.w.ww.w./ssssssss",
	"camp": "....r.../....rr../...ww.../..wwww../.wwwwww./..w..w../..wyyw../.ssssss.",
	"cypress": "...g..../..ggg.../..gGg.../.ggggg../.gGggg../.ggggg../...b..../...b....",
	"olive": "..GGG.../.GgGGG../GGGGgGG./GgGGGGg./.GGbGG../...b..../..bb..../........",
	"ruin": "......../.www..../..w...../..w..ww./..w...w./..w...w./.sss.sss/........",
	"stone": "......../......../...ss.../..ssSs../.sssSSs./.sSSSSS./......../........",
	"wave": "......../......../.V....../V.V..V../...VV.V./......../......../........",
	"reed": "......../.y...y../.g.y.g../.g.g.g../.ggg.g../..g.gg../..g.g.../........",
	"farm": "......../y.y.y.y./yyyyyyyy/.g.g.g.g/y.y.y.y./yyyyyyyy/.g.g.g.g/........",
	"workshop": ".....ss./.rrrrss./rrrrrrr./.wwwwww./.wkkwyw./.wkkwyw./.wkkwww./........",
	"wall": "......../......../s.ss.ss./ssssssss/sSssSssS/ssssssss/SssSssSs/........",
	"watchtower": "..rrr.../.rrrrr../..wkw.../..www.../..wsw.../..www.../..wsw.../.sssss..",
	"shrine": "......../...yy.../..wwww../.wwwwww./..w..w../..w..w../.ssssss./........",
	"asleep": "......../......../...ss.../..ssss../.ssSSss./tttttttt/.tttttt./tttttttt",
	"Tortoise": "......../..gggg../.gGgGgg./ggGgGgGG/gGgGgGGk/.BBBBBGG/.B...B../........",
	"Bee": "..ss.ss./..sssss./...sss../.ykykyy./kykykykk/.ykykyy./..k.k.../........",
	"Hare": ".w..w.../.wp.wp../.ww.ww../.wwwww../.wkwkw../.wwpww../.wwwwwww/.ww..ww.",
	"Seal": "......../.ss...../skss..../.Ssss..S/..sssssS/.Sssss.S/SS..SS../........",
	"Goat": "s....s../.s..s.../.wwww.../.kwwk.../.wwwwwww/..wwwwww/..w.w.ww/..k.k.kk",
	"Frog": "......../.G....G./GkG..GkG/GGGGGGGG/GrrrrrrG/.GGGGGG./GG.GG.GG/........",
	"Ant": ".k....../..kk..../.krrk.../.rrrrkrr/..rr.rrr/.k.kk.rr/k..k.k../........",
	"Owl": ".b....b./.bbbbbb./.ykyyky./.yyooyy./.bBBBBb./.bBBBBb./..bbbb../..o..o..",
	"Raven": "......../..uuu.../.uuwku../ooouuuu./..uuuuuu/...uuuSu/....o.o./........",
	"hind": ".y..y.../.yy.y.../..yyy.../.ykyy.../.yyyy.../...yyyyy/...yyyyw/...o...o",
	"lion": ".bbbb.../bbyybb../bykykb../byyyyb.b/bbwwbbyb/.byyyyy./..yyyyy./..y.y.y.",
	"hydra": ".G..G..G/GkGGkGGk/gg.gg.gg/.g..g..g/.gg.g.gg/..ggggg./.gGgGgG./gggggggg",
	"boar": "......../..kkkk../.bbbbbbk/bkbbbbbb/bbbbbbbb/wrbbbbb./.wb.b.b./..k.k.k.",
	"bird": "...oo.../s.oook.s/ss.oo.ss/sSsoosSs/SsSooSsS/s.SooS.s/...SS.../..y..y..",
	"bull": "y......y/yy.ww.yy/.wwwwww./.wkwwkw./..wwww../..pkkp../.wwwwww./.ww..ww.",
	"cerberus": "u..uu..u/ruuruuru/uuuuuuuu/w.uwwu.w/.uuuuuu./.uuuuuu./.uu..uu./.u....u.",
	"lair": "......../...ss.../..ssss../.sskkss./.skkkks./sskkkkSs/sSkkkkSs/SSkkkkSS",
}

## The great monsters among them, in the chain's order.
const BEASTS: Array[String] = ["lion", "hydra", "boar", "bird", "bull", "cerberus"]

## All of them lie side by side in one picture, so a whole forest is drawn in one go.
static var sheet: ImageTexture
static var _place := {}


static func _static_init() -> void:
	var image := Image.create_empty(ROWS.size() * 10, 10, false, Image.FORMAT_RGBA8)
	for name: String in ROWS:
		var from := _place.size() * 10 + 1
		var rows: PackedStringArray = ROWS[name].split("/")
		for y in 8:
			for x in 8:
				if rows[y][x] != ".":
					image.set_pixel(from + x, y + 1, INK[rows[y][x]])
		_place[name] = Rect2(from, 1, 8, 8)
	sheet = ImageTexture.create_from_image(image)


## Draws one on a canvas. A width below zero turns it around.
static func stamp(on: CanvasItem, name: String, at: Rect2) -> void:
	on.draw_texture_rect_region(sheet, at, _place[name])
