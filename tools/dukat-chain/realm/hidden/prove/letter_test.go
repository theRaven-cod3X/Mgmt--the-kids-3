package prove

import (
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden"
)

func TestOnlyTheHelperReadsALetter(t *testing.T) {
	key, err := NewLetterKey()
	require.NoError(t, err)
	require.Len(t, key.Public(), hidden.LetterKey)
	kept, err := key.Secret()
	require.NoError(t, err)
	key, err = ReadLetterKey(kept)
	require.NoError(t, err)
	other, err := NewLetterKey()
	require.NoError(t, err)
	opens, salt, bound := hidden.Fresh(), hidden.Fresh(), hidden.Bind("chain", "player", 0, 2)
	at := hidden.Place{X: 16000, Y: 7}
	all := []hidden.Place{at}
	for dx := -1; dx <= 1; dx++ {
		for dy := -1; dy <= 1; dy++ {
			at = hidden.Place{X: at.X + dx, Y: at.Y + dy}
			all = append(all, at)
		}
	}
	for _, w := range []hidden.Walk{{Secret: opens[:], Path: all, NewSalt: salt[:]}, {Salt: opens[:], Path: all[:1], NewSalt: salt[:]}} {
		letter, err := Write(w, bound, key.Public())
		require.NoError(t, err)
		require.Len(t, letter, hidden.LetterSize, "every walk looks equally long")
		got, err := key.Read(letter, bound)
		require.NoError(t, err)
		require.Equal(t, w.Path, got.Path[:len(w.Path)])
		for _, rest := range got.Path[len(w.Path):] {
			require.Equal(t, w.Path[len(w.Path)-1], rest)
		}
		got.Path = w.Path
		require.Equal(t, w, got)

		_, err = other.Read(letter, bound)
		require.Error(t, err)
		_, err = key.Read(letter, hidden.Bind("chain", "another", 0, 2))
		require.Error(t, err)
		letter[60] ^= 1
		_, err = key.Read(letter, bound)
		require.Error(t, err)
	}
	_, err = Write(hidden.Walk{Salt: opens[:], Path: []hidden.Place{{X: 1, Y: 1}, {X: 3, Y: 1}}, NewSalt: salt[:]}, bound, key.Public())
	require.Error(t, err)
	_, err = Write(hidden.Walk{Salt: opens[:], Path: all[:1], NewSalt: salt[:]}, bound, key.Public()[1:])
	require.Error(t, err)
	_, err = key.Read(nil, bound)
	require.Error(t, err)
}
