package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"sync"

	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden/prove"
)

// Hidden ways (../../realm/unseen.go). This program works out the map and makes the proofs on this computer. Where the
// player is never leaves it, unless the player asks a validator's computer for the proof (prover.go).

// terrain is a planet as a proof needs it.
type terrain struct {
	ground *hidden.Map
	starts *hidden.StartList
	err    error
}

var (
	terrains    = map[string]func() terrain{} // the newest few would do, but the sea rises once a week
	terrainLock sync.Mutex
)

// terrainOf looks at a whole planet, which takes this computer up to a minute, and writes the map down under dir. Everybody
// who asks meanwhile gets the same one.
func terrainOf(dir string, w realm.World) terrain {
	sum := sha256.New()
	fmt.Fprintf(sum, "%s\n%d\n", w.Seed, w.Tide)
	if w.Grown != nil {
		fmt.Fprintf(sum, "%d\n%x", w.Grown.Land, w.Grown.Board)
	}
	name := fmt.Sprintf("%x", sum.Sum(nil)[:12])
	terrainLock.Lock()
	one, ok := terrains[name]
	if !ok {
		one = sync.OnceValue(func() (t terrain) {
			if t.starts, t.err = startsOf(w); t.err != nil {
				return t
			}
			at := filepath.Join(dir, "maps", name)
			if data, err := os.ReadFile(at); err == nil {
				if len(data) > sha256.Size && bytes.Equal(checksum(data[sha256.Size:]), data[:sha256.Size]) {
					if t.ground, ok = hidden.Known(data[sha256.Size:], w.Open); ok {
						return t
					}
				}
			}
			t.ground = hidden.Survey(w.Open)
			data := t.ground.Lands()
			if os.MkdirAll(filepath.Dir(at), 0o700) == nil { // without a file it is worked out again next time
				_ = os.WriteFile(at, append(checksum(data), data...), 0o600)
			}
			return t
		})
		terrains[name] = one
	}
	terrainLock.Unlock()
	return one()
}

var startLists sync.Map // by the planet and the sea, as chance finds the same places each time

func startsOf(w realm.World) (*hidden.StartList, error) {
	type key struct {
		seed        string
		tide, first int
	}
	at := key{w.Seed, w.Tide, -1}
	if w.Grown != nil {
		at.first = w.Grown.Land
	}
	if have, ok := startLists.Load(at); ok {
		return have.(*hidden.StartList), nil
	}
	list, err := w.Starts()
	if err == nil {
		startLists.Store(at, list)
	}
	return list, err
}

func checksum(data []byte) []byte {
	sum := sha256.Sum256(data)
	return sum[:]
}

// mapOfTheDay answers the question of the job "maps".
func (p *program) mapOfTheDay(ctx context.Context, today *dukat.QueryJobsResponse) (string, error) {
	c, err := dial(ctx, p.node)
	if err != nil {
		return "", err
	}
	now, err := realm.NewQueryClient(c).Realm(ctx, &realm.QueryRealmRequest{})
	if err != nil {
		return "", plain(err)
	}
	if now.Realm.Seed == "" {
		return "none", nil // the founder has not made the first land yet, and everybody sees that
	}
	w := c.worldOf(now)
	w.Tide = now.Realm.MapTide(today.Day)
	t := terrainOf(p.dir, w)
	if t.err != nil {
		return "none", nil // nothing but peaks is left
	}
	return w.MapAnswer(t.ground, t.starts, today.Seed), nil
}

// stop is a sealed place on a hidden way. Its salt opens the note that the chain keeps.
type stop struct {
	X, Y       int
	Note, Salt []byte
}

// keptStops is how many are kept for each planet beside the one the chain knows: walks that it has not taken yet.
const keptStops = 8

// unseen is one wallet's hidden way, as this program sees it.
type unseen struct {
	planet uint32
	number uint32 // of the walk that a proof is for
	helper string // the validator whose computer is asked, or nobody
	from   hidden.Place
	tide   uint32
	goal   hidden.Place // where the page wants to go
	made   sdk.Msg
	steps  int
	err    error
	done   chan struct{}
}

// mapFor is the newest map of the chain that fits the sea now.
func mapFor(maps []realm.GroundMap, tide int) (m realm.GroundMap, ok bool) {
	if i := slices.IndexFunc(maps, func(m realm.GroundMap) bool { return int(m.Tide) == tide }); i >= 0 {
		return maps[i], true
	}
	if len(maps) == 0 {
		return m, false
	}
	return maps[len(maps)-1], true
}

// hiddenAt is where a wallet is on its hidden way. The caller holds the lock.
func (all *walks) hiddenAt(w realm.World, chain, address string, planet uint32, p *realm.QueryPlayerResponse) (state string, at realm.SetDown, salt []byte, err error) {
	out := p.SettingOut
	if out.Walks > 0 {
		for _, s := range all.sealed(address, chain).Stops[planetKey(planet)] {
			if bytes.Equal(s.Note, out.Note) {
				return "ready", realm.SetDown{X: uint32(s.X), Y: uint32(s.Y)}, s.Salt, nil
			}
		}
		return "lost", at, nil, errLost
	}
	secret := all.secret(address, chain, planet, out)
	if secret == nil {
		return "lost", at, nil, errLost
	}
	m, ok := mapFor(p.Maps, w.Tide)
	if !ok {
		return "waits", at, nil, errors.New("the validators have no map of this planet today")
	}
	w.Tide = int(m.Tide)
	starts, err := startsOf(w)
	if err != nil {
		return "used", at, nil, err
	}
	number, err := hidden.StartOf(secret, out.Chance)
	if err != nil {
		return "lost", at, nil, err
	}
	return "ready", realm.SetDown{X: uint32(starts.Places[number].X), Y: uint32(starts.Places[number].Y)}, nil, nil
}

// unseenView is what the page needs beside the place.
type unseenView struct {
	Walks uint32 `json:"walks"`
	Left  uint32 `json:"left"`
	Steps int    `json:"steps"` // at most, of one walk
	Fee   string `json:"fee"`
	// Helpers can make the proof instead, for HelpFee more. Wish is the proof that one of them works on.
	Helpers []helperView `json:"helpers,omitempty"`
	HelpFee string       `json:"helpFee"`
	Wish    *wishView    `json:"wish,omitempty"`
	Told    string       `json:"told,omitempty"` // the helper that knows this place too
	Found   *foundView   `json:"found,omitempty"`
}

// goUnseen makes the proof of a walk towards a place. The page asks again until it is there, because that takes a while.
func (all *walks) goUnseen(r *http.Request, c *chain) (any, error) {
	var ask struct {
		Address string `json:"address"`
		Planet  uint32 `json:"planet"`
		X       int    `json:"x"`
		Y       int    `json:"y"`
		Helper  string `json:"helper"`
	}
	if err := json.NewDecoder(r.Body).Decode(&ask); err != nil {
		return nil, errors.New("this request cannot be read")
	}
	who, err := account(ask.Address)
	if err != nil {
		return nil, err
	}
	now, _, _, err := c.realm(r.Context(), ask.Planet)
	if err != nil {
		return nil, err
	}
	p, err := realm.NewQueryClient(c).Player(r.Context(), &realm.QueryPlayerRequest{Planet: ask.Planet, Address: who.String()})
	if err != nil {
		return nil, plain(err)
	}
	out := p.SettingOut
	if out == nil || !out.Hidden || out.Used {
		return nil, errors.New("chance has to set you down for a hidden way first")
	}
	if out.Walks >= realm.WalksEach {
		return nil, errors.New("your hidden way is over. Begin your trip where you are")
	}
	if p.Wish != nil {
		return nil, errors.New("a validator's computer is still making your last proof")
	}
	var helper *realm.ProofHelper
	if ask.Helper != "" {
		if helper, err = c.helper(r.Context(), ask.Helper); err != nil {
			return nil, err
		}
	}
	w := c.worldOf(now)
	m, ok := mapFor(p.Maps, w.Tide)
	if !ok {
		return nil, errors.New("the validators have no map of this planet today")
	}
	w.Tide = int(m.Tide)

	all.mutex.Lock()
	defer all.mutex.Unlock()
	_, at, salt, err := all.hiddenAt(w, c.ChainID, who.String(), ask.Planet, p)
	if err != nil {
		return nil, err
	}
	from, goal := hidden.Place{X: int(at.X), Y: int(at.Y)}, hidden.Place{X: ask.X, Y: ask.Y}
	u := all.unseen[who.String()]
	if u == nil || u.goal != goal || u.helper != ask.Helper || u.planet != ask.Planet || u.number != out.Walks+1 || u.from != from || u.tide != m.Tide {
		if u != nil {
			select {
			case <-u.done:
			default:
				return nil, errors.New("the last proof is still being made. Wait a moment")
			}
		}
		way := hidden.Way(w.Open, from, goal)
		if way == nil {
			return nil, errors.New("one walk cannot reach this place. Choose a nearer one that is not across water or snow")
		}
		way = hidden.Within(way)
		fresh := hidden.Fresh()
		walk := hidden.Walk{Path: way, Salt: salt, NewSalt: fresh[:]}
		if salt == nil {
			walk.Secret, walk.Chance = all.secret(who.String(), c.ChainID, ask.Planet, out), out.Chance
		}
		u = &unseen{planet: ask.Planet, helper: ask.Helper, number: out.Walks + 1, from: from, tide: m.Tide, goal: goal, steps: len(way) - 1, done: make(chan struct{})}
		if helper != nil {
			msg, err := asked(walk, c.ChainID, who, u, helper)
			if err != nil {
				return nil, err
			}
			if err := all.keepStop(who.String(), c.ChainID, ask.Planet, walk, msg.To); err != nil {
				return nil, err
			}
			have := all.sealed(who.String(), c.ChainID)
			for _, note := range [][]byte{out.Note, msg.To} {
				have.Told = append(have.Told, told{note, helper.Operator})
			}
			have.Told = have.Told[max(0, len(have.Told)-2*realm.WalksEach):]
			if err := all.keepSealed(who.String(), have); err != nil {
				return nil, err
			}
			u.made = msg
			close(u.done)
		} else {
			go all.prove(u, w, m, walk, c.ChainID, who)
		}
		all.unseen[who.String()] = u
	}
	select {
	case <-u.done:
	default:
		return object{"making": true, "steps": u.steps}, nil
	}
	if u.err != nil {
		delete(all.unseen, who.String()) // the next press tries again
		return nil, u.err
	}
	return object{"making": false, "steps": u.steps}, nil
}

func (all *walks) prove(u *unseen, w realm.World, m realm.GroundMap, walk hidden.Walk, chain string, who sdk.AccAddress) {
	defer close(u.done)
	t := terrainOf(all.dir, w)
	if u.err = t.err; u.err != nil {
		return
	}
	if !t.is(m) {
		u.err = errors.New(errOtherMap.Error() + ". Nothing was signed. Try again tomorrow")
		return
	}
	proof, public, err := prove.Prove(t.ground, t.starts, walk, hidden.Bind(chain, who.String(), u.planet, u.number))
	if u.err = err; err != nil {
		return
	}
	all.mutex.Lock()
	defer all.mutex.Unlock()
	if u.err = all.keepStop(who.String(), chain, u.planet, walk, public.To[:]); u.err == nil {
		u.made = &realm.MsgWalkHidden{Player: who.String(), Planet: u.planet, To: public.To[:], Tide: m.Tide, Proof: proof}
	}
}

// keepStop writes down where a walk ends, before anybody signs it. The caller holds the lock.
func (all *walks) keepStop(address, chain string, planet uint32, walk hidden.Walk, note []byte) error {
	end := walk.Path[len(walk.Path)-1]
	have, key := all.sealed(address, chain), planetKey(planet)
	stops := append(slices.Clone(have.Stops[key]), stop{end.X, end.Y, note, walk.NewSalt})
	if have.Stops == nil {
		have.Stops = map[string][]stop{}
	}
	have.Stops[key] = newest(stops, keptStops, func(s stop) bool { return bytes.Equal(s.Salt, walk.Salt) }) // where the walk begins is still needed
	return all.keepSealed(address, have)
}

// walked is the message with the proof that was made last, or the one that asks a helper for it.
func (all *walks) walked(address string, planet uint32) (sdk.Msg, error) {
	all.mutex.Lock()
	defer all.mutex.Unlock()
	if u := all.unseen[address]; u != nil {
		select {
		case <-u.done:
			if u.made != nil && u.planet == planet {
				return u.made, nil
			}
		default:
		}
	}
	return nil, errors.New("choose where to walk first")
}

// shownWalk is a walk in words for whoever signs.
func shownWalk(planet uint32) string {
	return "Go on unseen" + onPlanet(planet) + " for " + inWhole(strconv.Itoa(realm.WalkFee)) + ". The proof says that I walked over open ground, and not from where to where"
}

var errLost = errors.New("the secret of this place lies on another computer")
