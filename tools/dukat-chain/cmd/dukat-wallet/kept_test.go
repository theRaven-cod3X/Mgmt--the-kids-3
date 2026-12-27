package main

import (
	"bytes"
	"fmt"
	"os"
	"path/filepath"
	"reflect"
	"testing"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/pilot"
)

func keeping(dir string) *walks {
	return &walks{all: map[string]*walk{}, sails: map[string]*crossing{}, planets: map[uint32]planet{}, guests: map[string]bool{}, seals: map[string]sealed{}, heard: map[string]*echo{}, unseen: map[string]*unseen{}, signs: map[string]*signs{}, dir: dir}
}

// A trip and a voyage go on where they stopped when the program starts again.
func TestTripsOutliveTheProgram(t *testing.T) {
	dir := t.TempDir()
	first := keeping(dir)
	who := first.guest()
	delete(first.guests, who) // here it is a wallet
	g := realm.Gates("Pip")[0]
	s := realm.Start{World: realm.World{Seed: "Pip"}, Player: who, Number: 3, X: g.X, Y: g.Y, Friend: -1, Room: 4, Patron: 2}
	played, err := pilot.Trip(s)
	if err != nil {
		t.Fatal(err)
	}
	for _, part := range []int{0, len(played.Log) / 2, len(played.Log)} {
		log := played.Log[:part:part]
		trip, err := again(s, log, nil)
		if err != nil { // the cut went through the squares of a puzzle
			t.Fatal(err)
		}
		w := &walk{Trip: trip, planet: 7, chain: "c", start: uint32(g.Land()), friend: 5, mine: map[int]bool{9: true}, owned: map[int]bool{1: true}, animals: map[uint32]bool{2: true}, log: log}
		first.save(w)
		next := keeping(dir)
		back := next.trip(who)
		if back == nil {
			t.Fatalf("the trip is lost after %d of %d", part, len(played.Log))
		}
		if !reflect.DeepEqual(back.view(), w.view()) || !reflect.DeepEqual(back.log, w.log) && part > 0 || back.planet != 7 || back.chain != "c" || back.start != w.start || back.friend != 5 || !back.Owns(9) || back.Owns(8) || !back.owned[1] || !back.animals[2] {
			t.Fatalf("another trip came back after %d of %d", part, len(played.Log))
		}
		for range 50 { // and it goes on the same way
			if a, b := w.act(3, nil), back.act(3, nil); (a == nil) != (b == nil) {
				t.Fatal(a, b)
			}
		}
		if !reflect.DeepEqual(back.view(), w.view()) {
			t.Fatal("the trips part afterwards")
		}
	}
	first.forget("trips", who)
	if keeping(dir).trip(who) != nil {
		t.Fatal("a trip the chain has came back")
	}

	p := realm.Passage{From: "Pip", To: "Ithaca", Length: realm.SeaLong(0, 1), Player: who, Ship: 4, Number: 1}
	_, log, err := pilot.Cross(p)
	if err != nil {
		t.Fatal(err)
	}
	v := &crossing{Voyage: realm.Sail(p, nil), chain: "c", to: 1, name: "Argo"}
	for _, b := range log[:len(log)/2] {
		for range int(b>>4) + 1 {
			_ = v.Steer(b & 15)
			v.log.Add(b & 15)
		}
	}
	first.saveSail(v)
	if back := keeping(dir).crossing(who); back == nil || !reflect.DeepEqual(back.view(), v.view()) || !reflect.DeepEqual(back.log, v.log) {
		t.Fatal("another voyage came back")
	}
}

func TestOnlyWalletsHaveTheirTripsKept(t *testing.T) {
	dir := t.TempDir()
	all := keeping(dir)
	who := all.guest()
	all.keep("trips", who, 1)
	all.keep("trips", "../../"+who, 1)
	if list, _ := os.ReadDir(dir); len(list) > 0 {
		t.Fatal("something was written down")
	}
	delete(all.guests, who)
	all.keep("trips", who, 1)
	if at, err := os.Stat(filepath.Join(dir, "trips", who+".json")); err != nil || at.Mode().Perm() != 0o600 {
		t.Fatal(at, err)
	}
	if all.trip(who) != nil || all.trip("../trips/"+who) != nil {
		t.Fatal("a file that holds no trip became one")
	}
}

// An echo walks where the trip went, whether the player has a patron and lands by now or not.
func TestAnEchoTakesTheSameWay(t *testing.T) {
	g := realm.Gates("Pip")[0]
	s := realm.Start{World: realm.World{Seed: "Pip"}, Player: "somebody", Number: 1, X: g.X, Y: g.Y, Friend: -1, Room: realm.LandsEach}
	p, err := pilot.Trip(s)
	if err != nil {
		t.Fatal(err)
	}
	m := &realm.MsgTrip{Player: s.Player, Number: 1, Start: uint32(g.Land()), Log: p.Log}
	since := realm.LandNFT{Number: uint32(p.Camps[0].Land), Owner: s.Player, FreedBy: s.Player, Height: 9, X: uint32(p.Camps[0].X), Y: uint32(p.Camps[0].Y)}
	e := echoOf(m, 9, realm.World{Seed: "Pip", Tide: 3}, []realm.LandNFT{since}, nil, nil, 0, realm.MsgTripResponse{})
	if e == nil || e.Ticks != p.Tick {
		t.Fatal("no echo")
	}
	if end := e.Path[len(e.Path)-1]; end[1] != p.X || end[2] != p.Y || len(e.Path) < 50 {
		t.Fatal("it went elsewhere", end, p.X, p.Y)
	}
	for i := 1; i < len(e.Path); i++ {
		if a, b := e.Path[i-1], e.Path[i]; a[0] >= b[0] || max(a[1]-b[1], b[1]-a[1], a[2]-b[2], b[2]-a[2]) != 1 {
			t.Fatal("it jumps", a, b)
		}
	}
	if echoOf(m, 9, realm.World{Seed: "Pip"}, []realm.LandNFT{since}, nil, nil, 5, realm.MsgTripResponse{}) == nil {
		t.Fatal("a patron chosen later hides the echo")
	}
	m.Log = m.Log[:len(m.Log)-1]
	if echoOf(m, 9, realm.World{Seed: "Pip"}, nil, nil, nil, 0, realm.MsgTripResponse{}) != nil {
		t.Fatal("a trip without an end has an echo")
	}
}

// On a planet that grew from a board, the trip still knows whose board it is.
func TestATripKeepsItsBoard(t *testing.T) {
	b, dir := &board{Node: "n", Chain: "c", World: "w"}, t.TempDir()
	who := keeping(dir).guest()
	for i := range realm.Lands * realm.Lands { // so that nothing asks a node
		pieces.known[fmt.Sprintf("c 0 w %d %d", i%realm.Lands, i/realm.Lands)] = bytes.Repeat([]byte{0x33}, 256*256/8)
	}
	defer clear(pieces.known)
	g := realm.Gates("Pip")[0]
	s := realm.Start{World: realm.World{Seed: "Pip", Herds: b}, Player: who, Number: 1, X: g.X, Y: g.Y, Friend: -1, Room: 4}
	trip, err := again(s, nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	keeping(dir).save(&walk{Trip: trip, planet: 3, chain: "c"})
	back := keeping(dir).trip(who)
	if back == nil || !reflect.DeepEqual(back.World.Herds, b) {
		t.Fatal("the board is forgotten")
	}
}
