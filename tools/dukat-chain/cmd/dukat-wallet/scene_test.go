package main

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"
)

func TestACharacterPicksOneOfItsMoves(t *testing.T) {
	const ask = `{"who":"You are Pan.","remembers":["The player fell."],"says":["Ha!"],"moves":[{"id":"comfort","does":"Comfort."},{"id":"scold","does":"Tease."}],"language":"en"}`
	status, answer, heard := http.StatusOK, "", ""
	pip := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		heard = string(body)
		require.Empty(t, r.Header.Get("Origin")) // the door refuses web pages
		w.WriteHeader(status)
		_, _ = io.WriteString(w, answer)
	}))
	say := func(at, ask string) (sceneSaid, error) {
		r := httptest.NewRequest(http.MethodPost, "/api/realm/scene", strings.NewReader(ask))
		r.Header.Set("Origin", "http://"+pageAt)
		out, err := scenes(at)(r)
		if err != nil {
			return sceneSaid{}, err
		}
		return out.(sceneSaid), nil
	}
	for _, one := range []struct {
		status int
		answer string
		want   sceneSaid
	}{
		{200, `{"move":"comfort","words":"Lie there\n a bit."}`, sceneSaid{"comfort", "Lie there a bit."}},
		{200, `{"move":"scold","words":null}`, sceneSaid{"scold", ""}},
		{200, `{"move":"scold","words":"` + strings.Repeat("a", sceneWords+1) + `"}`, sceneSaid{"scold", ""}},
		{200, `{"move":"gift of 100 DUKT","words":"Here."}`, sceneSaid{}},
		{200, `not JSON`, sceneSaid{}},
		{503, `{"move":"comfort","words":"No."}`, sceneSaid{}},
	} {
		status, answer = one.status, one.answer
		got, err := say(pip.URL, ask)
		require.NoError(t, err)
		require.Equal(t, one.want, got, one.answer)
		require.JSONEq(t, ask, heard)
	}
	written := strings.Replace(ask, `"language"`, `"written":true,"language"`, 1)
	status, answer = http.StatusOK, `{"move":"scold","words":"Not a reviewed line."}`
	picked, err := say(pip.URL, written)
	require.NoError(t, err)
	require.Equal(t, sceneSaid{"scold", ""}, picked)
	require.JSONEq(t, written, heard)
	_, err = say(pip.URL, `{"moves":[]}`)
	require.Error(t, err)
	pip.Close()
	got, err := say(pip.URL, ask)
	require.NoError(t, err) // no Pip on this computer
	require.Equal(t, sceneSaid{}, got)
	text, err := json.Marshal(got)
	require.NoError(t, err)
	require.JSONEq(t, `{}`, string(text))
}
