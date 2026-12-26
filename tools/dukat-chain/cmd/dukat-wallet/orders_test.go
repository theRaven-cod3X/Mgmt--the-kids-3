package main

import (
	"testing"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden"
)

func TestASealedFormationIsShownToItsOwnerOnly(t *testing.T) {
	all := keeping(t.TempDir())
	me := all.guest()
	delete(all.guests, me)
	secret := hidden.Fresh()
	seal := realm.SealOrders("c", me, 0, 7, 2, secret[:])
	if err := all.keepSealed(me, sealed{Chain: "c", Secrets: map[string][][]byte{}, Orders: []order{{0, 7, 2, seal, secret[:]}}}); err != nil {
		t.Fatal(err)
	}
	lands := []realm.LandNFT{{Number: 6, Owner: "rival", Orders: seal}, {Number: 7, Owner: me, Orders: seal, Challenge: &realm.Challenge{Orders: seal, OrdersUntil: 9}}, {Number: 8, Owner: me, Orders: secret[:]}}
	shown := []realmLand{{}, {Settles: 5}, {}}
	all.showOrders(shown, lands, me, "c")
	if shown[0].Orders != 0 || shown[1].Orders != 3 || shown[1].Opens != 3 || shown[2].Orders != 0 || shown[2].Opens != 0 {
		t.Fatal(shown)
	}
}
