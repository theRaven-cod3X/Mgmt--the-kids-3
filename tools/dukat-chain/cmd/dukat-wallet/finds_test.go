package main

import (
	"slices"
	"testing"
	"time"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden"
)

// Most hidden starts have a find within one walk, and each sign is a place from which it can be taken.
func TestSignsLeadToFinds(t *testing.T) {
	w := realm.World{Seed: "Pip"}
	starts, err := w.Starts()
	if err != nil {
		t.Fatal(err)
	}
	finds, some, all, longest := findsOf(w), 0, 0, time.Duration(0)
	for i := 0; i < hidden.Starts; i += 128 {
		began := time.Now()
		signs := signsAt(w, starts.Places[i])
		longest = max(longest, time.Since(began))
		if all++; len(signs) > 0 {
			some++
		}
		for _, s := range signs {
			f := finds.Places[s.find]
			if max(f.X-s.X, s.X-f.X, f.Y-s.Y, s.Y-f.Y) > hidden.Near || s.Steps > hidden.Steps {
				t.Fatal(s, f)
			}
		}
	}
	t.Logf("%d of %d starts have a find in reach, and looking took %s at most", some, all, longest)
	if some*10 < all*7 {
		t.Fatal("too few")
	}
}

func TestASecretStoreIsKept(t *testing.T) {
	dir := t.TempDir()
	all := keeping(dir)
	who := all.guest()
	delete(all.guests, who)
	now := secretStore{hidden.Goods{5}, []byte("now"), []byte("salt")}
	if err := all.keepStore("c", who, 0, nil, now); err != nil {
		t.Fatal(err)
	}
	for i := range 3 * keptStops { // proofs that nobody signed
		if err := all.keepStore("c", who, 0, now.Note, secretStore{hidden.Goods{uint32(i)}, []byte{byte(i)}, nil}); err != nil {
			t.Fatal(err)
		}
	}
	again := keeping(dir)
	if have, ok := again.secretStore("c", who, 0, now.Note); !ok || have.Goods != now.Goods || !slices.Equal(have.Salt, now.Salt) {
		t.Fatal("what the chain knows is gone", have)
	}
	if n := len(again.sealed(who, "c").Stores["0"]); n != keptStops+1 {
		t.Fatal(n)
	}
	p := &realm.QueryPlayerResponse{}
	if v := again.storeOf("c", who, 0, p); v != nil {
		t.Fatal("there is no store yet", v)
	}
	p.SecretStore = now.Note
	if v := again.storeOf("c", who, 0, p); v.Lost || v.Goods.Wood != 5 {
		t.Fatal(v)
	}
	p.SecretStore = []byte("elsewhere")
	if v := again.storeOf("c", who, 0, p); !v.Lost {
		t.Fatal(v)
	}
}
