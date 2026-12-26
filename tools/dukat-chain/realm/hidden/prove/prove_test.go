package prove

import (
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
	vk, err := Key()
	require.NoError(t, err)
	at := t.TempDir() + "/vk"
	f, err := os.Create(at)
	require.NoError(t, err)
	_, err = vk.WriteTo(f)
	require.NoError(t, err)
	require.NoError(t, f.Close())
	made, err := os.ReadFile(at)
	require.NoError(t, err)
	kept, err := os.ReadFile("../walk.vk")
	require.NoError(t, err)
	require.Equal(t, kept, made, "run go generate ./realm/hidden")
}
