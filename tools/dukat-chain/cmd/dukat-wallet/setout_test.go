package main

import (
	"bytes"
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

// The secret of a sealed place stays on this computer, and only its own seal, chain and planet bring it back.
func TestASecretOpensItsOwnPlaceOnly(t *testing.T) {
	dir := t.TempDir()
	all := keeping(dir)
	who := all.guest()
	delete(all.guests, who)
	secret := bytes.Repeat([]byte{5}, realm.SecretSize)
	all.keep("starts", who, sealed{Chain: "c", Secrets: map[string][][]byte{"3": {secret}}})
	if at, err := os.Stat(filepath.Join(dir, "starts", who+".json")); err != nil || at.Mode().Perm() != 0o600 {
		t.Fatal(at, err)
	}
	w, now := realm.World{Seed: "Pip"}, time.Unix(1000, 0)
	out := &realm.SettingOut{Seal: realm.Seal(secret), Asked: 900}
	later := keeping(dir) // the program was started again
	see := func(chain string, planet uint32) *setOutView {
		return later.settingOut(w, chain, who, planet, &realm.QueryPlayerResponse{SettingOut: out}, now)
	}
	if v := see("c", 3); v.State != "waits" || v.Place != nil || v.Again != realm.SetOutAgain-100 {
		t.Fatal(v)
	}
	out.Chance = []byte("chance")
	v := see("c", 3)
	if at, _ := w.SetDown(secret, out.Chance); v.State != "ready" || v.Place == nil || *v.Place != at {
		t.Fatal(v)
	}
	if see("c", 4).State != "lost" || see("another", 3).State != "lost" {
		t.Fatal("a secret opened somebody else's place")
	}
	out.Used = true
	if v := see("c", 3); v.State != "used" || v.Place != nil {
		t.Fatal(v)
	}
	if v := later.settingOut(w, "c", who, 3, &realm.QueryPlayerResponse{}, now); v.State != "none" || v.Again != 0 {
		t.Fatal(v)
	}
}

// A trip that began on a raft goes on after a restart, with its secret and its lost camps.
func TestATripFromASealedPlaceIsKept(t *testing.T) {
	dir := t.TempDir()
	all := keeping(dir)
	who := all.guest()
	delete(all.guests, who)
	w := realm.World{Seed: "Pip"}
	secret, at := []byte{}, realm.SetDown{}
	for i := byte(0); !at.Raft; i++ {
		secret = bytes.Repeat([]byte{i}, realm.SecretSize)
		at, _ = w.SetDown(secret, nil)
	}
	s := realm.Start{World: w, Player: who, Number: 1, X: int(at.X), Y: int(at.Y), Raft: true, Friend: -1, Room: 4}
	trip, err := realm.Begin(s, nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	one := &walk{Trip: trip, chain: "c", start: uint32(at.Land()), secret: secret, lost: map[int]bool{7: true}, mine: map[int]bool{7: true, 8: true}}
	for range 5 {
		if err := one.act(1, nil); err != nil {
			t.Fatal(err)
		}
	}
	all.save(one)
	back := keeping(dir).trip(who)
	if back == nil || !back.Afloat || back.Y == s.Y || !bytes.Equal(back.secret, secret) || !back.Lost(7) || back.Lost(8) {
		t.Fatal("another trip came back")
	}
	data, err := json.Marshal(back.view())
	if err != nil || bytes.Contains(data, []byte("ecret")) {
		t.Fatal("the page needs no secret", err)
	}
}
