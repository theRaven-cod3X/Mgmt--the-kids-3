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
		"var planetTimes = timetable{side: 1024, stage: PlanetReady / 5, keep: 400, ready: PlanetReady, goal: func(side int) uint64 {\n\treturn 18_000 + 2_000*uint64(bits.Len(uint(side/2048))-1)\n}}",
		fmt.Sprintf("var _ = bits.Len\n\nvar planetTimes = timetable{side: %d, stage: %d, keep: %d, ready: %d, goal: func(side int) uint64 { return %s }}", side, stage, keep, ready, goal)}}, more...)...)
}

type planet struct {
	Planet struct {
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
	require.NoError(v.t, json.Unmarshal([]byte(v.run("query", "mining", "planet", "--output", "json")), &p))
	return p
}

func (p planet) generation() int {
	n, _ := strconv.Atoi(p.Planet.Generation)
	return n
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
		require.Equal(t, p, v.planet())
		require.Equal(t, nodes[0].appHash(at+1), v.appHash(at+1))
	}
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
