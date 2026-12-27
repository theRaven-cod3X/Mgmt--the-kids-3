// dukat-net is the private way between two devices with the Dukát app: Tailscale, built in. One person opens their node
// to invited devices, and another goes in with an invitation that works once. docs/DEVICES.md is the guide.
//
// It is a program and a module of its own, so dukatd and its checksum know nothing of it. It holds no wallet key. The
// app (apps/dukat/src-tauri/src/net.rs) starts it and speaks one JSON object a line. It ends when its input ends.
package main

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"os/signal"
	"path/filepath"
	"sync"
	"time"

	"tailscale.com/envknob"
)

func main() {
	home, _ := os.UserHomeDir()
	dir := flag.String("home", filepath.Join(home, ".dukat-net"), "where this device's place in the network is kept")
	node := flag.String("node", "http://127.0.0.1:26657", "the practice chain's node on this computer")
	flag.Parse()
	// Nothing about this device goes to Tailscale's log server, and no key comes in by the way of the surroundings.
	envknob.SetNoLogsNoSupport()
	for _, name := range []string{"TS_AUTHKEY", "TS_AUTH_KEY", "TS_CLIENT_SECRET", "TS_CONTROL_URL"} {
		os.Unsetenv(name)
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt)
	defer stop()
	if err := serve(ctx, &app{dir: *dir, node: *node, api: tailscaleAPI}, os.Stdin, os.Stdout); err != nil {
		fmt.Fprintln(os.Stderr, "dukat-net:", err)
		os.Exit(1)
	}
}

// app is what this device is in the network: the host of a node, somebody's guest, or nothing yet.
type app struct {
	dir, node, api string

	mu     sync.Mutex // one change at a time
	host   *host
	guests *doors
	door   *door // a guest's

	view  sync.Mutex
	state state
}

type state struct {
	Way string `json:"way"` // off, joining, guest, opening or host
	// The name of the node: one's own, or the one a guest reaches.
	To string `json:"to"`
	// Where dukat-wallet on this device finds that node.
	Node   string    `json:"node,omitempty"`
	Wrong  string    `json:"wrong,omitempty"`
	Guests []visitor `json:"guests,omitempty"`
	// All ways to the chain that a guest has, the first one first.
	Doors []doorState `json:"doors,omitempty"`
	// Where the owner's phone finds the page, while it is open.
	Page string `json:"page,omitempty"`
}

func (a *app) show(s state) {
	a.view.Lock()
	defer a.view.Unlock()
	a.state = s
}

func (a *app) look() state {
	a.view.Lock()
	s := a.state
	h, ways := a.host, a.guests
	if a.door != nil {
		s.Node = a.door.at()
	}
	a.view.Unlock()
	if s.Way == "" {
		s.Way = "off"
	}
	if ways != nil {
		s.To, s.Doors = ways.look()
	}
	if h != nil {
		s.Guests = h.visitors()
		s.Page = h.pageURL()
	}
	return s
}

type question struct {
	ID   uint64 `json:"id"`
	Do   string `json:"do"`
	With struct {
		Invitation string `json:"invitation"`
		Name       string `json:"name"`
		Address    string `json:"address"`
		Device     string `json:"device"`
		Client     string `json:"client"`
		Secret     string `json:"secret"`
	} `json:"with"`
}

func (a *app) answer(ctx context.Context, q *question) (any, error) {
	switch q.Do {
	case "look":
		return a.look(), nil
	case "knock":
		a.view.Lock()
		ways := a.guests
		a.view.Unlock()
		if ways == nil {
			return nil, errors.New("this device is nobody's guest")
		}
		g := ways.current()
		if g == nil {
			return nil, errNoWay
		}
		return nil, g.knock(ctx, q.With.Name, q.With.Address)
	}
	if !a.mu.TryLock() {
		return nil, errors.New("something else is still being done with the network")
	}
	defer a.mu.Unlock()
	switch q.Do {
	case "join":
		return a.look(), a.join(ctx, q.With.Invitation)
	case "leave":
		return a.look(), a.leave(ctx, q.With.Device)
	case "open":
		return a.look(), a.open(ctx, q.With.Name, q.With.Client, q.With.Secret)
	case "close":
		return a.look(), a.shut()
	case "invite":
		if a.host == nil {
			return nil, errors.New("open your node to guests first")
		}
		return a.host.invite(ctx)
	case "page", "page_end":
		if a.host == nil {
			return nil, errors.New("open your node to guests first")
		}
		if q.Do == "page_end" {
			a.host.closePage()
			return a.look(), nil
		}
		return a.look(), a.host.openPage(ctx)
	case "refuse", "allow":
		if a.host == nil {
			return nil, errors.New("open your node to guests first")
		}
		return a.look(), a.host.refuse(q.With.Device, q.Do == "refuse")
	}
	return nil, fmt.Errorf("%q is not something this program does", q.Do)
}

// serve answers until the input ends. What was so before the last end is so again, in the background.
func serve(ctx context.Context, a *app, in io.Reader, out io.Writer) error {
	if err := os.MkdirAll(a.dir, 0o700); err != nil {
		return err
	}
	// Two programs with one place in the network would push each other out. After an update the old window needs a moment.
	var one *os.File
	for n := 0; one == nil; n++ {
		var err error
		if one, err = lock(a.path("lock")); err != nil {
			if !errors.Is(err, errTaken) {
				return fmt.Errorf("the private network's folder cannot be used: %w", err)
			}
			if n == 20 {
				return errors.New("another window of the app uses the private network")
			}
			time.Sleep(500 * time.Millisecond)
		}
	}
	defer one.Close()
	ctx, stop := context.WithCancel(ctx)
	defer stop()
	var all sync.WaitGroup
	defer func() {
		stop()
		all.Wait()
		a.end()
	}()
	var at kept
	guest := read(a.path("guest.json"), &at) == nil
	if guest {
		// The wallet may ask before the way is there, and has to ask the right door.
		d, err := openDoor(at.Port)
		if err != nil {
			return err
		}
		a.door = d
		a.show(state{Way: "joining", To: at.Name})
	}
	if guest || exists(a.path("host.json")) {
		a.mu.Lock()
		all.Go(func() {
			defer a.mu.Unlock()
			a.again(ctx)
		})
	}

	var line sync.Mutex
	say := json.NewEncoder(out)
	from := bufio.NewScanner(in)
	from.Buffer(nil, 1<<16)
	for from.Scan() {
		q := &question{}
		if json.Unmarshal(from.Bytes(), q) != nil {
			continue
		}
		all.Go(func() {
			answer, err := a.answer(ctx, q)
			line.Lock()
			defer line.Unlock()
			if err != nil {
				_ = say.Encode(map[string]any{"id": q.ID, "error": err.Error()})
				return
			}
			// What was changed is looked at once more, so the answer is how things stand now.
			if _, ok := answer.(state); ok {
				answer = a.look()
			}
			_ = say.Encode(map[string]any{"id": q.ID, "out": answer})
		})
	}
	return from.Err()
}

// again brings back what was before the last end, and keeps trying: a laptop often wakes up before its internet does.
func (a *app) again(ctx context.Context) {
	file, way, once := "guest.json", "joining", a.rejoin
	if exists(a.path("host.json")) {
		file, way, once = "host.json", "opening", a.reopen
	}
	for wait := time.Second; ; wait = min(2*wait, time.Minute) {
		name, err := once(ctx)
		if err == nil || ctx.Err() != nil {
			return
		}
		a.show(state{Way: way, To: name, Wrong: err.Error()})
		// "leave", "close" and "join" have to get their turn.
		a.mu.Unlock()
		select {
		case <-ctx.Done():
		case <-time.After(wait):
		}
		a.mu.Lock()
		if ctx.Err() != nil || a.guests != nil || a.host != nil || !exists(a.path(file)) {
			return
		}
	}
}

func (a *app) end() {
	a.closeDoor()
	if a.guests != nil {
		a.guests.end(context.Background(), false)
	}
	if a.host != nil {
		a.host.close()
	}
}

func (a *app) path(name string) string { return filepath.Join(a.dir, name) }

func exists(path string) bool {
	_, err := os.Stat(path)
	return err == nil
}

// write keeps a file for this user alone, whole or not at all.
func write(path string, what any) error {
	data, err := json.Marshal(what)
	if err != nil {
		return err
	}
	if err := os.WriteFile(path+".new", data, 0o600); err != nil {
		return err
	}
	return os.Rename(path+".new", path)
}

func read(path string, into any) error {
	data, err := os.ReadFile(path)
	if err != nil {
		return err
	}
	return json.Unmarshal(data, into)
}
