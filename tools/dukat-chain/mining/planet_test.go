package mining

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"
	"testing"
	"time"

	"cosmossdk.io/math"
	"github.com/stretchr/testify/require"

	"github.com/cosmos/cosmos-sdk/runtime"
	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	"github.com/cosmos/cosmos-sdk/testutil"
	sdk "github.com/cosmos/cosmos-sdk/types"
)

// watch stands for the validators. Every key signs for the operator of the same letter.
type watch struct{ paid, punished []string }

func (w *watch) Operator(_ context.Context, signer sdk.ConsAddress) (string, error) {
	if signer[0] == 'x' {
		return "", errors.New("no such validator")
	}
	return "operator-" + string(signer[:1]), nil
}

func (w *watch) PayGround(_ context.Context, operator string) (math.Int, error) {
	w.paid = append(w.paid, operator)
	return math.NewInt(7), nil
}

func (w *watch) PunishGround(ctx context.Context, signer sdk.ConsAddress) (math.Int, error) {
	operator, _ := w.Operator(ctx, signer)
	w.punished = append(w.punished, operator)
	return math.NewInt(50), nil
}

func (w *watch) TopUpBy(context.Context, string) (int64, error) { return 0, nil }

func signer(name string) sdk.ConsAddress { return sdk.ConsAddress(strings.Repeat(name, 20)) }

// small is a planet that is ready after 60 generations. It doubles three times, and any drawing of 256 squares lives for 2.
var small = timetable{side: 1024, stage: 15, keep: 4, step: 5_000, ready: 60, goal: func(int) uint64 { return 2 }}

func planetKeeper(t *testing.T, times timetable) (Keeper, sdk.Context, *watch) {
	t.Helper()
	at := storetypes.NewKVStoreKey(StoreKey)
	ctx := testutil.DefaultContext(at, storetypes.NewTransientStoreKey("t")).WithChainID("dukat-workshop-test").WithBlockTime(time.Unix(1_800_000_000, 0)).WithEventManager(sdk.NewEventManager())
	w := &watch{}
	k := NewKeeper(runtime.NewKVStoreService(at), nil, nil, w, nil, "")
	k.ground.times = times
	return k, ctx, w
}

// another is a second node with the same data and nothing in memory.
func (k Keeper) another() Keeper {
	k.ground = &ground{times: k.ground.times}
	return k
}

func (k Keeper) someWorld(t *testing.T, ctx context.Context, id, owner string, revision uint32, fill byte) {
	t.Helper()
	id = strings.Repeat(id, 64)
	n := Side(revision)
	require.NoError(t, k.save(ctx, key(worldPrefix, id), &World{Id: id, Owner: owner, Revision: revision, Generations: 24}))
	require.NoError(t, k.store.OpenKVStore(ctx).Set(key(boardPrefix, id), slices.Repeat([]byte{fill}, n*n/8)))
}

// step is a block that comes when the next generation is due.
func (k Keeper) step(ctx context.Context) error {
	p, found, err := k.planet(ctx)
	if err != nil {
		return err
	}
	if found {
		ctx = sdk.UnwrapSDKContext(ctx).WithBlockTime(time.UnixMilli(p.NextStep))
	}
	return k.growPlanet(ctx)
}

func grow(t *testing.T, k Keeper, ctx context.Context, to uint64) Planet {
	t.Helper()
	for {
		p, found, err := k.planet(ctx)
		require.NoError(t, err)
		if found && p.Generation >= to {
			return p
		}
		require.NoError(t, k.step(ctx))
	}
}

func TestThePlanetGrowsAndThenStands(t *testing.T) {
	k, ctx, _ := planetKeeper(t, small)
	ready := func() bool {
		_, is, err := k.SharedBoard(ctx, 1)
		require.NoError(t, err)
		return is
	}
	require.False(t, ready())
	p := grow(t, k, ctx, 0)
	require.EqualValues(t, 1024, p.Side)
	require.EqualValues(t, 1, p.Number)
	sides := map[uint64]uint32{14: 1024, 15: 2048, 30: 4096, 45: 8192, 59: 8192}
	for _, at := range []uint64{14, 15, 30, 45, 59} {
		p = grow(t, k, ctx, at)
		require.Equal(t, sides[at], p.Side, at)
		require.False(t, ready())
	}
	p = grow(t, k, ctx, 60)
	require.True(t, ready())
	require.Len(t, p.Grounds, 3)
	require.Empty(t, p.Grounds[0].Operator, "nobody looked, so the chain drew the ground")
	require.EqualValues(t, 60, p.Kept)
	require.Nil(t, k.ground.run, "it takes no memory any more")
	_, before, err := k.PlanetPiece(ctx, 1, 5, 5)
	require.NoError(t, err)

	// The next one begins by itself, on other ground, and the finished one stands still.
	for range 20 {
		require.NoError(t, k.step(ctx))
	}
	after, _, err := k.planetBy(ctx, 1)
	require.NoError(t, err)
	require.Equal(t, p, after)
	_, piece, err := k.PlanetPiece(ctx, 1, 5, 5)
	require.NoError(t, err)
	require.Equal(t, before, piece)
	next, _, err := k.planet(ctx)
	require.NoError(t, err)
	require.Equal(t, []uint64{2, 19, 2048, 1}, []uint64{uint64(next.Number), next.Generation, uint64(next.Side), uint64(len(next.Grounds))})
	now, err := server{k}.Planet(ctx, &QueryPlanetRequest{})
	require.NoError(t, err)
	require.Equal(t, []uint64{41, 120, 180}, []uint64{now.Left, now.ReadyAt, now.NextAt})
	_, first, err := k.PlanetPiece(ctx, 2, 1, 1)
	require.NoError(t, err)
	require.NotEqual(t, before, first)
	_, there, err := k.SharedBoard(ctx, 2)
	require.NoError(t, err)
	require.False(t, there)

	res, err := server{k}.Planet(ctx, &QueryPlanetRequest{Number: 1})
	require.NoError(t, err)
	require.Zero(t, res.Left)
	require.Nil(t, res.Race)
	require.EqualValues(t, 120, res.NextAt)
	picture, err := k.planetPicture(ctx, 1)
	require.NoError(t, err)
	require.Len(t, picture.Points, 512*512)
	require.EqualValues(t, 60, picture.Generation)
	_, piece, err = k.PlanetPiece(ctx, 1, 31, 31)
	require.NoError(t, err)
	require.NotZero(t, Living(piece))
	_, _, err = k.PlanetPiece(ctx, 1, 32, 0)
	require.Error(t, err)
}

// A node that was switched off plays on from the last board that was written down, and gets the same planet.
func TestANodeThatStartsAgainHasTheSamePlanet(t *testing.T) {
	k, ctx, _ := planetKeeper(t, small)
	other, there, _ := planetKeeper(t, small)
	for at := uint64(0); at <= 47; at++ {
		p := grow(t, k, ctx, at)
		other = other.another() // it is switched off after every single block
		require.Equal(t, p, grow(t, other, there, at), at)
	}
	// Its memory or disk is damaged: it says so, and does not go on with another planet.
	other = other.another()
	piece := pieceKey(numbered(groundPrefix, 1), 1, 1)
	data, err := other.store.OpenKVStore(there).Get(piece)
	require.NoError(t, err)
	data = slices.Clone(data)
	data[100] ^= 0xff
	require.NoError(t, other.store.OpenKVStore(there).Set(piece, data))
	require.ErrorContains(t, other.step(there), "this computer's board of generation 47")
}

func TestEverybodysWorldIsPlanted(t *testing.T) {
	k, ctx, _ := planetKeeper(t, small)
	k.someWorld(t, ctx, "a", "ann", 0, 0x11)
	k.someWorld(t, ctx, "b", "wide", 4, 0x22) // 512 by 512
	k.someWorld(t, ctx, "c", "bob", 3, 0x44)
	k.someWorld(t, ctx, "d", "cid", 0, 0x88)
	unsettled := strings.Repeat("e", 64)
	require.NoError(t, k.save(ctx, key(worldPrefix, unsettled), &World{Id: unsettled, Owner: "eve"}))
	grow(t, k, ctx, 0)
	where := func() map[string][4]uint32 {
		res, err := server{k}.Planted(ctx, &QueryPlantedRequest{})
		require.NoError(t, err)
		all := map[string][4]uint32{}
		for _, w := range res.Planted {
			all[w.Owner] = [4]uint32{w.X, w.Y, w.Side, uint32(w.Generation)}
		}
		return all
	}
	require.Equal(t, map[string][4]uint32{"wide": {0, 0, 512, 0}, "bob": {512, 0, 256, 0}, "ann": {768, 0, 32, 0}, "cid": {800, 0, 32, 0}}, where())
	b := k.ground.run.now
	require.Equal(t, slices.Repeat([]byte{0x22}, 512*512/8), b.cut(512, 0, 0))
	require.Equal(t, slices.Repeat([]byte{0x44}, 256*256/8), b.cut(256, 512, 0))
	require.Equal(t, uint64(0x8888888811111111), b.cells[768/64])

	// Who comes later is planted when the planet doubles, and nobody twice.
	k.someWorld(t, ctx, "f", "fay", 1, 0x33)
	grow(t, k, ctx, 14)
	require.Len(t, where(), 4)
	grow(t, k, ctx, 15)
	require.Equal(t, [4]uint32{1024, 0, 64, 15}, where()["fay"])
	require.Len(t, where(), 5)
	require.Equal(t, slices.Repeat([]byte{0x33}, 64*64/8), k.ground.run.now.cut(64, 1024, 0))
	w, err := k.world(ctx, strings.Repeat("b", 64))
	require.NoError(t, err)
	require.Equal(t, "wide", w.Owner, "the owner keeps the world")

	// More worlds than there is room for: the rest waits.
	k, ctx, _ = planetKeeper(t, small)
	for i := range 6 {
		k.someWorld(t, ctx, fmt.Sprint(i), fmt.Sprint(i), 4, 1)
	}
	grow(t, k, ctx, 0)
	require.Len(t, where(), 4)
	grow(t, k, ctx, 15)
	require.Len(t, where(), 6)
	require.Equal(t, [4]uint32{1024, 0, 512, 15}, where()["4"])
	require.Equal(t, [4]uint32{1536, 0, 512, 15}, where()["5"])
}

func TestTheFirstTrueDrawingWins(t *testing.T) {
	times := small
	times.goal = func(int) uint64 { return 3000 } // about one drawing in two
	k, ctx, w := planetKeeper(t, times)
	p := grow(t, k, ctx, 0)
	nonces := func(who sdk.ConsAddress, good bool) uint64 {
		for n := uint64(0); ; n++ {
			if p.drawing(ctx.ChainID(), who.String(), n).board().develops(3000) == good {
				return n
			}
		}
	}
	a, b := signer("a"), signer("b")
	give := func(who sdk.ConsAddress, side uint32, nonce uint64) Planet {
		require.NoError(t, k.TakeGround(ctx, answer(side, nonce), who))
		p, _, err := k.planet(ctx)
		require.NoError(t, err)
		return p
	}
	fault := func(who string) Fault {
		f, err := k.fault(ctx, who)
		require.NoError(t, err)
		return f
	}
	// What is no answer, or nobody asked for, costs nothing.
	for _, data := range [][]byte{nil, []byte("a transaction"), answerMark, append(answer(2048, 1), 0)} {
		require.NoError(t, k.TakeGround(ctx, data, a))
	}
	require.Empty(t, give(a, 4096, nonces(a, false)).Grounds)
	require.Zero(t, fault("operator-a").Count)

	// The first false one is a warning, and ends the race for this validator.
	require.Empty(t, give(a, 2048, nonces(a, false)).Grounds)
	require.Equal(t, Fault{Operator: "operator-a", Count: 1, Planet: 1, Side: 2048, Height: ctx.BlockHeight(), Burned: "0"}, fault("operator-a"))
	require.Empty(t, w.punished)
	require.Empty(t, give(a, 2048, nonces(a, true)).Grounds, "out of this race, even with a true one")
	require.Empty(t, give(a, 2048, nonces(a, false)).Grounds)
	require.EqualValues(t, 1, fault("operator-a").Count, "and nothing more to lose in it")

	// Another validator cannot take somebody else's number: for it that is another drawing.
	require.NotEqual(t, p.drawing("c", a.String(), 1).seed(), p.drawing("c", b.String(), 1).seed())
	n := nonces(b, true)
	won := give(b, 2048, n)
	require.Equal(t, []Ground{{Side: 2048, Operator: "operator-b", Signer: b.String(), Nonce: n, Height: ctx.BlockHeight(), Paid: "7"}}, won.Grounds)
	require.Equal(t, []string{"operator-b"}, w.paid)
	require.Equal(t, won, give(signer("c"), 2048, 5), "too late")
	require.Zero(t, fault("operator-c").Count)
	res, err := server{k}.Planet(ctx, &QueryPlanetRequest{Number: 1})
	require.NoError(t, err)
	require.Equal(t, &Race{Side: 2048, Target: 3000, Until: 15, Won: true}, res.Race)

	// What was found is the new ground.
	found := p.drawing(ctx.ChainID(), b.String(), n).board().bytes()
	p = grow(t, k, ctx, 15)
	require.Equal(t, found, k.ground.run.now.cut(512, 1024+256, 1024+256))
	require.Len(t, p.Grounds, 1)

	// The second time it takes a part of the stake, once in each race.
	give(a, 4096, nonces(a, false))
	give(a, 4096, nonces(a, false))
	require.Equal(t, []string{"operator-a"}, w.punished)
	f := fault("operator-a")
	require.EqualValues(t, 2, f.Count)
	require.Equal(t, "50", f.Burned)
}

func TestANodeLooksOnlyWhileItIsAsked(t *testing.T) {
	k, ctx, _ := planetKeeper(t, small)
	a := signer("a")
	found := func() (data []byte) {
		for range 200 {
			var err error
			data, err = k.Answer(ctx, a)
			require.NoError(t, err)
			if data != nil {
				return data
			}
			time.Sleep(10 * time.Millisecond)
		}
		return nil
	}
	data, err := k.Answer(ctx, a)
	require.NoError(t, err)
	require.Nil(t, data, "no planet yet")
	grow(t, k, ctx, 0)
	data = found()
	require.NotNil(t, data)
	require.NoError(t, k.TakeGround(ctx, data, a))
	p, _, err := k.planet(ctx)
	require.NoError(t, err)
	require.Len(t, p.Grounds, 1)
	require.Equal(t, "operator-a", p.Grounds[0].Operator)
	data, err = k.Answer(ctx, a)
	require.NoError(t, err)
	require.Nil(t, data, "the race is won")
	require.Nil(t, k.ground.seeker.stop)

	grow(t, k, ctx, 15) // the next race, without another proposal
	_, err = k.seek(ctx)
	require.NoError(t, err)
	require.NotNil(t, k.ground.seeker.stop)
	require.NotNil(t, found())

	other := k.another()
	data, err = other.Answer(ctx, signer("x"))
	require.NoError(t, err)
	require.Nil(t, data)
	require.Nil(t, other.ground.seeker.stop, "no validator")
}

func TestTheTimetable(t *testing.T) {
	g := &ground{times: planetTimes}
	var sides []uint32
	var goals []uint64
	p := Planet{Side: 1024}
	for p.Generation < PlanetReady {
		if r := g.race(p); r != nil {
			sides, goals = append(sides, r.Side), append(goals, r.Target)
			p.Side *= 2
		}
		p.Generation += planetTimes.stage
	}
	require.Equal(t, []uint32{2048, 4096, 8192, 16384}, sides)
	require.Equal(t, []uint64{18_000, 20_000, 22_000, 24_000}, goals)
	require.EqualValues(t, planetSide, p.Side)
	require.Nil(t, g.race(p))
	require.Zero(t, planetTimes.stage%planetTimes.keep)
	require.Zero(t, planetTimes.keep%2, "a blinker looks the same in every board that is written down")
}

// However often a block comes, a planet takes as long as before. After a pause it goes on, and doesn't hurry.
func TestThePlanetKeepsItsTimes(t *testing.T) {
	k, ctx, _ := planetKeeper(t, small)
	start := ctx.BlockTime()
	at := func(after time.Duration) uint64 {
		require.NoError(t, k.growPlanet(ctx.WithBlockTime(start.Add(after))))
		p, _, err := k.planet(ctx)
		require.NoError(t, err)
		return p.Generation
	}
	require.EqualValues(t, 0, at(0))
	require.EqualValues(t, 0, at(4999*time.Millisecond))
	played := uint64(0)
	for i := time.Duration(1); i <= 40; i++ {
		played = at(i * 2100 * time.Millisecond) // 84 seconds
	}
	require.EqualValues(t, 16, played)
	require.EqualValues(t, 17, at(time.Hour))
	require.EqualValues(t, 17, at(time.Hour+2*time.Second))
	require.EqualValues(t, 18, at(time.Hour+5*time.Second))

	// A planet from before this version has no time written down. Its next generation is due at once.
	p, _, err := k.planet(ctx)
	require.NoError(t, err)
	p.NextStep = 0
	require.NoError(t, k.save(ctx, numbered(planetPrefix, p.Number), &p))
	require.EqualValues(t, 19, at(time.Hour+6*time.Second))
	require.EqualValues(t, 19, at(time.Hour+8*time.Second))
	require.EqualValues(t, 20, at(time.Hour+11*time.Second))
}

// On the next planet only those worlds are planted that are new or have lived on.
func TestTheNextPlanetGetsNewAndGrownWorlds(t *testing.T) {
	k, ctx, _ := planetKeeper(t, small)
	k.someWorld(t, ctx, "a", "ann", 0, 0x11)
	k.someWorld(t, ctx, "b", "bob", 1, 0x22)
	grow(t, k, ctx, 1)
	k.someWorld(t, ctx, "b", "bob", 2, 0x22)
	w, err := k.world(ctx, strings.Repeat("b", 64))
	require.NoError(t, err)
	w.Generations = 5000
	require.NoError(t, k.save(ctx, key(worldPrefix, w.Id), &w))
	grow(t, k, ctx, 60)
	k.someWorld(t, ctx, "c", "cid", 0, 0x44)
	require.NoError(t, k.step(ctx))
	owners := func(number uint32) (all []string) {
		res, err := server{k}.Planted(ctx, &QueryPlantedRequest{Number: number})
		require.NoError(t, err)
		for _, w := range res.Planted {
			require.Equal(t, number, w.Planet)
			all = append(all, w.Owner)
		}
		return all
	}
	require.Equal(t, []string{"ann", "bob"}, owners(1))
	require.Equal(t, []string{"bob", "cid"}, owners(2))
}
