package main

import (
	"fmt"
	"net"
	"net/http"
	"net/http/httputil"
	"net/url"
	"sync/atomic"
	"time"
)

// door is an address on this device that leads to the host's node, because dukat-wallet speaks only to its own
// computer. It stays the same after a restart, and says so when the way behind it is not there yet.
type door struct {
	port   uint16
	server *http.Server
	way    atomic.Pointer[http.Transport]
}

func openDoor(port uint16) (*door, error) {
	on, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", port))
	if err != nil && port != 0 { // another program took it meanwhile
		on, err = net.Listen("tcp", "127.0.0.1:0")
	}
	if err != nil {
		return nil, err
	}
	d := &door{port: uint16(on.Addr().(*net.TCPAddr).Port)}
	quiet := func(w http.ResponseWriter) {
		http.Error(w, "the other computer does not answer", http.StatusBadGateway)
	}
	through := httputil.NewSingleHostReverseProxy(&url.URL{Scheme: "http", Host: "dukat-node"})
	through.Transport = roundTrip(func(r *http.Request) (*http.Response, error) { return d.way.Load().RoundTrip(r) })
	through.ErrorHandler = func(w http.ResponseWriter, _ *http.Request, _ error) { quiet(w) }
	d.server = &http.Server{ReadHeaderTimeout: 10 * time.Second, Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		// A page in this device's browser has no business here.
		case r.Host != on.Addr().String() || r.Header.Get("Origin") != "" || r.URL.Path != "/":
			http.NotFound(w, r)
		case d.way.Load() == nil:
			quiet(w)
		default:
			through.ServeHTTP(w, r)
		}
	})}
	go func() { _ = d.server.Serve(on) }()
	return d, nil
}

func (d *door) at() string { return fmt.Sprintf("http://127.0.0.1:%d", d.port) }

type roundTrip func(*http.Request) (*http.Response, error)

func (f roundTrip) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }
