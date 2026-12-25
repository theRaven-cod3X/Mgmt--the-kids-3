package main

import (
	"context"
	"crypto/tls"
	"encoding/json"
	"errors"
	"io"
	"net"
	"net/http"
	"net/http/httputil"
	"net/url"
	"strings"
	"time"

	"tailscale.com/client/local"
)

// The page for the owner's own phone. An iPhone gets no wallet app from a private person, so it opens the pages of
// dukat-wallet instead, and Keplr signs there. Keplr wants an https address, which Tailscale gives to a device in the
// network. The page stays inside: nothing here opens it to the internet (Tailscale calls that Funnel).

// pagesAt is where "dukat-wallet page --away" waits (awayAt in tools/dukat-chain/cmd/dukat-wallet/page.go).
const pagesAt = "127.0.0.1:8122"

type phonePage struct {
	host   *host
	url    string
	who    func(ctx context.Context, from string) error
	pages  http.Handler
	server *http.Server
}

var errNoHTTPS = errors.New("your private network gives no https addresses yet. On login.tailscale.com, open \"DNS\", switch on \"MagicDNS\" and then \"HTTPS Certificates\"")

// openPage begins to answer at https://NAME.NETWORK.ts.net.
func (h *host) openPage(ctx context.Context) error {
	if h.pageURL() != "" {
		return nil
	}
	ctx, stop := context.WithTimeout(ctx, patience)
	defer stop()
	lc, err := h.net.LocalClient()
	if err != nil {
		return err
	}
	status, err := lc.Status(ctx)
	if err != nil {
		return errors.New("the private network does not answer. Is this device connected to the internet?")
	}
	if status.CurrentTailnet == nil || !status.CurrentTailnet.MagicDNSEnabled || len(status.CertDomains) == 0 {
		return errNoHTTPS
	}
	name := status.CertDomains[0]
	// The first certificate takes a while. Better here than while the phone waits.
	if _, _, err := lc.CertPair(ctx, name); err != nil {
		return errors.New("the certificate for the https address did not come. Try again in some minutes")
	}
	on, err := h.net.Listen("tcp", ":443")
	if err != nil {
		return err
	}
	h.servePage(tls.NewListener(on, &tls.Config{GetCertificate: lc.GetCertificate, MinVersion: tls.VersionTLS12}), name, isPerson(lc))
	return nil
}

func (h *host) servePage(on net.Listener, name string, who func(context.Context, string) error) {
	p := &phonePage{host: h, url: "https://" + name, who: who, pages: &httputil.ReverseProxy{
		Rewrite: func(r *httputil.ProxyRequest) {
			r.SetURL(&url.URL{Scheme: "http", Host: pagesAt})
			r.Out.Host = name
		},
		Transport: here.Transport,
		ErrorHandler: func(w http.ResponseWriter, _ *http.Request, _ error) {
			http.Error(w, "The page is not there now. Open it again in the app on the computer.", http.StatusBadGateway)
		},
	}}
	p.server = &http.Server{Handler: p, ReadHeaderTimeout: 10 * time.Second, ReadTimeout: time.Minute, WriteTimeout: 2 * time.Minute, IdleTimeout: 2 * time.Minute, MaxHeaderBytes: 1 << 14}
	go func() { _ = p.server.Serve(on) }()
	h.mu.Lock()
	h.page = p
	h.mu.Unlock()
}

func (h *host) closePage() {
	h.mu.Lock()
	p := h.page
	h.page = nil
	h.mu.Unlock()
	if p != nil {
		_ = p.server.Close()
	}
}

func (h *host) pageURL() string {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.page == nil {
		return ""
	}
	return h.page.url
}

// isPerson lets in the devices that somebody signed in to with an account of this network. An invited device has a tag
// and no account, and stays with its one port.
func isPerson(lc *local.Client) func(context.Context, string) error {
	return func(ctx context.Context, from string) error {
		is, err := lc.WhoIs(ctx, from)
		if err != nil || is.Node == nil || is.Node.IsTagged() || is.UserProfile == nil || is.UserProfile.LoginName == "" {
			return errors.New("This page is for the owner's own devices.")
		}
		return nil
	}
}

func (p *phonePage) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if err := p.who(r.Context(), r.RemoteAddr); err != nil {
		http.Error(w, err.Error(), http.StatusForbidden)
		return
	}
	if "https://"+r.Host != p.url {
		http.Error(w, "This answers on "+p.url+" only.", http.StatusMisdirectedRequest)
		return
	}
	path, isNode := strings.CutPrefix(r.URL.Path, "/rpc")
	if !isNode || path != "" && path[0] != '/' {
		p.pages.ServeHTTP(w, r)
		return
	}
	// What Keplr asks the node goes the same way as a guest's questions.
	var body []byte
	switch r.Method + " " + strings.TrimSuffix(path, "/") {
	case "GET /status":
		body = []byte(`{"jsonrpc":"2.0","id":-1,"method":"status"}`)
	case "POST ":
		var err error
		if body, err = io.ReadAll(http.MaxBytesReader(w, r.Body, mostAsked)); err != nil {
			http.Error(w, "this is too much at once", http.StatusRequestEntityTooLarge)
			return
		}
		if body, err = understood(body); err != nil {
			http.Error(w, err.Error(), http.StatusForbidden)
			return
		}
	default:
		http.NotFound(w, r)
		return
	}
	p.host.pass(w, r, body)
}

// understood gives a question as it was understood here, so nothing hides behind an allowed one. One at a time.
func understood(body []byte) ([]byte, error) {
	var asks struct {
		Version string          `json:"jsonrpc"`
		ID      json.RawMessage `json:"id"`
		Method  string          `json:"method"`
		Params  json.RawMessage `json:"params,omitempty"`
	}
	if json.Unmarshal(body, &asks) != nil || !allowed[asks.Method] {
		return nil, errors.New("the node does not answer this")
	}
	return json.Marshal(asks)
}
