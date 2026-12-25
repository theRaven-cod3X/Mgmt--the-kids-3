package main

import (
	"crypto/sha256"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/require"
)

func testDoor(at string) (*phoneDoor, *time.Time) {
	now := time.Unix(1_800_000_000, 0)
	return &phoneDoor{node: "http://127.0.0.1:1", at: netip.MustParseAddrPort(at), now: func() time.Time { return now },
		phones: map[[sha256.Size]byte]time.Time{}}, &now
}

func TestAPhonesCodeWorksOnceAndNotForLong(t *testing.T) {
	d, now := testDoor("100.64.0.1:8120")
	_, err := d.join("")
	require.Error(t, err, "no code has been made")
	first, _ := d.newCode()
	code, until := d.newCode()
	require.Len(t, code, 8)
	require.Equal(t, 10*time.Minute, until.Sub(*now))
	if first != code {
		_, err = d.join(first)
		require.Error(t, err, "a new code replaces the one before")
	}
	pass, err := d.join(code[:4] + " " + code[4:])
	require.NoError(t, err)
	require.Len(t, pass, 64)
	_, err = d.join(code)
	require.ErrorIs(t, err, errCode, "it works once")

	code, _ = d.newCode()
	*now = now.Add(codeFor)
	_, err = d.join(code)
	require.ErrorIs(t, err, errCode, "it ends")

	code, _ = d.newCode()
	for range codeTries {
		_, err = d.join("x")
		require.Error(t, err)
	}
	_, err = d.join(code)
	require.ErrorIs(t, err, errCode, "nobody guesses for long")

	for range mostPhones - 1 {
		code, _ = d.newCode()
		_, err = d.join(code)
		require.NoError(t, err)
	}
	code, _ = d.newCode()
	_, err = d.join(code)
	require.ErrorContains(t, err, "enough phones")
	*now = now.Add(phoneStays)
	code, _ = d.newCode()
	_, err = d.join(code)
	require.NoError(t, err, "a pass that ended makes room")
}

func TestThePhonesDoorOpensInsideItsNetworkOnly(t *testing.T) {
	const at = "100.64.0.1:8120"
	d, now := testDoor(at)
	h := d.handler()
	ask := func(method, path, body string, change func(*http.Request)) *httptest.ResponseRecorder {
		r := httptest.NewRequest(method, "http://"+at+path, strings.NewReader(body))
		r.RemoteAddr = "100.101.102.103:50000"
		if change != nil {
			change(r)
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w
	}
	page := ask("GET", "/", "", nil)
	require.Equal(t, 200, page.Code)
	require.Contains(t, page.Header().Get("Content-Security-Policy"), "default-src 'none'")
	require.Equal(t, "no-store", page.Header().Get("Cache-Control"))
	for _, name := range []string{"phone.css", "phone.js", "berkshire.woff2", "nunito.woff2", "coin.png"} {
		require.Equal(t, 200, ask("GET", "/"+name, "", nil).Code, name)
	}
	for _, from := range []string{"192.168.1.20:50000", "127.0.0.1:50000", "8.8.8.8:50000", "nobody"} {
		require.Equal(t, http.StatusMisdirectedRequest, ask("GET", "/", "", func(r *http.Request) { r.RemoteAddr = from }).Code, from)
	}
	require.Equal(t, http.StatusMisdirectedRequest, ask("GET", "/", "", func(r *http.Request) { r.Host = "evil.example:8120" }).Code)

	// No door of the wallet's own page is here, and nothing takes a transaction.
	for _, path := range []string{"/app.js", "/api/look", "/api/plan", "/api/send", "/api/carry", "/page/index.html", "/../page.go"} {
		require.NotEqual(t, 200, ask("GET", path, "", nil).Code, path)
		require.NotEqual(t, 200, ask("POST", path, "{}", nil).Code, path)
	}

	code, _ := d.newCode()
	body := `{"code":"` + code + `"}`
	require.Equal(t, http.StatusUnauthorized, ask("GET", "/api/now", "", nil).Code)
	require.Equal(t, http.StatusForbidden, ask("POST", "/api/join", body, nil).Code, "without an Origin")
	require.Equal(t, http.StatusForbidden, ask("POST", "/api/join", body, func(r *http.Request) { r.Header.Set("Origin", "https://evil.example") }).Code)
	home := func(r *http.Request) { r.Header.Set("Origin", "http://"+at) }
	require.Equal(t, http.StatusBadRequest, ask("POST", "/api/join", strings.Repeat("x", 5000), home).Code)
	in := ask("POST", "/api/join", body, home)
	require.Equal(t, 200, in.Code, in.Body.String())
	cookie := in.Result().Cookies()[0]
	require.True(t, cookie.HttpOnly)
	require.Equal(t, http.SameSiteStrictMode, cookie.SameSite)
	require.NotContains(t, in.Body.String(), cookie.Value)
	with := func(r *http.Request) { r.AddCookie(cookie) }
	require.Equal(t, http.StatusServiceUnavailable, ask("GET", "/api/now", "", with).Code, "it is let in, and the node is away")
	require.Equal(t, http.StatusUnauthorized, ask("GET", "/api/now", "", func(r *http.Request) { r.AddCookie(&http.Cookie{Name: phonePass, Value: "0"}) }).Code)
	*now = now.Add(phoneStays)
	require.Equal(t, http.StatusUnauthorized, ask("GET", "/api/now", "", with).Code, "twelve hours later it asks for a code again")
}
