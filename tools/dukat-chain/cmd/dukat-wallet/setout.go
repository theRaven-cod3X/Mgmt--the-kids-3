package main

import (
	"bytes"
	"context"
	"errors"
	"os"
	"slices"
	"strconv"
	"time"

	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden"
)

// Sealed places to begin a trip at (../../realm/setout.go). This program makes the secrets and keeps them on this
// computer, readable for its user only. A secret opens nothing but one place in the game.

// sealed are a wallet's secrets on one chain, by planet. The newest is the last. The one before stays until the chain has
// taken the newest.
type sealed struct {
	Chain   string
	Secrets map[string][][]byte
	Stops   map[string][]stop        // on hidden ways (unseen.go)
	Told    []told                   // places that a helper knows too (prover.go)
	Stores  map[string][]secretStore // what is in the secret stores (finds.go)
	Orders  []order                  // sealed formations (orders.go)
}

func (all *walks) sealed(address, chain string) sealed {
	have, known := all.seals[address]
	if !known {
		_ = all.kept("starts", address, &have) // without a file there are none yet
	}
	if have.Chain != chain || have.Secrets == nil {
		have = sealed{Chain: chain, Secrets: map[string][][]byte{}}
	}
	return have
}

func planetKey(planet uint32) string { return strconv.FormatUint(uint64(planet), 10) }

// secret is what opens a seal, or nil if it was made on another computer. The caller holds the lock.
func (all *walks) secret(address, chain string, planet uint32, out *realm.SettingOut) []byte {
	for _, s := range all.sealed(address, chain).Secrets[planetKey(planet)] {
		if bytes.Equal(sealOf(s, out.Hidden), out.Seal) {
			return s
		}
	}
	return nil
}

// sealOf is nil if an older version of this program made the secret and it does not fit a hidden way.
func sealOf(secret []byte, unseen bool) []byte {
	if !unseen {
		return realm.Seal(secret)
	}
	n, err := hidden.Seal(secret)
	if err != nil {
		return nil
	}
	return n[:]
}

// keepSealed writes a wallet's secrets down. The caller holds the lock.
func (all *walks) keepSealed(address string, have sealed) error {
	all.seals[address] = have
	all.keep("starts", address, have)
	if at := all.file("starts", address); at != "" {
		if _, err := os.Stat(at); err != nil { // without the secret the place could never be opened
			return errors.New("the secret of your place could not be saved on this computer, so nothing was signed")
		}
	}
	return nil
}

// seal writes the message that asks for a sealed place. Asking again before the chain has taken it gives the same one.
func (all *walks) seal(ctx context.Context, c *chain, who sdk.AccAddress, planet uint32, unseen bool) (*realm.MsgSetOut, error) {
	p, err := realm.NewQueryClient(c).Player(ctx, &realm.QueryPlayerRequest{Planet: planet, Address: who.String()})
	if err != nil {
		return nil, plain(err)
	}
	all.mutex.Lock()
	defer all.mutex.Unlock()
	have, key := all.sealed(who.String(), c.ChainID), planetKey(planet)
	own := have.Secrets[key]
	if len(own) == 0 || sealOf(own[len(own)-1], unseen) == nil || p.SettingOut != nil && bytes.Equal(sealOf(own[len(own)-1], p.SettingOut.Hidden), p.SettingOut.Seal) {
		fresh := hidden.Fresh()
		own = append(slices.Clone(own[max(0, len(own)-1):]), fresh[:])
		have.Secrets[key] = own
		if err := all.keepSealed(who.String(), have); err != nil {
			return nil, err
		}
	}
	return &realm.MsgSetOut{Player: who.String(), Planet: planet, Seal: sealOf(own[len(own)-1], unseen), Hidden: unseen}, nil
}

// setOutView is what the page may say about a wallet's sealed place.
type setOutView struct {
	State string         `json:"state"` // none, waits, ready, used or lost
	Again int64          `json:"again"` // in how many seconds the wallet can ask for another one
	Fee   string         `json:"fee"`
	Place *realm.SetDown `json:"place,omitempty"` // only this computer and the player see it
	// Unseen is a hidden way that is under way, and MayHide whether chance can set the wallet down for one.
	Unseen  *unseenView `json:"unseen,omitempty"`
	MayHide bool        `json:"mayHide"`
	Store   *storeView  `json:"store,omitempty"`
}

// place opens a wallet's sealed place, or the last one of its hidden way. The caller holds the lock.
func (all *walks) place(w realm.World, chain, address string, planet uint32, p *realm.QueryPlayerResponse) (state string, secret []byte, at realm.SetDown, err error) {
	out := p.SettingOut
	switch {
	case out == nil:
		return "none", nil, at, errors.New("chance has not set you down yet")
	case out.Used:
		return "used", nil, at, errors.New("a trip from your sealed place was handed in already")
	case len(out.Chance) == 0:
		return "waits", nil, at, errors.New("the next block draws your place")
	case out.Hidden:
		state, at, secret, err = all.hiddenAt(w, chain, address, planet, p)
		return state, secret, at, err
	}
	if secret = all.secret(address, chain, planet, out); secret == nil {
		return "lost", nil, at, errLost
	}
	if at, err = w.SetDown(secret, out.Chance); err != nil {
		return "used", nil, at, err
	}
	return "ready", secret, at, nil
}

func (all *walks) settingOut(w realm.World, chain, address string, planet uint32, p *realm.QueryPlayerResponse, now time.Time) *setOutView {
	state, _, at, err := all.place(w, chain, address, planet, p)
	out := p.SettingOut
	v := &setOutView{State: state, Fee: inWhole(strconv.Itoa(realm.SetOutFee)), MayHide: len(p.Maps) > 0, Store: all.storeOf(chain, address, planet, p)}
	if err == nil {
		v.Place = &at
	}
	if out != nil {
		v.Again = max(0, out.Asked+realm.SetOutAgain-now.Unix())
		if out.Hidden && !out.Used {
			v.Unseen = &unseenView{Walks: out.Walks, Left: realm.WalksEach - out.Walks, Steps: hidden.Steps, Fee: inWhole(strconv.Itoa(realm.WalkFee)),
				HelpFee: inWhole(strconv.Itoa(realm.HelpFee)), Wish: wishOf(p.Wish, now), Told: all.sealed(address, chain).told(out.Note)}
			if err == nil {
				v.Unseen.Found = all.finds(w, chain, address, planet, out, hidden.Place{X: int(at.X), Y: int(at.Y)})
			}
		}
	}
	return v
}
