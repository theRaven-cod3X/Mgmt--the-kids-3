package main

import (
	"testing"
	"time"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden"
)

// A hidden way begins at the same place after a restart, and its last stop is found again by the chain's note.
func TestAHiddenWayIsKept(t *testing.T) {
	dir := t.TempDir()
	all := keeping(dir)
	who := all.guest()
	delete(all.guests, who)
	secret, salt := hidden.Fresh(), hidden.Fresh()
	if err := all.keepSealed(who, sealed{Chain: "c", Secrets: map[string][][]byte{"0": {secret[:]}}}); err != nil {
		t.Fatal(err)
	}
	w, now, chance := realm.World{Seed: "Pip"}, time.Unix(1000, 0), hidden.From([]byte("block"))
	p := &realm.QueryPlayerResponse{SettingOut: &realm.SettingOut{Seal: sealOf(secret[:], true), Hidden: true, Asked: 900, Chance: chance[:]}}
	if v := keeping(dir).settingOut(w, "c", who, 0, p, now); v.State != "waits" || v.MayHide || v.Place != nil {
		t.Fatal("without a map", v)
	}
	p.Maps = []realm.GroundMap{{Tide: 0}, {Tide: 1}}
	began := time.Now()
	v := keeping(dir).settingOut(w, "c", who, 0, p, now)
	t.Log("the starts took", time.Since(began))
	if v.State != "ready" || v.Place == nil || !v.MayHide || v.Unseen.Left != realm.WalksEach {
		t.Fatal(v)
	}
	if !w.Open(int(v.Place.X)/realm.LandSide, int(v.Place.Y)/realm.LandSide)[int(v.Place.Y)%realm.LandSide*realm.LandSide+int(v.Place.X)%realm.LandSide] {
		t.Fatal("it is no open ground")
	}
	end := hidden.Place{X: 700, Y: 800}
	note, err := hidden.Note(end, salt[:])
	if err != nil {
		t.Fatal(err)
	}
	have := all.sealed(who, "c")
	have.Stops = map[string][]stop{"0": {{end.X, end.Y, note[:], salt[:]}, {1, 1, salt[:], salt[:]}}}
	if err := all.keepSealed(who, have); err != nil {
		t.Fatal(err)
	}
	p.SettingOut.Walks, p.SettingOut.Note = 1, note[:]
	if v := keeping(dir).settingOut(w, "c", who, 0, p, now); v.State != "ready" || *v.Place != (realm.SetDown{X: 700, Y: 800}) {
		t.Fatal(v)
	}
	have.Told = []told{{note[:], "op"}}
	if err := all.keepSealed(who, have); err != nil {
		t.Fatal(err)
	}
	if v := keeping(dir).settingOut(w, "c", who, 0, p, now); v.Unseen.Told != "op" {
		t.Fatal("a helper knows this place", v.Unseen)
	}
	p.SettingOut.Note = secret[:]
	if v := keeping(dir).settingOut(w, "c", who, 0, p, now); v.State != "lost" || v.Place != nil {
		t.Fatal(v)
	}
	if sealOf(make([]byte, 31), true) != nil {
		t.Fatal("no number of the proof system")
	}
}
