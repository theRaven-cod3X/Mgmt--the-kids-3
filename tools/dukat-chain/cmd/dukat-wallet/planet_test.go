package main

import (
	"testing"

	"github.com/stretchr/testify/require"
	"google.golang.org/protobuf/encoding/protowire"
)

// said writes a message from its fields: numbers, texts and messages.
func said(parts ...any) (all []byte) {
	for i := 0; i < len(parts); i += 2 {
		number := protowire.Number(parts[i].(int))
		switch v := parts[i+1].(type) {
		case int:
			all = protowire.AppendVarint(protowire.AppendTag(all, number, protowire.VarintType), uint64(v))
		case string:
			all = protowire.AppendString(protowire.AppendTag(all, number, protowire.BytesType), v)
		case []byte:
			all = protowire.AppendBytes(protowire.AppendTag(all, number, protowire.BytesType), v)
		}
	}
	return all
}

func TestThePlanetIsRead(t *testing.T) {
	answer := said(
		1, said(1, 1, 2, 40, 3, 6500, 4, 4096, 5, "hash", 6, "seed", 7, 6400,
			8, said(1, 2048, 2, "op", 3, "signer", 4, 77, 5, 3240, 6, "1500000"),
			8, said(1, 4096),
			8, said(1, 8192, 2, "op", 6, "0")),
		2, 9500, 3, 16000, 4, 32000, 5, said(1, 8192, 2, 22000, 3, 9600))
	now, err := readPlanet(answer, validatorNames{"op": "Ana"})
	require.NoError(t, err)
	require.Equal(t, &planetNow{Number: 1, Generation: 6500, Side: 4096, Left: 9500, ReadyAt: 16000,
		Race:    &race{Side: 8192, Target: 22000, Until: 9600},
		Grounds: []ground{{Side: 2048, Name: "Ana", Paid: "1.5 DUKT"}, {Side: 4096}, {Side: 8192, Name: "Ana"}},
		Planted: []planted{}}, now)

	worlds, err := readPlanted(said(1, said(1, "abc", 2, "dukat1x", 3, 5, 4, 6, 5, 512, 6, 0), 1, said(1, "def")))
	require.NoError(t, err)
	require.Equal(t, []planted{{World: "abc", Owner: "dukat1x", Side: 512}, {World: "def"}}, worlds)
}

func TestAChainWithoutAPlanetHasNone(t *testing.T) {
	for _, none := range [][]byte{nil, said(1, []byte{}), said(1, []byte{}, 3, 16000)} {
		now, err := readPlanet(none, nil)
		require.NoError(t, err)
		require.Zero(t, now.Number)
	}
	_, err := readPlanet([]byte{0x0a, 0x05, 0x01}, nil)
	require.ErrorIs(t, err, errPlanet)
}
