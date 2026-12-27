package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

// computer is a host as a guest sees it.
type computer struct {
	at     string
	height atomic.Int64
	fork   atomic.Bool // its blocks are not those of the others
	broken atomic.Int64
	cut    atomic.Bool // no way leads there

	mu    sync.Mutex
	heard []string
}

func aComputer(t *testing.T, height int64) *computer {
	c := &computer{}
	c.height.Store(height)
	s := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		var is struct {
			Method string
			Params struct{ Height string }
		}
		_ = json.Unmarshal(body, &is)
		if code := c.broken.Load(); code != 0 {
			w.WriteHeader(int(code))
			return
		}
		switch is.Method {
		case "status":
			fmt.Fprintf(w, `{"result":{"sync_info":{"latest_block_height":"%d","catching_up":false}}}`, c.height.Load())
		case "commit":
			hash := "AB" + is.Params.Height
			if c.fork.Load() {
				hash = "CD" + is.Params.Height
			}
			fmt.Fprintf(w, `{"result":{"signed_header":{"commit":{"block_id":{"hash":"%s"}}}}}`, hash)
		default:
			c.mu.Lock()
			c.heard = append(c.heard, is.Method)
			c.mu.Unlock()
			fmt.Fprint(w, `{"result":{}}`)
		}
	}))
	t.Cleanup(s.Close)
	c.at = s.Listener.Addr().String()
	return c
}

func (c *computer) got() string {
	c.mu.Lock()
	defer c.mu.Unlock()
	all := strings.Join(c.heard, " ")
	c.heard = nil
	return all
}

func (c *computer) guest(n byte) *guest {
	return &guest{place: place{Name: fmt.Sprint("node ", n), Host: netip.AddrFrom4([4]byte{100, 64, 0, n})}, way: &http.Transport{
		DisableKeepAlives: true,
		DialContext: func(ctx context.Context, _, _ string) (net.Conn, error) {
			if c.cut.Load() {
				return nil, fmt.Errorf("%w: cut", errNoWay)
			}
			return (&net.Dialer{}).DialContext(ctx, "tcp", c.at)
		}}}
}

func TestTheSecondDoorTakesOver(t *testing.T) {
	before := [2]time.Duration{lookAgain, silence}
	lookAgain, silence = time.Hour, 300*time.Millisecond // the test looks itself
	t.Cleanup(func() { lookAgain, silence = before[0], before[1] })
	ctx := t.Context()
	one, two := aComputer(t, 100), aComputer(t, 101)
	first, second := one.guest(1), two.guest(2)
	d := newDoors([]place{first.place}, first, nil)
	defer func() { d.stop(); <-d.done }()
	ask := func(method string) string {
		t.Helper()
		r, _ := http.NewRequest(http.MethodPost, "http://dukat-node/", strings.NewReader(`{"method":"`+method+`"}`))
		res, err := d.RoundTrip(r)
		if err != nil {
			return "none"
		}
		defer res.Body.Close()
		return res.Status[:3] + " " + one.got() + "/" + two.got()
	}
	is := func() (all string) {
		_, doors := d.look()
		for _, x := range doors {
			all += x.Is
			if x.Used {
				all += "*"
			}
			all += " "
		}
		return strings.TrimSpace(all)
	}
	want := func(got, want string) {
		t.Helper()
		if got != want {
			t.Errorf("%q, and not %q", got, want)
		}
	}
	want(ask("abci_query"), "200 abci_query/")

	// A computer with other blocks doesn't become a door.
	two.fork.Store(true)
	if err := d.add(ctx, second); !errors.Is(err, errOtherStory) {
		t.Fatal(err)
	}
	two.fork.Store(false)
	if err := d.add(ctx, second); err != nil {
		t.Fatal(err)
	}
	want(is(), "open* open")
	want(ask("abci_query"), "200 abci_query/")

	// The first one is switched off. Nothing gets lost, not even a payment, because it never left.
	one.cut.Store(true)
	want(ask("broadcast_tx_sync"), "200 /broadcast_tx_sync")
	want(is(), "silent open*")
	want(ask("abci_query"), "200 /abci_query")

	// It comes back. The one in use stays in use.
	one.cut.Store(false)
	d.check(ctx)
	want(is(), "open open*")

	// The node of the second stands still, and its host says so.
	two.broken.Store(http.StatusBadGateway)
	want(ask("abci_query"), "200 abci_query/")
	want(is(), "open* silent")
	two.broken.Store(0)
	d.check(ctx)

	// A payment that may have arrived isn't sent again. The wallet hears that, and asks at the other door from then on.
	one.broken.Store(http.StatusBadGateway)
	want(ask("broadcast_tx_sync"), "none")
	want(two.got(), "")
	want(ask("abci_query"), "200 /abci_query")
	one.broken.Store(0)

	// A door that falls behind is left before it is silent.
	one.height.Store(130)
	d.check(ctx)
	want(is(), "open* late")

	// One that goes its own way later is never used, also if it is the only one left.
	two.height.Store(131)
	two.fork.Store(true)
	d.check(ctx)
	want(is(), "open* other")
	one.cut.Store(true)
	want(ask("abci_query"), "none")
	d.check(ctx)
	want(is(), "silent* other")
	one.cut.Store(false)
	two.fork.Store(false)
	d.check(ctx)
	want(is(), "open* open")

	// Who is no longer let in at one door goes to the other. A question that nobody answers stays refused.
	one.broken.Store(http.StatusForbidden)
	want(ask("abci_query"), "200 /abci_query")
	two.broken.Store(http.StatusForbidden)
	want(ask("net_info"), "403 /")
}

// A new door is compared with the last block of the one in use, also when that one is switched off.
func TestADoorIsComparedWithOneThatIsSwitchedOff(t *testing.T) {
	one, two := aComputer(t, 100), aComputer(t, 101)
	first, second := one.guest(1), two.guest(2)
	d := newDoors([]place{first.place}, first, nil)
	defer func() { d.stop(); <-d.done }()
	one.cut.Store(true)
	if err := d.add(t.Context(), second); err == nil || !strings.Contains(err.Error(), "nobody can compare") {
		t.Error(err)
	}
	one.cut.Store(false)
	d.check(t.Context())
	one.cut.Store(true)
	two.fork.Store(true)
	if err := d.add(t.Context(), second); !errors.Is(err, errOtherStory) {
		t.Error(err)
	}
	two.fork.Store(false)
	two.height.Store(99)
	if err := d.add(t.Context(), second); err == nil || !strings.Contains(err.Error(), "catching up") {
		t.Error(err)
	}
	two.height.Store(101)
	if err := d.add(t.Context(), second); err != nil {
		t.Error(err)
	}
}

func TestADoorThatIsNotOpenYet(t *testing.T) {
	one, two := aComputer(t, 100), aComputer(t, 100)
	first := one.guest(1)
	d := newDoors([]place{first.place, two.guest(2).place}, first, nil)
	defer func() { d.stop(); <-d.done }()
	// The door in use is given up before there is a way to the other one.
	d.mu.Lock()
	d.all = d.all[1:]
	d.used = d.all[0]
	d.mu.Unlock()
	if err := d.add(t.Context(), one.guest(3)); !errors.Is(err, errNoWay) {
		t.Error(err)
	}
	a := &app{guests: d}
	if _, err := a.answer(t.Context(), &question{Do: "knock"}); !errors.Is(err, errNoWay) {
		t.Error(err)
	}
}
