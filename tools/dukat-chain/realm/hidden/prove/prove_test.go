package prove

import (
	"bytes"
	"os"
	"slices"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden"
)

// A planet where everything is open but a wall in each land, with a gap.
func look(x, y int) *hidden.Land {
	var l hidden.Land
	for i := range l {
		l[i] = i%hidden.LandSide != 100 || i/hidden.LandSide == 100
	}
	return &l
}

func TestAWalkIsProvedAndShowsNothing(t *testing.T) {
	m := hidden.Survey(look)
	again, ok := hidden.Known(m.Lands(), look)
	require.True(t, ok)
	require.Equal(t, m.Root(), again.Root())
	places := make([]hidden.Place, hidden.Starts)
	for i := range places {
		places[i] = hidden.Place{X: 300 + 3*i, Y: 5000 + i}
		if places[i].X%256 == 100 {
			places[i].X++
		}
	}
	list := hidden.List(places)

	secret, chance, salt, other := hidden.Fresh(), hidden.From([]byte("block 7")), hidden.Fresh(), hidden.Fresh()
	n, err := hidden.StartOf(secret[:], chance[:])
	require.NoError(t, err)
	path := []hidden.Place{places[n]}
	for range hidden.Steps { // straight down is always free
		at := path[len(path)-1]
		path = append(path, hidden.Place{X: at.X, Y: at.Y + 1})
	}
	path = path[:hidden.Fits(path)]
	t.Log("steps", len(path)-1)
	bound := hidden.Bind("chain", "player", 0, 1)
	began := time.Now()
	proof, public, err := Prove(m, list, hidden.Walk{Secret: secret[:], Chance: chance[:], Path: path, NewSalt: salt[:]}, bound)
	require.NoError(t, err)
	t.Log("first proof, with the keys", time.Since(began))
	require.Len(t, proof, hidden.ProofSize)
	seal, _ := hidden.Seal(secret[:])
	drawn, _ := hidden.Drawn(seal[:], chance[:])
	end, _ := hidden.Note(path[len(path)-1], salt[:])
	require.Equal(t, hidden.Public{Map: m.Root(), Starts: list.Root(), From: drawn, To: end, First: true, Bound: bound}, public)

	// The next one goes on from the note, diagonally and with rests.
	from := path[len(path)-1]
	next := []hidden.Place{from, from, {X: from.X - 1, Y: from.Y - 1}, {X: from.X - 1, Y: from.Y}}
	began = time.Now()
	second, after, err := Prove(m, list, hidden.Walk{Salt: salt[:], Path: next, NewSalt: other[:]}, bound)
	require.NoError(t, err)
	t.Log("next proof", time.Since(began))
	require.Equal(t, public.To, after.From)
	began = time.Now()
	for range 100 {
		require.NoError(t, hidden.Verify(after, second))
	}
	t.Log("check", time.Since(began)/100)

	// Anything else is refused.
	for i, change := range []func(p *hidden.Public){
		func(p *hidden.Public) { p.Map = public.To }, func(p *hidden.Public) { p.Starts = public.To }, func(p *hidden.Public) { p.From = public.To },
		func(p *hidden.Public) { p.To = public.From }, func(p *hidden.Public) { p.First = false }, func(p *hidden.Public) { p.Bound = hidden.Bind("chain", "player", 0, 2) },
	} {
		wrong := public
		change(&wrong)
		require.ErrorIs(t, hidden.Verify(wrong, proof), hidden.ErrProof, i)
	}
	for _, i := range []int{0, 40, 256, 259, 300, 500, len(proof) - 65, len(proof) - 1} {
		wrong := slices.Clone(proof)
		wrong[i] ^= 1
		require.Error(t, hidden.Verify(public, wrong), i)
	}
	require.Error(t, hidden.Verify(public, nil))
	require.Error(t, hidden.Verify(public, make([]byte, hidden.ProofSize)))

	// The wall.
	wall := from
	for wall.X%256 != 100 {
		wall.X++
	}
	wall.Y = 5120 + 101
	_, _, err = Prove(m, list, hidden.Walk{Salt: salt[:], Path: []hidden.Place{{X: wall.X - 1, Y: wall.Y}, wall}, NewSalt: other[:]}, bound)
	require.ErrorContains(t, err, "nobody can walk")
	_, _, err = Prove(m, list, hidden.Walk{Salt: salt[:], Path: []hidden.Place{from, {X: from.X + 2, Y: from.Y}}, NewSalt: other[:]}, bound)
	require.ErrorContains(t, err, "neighbouring")
}

func TestTheChainHasTheKeyOfThisRule(t *testing.T) {
	for _, rule := range []string{hidden.WalkRule, hidden.FindRule, hidden.TakeRule} {
		vk, err := Key(rule)
		require.NoError(t, err)
		var made bytes.Buffer
		_, err = vk.WriteTo(&made)
		require.NoError(t, err)
		kept, err := os.ReadFile("../" + rule + ".vk")
		require.NoError(t, err)
		require.Equal(t, kept, made.Bytes(), "run go generate ./realm/hidden")
	}
}

// Finds and stores: real proofs, as the chain checks them.
func TestFindsAndStoresAreProved(t *testing.T) {
	places := make([]hidden.Place, hidden.Starts)
	for i := range places {
		places[i] = hidden.Place{X: i%64*256 + 9, Y: i/64*256 + 200}
	}
	l := hidden.Lay(places)
	secret, chance, salt, next, last := hidden.Fresh(), hidden.Fresh(), hidden.Fresh(), hidden.Fresh(), hidden.Fresh()
	began := time.Now()
	proof, public, store, err := Find(l, hidden.Find{At: hidden.Place{X: 0, Y: 210}, Salt: salt[:], Secret: secret[:], Chance: chance[:],
		StoreSalt: make([]byte, 32), AfterSalt: next[:]}, hidden.BindFind("c", "p", 1))
	require.NoError(t, err)
	t.Log("the first find took", time.Since(began))
	require.Len(t, proof, hidden.SmallProof)
	require.Equal(t, hidden.EmptyStore, public.Before)
	for i, change := range []func(p *hidden.PublicFind){
		func(p *hidden.PublicFind) { p.Finds = salt }, func(p *hidden.PublicFind) { p.Here = salt }, func(p *hidden.PublicFind) { p.Seal = salt },
		func(p *hidden.PublicFind) { p.Chance = salt }, func(p *hidden.PublicFind) { p.Spent = salt }, func(p *hidden.PublicFind) { p.Before = salt },
		func(p *hidden.PublicFind) { p.After = salt }, func(p *hidden.PublicFind) { p.Bound = hidden.BindFind("c", "q", 1) },
	} {
		bad := public
		change(&bad)
		require.ErrorIs(t, hidden.VerifyFind(bad, proof), hidden.ErrProof, i)
	}
	began = time.Now()
	proof, out, left, err := Take(store, store, next[:], last[:], hidden.BindTake("c", "p", 1))
	require.NoError(t, err)
	t.Log("opening a store took", time.Since(began))
	require.Equal(t, public.After, out.Before)
	require.Zero(t, left)
	for i, change := range []func(p *hidden.PublicTake){
		func(p *hidden.PublicTake) { p.Before = salt }, func(p *hidden.PublicTake) { p.After = salt }, func(p *hidden.PublicTake) { p.Bound = salt },
		func(p *hidden.PublicTake) { p.Take[0]++ },
	} {
		bad := out
		change(&bad)
		require.ErrorIs(t, hidden.VerifyTake(bad, proof), hidden.ErrProof, i)
	}
	require.ErrorIs(t, hidden.VerifyFind(public, proof), hidden.ErrProof, "a proof of another rule")
	for i := range proof {
		bad := append([]byte{}, proof...)
		bad[i] ^= 0x41
		require.Error(t, hidden.VerifyTake(out, bad), i)
	}
}
