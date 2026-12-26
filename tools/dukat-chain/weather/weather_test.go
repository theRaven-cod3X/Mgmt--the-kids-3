package weather

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"os"
	"testing"
)

func TestSameAsThePage(t *testing.T) {
	var want struct {
		Days  []uint64
		Lands []struct {
			Name, Sha256      string
			Readings, Weather []int
		}
	}
	text, err := os.ReadFile("testdata/tests.json")
	if err != nil || json.Unmarshal(text, &want) != nil || len(want.Lands) != 6 {
		t.Fatal("testdata/tests.json", err)
	}
	lands := []func(x, y int) bool{
		func(x, y int) bool { return false }, func(x, y int) bool { return true }, func(x, y int) bool { return x == 100 && y == 37 },
		func(x, y int) bool { return y < 128 }, func(x, y int) bool { return (x*x+3*y)%29 == 0 },
		func(x, y int) bool { return (x*y+x)%37 < 2 && x*x+y*y < 40000 },
	}
	for n, l := range want.Lands {
		packed := make([]byte, Side*Side/8)
		for i := 0; i < Side*Side; i++ {
			if lands[n](i%Side, i/Side) {
				packed[i/8] |= 1 << (i % 8)
			}
		}
		if sum := sha256.Sum256(packed); hex.EncodeToString(sum[:]) != l.Sha256 {
			t.Fatal("another land", l.Name)
		}
		for k, day := range want.Days {
			if Reading(packed, day) != l.Readings[k] || int(Of(packed, day)) != l.Weather[k] {
				t.Errorf("%s, day %d: %d %d, want %d %d", l.Name, day, Reading(packed, day), Of(packed, day), l.Readings[k], l.Weather[k])
			}
		}
	}
}

func BenchmarkOf(b *testing.B) {
	packed := make([]byte, Side*Side/8)
	for i := range packed {
		packed[i] = byte(i * 7)
	}
	for i := 0; i < b.N; i++ {
		Of(packed, uint64(i))
	}
}

func TestAnswerTellsRegionsAndEveryLand(t *testing.T) {
	sky := func(x, y int) uint8 { // storm over the second region, one land of snow in the last
		switch {
		case x >= 8 && x < 16 && y < 8:
			return 5
		case x == 63 && y == 63:
			return 6
		}
		return 1
	}
	a := Answer("ab", sky)
	if len(a) != 128 || a[:3] != "151" || a[63] != '1' {
		t.Fatal(a)
	}
	if b := Answer("ab", func(x, y int) uint8 {
		if x == 63 && y == 63 {
			return 1
		}
		return sky(x, y)
	}); b[:64] != a[:64] || b == a {
		t.Fatal("one land more or less has to show")
	}
	if Answer("cd", sky) == a {
		t.Fatal("an answer is good for one day only")
	}
}
