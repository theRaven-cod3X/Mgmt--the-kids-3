class_name Sounds
extends Node
## Short sounds, made from square waves. A browser is silent until somebody presses something.

const RATE := 22050
## From, to (in Hertz), seconds, and how loud.
const ALL := {
	"strike": [520.0, 180.0, 0.09, 0.22],
	"beaten": [330.0, 880.0, 0.18, 0.25],
	"hurt": [180.0, 70.0, 0.22, 0.32],
	"wood": [240.0, 200.0, 0.07, 0.2],
	"stone": [420.0, 390.0, 0.06, 0.2],
	"heart": [523.0, 784.0, 0.22, 0.2],
	"friend": [392.0, 1175.0, 0.45, 0.22],
	"free": [262.0, 1047.0, 0.6, 0.24],
	"fell": [220.0, 45.0, 0.8, 0.3],
}

var on := true
var _players := {}


func _ready() -> void:
	for name_: String in ALL:
		var player := AudioStreamPlayer.new()
		player.stream = _tone.callv(ALL[name_])
		add_child(player)
		_players[name_] = player


func play(names: Array) -> void:
	if on:
		for n: String in names:
			if _players.has(n):
				_players[n].play()


func _tone(from: float, to: float, seconds: float, loud: float) -> AudioStreamWAV:
	var n := int(RATE * seconds)
	var data := PackedByteArray()
	data.resize(n * 2)
	var turn := 0.0
	for i in n:
		var share := float(i) / n
		# Three steps instead of a slide sound like an old game console.
		turn += lerpf(from, to, floorf(share * 4.0) / 3.0) / RATE
		var wave := (1.0 if fmod(turn, 1.0) < 0.5 else -1.0) * loud * minf(1.0, (1.0 - share) * 3.0) * minf(1.0, i / 60.0)
		data.encode_s16(i * 2, int(wave * 32767.0))
	var out := AudioStreamWAV.new()
	out.format = AudioStreamWAV.FORMAT_16_BITS
	out.mix_rate = RATE
	out.data = data
	return out
