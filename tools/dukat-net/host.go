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
	"regexp"
	"slices"
	"sync"
	"time"

	"tailscale.com/client/local"
	"tailscale.com/tsnet"
)

// host is this computer's node, open to the devices that were invited.
type host struct {
	hosting
	path   string
	node   string // of this computer
	net    *tsnet.Server
	server *http.Server
	who    func(ctx context.Context, from string) (visitor, error)
	at     netip.Addr
	api    *api
	busy   chan struct{}

	mu     sync.Mutex
	guests map[string]*visitor // by the device's own number
}

// hosting is what is kept in the user's own folder. The client's secret can make invitations and nothing else.
type hosting struct {
	Name    string              `json:"name"`
	Client  string              `json:"client"`
	Secret  string              `json:"secret"`
	Control string              `json:"control,omitempty"`
	Guests  map[string]*visitor `json:"guests,omitempty"`
}

// visitor is a device that came in, with what its person said when they asked for coins.
type visitor struct {
	Device  string `json:"device"`
	Name    string `json:"name,omitempty"`
	Address string `json:"address,omitempty"`
	At      int64  `json:"at"` // first seen, in seconds since 1970
	Refused bool   `json:"refused,omitempty"`
}

const mostGuests = 200

// control is the network's server in tests. Everybody else uses Tailscale's.
var control string

func (a *app) open(ctx context.Context, name, client, secret string) error {
	if a.guest != nil || exists(a.path("guest.json")) {
		return errors.New("this device is somebody's guest. Leave there first")
	}
	if a.host != nil || exists(a.path("host.json")) {
		return errors.New("your node is open to guests already")
	}
	if name = plain(name); name == "" {
		return errors.New("your node needs a name that your guests see")
	}
	is := hosting{Name: name, Client: client, Secret: secret, Control: control}
	if err := a.receive(ctx, is); err != nil {
		return err
	}
	return a.host.keep()
}

func (a *app) reopen(ctx context.Context) (string, error) {
	var is hosting
	if err := read(a.path("host.json"), &is); err != nil {
		return "", err
	}
	a.show(state{Way: "opening", To: is.Name})
	return is.Name, a.receive(ctx, is)
}

func (a *app) receive(ctx context.Context, is hosting) error {
	h := &host{hosting: is, path: a.path("host.json"), node: a.node, api: &api{at: a.api, client: is.Client, secret: is.Secret}, guests: is.Guests, busy: make(chan struct{}, 16)}
	if h.guests == nil {
		h.guests = map[string]*visitor{}
	}
	if err := h.api.checkRules(ctx); err != nil {
		return err
	}
	h.net = device(a.path("host"), "dukat-node", is.Control)
	h.net.AdvertiseTags = []string{nodeTag}
	if !exists(a.path("host")) {
		key, err := h.api.key(ctx, nodeTag, 10*time.Minute)
		if err != nil {
			return err
		}
		h.net.AuthKey = key
	}
	failed := func(err error) error {
		_ = h.net.Close()
		if h.net.AuthKey != "" { // the next attempt begins anew
			_ = os.RemoveAll(a.path("host"))
		}
		return err
	}
	status, err := up(ctx, h.net)
	if errors.Is(err, errKey) {
		err = errors.New("this computer is no longer in your private network. Close your node to guests and open it again")
	}
	if err != nil {
		return failed(err)
	}
	h.at = status.TailscaleIPs[0]
	lc, err := h.net.LocalClient()
	if err != nil {
		return failed(err)
	}
	h.who = whoIs(lc)
	on, err := h.net.Listen("tcp", fmt.Sprintf(":%d", port))
	if err != nil {
		return failed(err)
	}
	h.server = &http.Server{Handler: h, ReadHeaderTimeout: 10 * time.Second, ReadTimeout: time.Minute, WriteTimeout: 2 * time.Minute, IdleTimeout: 2 * time.Minute, MaxHeaderBytes: 1 << 14}
	go func() { _ = h.server.Serve(on) }()
	a.view.Lock()
	a.host = h
	a.state = state{Way: "host", To: h.Name}
	a.view.Unlock()
	return nil
}

// whoIs names the device behind a connection, which the network itself vouches for.
func whoIs(lc *local.Client) func(context.Context, string) (visitor, error) {
	return func(ctx context.Context, from string) (visitor, error) {
		is, err := lc.WhoIs(ctx, from)
		if err != nil || is.Node == nil {
			return visitor{}, errors.New("nobody knows this device")
		}
		if !slices.Contains(is.Node.Tags, guestTag) {
			return visitor{}, errors.New("this device was not invited")
		}
		return visitor{Device: string(is.Node.StableID)}, nil
	}
}

func (h *host) invite(ctx context.Context) (string, error) {
	chain, err := h.chain(ctx)
	if err != nil {
		return "", err
	}
	// The rules may have changed since the node was opened.
	if err := h.api.checkRules(ctx); err != nil {
		return "", err
	}
	const day = 24 * time.Hour
	key, err := h.api.key(ctx, guestTag, day)
	if err != nil {
		return "", err
	}
	i := &invitation{Name: h.Name, Chain: chain, Host: h.at, Until: time.Now().Add(day).Unix(), Key: key, Control: h.Control}
	return i.String(), nil
}

// chain asks the node on this computer for its chain's name.
func (h *host) chain(ctx context.Context) (string, error) {
	quiet := errors.New("your node does not answer. Start it first")
	ctx, stop := context.WithTimeout(ctx, 5*time.Second)
	defer stop()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, h.node+"/status", nil)
	if err != nil {
		return "", err
	}
	res, err := here.Do(req)
	if err != nil {
		return "", quiet
	}
	defer res.Body.Close()
	var is struct {
		Result struct {
			NodeInfo struct {
				Network string `json:"network"`
			} `json:"node_info"`
		} `json:"result"`
	}
	if json.NewDecoder(io.LimitReader(res.Body, 1<<20)).Decode(&is) != nil {
		return "", quiet
	}
	if name := is.Result.NodeInfo.Network; len(name) > len(practice) && name[:len(practice)] == practice {
		return name, nil
	}
	return "", errors.New("your node does not run a practice chain")
}

// here speaks to this computer, whatever proxy its owner has set.
var here = &http.Client{Transport: &http.Transport{Proxy: nil, DialContext: (&net.Dialer{Timeout: 5 * time.Second}).DialContext, MaxIdleConnsPerHost: 16}, Timeout: patience}

// allowed are the questions a wallet asks. All others of a node's stay closed: some tell about its network, and some
// can stop it.
var allowed = map[string]bool{
	"abci_info": true, "abci_query": true, "block": true, "block_results": true, "blockchain": true, "broadcast_tx_sync": true, "commit": true,
	"health": true, "status": true, "tx": true, "tx_search": true, "validators": true,
}

const mostAsked = 1 << 20

func (h *host) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	say := func(code int, what any) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(code)
		_ = json.NewEncoder(w).Encode(what)
	}
	no := func(code int, why string) { say(code, map[string]string{"error": why}) }
	from, err := h.who(r.Context(), r.RemoteAddr)
	if err != nil {
		no(http.StatusForbidden, err.Error())
		return
	}
	if !h.arrived(from) {
		no(http.StatusForbidden, "this device is not let in any more")
		return
	}
	select {
	case h.busy <- struct{}{}:
		defer func() { <-h.busy }()
	case <-r.Context().Done():
		return
	}
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, mostAsked))
	if err != nil {
		no(http.StatusRequestEntityTooLarge, "this is too much at once")
		return
	}
	switch r.Method + " " + r.URL.Path {
	case "GET /dukat/hello":
		chain, err := h.chain(r.Context())
		if err != nil {
			no(http.StatusServiceUnavailable, "the node stands still")
			return
		}
		say(http.StatusOK, hello{Name: h.Name, Chain: chain})
	case "POST /dukat/knock":
		var is visitor
		if json.Unmarshal(body, &is) != nil || !isAddress.MatchString(is.Address) {
			no(http.StatusBadRequest, "this is not a wallet's address")
			return
		}
		h.knocked(from.Device, plain(is.Name), is.Address)
		say(http.StatusOK, struct{}{})
	case "POST /":
		// One question at a time, and the node gets it as it was understood here: nothing hides behind an allowed one.
		var asks struct {
			Version string          `json:"jsonrpc"`
			ID      json.RawMessage `json:"id"`
			Method  string          `json:"method"`
			Params  json.RawMessage `json:"params,omitempty"`
		}
		if json.Unmarshal(body, &asks) != nil || !allowed[asks.Method] {
			no(http.StatusForbidden, "the node does not answer this")
			return
		}
		if body, err = json.Marshal(asks); err != nil {
			no(http.StatusBadRequest, "this is not a question")
			return
		}
		h.pass(w, r, body)
	default:
		no(http.StatusNotFound, "there is nothing here")
	}
}

var isAddress = regexp.MustCompile(`^(dukat|cosmos)1[02-9ac-hj-np-z]{38,58}$`)

func (h *host) pass(w http.ResponseWriter, r *http.Request, body []byte) {
	req, err := http.NewRequestWithContext(r.Context(), http.MethodPost, h.node, bytes.NewReader(body))
	if err != nil {
		http.Error(w, "the node stands still", http.StatusBadGateway)
		return
	}
	req.Header.Set("Content-Type", "application/json")
	res, err := here.Do(req)
	if err != nil {
		http.Error(w, "the node stands still", http.StatusBadGateway)
		return
	}
	defer res.Body.Close()
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(res.StatusCode)
	_, _ = io.Copy(w, res.Body)
}

// arrived notes a device when it comes for the first time, and says whether it is still let in.
func (h *host) arrived(from visitor) bool {
	h.mu.Lock()
	defer h.mu.Unlock()
	is := h.guests[from.Device]
	if is == nil {
		if len(h.guests) >= mostGuests {
			return false
		}
		h.guests[from.Device] = &visitor{Device: from.Device, At: time.Now().Unix()}
		_ = h.keepLocked()
		return true
	}
	return !is.Refused
}

func (h *host) knocked(device, name, address string) {
	h.mu.Lock()
	defer h.mu.Unlock()
	is := h.guests[device]
	is.Name, is.Address = name, address
	_ = h.keepLocked()
}

func (h *host) refuse(device string, no bool) error {
	h.mu.Lock()
	defer h.mu.Unlock()
	is := h.guests[device]
	if is == nil {
		return errors.New("there is no such guest")
	}
	is.Refused = no
	return h.keepLocked()
}

func (h *host) visitors() []visitor {
	h.mu.Lock()
	defer h.mu.Unlock()
	all := []visitor{}
	for _, v := range h.guests {
		all = append(all, *v)
	}
	slices.SortFunc(all, func(x, y visitor) int { return int(y.At - x.At) })
	return all
}

func (h *host) keep() error {
	h.mu.Lock()
	defer h.mu.Unlock()
	return h.keepLocked()
}

func (h *host) keepLocked() error {
	h.Guests = h.guests
	return write(h.path, h.hosting)
}

func (h *host) close() {
	_ = h.server.Close()
	_ = h.net.Close()
}

// shut closes the node to all guests and forgets the client. Their places in the network stay in Tailscale's own list,
// where its owner can delete them, and lead nowhere.
func (a *app) shut() error {
	if h := a.host; h != nil {
		if lc, err := h.net.LocalClient(); err == nil {
			ctx, stop := context.WithTimeout(context.Background(), 10*time.Second)
			_ = lc.Logout(ctx)
			stop()
		}
		h.close()
	}
	a.view.Lock()
	a.host = nil
	a.state = state{Way: "off"}
	a.view.Unlock()
	return errors.Join(remove(a.path("host.json")), os.RemoveAll(a.path("host")))
}
