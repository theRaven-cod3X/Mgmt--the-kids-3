package main

import (
	"bytes"
	"context"
	"crypto/rand"
	"errors"
	"os"
	"slices"
	"strconv"
	"time"

	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

// Sealed places to begin a trip at (../../realm/setout.go). This program makes the secrets and keeps them on this
// computer, readable for its user only. A secret opens nothing but one place in the game.

// sealed are a wallet's secrets on one chain, by planet. The newest is the last. The one before stays until the chain has
// taken the newest.
type sealed struct {
	Chain   string
	Secrets map[string][][]byte
}

func (all *walks) sealed(address, chain string) sealed {
	have, known := all.seals[address]
	if !known {
		_ = all.kept("starts", address, &have) // without a file there are none yet
	}
	if have.Chain != chain || have.Secrets == nil {
		have = sealed{chain, map[string][][]byte{}}
	}
	return have
}

func planetKey(planet uint32) string { return strconv.FormatUint(uint64(planet), 10) }

// secret is what opens a seal, or nil if it was made on another computer. The caller holds the lock.
func (all *walks) secret(address, chain string, planet uint32, seal []byte) []byte {
	for _, s := range all.sealed(address, chain).Secrets[planetKey(planet)] {
		if bytes.Equal(realm.Seal(s), seal) {
			return s
		}
	}
	return nil
}

// seal writes the message that asks for a sealed place. Asking again before the chain has taken it gives the same one.
func (all *walks) seal(ctx context.Context, c *chain, who sdk.AccAddress, planet uint32) (*realm.MsgSetOut, error) {
	p, err := realm.NewQueryClient(c).Player(ctx, &realm.QueryPlayerRequest{Planet: planet, Address: who.String()})
	if err != nil {
		return nil, plain(err)
	}
	all.mutex.Lock()
	defer all.mutex.Unlock()
	have, key := all.sealed(who.String(), c.ChainID), planetKey(planet)
	own := have.Secrets[key]
	if len(own) == 0 || p.SettingOut != nil && bytes.Equal(realm.Seal(own[len(own)-1]), p.SettingOut.Seal) {
		fresh := make([]byte, realm.SecretSize)
		_, _ = rand.Read(fresh) // it never fails
		own = append(slices.Clone(own[max(0, len(own)-1):]), fresh)
		have.Secrets[key] = own
		all.seals[who.String()] = have
		all.keep("starts", who.String(), have)
		if at := all.file("starts", who.String()); at != "" {
			if _, err := os.Stat(at); err != nil { // without the secret the place could never be opened
				return nil, errors.New("the secret of your place could not be saved on this computer, so nothing was signed")
			}
		}
	}
	return &realm.MsgSetOut{Player: who.String(), Planet: planet, Seal: realm.Seal(own[len(own)-1])}, nil
}

// setOutView is what the page may say about a wallet's sealed place.
type setOutView struct {
	State string         `json:"state"` // none, waits, ready, used or lost
	Again int64          `json:"again"` // in how many seconds the wallet can ask for another one
	Fee   string         `json:"fee"`
	Place *realm.SetDown `json:"place,omitempty"` // only this computer and the player see it
}

// place opens a wallet's sealed place. The caller holds the lock.
func (all *walks) place(w realm.World, chain, address string, planet uint32, out *realm.SettingOut) (state string, secret []byte, at realm.SetDown, err error) {
	switch {
	case out == nil:
		return "none", nil, at, errors.New("chance has not set you down yet")
	case out.Used:
		return "used", nil, at, errors.New("a trip from your sealed place was handed in already")
	case len(out.Chance) == 0:
		return "waits", nil, at, errors.New("the next block draws your place")
	}
	if secret = all.secret(address, chain, planet, out.Seal); secret == nil {
		return "lost", nil, at, errors.New("the secret of this place lies on another computer")
	}
	if at, err = w.SetDown(secret, out.Chance); err != nil {
		return "used", nil, at, err
	}
	return "ready", secret, at, nil
}

func (all *walks) settingOut(w realm.World, chain, address string, planet uint32, out *realm.SettingOut, now time.Time) *setOutView {
	state, _, at, err := all.place(w, chain, address, planet, out)
	v := &setOutView{State: state, Fee: inWhole(strconv.Itoa(realm.SetOutFee))}
	if err == nil {
		v.Place = &at
	}
	if out != nil {
		v.Again = max(0, out.Asked+realm.SetOutAgain-now.Unix())
	}
	return v
}
