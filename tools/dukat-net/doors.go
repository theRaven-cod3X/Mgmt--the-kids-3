package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"slices"
	"strconv"
	"sync"
	"time"
)

// A guest can have a door at more than one computer. When the one in use falls silent, stands still or falls behind,
// the next one takes over, and the wallet notices nothing. All doors have to lead to the same chain with the same
// blocks: one that tells another story is never used, so a second door is also a check on the first.

const (
	mostDoors = 3
	// behind is how many blocks a node may be late before another one is better.
	behind = 10
)

var (
	// lookAgain is how often this device asks at all its doors.
	lookAgain = 10 * time.Second
	// silence is how long a door may take before the next one is asked.
	silence = 8 * time.Second
)

var errOtherStory = errors.New("this computer tells another story of the chain than the door you have. One of the two is wrong, so ask both people")

// doorState is what the app shows of a door.
type doorState struct {
	Name string `json:"name"`
	At   string `json:"at"`
	Used bool   `json:"used,omitempty"`
	// Is is "open", "silent", "late" or "other": its blocks are not those of the door in use.
	Is string `json:"is"`
}

type way struct {
	place
	g      *guest // nil while there is no way
	is     string
	height int64
}

type doors struct {
	reach func(context.Context, place, string) (*guest, error)
	stop  context.CancelFunc
	done  chan struct{}

	mu   sync.Mutex
	all  []*way
	used *way
	last block // the newest one that the door in use has shown, for when it falls silent
}

type block struct {
	height int64
	hash   string
}

func newDoors(all []place, in *guest, reach func(context.Context, place, string) (*guest, error)) *doors {
	ctx, stop := context.WithCancel(context.Background())
	d := &doors{reach: reach, stop: stop, done: make(chan struct{})}
	for _, p := range all {
		w := &way{place: p, is: "silent"}
		if p == in.place {
			w.g, w.is, d.used = in, "open", w
		}
		d.all = append(d.all, w)
	}
	go d.watch(ctx)
	return d
}

// current is the door in use, or nil while there is no way to it: the one before was given up, and this one has not opened yet.
func (d *doors) current() *guest {
	d.mu.Lock()
	defer d.mu.Unlock()
	return d.used.g
}

func (d *doors) look() (string, []doorState) {
	d.mu.Lock()
	defer d.mu.Unlock()
	var all []doorState
	for _, w := range d.all {
		all = append(all, doorState{Name: w.Name, At: w.Host.String(), Used: w == d.used, Is: w.is})
	}
	return d.used.Name, all
}

// add takes one more door, if its blocks are the ones this device knows.
func (d *doors) add(ctx context.Context, g *guest) error {
	other, err := g.status(ctx)
	if err != nil {
		return err
	}
	now := d.current()
	if now == nil {
		return errNoWay // nobody can compare the blocks yet
	}
	if own, err := now.status(ctx); err == nil {
		if same, err := sameBlocks(ctx, now, g, min(own.height, other.height)); err != nil {
			return err
		} else if !same {
			return errOtherStory
		}
	} else if same, err := d.asBefore(ctx, g, other.height); err != nil {
		return err
	} else if !same {
		return errOtherStory
	}
	d.mu.Lock()
	defer d.mu.Unlock()
	d.all = append(d.all, &way{place: g.place, g: g, is: "open", height: other.height})
	return nil
}

// asBefore compares a door with the last block of the one in use, which is silent now.
func (d *doors) asBefore(ctx context.Context, g *guest, height int64) (bool, error) {
	d.mu.Lock()
	last := d.last
	d.mu.Unlock()
	if last.height == 0 {
		return false, errors.New("the door you have does not answer, so nobody can compare the blocks. Try again when it does")
	}
	if height < last.height {
		return false, errors.New("that computer is still catching up with the chain. Try again later")
	}
	hash, err := g.hash(ctx, last.height)
	return hash == last.hash, err
}

func (d *doors) drop(ctx context.Context, p place) {
	d.mu.Lock()
	var gone *way
	d.all = slices.DeleteFunc(d.all, func(w *way) bool {
		if w.Host == p.Host && w.Control == p.Control {
			gone = w
			return true
		}
		return false
	})
	if d.used == gone {
		d.used = d.all[0]
		for _, w := range d.all {
			if w.is == "open" {
				d.used = w
				break
			}
		}
	}
	d.mu.Unlock()
	if gone != nil && gone.g != nil {
		gone.g.close(ctx, true)
	}
}

func (d *doors) end(ctx context.Context, forever bool) {
	d.stop()
	<-d.done
	var all sync.WaitGroup
	for _, w := range d.all {
		if w.g != nil {
			all.Go(func() { w.g.close(ctx, forever) })
		}
	}
	all.Wait()
}

// ---------- Which door ----------

// order is in which order a question goes to the doors.
func (d *doors) order() []*guest {
	d.mu.Lock()
	defer d.mu.Unlock()
	var first, last []*guest
	for _, w := range d.all {
		switch {
		case w.g == nil || w.is == "other":
		case w == d.used:
			first = append([]*guest{w.g}, first...)
		case w.is == "open":
			first = append(first, w.g)
		default:
			last = append(last, w.g)
		}
	}
	return append(first, last...)
}

func (d *doors) answered(g *guest) {
	d.mu.Lock()
	defer d.mu.Unlock()
	for _, w := range d.all {
		if w.g == g {
			d.used = w
			if w.is == "silent" {
				w.is = "open"
			}
		}
	}
}

func (d *doors) silent(g *guest) {
	d.mu.Lock()
	defer d.mu.Unlock()
	for _, w := range d.all {
		if w.g == g && w.is != "other" {
			w.is = "silent"
		}
	}
}

// sends says that a question changes something. The chain takes a signed transaction only once, but a wallet that gets
// "already known" for an answer would think it has failed. So it goes to a second door only if it never left.
func sends(body []byte) bool { return bytes.Contains(body, []byte("broadcast")) }

// RoundTrip asks at the door in use, and at the next one if it is silent.
func (d *doors) RoundTrip(r *http.Request) (*http.Response, error) {
	var body []byte
	if r.Body != nil {
		var err error
		if body, err = io.ReadAll(http.MaxBytesReader(nil, r.Body, mostAsked)); err != nil {
			return nil, err
		}
	}
	all := d.order()
	var refused *http.Response
	for i, g := range all {
		res, err := g.pass(r, body, i < len(all)-1)
		switch {
		case err == nil && res.StatusCode < http.StatusInternalServerError && res.StatusCode != http.StatusForbidden:
			if refused != nil {
				refused.Body.Close()
			}
			d.answered(g)
			return res, nil
		case err == nil && res.StatusCode == http.StatusForbidden: // a question that no door takes, or a guest who is not let in
			if refused != nil {
				refused.Body.Close()
			}
			refused = res
			continue
		case err == nil:
			res.Body.Close()
		}
		if r.Context().Err() != nil {
			return nil, r.Context().Err()
		}
		d.silent(g)
		if sends(body) && !errors.Is(err, errNoWay) {
			break
		}
	}
	if refused != nil {
		return refused, nil
	}
	return nil, errors.New("no door answers")
}

// pass sends a question to one host. With "hurry" there is another door, so it doesn't wait for long.
func (g *guest) pass(r *http.Request, body []byte, hurry bool) (*http.Response, error) {
	ctx, stop := context.WithCancel(r.Context())
	if hurry {
		defer time.AfterFunc(silence, stop).Stop() // until the answer begins
	}
	r = r.Clone(ctx)
	r.Body, r.ContentLength = io.NopCloser(bytes.NewReader(body)), int64(len(body))
	res, err := g.way.RoundTrip(r)
	if err != nil {
		stop()
		return nil, err
	}
	res.Body = &ending{res.Body, stop}
	return res, nil
}

// ending frees what belongs to an answer once it was read.
type ending struct {
	io.ReadCloser
	stop func()
}

func (e *ending) Close() error {
	defer e.stop()
	return e.ReadCloser.Close()
}

// ---------- Looking after them ----------

type condition struct {
	height int64
	late   bool // the node says itself that it is catching up
}

func (g *guest) rpc(ctx context.Context, method string, params map[string]string, into any) error {
	ctx, stop := context.WithTimeout(ctx, silence)
	defer stop()
	question, err := json.Marshal(map[string]any{"jsonrpc": "2.0", "id": 1, "method": method, "params": params})
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, "http://dukat-node/", bytes.NewReader(question))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	res, err := g.way.RoundTrip(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	var is struct {
		Result json.RawMessage `json:"result"`
	}
	if res.StatusCode != http.StatusOK {
		return errors.New("the other computer does not answer")
	}
	if err := json.NewDecoder(io.LimitReader(res.Body, 1<<20)).Decode(&is); err != nil {
		return err
	}
	return json.Unmarshal(is.Result, into)
}

func (g *guest) status(ctx context.Context) (c condition, err error) {
	var is struct {
		SyncInfo struct {
			Height     string `json:"latest_block_height"`
			CatchingUp bool   `json:"catching_up"`
		} `json:"sync_info"`
	}
	if err := g.rpc(ctx, "status", nil, &is); err != nil {
		return c, err
	}
	c.height, err = strconv.ParseInt(is.SyncInfo.Height, 10, 64)
	c.late = is.SyncInfo.CatchingUp
	return c, err
}

// hash is that of the block of one height. It holds everything before it.
func (g *guest) hash(ctx context.Context, height int64) (string, error) {
	var is struct {
		SignedHeader struct {
			Commit struct {
				BlockID struct {
					Hash string `json:"hash"`
				} `json:"block_id"`
			} `json:"commit"`
		} `json:"signed_header"`
	}
	err := g.rpc(ctx, "commit", map[string]string{"height": strconv.FormatInt(height, 10)}, &is)
	if err == nil && is.SignedHeader.Commit.BlockID.Hash == "" {
		err = errors.New("the other computer does not answer")
	}
	return is.SignedHeader.Commit.BlockID.Hash, err
}

// sameBlocks compares the block of one height at two doors.
func sameBlocks(ctx context.Context, a, b *guest, height int64) (bool, error) {
	x, err := a.hash(ctx, height)
	if err != nil {
		return false, err
	}
	y, err := b.hash(ctx, height)
	return x == y, err
}

func (d *doors) watch(ctx context.Context) {
	defer close(d.done)
	for {
		select {
		case <-ctx.Done():
			return
		case <-time.After(lookAgain):
		}
		d.check(ctx)
	}
}

// check asks at every door how its node is, and chooses the one to use.
func (d *doors) check(ctx context.Context) {
	d.mu.Lock()
	all := slices.Clone(d.all)
	d.mu.Unlock()
	is := make([]*condition, len(all))
	var asking sync.WaitGroup
	for i, w := range all {
		asking.Go(func() {
			d.mu.Lock()
			g := w.g
			d.mu.Unlock()
			if g == nil {
				came, err := d.reach(ctx, w.place, "")
				if err != nil {
					return
				}
				d.mu.Lock()
				if !slices.Contains(d.all, w) { // given up meanwhile
					d.mu.Unlock()
					came.close(ctx, true)
					return
				}
				w.g, g = came, came
				d.mu.Unlock()
			}
			if c, err := g.status(ctx); err == nil {
				is[i] = &c
			}
		})
	}
	asking.Wait()
	if ctx.Err() != nil {
		return
	}
	best := int64(0)
	for _, c := range is {
		if c != nil {
			best = max(best, c.height)
		}
	}
	d.mu.Lock()
	used := d.used
	d.mu.Unlock()
	at := slices.Index(all, used)
	states := make([]string, len(all))
	for i, w := range all {
		switch c := is[i]; {
		case c == nil:
			states[i] = "silent"
		default:
			states[i] = "open"
			if c.late || c.height+behind < best {
				states[i] = "late"
			}
			// While the door in use is silent, its last block is what the others are compared with.
			if at < 0 || w == used {
				break
			}
			if is[at] == nil {
				if same, err := d.asBefore(ctx, w.g, c.height); w.is == "other" || err == nil && !same {
					states[i] = "other"
				}
			} else if same, err := sameBlocks(ctx, used.g, w.g, min(c.height, is[at].height)); err != nil {
				states[i] = "silent"
			} else if !same {
				states[i] = "other"
			}
		}
	}
	var last block
	if at >= 0 && is[at] != nil {
		if hash, err := used.g.hash(ctx, is[at].height); err == nil {
			last = block{is[at].height, hash}
		}
	}
	d.mu.Lock()
	defer d.mu.Unlock()
	if last.height > 0 && d.used == used {
		d.last = last
	}
	for i, w := range all {
		w.is = states[i]
		if is[i] != nil {
			w.height = is[i].height
		}
	}
	if d.used.is == "open" {
		return
	}
	for _, w := range d.all {
		if w.is == "open" && w.g != nil {
			d.used = w
			return
		}
	}
}
