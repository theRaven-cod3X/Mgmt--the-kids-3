package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/netip"
	"os"
	"slices"
	"time"

	"tailscale.com/tsnet"
)

// place is what a guest keeps of an invitation. The key is not in it.
type place struct {
	Name    string     `json:"name"`
	Chain   string     `json:"chain"`
	Host    netip.Addr `json:"host"`
	Control string     `json:"control,omitempty"`
	Port    uint16     `json:"port,omitempty"` // of the door on this device, at the first place
	Dir     string     `json:"dir,omitempty"`  // where the device's place in this network is kept, if it is not the first
}

// kept is what a guest's device writes down: the first door, and the others that lead to the same chain.
type kept struct {
	place
	More []place `json:"more,omitempty"`
}

func (k kept) places() []place { return append([]place{k.place}, k.More...) }

func (a *app) keepPlaces(all []place) error {
	return write(a.path("guest.json"), kept{all[0], all[1:]})
}

func (a *app) places() ([]place, error) {
	var is kept
	if err := read(a.path("guest.json"), &is); err != nil {
		return nil, err
	}
	return is.places(), nil
}

type guest struct {
	place
	net *tsnet.Server
	way *http.Transport
}

func (a *app) join(ctx context.Context, text string) error {
	if a.host != nil || exists(a.path("host.json")) {
		return errors.New("this device has guests of its own. Close your node to them first")
	}
	if a.guests != nil {
		return a.joinAnother(ctx, text)
	}
	if exists(a.path("guest.json")) {
		return errors.New("this device is somebody's guest already. Leave there first")
	}
	i, err := readInvitation(text)
	if err != nil {
		return err
	}
	at := place{Name: i.Name, Chain: i.Chain, Host: i.Host, Control: i.Control}
	// What an attempt before this one left is of no use with another key.
	if err := os.RemoveAll(a.path(at.folder())); err != nil {
		return err
	}
	if err := a.enter(ctx, []place{at}, i.Key); err != nil {
		a.closeDoor()
		a.show(state{Way: "off"})
		_ = os.RemoveAll(a.path(at.folder()))
		return err
	}
	return nil
}

// joinAnother opens one more door to the same chain, at another person's computer.
func (a *app) joinAnother(ctx context.Context, text string) error {
	i, err := readInvitation(text)
	if err != nil {
		return err
	}
	all, err := a.places()
	if err != nil {
		return err
	}
	first := all[0]
	switch {
	case i.Chain != first.Chain:
		return errors.New("this invitation leads to another chain. Leave the one you are on first")
	case slices.ContainsFunc(all, func(p place) bool { return p.Host == i.Host && p.Control == i.Control }):
		return errors.New("you have this door already")
	case len(all) >= mostDoors:
		return fmt.Errorf("%d doors are enough", mostDoors)
	}
	at := place{Name: i.Name, Chain: i.Chain, Host: i.Host, Control: i.Control}
	for n := 2; at.Dir == "" || slices.ContainsFunc(all, func(p place) bool { return p.Dir == at.Dir }); n++ {
		at.Dir = fmt.Sprintf("guest-%d", n)
	}
	if err := os.RemoveAll(a.path(at.Dir)); err != nil {
		return err
	}
	g, err := a.reach(ctx, at, i.Key)
	if err == nil {
		if err = a.guests.add(ctx, g); err != nil {
			g.close(ctx, true)
		}
	}
	if err == nil {
		err = a.keepPlaces(append(all, g.place))
	}
	if err != nil {
		_ = os.RemoveAll(a.path(at.Dir))
	}
	return err
}

// rejoin goes back to where this device was a guest. One door is enough to begin with, and doors.watch looks for the others.
func (a *app) rejoin(ctx context.Context) (string, error) {
	all, err := a.places()
	if err != nil {
		return "", err
	}
	err = a.enter(ctx, all, "")
	if errors.Is(err, errKey) {
		err = fmt.Errorf("%q no longer lets this device in. Leave there and ask for a new invitation", all[0].Name)
	}
	return all[0].Name, err
}

// enter makes this device a guest, at the first of these doors that opens.
func (a *app) enter(ctx context.Context, all []place, key string) error {
	if a.door == nil {
		d, err := openDoor(all[0].Port)
		if err != nil {
			return err
		}
		a.view.Lock()
		a.door = d
		a.view.Unlock()
	}
	all[0].Port = a.door.port
	a.show(state{Way: "joining", To: all[0].Name})
	type came struct {
		n   int
		g   *guest
		err error
	}
	coming, end := context.WithCancel(ctx)
	defer end()
	open := make(chan came, len(all))
	for n, at := range all {
		go func() {
			g, err := a.reach(coming, at, key)
			open <- came{n, g, err}
		}()
	}
	var in *came
	var wrong error
	for range all {
		c := <-open
		switch {
		case c.err == nil && in == nil:
			in = &c
			end() // the others get their own time later
		case c.err == nil:
			c.g.close(ctx, false)
		case wrong == nil || c.n == 0:
			wrong = c.err
		}
	}
	if in == nil {
		return wrong
	}
	all[in.n] = in.g.place
	if err := a.keepPlaces(all); err != nil {
		in.g.close(ctx, false)
		return err
	}
	ways := newDoors(all, in.g, a.reach)
	a.door.way.Store(ways)
	a.view.Lock()
	a.guests = ways
	a.state = state{Way: "guest"}
	a.view.Unlock()
	return nil
}

// folder is where the device's place in this host's network is kept.
func (p place) folder() string {
	if p.Dir == "" {
		return "guest"
	}
	return p.Dir
}

// reach brings this device into a host's network and up to the node there.
func (a *app) reach(ctx context.Context, at place, key string) (*guest, error) {
	g := &guest{place: at, net: device(a.path(at.folder()), "dukat-guest", at.Control)}
	g.net.AuthKey, g.net.AdvertiseTags = key, []string{guestTag}
	g.way = &http.Transport{
		DialContext: func(ctx context.Context, _, _ string) (net.Conn, error) {
			on, err := g.net.Dial(ctx, "tcp", netip.AddrPortFrom(at.Host, port).String())
			if err != nil {
				return nil, fmt.Errorf("%w: %w", errNoWay, err)
			}
			return on, nil
		},
		ResponseHeaderTimeout: patience,
		MaxIdleConnsPerHost:   8,
		IdleConnTimeout:       time.Minute,
	}
	_, err := up(ctx, g.net)
	if err == nil {
		err = g.greet(ctx)
	}
	if err != nil {
		_ = g.net.Close()
		return nil, err
	}
	return g, nil
}

// errNoWay says that a question never left this device.
var errNoWay = errors.New("there is no way to the other computer")

// close ends the way, and with "forever" also gives up this device's place in the network.
func (g *guest) close(ctx context.Context, forever bool) {
	if forever {
		if lc, err := g.net.LocalClient(); err == nil {
			ctx, stop := context.WithTimeout(ctx, 10*time.Second)
			_ = lc.Logout(ctx)
			stop()
		}
	}
	g.way.CloseIdleConnections()
	_ = g.net.Close()
}

// greet asks the host which chain it has. The first way between two devices can take some seconds.
func (g *guest) greet(ctx context.Context) error {
	ctx, stop := context.WithTimeout(ctx, 45*time.Second)
	defer stop()
	for {
		one, end := context.WithTimeout(ctx, 10*time.Second)
		is, err := g.ask(one, http.MethodGet, "/dukat/hello", nil)
		end()
		switch {
		case err == nil && is.Chain == g.Chain:
			g.Name = plain(is.Name)
			return nil
		case err == nil:
			return fmt.Errorf("%q runs another chain now. Ask for a new invitation", g.Name)
		case errors.Is(err, errRefused):
			return err
		}
		select {
		case <-ctx.Done():
			return fmt.Errorf("the computer %q does not answer. It has to be switched on, with its app open", g.Name)
		case <-time.After(time.Second):
		}
	}
}

type hello struct {
	Name  string `json:"name"`
	Chain string `json:"chain"`
	Error string `json:"error"`
}

var errRefused = errors.New("the person who runs this node does not let this device in any more")

func (g *guest) ask(ctx context.Context, method, path string, what any) (*hello, error) {
	body, err := json.Marshal(what)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, method, "http://dukat-node"+path, bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	res, err := (&http.Client{Transport: g.way}).Do(req)
	if err != nil {
		return nil, errors.New("the other computer does not answer")
	}
	defer res.Body.Close()
	is := &hello{}
	err = json.NewDecoder(io.LimitReader(res.Body, 1<<16)).Decode(is)
	switch {
	case res.StatusCode == http.StatusForbidden:
		return nil, errRefused
	case is.Error != "":
		return nil, errors.New(plain(is.Error))
	case res.StatusCode != http.StatusOK || err != nil:
		return nil, errors.New("the other computer does not answer")
	}
	return is, nil
}

func (g *guest) knock(ctx context.Context, name, address string) error {
	_, err := g.ask(ctx, http.MethodPost, "/dukat/knock", map[string]string{"name": name, "address": address})
	return err
}

func (a *app) closeDoor() {
	a.view.Lock()
	defer a.view.Unlock()
	if a.door != nil {
		_ = a.door.server.Close()
		a.door = nil
	}
}

// leave takes this device out of the network for good, or gives up one door of several. Wallets stay as they are.
func (a *app) leave(ctx context.Context, door string) error {
	all, err := a.places()
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return err
	}
	if n := slices.IndexFunc(all, func(p place) bool { return p.Host.String() == door }); door != "" {
		if a.guests == nil || n < 0 || len(all) < 2 {
			return errors.New("there is no such door")
		}
		gone := all[n]
		all = slices.Delete(all, n, n+1)
		all[0].Port = a.door.port
		if err := a.keepPlaces(all); err != nil {
			return err
		}
		a.guests.drop(ctx, gone)
		return os.RemoveAll(a.path(gone.folder()))
	}
	if a.guests != nil {
		a.guests.end(ctx, true)
	}
	a.closeDoor()
	a.view.Lock()
	a.guests = nil
	a.state = state{Way: "off"}
	a.view.Unlock()
	err = errors.Join(remove(a.path("guest.json")), os.RemoveAll(a.path("guest")))
	for _, p := range all {
		err = errors.Join(err, os.RemoveAll(a.path(p.folder())))
	}
	return err
}

func remove(path string) error {
	if err := os.Remove(path); !errors.Is(err, os.ErrNotExist) {
		return err
	}
	return nil
}
