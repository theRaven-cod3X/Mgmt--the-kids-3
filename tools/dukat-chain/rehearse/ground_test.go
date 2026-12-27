package rehearse

import (
	"encoding/json"
	"fmt"
	"strconv"
	"syscall"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	sdk "github.com/cosmos/cosmos-sdk/types"
)

// times replaces the planet's timetable in a program of its own.
func times(t *testing.T, side, stage, keep, ready int, goal string, more ...[3]string) string {
	t.Helper()
	return changed(t, append([][3]string{{"../mining/planet.go",
		"var planetTimes = timetable{side: 1024, stage: PlanetReady / 5, keep: 400, step: 5_000, ready: PlanetReady, goal: func(side int) uint64 {\n\treturn 18_000 + 2_000*uint64(bits.Len(uint(side/2048))-1)\n}}",
		fmt.Sprintf("var _ = bits.Len\n\nvar planetTimes = timetable{side: %d, stage: %d, keep: %d, step: 300, ready: %d, goal: func(side int) uint64 { return %s }}", side, stage, keep, ready, goal)}}, more...)...)
}

type planet struct {
	Planet struct {
		Number     int    `json:"number"`
		Generation string `json:"generation"`
		Side       int    `json:"side"`
		BoardHash  string `json:"board_hash"`
		Kept       string `json:"kept"`
		Grounds    []struct {
			Side     int    `json:"side"`
			Operator string `json:"operator"`
			Paid     string `json:"paid"`
		} `json:"grounds"`
	} `json:"planet"`
	Left   string `json:"left"`
	Faults []struct {
		Operator string `json:"operator"`
		Count    int    `json:"count"`
		Burned   string `json:"burned"`
	} `json:"faults"`
}

func (v *node) planet() (p planet) {
	v.t.Helper()
	require.NoError(v.t, json.Unmarshal([]byte(v.run("query", "mining", "planet", "1", "--output", "json")), &p))
	return p
}

func (p planet) generation() int {
	n, _ := strconv.Atoi(p.Planet.Generation)
	return n
}

// TestABlockEveryTwoSeconds lets four validators keep the pace of the real chain, with a planet that is as wide as it gets.
func TestABlockEveryTwoSeconds(t *testing.T) {
	before := program
	t.Cleanup(func() { program = before })
	program = changed(t, [3]string{"../mining/planet.go", "timetable{side: 1024,", "timetable{side: 16_384,"})
	nodes := network(t, 4)
	for _, v := range nodes {
		v.extra = append(v.extra, "DUKATD_CONSENSUS_TIMEOUT_COMMIT=1700ms") // as in ../cmd/dukatd/root.go
		v.start()
	}
	nodes[0].reachWithin(time.Minute, 4)
	from, grew := nodes[0].height(), nodes[0].planet().generation()
	nodes[0].reachWithin(2*time.Minute, from+25)
	to := nodes[0].height()
	took := nodes[0].blockTime(to).Sub(nodes[0].blockTime(from))
	each, grown := took.Seconds()/float64(to-from), nodes[0].planet().generation()-grew
	t.Logf("a block every %.2f seconds, and %d generations in %.0f seconds", each, grown, took.Seconds())
	require.InDelta(t, 2, each, 0.4)
	require.InDelta(t, took.Seconds()/5, grown, 1.5)
}

// TestFourValidatorsGrowThePlanet lets the planet grow to its full width with a short timetable. One of the four validators
// always claims a drawing that is none. Another one is switched off in the middle.
func TestFourValidatorsGrowThePlanet(t *testing.T) {
	const ready = 125
	honest := times(t, 1024, 25, 8, ready, "10_000")
	liar := times(t, 1024, 25, 8, ready, "10_000", [3]string{"../mining/race.go",
		"\tif s.found == nil {\n\t\treturn nil, nil\n\t}\n\treturn answer(race.Side, *s.found), nil", "\td := s.of\n\tfor d.board().develops(race.Target) {\n\t\td.nonce++\n\t}\n\treturn answer(race.Side, d.nonce), nil"})
	before := program
	t.Cleanup(func() { program = before })

	program = honest
	nodes := network(t, 4)
	for i, v := range nodes {
		if i == 3 {
			program = liar
		}
		v.start()
	}
	program = honest
	grown := func(v *node, to int) {
		t.Helper()
		require.True(t, assertWithin(4*time.Minute, func() bool { return v.planet().generation() >= to }), "%+v", v.planet())
	}
	nodes[0].reach(3)
	grown(nodes[0], 60)

	// Switched off between two boards that are written down. It plays the generations since then, and goes on with the others.
	nodes[2].stop(syscall.SIGKILL)
	grown(nodes[0], 70)
	nodes[2].start()
	nodes[2].reachWithin(time.Minute, nodes[0].height())
	grown(nodes[2], 80)

	// All of them switched off, as when a laptop is closed: nothing is lost.
	for _, v := range nodes {
		v.stop(syscall.SIGTERM)
	}
	for i, v := range nodes {
		program = honest
		if i == 3 {
			program = liar
		}
		v.start()
	}
	program = honest
	nodes[0].reachWithin(time.Minute, nodes[0].lastSigned()+1)
	grown(nodes[0], ready)
	at := nodes[0].height()
	for _, v := range nodes {
		v.reachWithin(time.Minute, at+2)
	}
	p := nodes[0].planet()
	t.Logf("%+v", p)
	require.Equal(t, ready, p.generation(), "the ground stands still")
	require.Equal(t, 16_384, p.Planet.Side)
	for _, v := range nodes[1:] {
		require.Equal(t, p.Planet, v.planet().Planet)
		require.Equal(t, nodes[0].appHash(at+1), v.appHash(at+1))
	}
	// A few blocks later the same land is on all of them.
	var drawn struct {
		Planets []struct {
			Seed  string `json:"seed"`
			Board string `json:"board"`
		} `json:"planets"`
	}
	planets := []string{"query", "realm", "planets", "--output", "json"}
	require.True(t, assertWithin(4*time.Minute, func() bool {
		require.NoError(t, json.Unmarshal([]byte(nodes[0].run(planets...)), &drawn))
		return len(drawn.Planets) == 2
	}), "the planet has no land")
	require.Equal(t, p.Planet.BoardHash, drawn.Planets[1].Board)
	at = nodes[0].height()
	for _, v := range nodes {
		v.reachWithin(time.Minute, at+2)
		require.Equal(t, nodes[0].run(planets...), v.run(planets...))
		require.Equal(t, nodes[0].appHash(at+1), v.appHash(at+1))
	}
	// The next planet has begun by itself.
	next := func(v *node) (p planet) {
		require.NoError(t, json.Unmarshal([]byte(v.run("query", "mining", "planet", "--output", "json")), &p))
		return p
	}
	require.True(t, assertWithin(4*time.Minute, func() bool { return next(nodes[0]).generation() > 30 }))
	require.Equal(t, 2, next(nodes[0]).Planet.Number)
	require.Equal(t, 2048, next(nodes[0]).Planet.Side)
	require.Equal(t, p.Planet, nodes[0].planet().Planet, "and the first one stands still")
	t.Logf("%+v", drawn)
	operator := func(i int) string { return sdk.ValAddress(nodes[i].operator.PubKey().Address()).String() }
	won := 0
	for _, g := range p.Planet.Grounds {
		require.NotEqual(t, operator(3), g.Operator)
		if g.Operator != "" {
			won++
		}
	}
	require.NotZero(t, won, "nobody has found new ground")
	require.Len(t, p.Faults, 1)
	require.Equal(t, operator(3), p.Faults[0].Operator)
	require.Greater(t, p.Faults[0].Count, 1)
	require.NotEqual(t, "0", p.Faults[0].Burned)
}
