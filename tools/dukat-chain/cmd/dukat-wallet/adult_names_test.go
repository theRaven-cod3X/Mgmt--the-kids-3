package main

import (
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

func TestANameForAdultsHasAReadyOneInFront(t *testing.T) {
	dir := t.TempDir()
	defer adultNames.Store(false)
	ask := func(body string) any {
		t.Helper()
		answer, err := adultSwitch(dir)(httptest.NewRequest("POST", "/api/names", strings.NewReader(body)))
		require.NoError(t, err)
		return answer
	}
	p := realm.Planet{Id: 9, World: "w", Name: realm.ReadyName("w"), AdultName: "Naked Hill"}
	look := adultSwitch(dir)
	seen, err := look(httptest.NewRequest("GET", "/api/names", nil))
	require.NoError(t, err)
	require.Equal(t, object{"adult": false}, seen, "off until somebody asks for it")
	require.Equal(t, realm.ReadyName("w"), planetName(p))
	require.Equal(t, realm.ReadyName("w"), ownName("Naked Hill", "w", true))
	require.Equal(t, "Tarn", ownName("Tarn", "w", false))

	require.Equal(t, object{"adult": true}, ask(`{"adult":true}`))
	require.Equal(t, "Naked Hill", planetName(p))
	adultNames.Store(false)
	adultSwitch(dir)
	require.True(t, adultNames.Load(), "kept for the next start")
	ask(`{"adult":false}`)
	adultSwitch(dir)
	require.False(t, adultNames.Load())
	_, err = look(httptest.NewRequest("POST", "/api/names", strings.NewReader(`{}`)))
	require.Error(t, err)
}
