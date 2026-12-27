package main

import (
	"bufio"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"tailscale.com/net/netns"
	"tailscale.com/tailcfg"
	"tailscale.com/tstest/integration"
	"tailscale.com/tstest/integration/testcontrol"
	"tailscale.com/types/logger"
)

const goodRules = `{"grants":[{"src":["autogroup:member"],"dst":["*"],"ip":["*"]},{"src":["tag:dukat-guest"],"dst":["tag:dukat-node"],"ip":["tcp:8121"]}]}`

func TestRulesKeepAGuestAwayFromEverythingElse(t *testing.T) {
	for text, says := range map[string]string{
		goodRules: "",
		`{"acls":[{"action":"accept","src":["group:us","me@example.com"],"dst":["*:*"]},{"action":"accept","src":["tag:dukat-guest"],"dst":["tag:dukat-node:8121"]}]}`: "",
		`{}`: "no rules yet",
		`{"grants":[{"src":["*"],"dst":["*"],"ip":["*"]}]}`:                                            "more than your node (*)",
		`{"acls":[{"action":"accept","src":["*"],"dst":["*:*"]}]}`:                                     "more than your node (*:*)",
		`{"acls":[{"action":"accept","users":["*"],"ports":["*:*"]}]}`:                                 "more than your node (*:*)",
		`{"acls":[{"action":"accept","src":["100.64.0.0/10"],"dst":["home:22"]}]}`:                     "more than your node (home:22)",
		`{"acls":[{"action":"accept","src":["autogroup:tagged"],"dst":["tag:server:22"]}]}`:            "more than your node",
		`{"grants":[{"src":["autogroup:something-new"],"dst":["tag:dukat-node"],"ip":["*"]}]}`:         "more than your node (*)",
		`{"grants":[{"src":["tag:dukat-guest"],"dst":["tag:dukat-node"],"ip":["tcp:8121","tcp:22"]}]}`: "more than your node (tcp:22)",
		`{"grants":[{"src":["tag:dukat-guest"],"dst":["tag:dukat-guest"],"ip":["tcp:8121"]}]}`:         "more than your node",
		strings.TrimSuffix(goodRules, "}") + `,"ssh":[{"action":"accept","src":["*"],"dst":["x"]}]}`:   "(ssh)",
		`{"grants":[{"src":["autogroup:member"],"dst":["*"],"ip":["*"]}]}`:                             "do not let a guest reach your node yet",
	} {
		var is rules
		if err := json.Unmarshal([]byte(text), &is); err != nil {
			t.Fatal(err)
		}
		if err := is.check(); (err == nil) != (says == "") || err != nil && !strings.Contains(err.Error(), says) {
			t.Errorf("%s: %v", text, err)
		}
	}
}

func TestAnInvitationIsReadAsPeoplePasteIt(t *testing.T) {
	is := invitation{Name: "Lamp", Chain: practice + "abc-1", Host: netip.MustParseAddr("100.64.0.7"), Until: time.Now().Add(time.Hour).Unix(), Key: "tskey-auth-x"}
	text := is.String()
	for _, pasted := range []string{text, "  " + text + "\n", "Here it is:\n" + text[:40] + "\r\n" + text[40:] + "\r\n\r\nSee you!"} {
		got, err := readInvitation(pasted)
		if err != nil || *got != is {
			t.Errorf("%q: %v %v", pasted, got, err)
		}
	}
	late, far, real, plainly := is, is, is, is
	late.Until, far.Host, real.Chain, plainly.Control = 1, netip.MustParseAddr("192.168.1.1"), "dukat-1", "http://example.com"
	for _, bad := range []string{"", "hello", mark, text[:len(text)-3], strings.Replace(text, text[30:33], "xyz", 1), late.String(), far.String(), real.String(), plainly.String()} {
		if _, err := readInvitation(bad); err == nil {
			t.Errorf("%q was read", bad)
		} else if strings.Contains(err.Error(), "tskey") {
			t.Error("the key is in", err)
		}
	}
	if got := plain("a\u202eb\nc" + strings.Repeat("x", 99)); got != "abc"+strings.Repeat("x", 29) {
		t.Error(got)
	}
	if got := hide("no such tskey-auth-secret here"); got != "no such (a key) here" {
		t.Error(got)
	}
}

// pretendNode answers like a practice chain's node, and tells what reached it.
func pretendNode(t *testing.T) (string, func() string) {
	last := make(chan string, 100)
	s := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/status" {
			fmt.Fprint(w, `{"result":{"node_info":{"network":"dukat-workshop-test-1"}}}`)
			return
		}
		body, _ := io.ReadAll(r.Body)
		last <- string(body)
		fmt.Fprint(w, `{"jsonrpc":"2.0","id":1,"result":{"sync_info":{"latest_block_height":"7"},"signed_header":{"commit":{"block_id":{"hash":"AB"}}}}}`)
	}))
	t.Cleanup(s.Close)
	return s.URL, func() string {
		select {
		case x := <-last:
			return x
		default:
			return ""
		}
	}
}

func TestTheNodeAnswersOnlyInvitedDevicesAndOnlyWhatAWalletAsks(t *testing.T) {
	node, got := pretendNode(t)
	h := &host{hosting: hosting{Name: "Lamp"}, path: filepath.Join(t.TempDir(), "host.json"), node: node, guests: map[string]*visitor{}, busy: make(chan struct{}, 2)}
	device := "one"
	h.who = func(context.Context, string) (visitor, error) {
		if device == "" {
			return visitor{}, fmt.Errorf("not invited")
		}
		return visitor{Device: device}, nil
	}
	ask := func(method, path, body string) (int, string) {
		w := httptest.NewRecorder()
		h.ServeHTTP(w, httptest.NewRequest(method, path, strings.NewReader(body)))
		return w.Code, w.Body.String()
	}
	for _, x := range []struct {
		method, path, body string
		code               int
	}{
		{"POST", "/", `{"method":"abci_query","params":{}}`, 200},
		{"POST", "/", `{"method":"broadcast_tx_sync"}`, 200},
		{"POST", "/", `{"method":"net_info"}`, 403},
		{"POST", "/", `{"method":"status","METHOD":"net_info"}`, 403},
		{"POST", "/", `{"method":"unsafe_flush_mempool"}`, 403},
		{"POST", "/", `{"method":"dial_peers"}`, 403},
		{"POST", "/", `[{"method":"status"},{"method":"net_info"}]`, 403},
		{"POST", "/", strings.Repeat(" ", mostAsked+1), 413},
		{"GET", "/status", "", 404},
		{"GET", "/net_info", "", 404},
		{"GET", "/dukat/hello", "", 200},
		{"POST", "/dukat/knock", `{"name":"Ada","address":"dukat1xyz"}`, 400},
		{"POST", "/dukat/knock", `{"name":"Ada","address":"dukat1` + strings.Repeat("q", 38) + `"}`, 200},
	} {
		if code, says := ask(x.method, x.path, x.body); code != x.code {
			t.Errorf("%s %s %.60s: %d %s", x.method, x.path, x.body, code, says)
		} else if passed := got(); (passed != "") != (code == 200 && x.path == "/") {
			t.Errorf("%.60s: the node heard %q", x.body, passed)
		} else if strings.Contains(passed, "net_info") {
			t.Error("a hidden question reached the node:", passed)
		}
	}
	if all := h.visitors(); len(all) != 1 || all[0].Name != "Ada" {
		t.Error(all)
	}
	if err := h.refuse("one", true); err != nil {
		t.Fatal(err)
	}
	if code, _ := ask("POST", "/", `{"method":"status"}`); code != 403 {
		t.Error("a refused guest came in", code)
	}
	var kept hosting
	if err := read(h.path, &kept); err != nil || !kept.Guests["one"].Refused {
		t.Error("a restart would let the guest in again", err)
	}
	if device = ""; true {
		if code, _ := ask("GET", "/dukat/hello", ""); code != 403 {
			t.Error("a stranger came in", code)
		}
	}
	device = "two"
	for i := range mostGuests {
		h.guests[fmt.Sprint(i)] = &visitor{}
	}
	if code, _ := ask("GET", "/dukat/hello", ""); code != 403 {
		t.Error("there is no end to guests", code)
	}
}

// talk runs the program as the app does.
type talk struct {
	t   *testing.T
	in  *io.PipeWriter
	out *bufio.Scanner
	n   int
	end chan error
}

func begin(t *testing.T, a *app) *talk {
	in, from := io.Pipe()
	to, out := io.Pipe()
	p := &talk{t: t, in: from, out: bufio.NewScanner(to), end: make(chan error, 1)}
	go func() {
		p.end <- serve(context.Background(), a, in, out)
		out.Close()
	}()
	return p
}

func (p *talk) ask(do string, with map[string]string) (json.RawMessage, string) {
	p.t.Helper()
	p.n++
	line, _ := json.Marshal(map[string]any{"id": p.n, "do": do, "with": with})
	fmt.Fprintf(p.in, "%s\n", line)
	if !p.out.Scan() {
		p.t.Fatal("the program ended")
	}
	var got struct {
		ID    int             `json:"id"`
		Out   json.RawMessage `json:"out"`
		Error string          `json:"error"`
	}
	if err := json.Unmarshal(p.out.Bytes(), &got); err != nil || got.ID != p.n {
		p.t.Fatal(p.out.Text(), err)
	}
	return got.Out, got.Error
}

func (p *talk) must(do string, with map[string]string) (s state) {
	p.t.Helper()
	out, wrong := p.ask(do, with)
	if wrong != "" {
		p.t.Fatalf("%s: %s", do, wrong)
	}
	_ = json.Unmarshal(out, &s)
	return s
}

func (p *talk) until(way string) state {
	p.t.Helper()
	for range 600 {
		if s := p.must("look", nil); s.Way == way {
			return s
		}
		time.Sleep(100 * time.Millisecond)
	}
	p.t.Fatalf("it never was %s: %+v", way, p.must("look", nil))
	return state{}
}

func (p *talk) stop() {
	p.in.Close()
	if err := <-p.end; err != nil {
		p.t.Error(err)
	}
}

// The whole way through a network of its own on this machine: open, invite, join, ask, knock, refuse, restart, leave.
func TestAGuestComesInWithAnInvitation(t *testing.T) {
	netns.SetEnabled(false)
	t.Cleanup(func() { netns.SetEnabled(true) })
	server := &testcontrol.Server{DERPMap: integration.RunDERPAndSTUN(t, logger.Discard, "127.0.0.1"), Logf: logger.Discard,
		DNSConfig: &tailcfg.DNSConfig{Proxied: true}, MagicDNSDomain: "test.ts.net", TagOwners: map[string][]string{nodeTag: {}, guestTag: {}}}
	server.HTTPTestServer = httptest.NewUnstartedServer(server)
	server.HTTPTestServer.Start()
	t.Cleanup(server.HTTPTestServer.Close)
	control = server.HTTPTestServer.URL
	before := lookAgain
	lookAgain = time.Second
	t.Cleanup(func() { lookAgain = before })
	t.Cleanup(func() { control = "" })

	keys, rulesNow := 0, `{}`
	var asked []string
	web := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.URL.Path == "/api/v2/oauth/token" && r.FormValue("client_secret") == "tskey-client-good":
			fmt.Fprint(w, `{"access_token":"now"}`)
		case r.Header.Get("Authorization") != "Bearer now":
			w.WriteHeader(http.StatusUnauthorized)
		case r.URL.Path == "/api/v2/tailnet/-/acl":
			fmt.Fprint(w, rulesNow)
		case r.URL.Path == "/api/v2/tailnet/-/keys":
			body, _ := io.ReadAll(r.Body)
			asked = append(asked, string(body))
			keys++
			server.RequireAuthKey = fmt.Sprintf("tskey-auth-%d", keys)
			fmt.Fprintf(w, `{"key":%q}`, server.RequireAuthKey)
		}
	}))
	t.Cleanup(web.Close)

	node, got := pretendNode(t)
	one, two := t.TempDir(), t.TempDir()
	home := begin(t, &app{dir: one, node: node, api: web.URL})
	open := func(secret string) string {
		_, wrong := home.ask("open", map[string]string{"name": "Lamp", "client": "k", "secret": secret})
		return wrong
	}
	if wrong := open("bad"); !strings.Contains(wrong, "does not know this client") {
		t.Error(wrong)
	}
	if wrong := open("tskey-client-good"); !strings.Contains(wrong, "no rules yet") {
		t.Error("it opened a node in a network where a guest reaches everything:", wrong)
	}
	if keys != 0 {
		t.Error("a key was made before the rules were checked")
	}
	rulesNow = goodRules
	if wrong := open("tskey-client-good"); wrong != "" {
		t.Fatal(wrong)
	}
	out, wrong := home.ask("invite", nil)
	if wrong != "" {
		t.Fatal(wrong)
	}
	var text string
	if err := json.Unmarshal(out, &text); err != nil {
		t.Fatal(err)
	}
	for i, tag := range []string{nodeTag, guestTag} {
		if !strings.Contains(asked[i], `"reusable":false`) || !strings.Contains(asked[i], `"tags":["`+tag+`"]`) {
			t.Error(asked[i])
		}
	}

	away := begin(t, &app{dir: two, node: node, api: web.URL})
	s := away.must("join", map[string]string{"invitation": text})
	if s.Way != "guest" || s.To != "Lamp" || !strings.HasPrefix(s.Node, "http://127.0.0.1:") {
		t.Fatal(s)
	}
	post := func(at, method string) int {
		res, err := http.Post(at, "application/json", strings.NewReader(`{"jsonrpc":"2.0","id":1,"method":"`+method+`"}`))
		if err != nil {
			t.Fatal(err)
		}
		defer res.Body.Close()
		return res.StatusCode
	}
	if code := post(s.Node, "status"); code != 200 || !strings.Contains(got(), "status") {
		t.Error("the node did not hear the guest", code)
	}
	if code := post(s.Node, "net_info"); code != 403 {
		t.Error(code)
	}
	away.must("knock", map[string]string{"name": "ada", "address": "dukat1" + strings.Repeat("q", 38)})
	guests := home.must("look", nil).Guests
	if len(guests) != 1 || guests[0].Name != "ada" {
		t.Fatal(guests)
	}

	// A second person opens the same chain. The guest gets a door there too, and goes on when the first computer is off.
	lamp, _ := pretendNode(t)
	friend := begin(t, &app{dir: t.TempDir(), node: lamp, api: web.URL})
	if _, wrong := friend.ask("open", map[string]string{"name": "Torch", "client": "k", "secret": "tskey-client-good"}); wrong != "" {
		t.Fatal(wrong)
	}
	out, wrong = friend.ask("invite", nil)
	if wrong != "" {
		t.Fatal(wrong)
	}
	var another string
	if err := json.Unmarshal(out, &another); err != nil {
		t.Fatal(err)
	}
	if s = away.must("join", map[string]string{"invitation": another}); len(s.Doors) != 2 || s.To != "Lamp" || s.Doors[1].Name != "Torch" || s.Doors[1].Is != "open" {
		t.Fatalf("%+v", s)
	}
	if _, wrong := away.ask("join", map[string]string{"invitation": another}); !strings.Contains(wrong, "already") {
		t.Error(wrong)
	}
	server.RequireAuthKey = ""
	home.stop()
	if code := post(s.Node, "status"); code != 200 {
		t.Error("nobody answers at the second door", code)
	}
	if s = away.must("look", nil); s.To != "Torch" || !s.Doors[1].Used {
		t.Errorf("%+v", s)
	}
	// It comes back with the second door while the first is still away.
	away.stop()
	away = begin(t, &app{dir: two, node: node, api: web.URL})
	if s = away.until("guest"); s.To != "Torch" || post(s.Node, "status") != 200 {
		t.Errorf("%+v", s)
	}
	home = begin(t, &app{dir: one, node: node, api: web.URL})
	home.until("host")
	for range 100 {
		if s = away.must("look", nil); s.Doors[0].Is == "open" {
			break
		}
		time.Sleep(200 * time.Millisecond)
	}
	if s.Doors[0].Is != "open" || s.To != "Torch" {
		t.Errorf("the first door did not come back: %+v", s)
	}
	away.must("leave", map[string]string{"device": s.Doors[1].At})
	if s = away.must("look", nil); len(s.Doors) != 1 || s.To != "Lamp" || post(s.Node, "status") != 200 {
		t.Errorf("%+v", s)
	}
	friend.stop()

	// Nothing that was a secret stays behind on the guest's side.
	_ = filepath.WalkDir(two, func(path string, d os.DirEntry, err error) error {
		if err == nil && !d.IsDir() {
			if data, _ := os.ReadFile(path); strings.Contains(string(data), "tskey-auth-") {
				t.Error("a key is in", path)
			}
		}
		return nil
	})

	// The same invitation opens nothing more.
	server.RequireAuthKey = "spent"
	third := begin(t, &app{dir: t.TempDir(), node: node, api: web.URL})
	if _, wrong := third.ask("join", map[string]string{"invitation": text}); !strings.Contains(wrong, "used already") {
		t.Error(wrong)
	}
	third.stop()
	server.RequireAuthKey = ""

	// Both come back after a restart, without a new invitation, also when the internet is late.
	away.stop()
	home.stop()
	door := s.Node
	late := begin(t, &app{dir: one, node: node, api: "http://127.0.0.1:1"})
	for range 100 {
		if s = late.must("look", nil); s.Wrong != "" {
			break
		}
		time.Sleep(50 * time.Millisecond)
	}
	if s.Way != "opening" || s.To != "Lamp" || s.Wrong == "" {
		t.Error(s)
	}
	late.stop()
	home = begin(t, &app{dir: one, node: node, api: web.URL})
	home.until("host")
	away = begin(t, &app{dir: two, node: node, api: web.URL})
	if s = away.must("look", nil); s.Node != door {
		t.Error("the wallet would ask another door", door, s)
	}
	if s = away.until("guest"); post(s.Node, "status") != 200 {
		t.Error("the way back is closed")
	}

	home.must("refuse", map[string]string{"device": guests[0].Device})
	if code := post(s.Node, "status"); code != 403 {
		t.Error("a refused guest still reaches the node", code)
	}
	away.must("leave", nil)
	if left, _ := os.ReadDir(two); len(left) != 1 { // the lock
		t.Error("something stayed", left)
	}
	home.must("close", nil)
	if left, _ := os.ReadDir(one); len(left) != 1 {
		t.Error("something stayed", left)
	}
	away.stop()
	home.stop()
}

func TestThePhonesPageIsForPeopleOfThisNetwork(t *testing.T) {
	node, got := pretendNode(t)
	h := &host{node: node}
	on := httptest.NewUnstartedServer(nil).Listener
	person := true
	h.servePage(on, "lamp.example.ts.net", func(context.Context, string) error {
		if !person {
			return fmt.Errorf("no")
		}
		return nil
	})
	defer h.closePage()
	ask := func(name, method, path, body string) (int, string) {
		r, _ := http.NewRequest(method, "http://"+on.Addr().String()+path, strings.NewReader(body))
		r.Host = name
		res, err := http.DefaultClient.Do(r)
		if err != nil {
			t.Fatal(err)
		}
		defer res.Body.Close()
		says, _ := io.ReadAll(res.Body)
		return res.StatusCode, string(says)
	}
	const at = "lamp.example.ts.net"
	for _, x := range []struct {
		name, method, path, body string
		code                     int
		node                     bool
	}{
		{at, "GET", "/rpc/status", "", 200, true},
		{at, "POST", "/rpc", `{"method":"abci_query","id":1}`, 200, true},
		{at, "POST", "/rpc/", `{"method":"abci_query","id":1}`, 200, true},
		{at, "POST", "/rpc", `{"method":"net_info","id":1}`, 403, false},
		{at, "GET", "/rpc/net_info", "", 404, false},
		{at, "GET", "/", "", 502, false}, // dukat-wallet is not there in this test
		{"attacker.example", "GET", "/rpc/status", "", 421, false},
	} {
		code, says := ask(x.name, x.method, x.path, x.body)
		if passed := got(); code != x.code || (passed != "") != x.node {
			t.Errorf("%s %s %s: %d %s, the node heard %q", x.name, x.method, x.path, code, says, passed)
		}
	}
	person = false
	if code, _ := ask(at, "GET", "/rpc/status", ""); code != 403 {
		t.Error("a device without a person came in:", code)
	}
}

func TestAFolderThatCannotBeUsedIsNotAnotherWindow(t *testing.T) {
	dir := t.TempDir()
	one, err := lock(filepath.Join(dir, "lock"))
	if err != nil {
		t.Fatal(err)
	}
	defer one.Close()
	if _, err := lock(filepath.Join(dir, "lock")); err != errTaken {
		t.Error("a second one:", err)
	}
	if _, err := lock(filepath.Join(dir, "nowhere", "lock")); err == nil || err == errTaken {
		t.Error("no folder:", err)
	}
}
