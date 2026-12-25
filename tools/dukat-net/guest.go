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
	"time"

	"tailscale.com/tsnet"
)

// place is what a guest keeps of an invitation. The key is not in it.
type place struct {
	Name    string     `json:"name"`
	Chain   string     `json:"chain"`
	Host    netip.Addr `json:"host"`
	Control string     `json:"control,omitempty"`
	Port    uint16     `json:"port"` // of the door on this device
}

type guest struct {
	place
	net *tsnet.Server
	web *http.Client
}

func (a *app) join(ctx context.Context, text string) error {
	if a.host != nil || exists(a.path("host.json")) {
		return errors.New("this device has guests of its own. Close your node to them first")
	}
	if a.guest != nil || exists(a.path("guest.json")) {
		return errors.New("this device is somebody's guest already. Leave there first")
	}
	i, err := readInvitation(text)
	if err != nil {
		return err
	}
	// What an attempt before this one left is of no use with another key.
	if err := os.RemoveAll(a.path("guest")); err != nil {
		return err
	}
	at := place{Name: i.Name, Chain: i.Chain, Host: i.Host, Control: i.Control}
	if err := a.enter(ctx, at, i.Key); err != nil {
		a.closeDoor()
		a.show(state{Way: "off"})
		_ = os.RemoveAll(a.path("guest"))
		return err
	}
	return nil
}

func (a *app) rejoin(ctx context.Context) (string, error) {
	var at place
	if err := read(a.path("guest.json"), &at); err != nil {
		return "", err
	}
	err := a.enter(ctx, at, "")
	if errors.Is(err, errKey) {
		err = fmt.Errorf("%q no longer lets this device in. Leave there and ask for a new invitation", at.Name)
	}
	return at.Name, err
}

func (a *app) enter(ctx context.Context, at place, key string) error {
	if a.door == nil {
		d, err := openDoor(at.Port)
		if err != nil {
			return err
		}
		a.view.Lock()
		a.door = d
		a.view.Unlock()
	}
	at.Port = a.door.port
	a.show(state{Way: "joining", To: at.Name})
	g := &guest{place: at, net: device(a.path("guest"), "dukat-guest", at.Control)}
	g.net.AuthKey, g.net.AdvertiseTags = key, []string{guestTag}
	if _, err := up(ctx, g.net); err != nil {
		_ = g.net.Close()
		return err
	}
	way := &http.Transport{
		DialContext: func(ctx context.Context, _, _ string) (net.Conn, error) {
			return g.net.Dial(ctx, "tcp", netip.AddrPortFrom(at.Host, port).String())
		},
		ResponseHeaderTimeout: patience,
		MaxIdleConnsPerHost:   8,
		IdleConnTimeout:       time.Minute,
	}
	g.web = &http.Client{Transport: way}
	if err := g.greet(ctx); err != nil {
		_ = g.net.Close()
		return err
	}
	if err := write(a.path("guest.json"), g.place); err != nil {
		_ = g.net.Close()
		return err
	}
	a.door.way.Store(way)
	a.view.Lock()
	a.guest = g
	a.state = state{Way: "guest", To: g.Name}
	a.view.Unlock()
	return nil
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
	res, err := g.web.Do(req)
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

// leave takes this device out of the network for good. Wallets stay as they are.
func (a *app) leave(ctx context.Context) error {
	if g := a.guest; g != nil {
		if lc, err := g.net.LocalClient(); err == nil {
			ctx, stop := context.WithTimeout(ctx, 10*time.Second)
			_ = lc.Logout(ctx)
			stop()
		}
		_ = g.net.Close()
	}
	a.closeDoor()
	a.view.Lock()
	a.guest = nil
	a.state = state{Way: "off"}
	a.view.Unlock()
	return errors.Join(remove(a.path("guest.json")), os.RemoveAll(a.path("guest")))
}

func remove(path string) error {
	if err := os.Remove(path); !errors.Is(err, os.ErrNotExist) {
		return err
	}
	return nil
}
