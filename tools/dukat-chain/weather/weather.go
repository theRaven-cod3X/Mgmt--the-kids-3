// Package weather is the weather over the lands (docs/PLANET.md): a land of the ready planet and the number
// of the day give the weather of that day. Whole numbers only, so every computer comes to the same.
package weather

import (
	"crypto/sha256"
	"encoding/hex"
)

const (
	Side   = 256
	band   = 8
	days   = 64
	season = 7
)

// Names in the order of the numbers that a chain keeps.
var Names = [8]string{"clear", "sun", "cloud", "mist", "rain", "storm", "snow", "frost"}

var table = [4][16]uint8{
	{1, 1, 1, 1, 1, 0, 0, 2, 2, 3, 4, 4, 4, 4, 5, 5}, // spring
	{1, 1, 1, 1, 1, 1, 1, 0, 0, 2, 2, 4, 4, 5, 5, 5}, // summer
	{0, 0, 0, 0, 1, 1, 0, 2, 2, 3, 3, 4, 4, 4, 5, 5}, // autumn
	{7, 7, 7, 7, 7, 7, 0, 2, 2, 3, 6, 6, 6, 6, 5, 5}, // winter
}

// Reading tells how full the band of a day is, from 0 to 15, where 8 is as full as the whole land. The land is packed as
// in the mining module: square i is bit i%8 of byte i/8, row after row. An empty land always reads 8.
func Reading(packed []byte, day uint64) int {
	if len(packed) != Side*Side/8 {
		return 8
	}
	all, in, at := 0, 0, int(day%days)
	columns, from := at >= Side/band, at%(Side/band)*band
	for i := 0; i < Side*Side; i++ {
		if packed[i/8]>>(i%8)&1 == 0 {
			continue
		}
		all++
		k := i / Side
		if columns {
			k = i % Side
		}
		if k >= from && k < from+band {
			in++
		}
	}
	if all == 0 {
		return 8
	}
	return min(15, in*256/all)
}

// Seasons in the order of the year, which has four times seven days.
var Seasons = [4]string{"spring", "summer", "autumn", "winter"}

// Season is a place in Seasons.
func Season(day uint64) int { return int(day / season % 4) }

// Of gives the weather of a day, counted from 0.
func Of(packed []byte, day uint64) uint8 { return table[Season(day)][Reading(packed, day)] }

const (
	// Lands is how many lands a planet has each way, and Region how many a region has.
	Lands  = 64
	Region = 8
)

// Answer is what a computer with the job "weather" says about a day (../dukat/register.go): one digit for each of the 64
// regions, row after row, and a hash of the weather over every single land. The day's number goes into the hash, so
// yesterday's answer is none for today. sky gives the weather over a land.
func Answer(seed string, sky func(x, y int) uint8) string {
	all, text := make([]byte, 0, Lands*Lands), make([]byte, 0, Region*Region+2*sha256.Size)
	for y := range Lands {
		for x := range Lands {
			all = append(all, sky(x, y))
		}
	}
	for i := range Lands / Region * Lands / Region {
		var count [len(Names)]int
		for k := range Region * Region {
			count[all[(i/(Lands/Region)*Region+k/Region)*Lands+i%(Lands/Region)*Region+k%Region]]++
		}
		most := 0 // of those that are as common, the first in Names
		for w := range count {
			if count[w] > count[most] {
				most = w
			}
		}
		text = append(text, '0'+byte(most))
	}
	sum := sha256.Sum256(append([]byte("pip-weather/1\n"+seed+"\n"), all...))
	return string(hex.AppendEncode(text, sum[:]))
}
