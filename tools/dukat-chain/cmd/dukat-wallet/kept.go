package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"time"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

// Trips and voyages outlive this program: each wallet's newest one is a file with its beginning and its log, and playing
// that log again brings it back. A trip from a sealed place holds that place's secret, and nothing else here is one.

// saveEvery is how much of a trip is lost at most when the program is killed.
const saveEvery = 2 * time.Second

type keptWalk struct {
	realm.Start
	Owns                       []int          // it stands before Start.Owns, which is a function
	Lost                       []int          // the same
	Secret                     []byte         // of the sealed place it began at
	Place                      *realm.SetDown // walk.place
	Herds                      *board         // and this one before Start.Herds, which can be anything
	Planet                     uint32
	Chain                      string
	Gate, Companion, Knows     uint32
	Nature                     uint32 // walk.nature
	Day                        int64  // walk.day
	Owned                      []int
	Animals                    []uint32
	Log                        realm.Log
	Tick, AtX, AtY, HeartsLeft int // where the log has to lead
}

type keptCrossing struct {
	realm.Passage
	Chain                 string
	Leaves, Heads, Beyond uint32
	Goal                  string
	Name                  string
	Log                   realm.Steered
	Tick, AtX, AtY        int
}

func (all *walks) file(what, address string) string {
	who, err := account(address)
	if all.dir == "" || err != nil || all.guests[who.String()] {
		return ""
	}
	return filepath.Join(all.dir, what, who.String()+".json")
}

// keep writes one down. The game goes on when the disk refuses: then a restart costs the trip, as it would anyway.
func (all *walks) keep(what, address string, kept any) {
	at := all.file(what, address)
	if at == "" {
		return
	}
	data, err := json.Marshal(kept)
	if err == nil {
		err = os.MkdirAll(filepath.Dir(at), 0o700)
	}
	if err == nil {
		err = os.WriteFile(at+".new", data, 0o600)
	}
	if err == nil {
		err = os.Rename(at+".new", at)
	}
	if err != nil {
		fmt.Fprintf(os.Stderr, "This trip could not be saved: %v.\n", err)
	}
}

func (all *walks) forget(what, address string) {
	if at := all.file(what, address); at != "" {
		_ = os.Remove(at)
	}
}

// kept reads one back into its place. Without a file it says so.
func (all *walks) kept(what, address string, into any) error {
	at := all.file(what, address)
	if at == "" {
		return os.ErrNotExist
	}
	data, err := os.ReadFile(at)
	if err != nil {
		return err
	}
	return json.Unmarshal(data, into)
}

func numbers[K comparable](set map[K]bool) (list []K) {
	for n, in := range set {
		if in {
			list = append(list, n)
		}
	}
	return list
}

func setOf[K comparable](list []K) map[K]bool {
	set := map[K]bool{}
	for _, n := range list {
		set[n] = true
	}
	return set
}

// save writes a trip down, at most every saveEvery unless it is over.
func (all *walks) save(t *walk) {
	if !t.Over && time.Since(t.saved) < saveEvery {
		return
	}
	t.saved = time.Now()
	all.keep("trips", t.Player, keptWalk{Start: t.Start, Owns: numbers(t.mine), Lost: numbers(t.lost), Secret: t.secret, Place: t.place, Herds: boardOf(t.World), Planet: t.planet, Chain: t.chain, Gate: t.start, Companion: t.friend, Knows: t.knows, Nature: t.nature, Day: t.day, Owned: numbers(t.owned),
		Animals: numbers(t.animals), Log: t.log, Tick: t.Tick, AtX: t.X, AtY: t.Y, HeartsLeft: t.Hearts})
}

func boardOf(w realm.World) *board {
	b, _ := w.Herds.(*board)
	return b
}

// trip is a wallet's trip, from memory or from its file, or nil. The caller holds the lock.
func (all *walks) trip(address string) *walk {
	if t := all.all[address]; t != nil {
		return t
	}
	var k keptWalk
	if all.kept("trips", address, &k) != nil || k.Player != address {
		return nil
	}
	t := &walk{planet: k.Planet, chain: k.Chain, start: k.Gate, friend: k.Companion, knows: k.Knows, nature: k.Nature, day: k.Day, secret: k.Secret, place: k.Place, mine: setOf(k.Owns), lost: setOf(k.Lost), owned: setOf(k.Owned), animals: setOf(k.Animals), log: k.Log, saved: time.Now()}
	if k.Herds != nil {
		k.Start.Herds = k.Herds
	}
	k.Start.Owns = func(land int) bool { return t.mine[land] }
	k.Start.Lost = func(land int) bool { return t.lost[land] }
	var err error
	if t.Trip, err = again(k.Start, k.Log, nil); err != nil || t.Tick != k.Tick || t.X != k.AtX || t.Y != k.AtY || t.Hearts != k.HeartsLeft {
		return nil // the rules have changed since
	}
	all.all[address] = t
	return t
}

// again plays a log that may stop on the way. realm.Replay, which the chain uses, takes only trips that have ended.
// "each" sees it after every tick, unless it is nil.
func again(s realm.Start, log realm.Log, each func(*realm.Trip)) (*realm.Trip, error) {
	t, err := realm.Begin(s, nil, nil)
	if err != nil {
		return nil, err
	}
	for i := 0; i < len(log); i++ {
		if log[i] == realm.Stay|0xf0 {
			continue
		}
		var added [][2]int
		act, times := log[i]&15, int(log[i]>>4)+1
		if act == realm.Befriend {
			if i+1 >= len(log) || i+1+int(log[i+1]) >= len(log) {
				return nil, errors.New("this log cannot be read")
			}
			n := int(log[i+1])
			for _, c := range log[i+2 : i+2+n] {
				added = append(added, [2]int{int(c & 15), int(c >> 4)})
			}
			i += 1 + n
		}
		for range times {
			if err := t.Do(act, added); err != nil {
				return nil, err
			}
			if each != nil {
				each(t)
			}
		}
	}
	return t, nil
}

func (all *walks) saveSail(v *crossing) {
	if !v.Over && time.Since(v.saved) < saveEvery {
		return
	}
	v.saved = time.Now()
	all.keep("voyages", v.Player, keptCrossing{Passage: v.Passage, Chain: v.chain, Leaves: v.from, Heads: v.to, Beyond: v.beyond, Goal: v.goal, Name: v.name, Log: v.log, Tick: v.Tick, AtX: v.X, AtY: v.Y})
}

// crossing is a wallet's voyage, from memory or from its file, or nil. The caller holds the lock.
func (all *walks) crossing(address string) *crossing {
	if v := all.sails[address]; v != nil {
		return v
	}
	var k keptCrossing
	if all.kept("voyages", address, &k) != nil || k.Player != address {
		return nil
	}
	v := &crossing{Voyage: realm.Sail(k.Passage, nil), chain: k.Chain, from: k.Leaves, to: k.Heads, beyond: k.Beyond, goal: k.Goal, name: k.Name, log: k.Log, saved: time.Now()}
	for _, b := range k.Log {
		for range int(b>>4) + 1 {
			if v.Steer(b&15) != nil {
				return nil
			}
		}
	}
	if v.Tick != k.Tick || v.X != k.AtX || v.Y != k.AtY {
		return nil
	}
	all.sails[address] = v
	return v
}
