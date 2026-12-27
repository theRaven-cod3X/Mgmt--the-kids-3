package main

import (
	"cmp"
	"context"
	"encoding/hex"
	"errors"
	"slices"
	"strconv"

	abci "github.com/cometbft/cometbft/abci/types"

	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

// Echoes are trips that others handed in, shown again beside the player. The blocks hold every one of them move by move,
// so nothing new is stored, and nobody has to run a server for it.

const (
	echoesRead = 60  // so many of the newest trips are looked at
	echoesMost = 6   // and so many are shown at once
	echoesEach = 2   // of one player
	echoesLong = 40  // ticks: a shorter trip is nothing to see
	echoesNear = 600 // squares: an echo that begins further away is never met
)

type echo struct {
	Ticks int      `json:"ticks"`
	Path  [][3]int `json:"path"` // tick, x and y, whenever it moved
}

// echoOf plays a trip again that the chain has taken. The state it began in is long gone, so what the message does not
// say is worked out from today's: which lands were the player's, and whether they had their patron yet. Of these
// possibilities one has to lead to the end the chain saw. Nil means that none does.
func echoOf(m *realm.MsgTrip, height int64, w realm.World, lands []realm.LandNFT, animals []realm.AnimalNFT, bridges []realm.Bridge, patron int, res realm.MsgTripResponse) *echo {
	w.Tide = int(m.Tide)
	s := realm.Start{World: w, Player: m.Player, Number: m.Number, Friend: -1, Room: realm.LandsEach, Raid: m.Raid, Event: res.Event}
	s.Bridges, _ = finished(bridges, m.Bridges)
	began := res.Began
	found := began != nil
	if found {
		s.X, s.Y, s.Raft = int(began.X), int(began.Y), began.Raft
	}
	for _, g := range realm.Gates(w.Seed) {
		if !found && g.Land() == int(m.Start) {
			s.X, s.Y, found = g.X, g.Y, true
		}
	}
	s.Lost = func(int) bool { return true } // the chain has checked it
	freed, owned := map[int]bool{}, map[int]bool{}
	for _, l := range lands {
		if l.Height < height {
			freed[int(l.Number)], owned[int(l.Number)] = l.FreedBy == m.Player, l.Owner == m.Player
		}
		if l.Number == m.Start && !found {
			s.From(l)
			found = true
		}
	}
	if m.Friend > 0 {
		i := slices.IndexFunc(animals, func(a realm.AnimalNFT) bool { return a.Id+1 == m.Friend })
		if i < 0 {
			return nil
		}
		s.Friend = int(animals[i].Species)
	}
	if !found {
		return nil
	}
	for _, god := range slices.Compact([]int{patron, 0}) {
		for _, mine := range []map[int]bool{owned, freed} {
			s.Patron, s.Owns = god, func(land int) bool { return mine[land] }
			e := &echo{Path: [][3]int{{0, s.X, s.Y}}}
			t, err := again(s, m.Log, func(t *realm.Trip) {
				if last := e.Path[len(e.Path)-1]; last[1] != t.X || last[2] != t.Y {
					e.Path = append(e.Path, [3]int{t.Tick, t.X, t.Y})
				}
			})
			if err == nil && t.Over && !t.Fell && t.Tick >= echoesLong {
				e.Ticks = t.Tick
				return e
			}
		}
	}
	return nil
}

// answerTo is what the chain said to a transaction's trip: the sealed place it began at, and what Beep did that day.
func answerTo(data []byte, message int) (res realm.MsgTripResponse) {
	var all sdk.TxMsgData
	if all.Unmarshal(data) != nil || message >= len(all.MsgResponses) || res.Unmarshal(all.MsgResponses[message].Value) != nil {
		return realm.MsgTripResponse{}
	}
	return res
}

// echoes are the newest trips of others that began close to a land.
func (all *walks) echoes(ctx context.Context, c *chain, planet uint32, start string, who sdk.AccAddress) (any, error) {
	from, err := strconv.ParseUint(start, 10, 32)
	if err != nil || from >= realm.Lands*realm.Lands {
		return nil, errors.New("there is no such land")
	}
	shown := []*echo{}
	page, size := 1, echoesRead
	res, err := c.Client.TxSearch(ctx, "trip.player EXISTS", false, &page, &size, "desc")
	if err != nil {
		return nil, plain(err)
	}
	if len(res.Txs) == 0 {
		return object{"echoes": shown}, nil
	}
	now, lands, animals, err := c.realm(ctx, planet)
	if err != nil {
		return nil, err
	}
	bridges, err := c.bridges(ctx, planet)
	if err != nil {
		bridges = nil // an older chain has none
	}
	w := c.worldOf(now)
	where := func(land uint32) (x, y int) {
		for _, g := range realm.Gates(w.Seed) {
			if g.Land() == int(land) {
				return g.X, g.Y
			}
		}
		return int(land)%realm.Lands*realm.LandSide + realm.LandSide/2, int(land)/realm.Lands*realm.LandSide + realm.LandSide/2
	}
	x, y := where(uint32(from))
	each := map[string]int{}
	for _, one := range res.Txs {
		if one.TxResult.Code != abci.CodeTypeOK {
			continue
		}
		tx, err := c.TxConfig.TxDecoder()(one.Tx)
		if err != nil {
			continue // from a program with other messages
		}
		for i, msg := range tx.GetMsgs() {
			m, ok := msg.(*realm.MsgTrip)
			if !ok || m.Planet != planet || m.Player == who.String() || each[m.Player] >= echoesEach || len(shown) >= echoesMost {
				continue
			}
			if ex, ey := where(m.Start); max(ex-x, x-ex, ey-y, y-ey) > echoesNear {
				continue
			}
			key := hex.EncodeToString(one.Hash) + string(rune('a'+i))
			all.mutex.Lock()
			e, known := all.heard[key]
			all.mutex.Unlock()
			if !known {
				p, err := realm.NewQueryClient(c).Player(ctx, &realm.QueryPlayerRequest{Planet: planet, Address: m.Player})
				if err != nil {
					return nil, plain(err)
				}
				e = echoOf(m, one.Height, w, lands, animals, bridges, int(p.Player.Patron), answerTo(one.TxResult.Data, i))
				all.mutex.Lock()
				all.heard[key] = e
				all.mutex.Unlock()
			}
			if e != nil {
				each[m.Player]++
				shown = append(shown, e)
			}
		}
	}
	slices.SortStableFunc(shown, func(a, b *echo) int { return cmp.Compare(b.Ticks, a.Ticks) })
	return object{"echoes": shown}, nil
}
