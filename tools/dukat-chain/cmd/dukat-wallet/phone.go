package main

import (
	"bufio"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"math/big"
	"net"
	"net/http"
	"net/netip"
	"os"
	"slices"
	"strings"
	"sync"
	"time"

	coretypes "github.com/cometbft/cometbft/rpc/core/types"
	"github.com/spf13/cobra"
)

// The phone's page shows how this computer's validator is doing, and nothing on it can be changed. It answers on this
// computer's Tailscale address only, so both devices are in the same private network, and what they say to each other
// is encrypted there. The phone gets in with a code that this computer shows and that works once. The program opens no
// wallet, reads no key and has no door for a transaction.

//go:embed phone
var phoneFiles embed.FS

const (
	phonePort  = "8120"
	codeFor    = 10 * time.Minute
	codeTries  = 5
	phoneStays = 12 * time.Hour
	mostPhones = 5
	phonePass  = "dukat_phone"
)

// tailnet is what Tailscale gives its devices.
var tailnet = netip.MustParsePrefix("100.64.0.0/10")

type phoneDoor struct {
	node string
	at   netip.AddrPort
	now  func() time.Time

	mutex  sync.Mutex // guards everything below
	code   string
	until  time.Time
	tries  int
	phones map[[sha256.Size]byte]time.Time // when each pass ends
	joined func()
}

// newCode makes the one code that works, and forgets the one before.
func (d *phoneDoor) newCode() (string, time.Time) {
	n, err := rand.Int(rand.Reader, big.NewInt(100_000_000))
	if err != nil {
		panic(err)
	}
	d.mutex.Lock()
	defer d.mutex.Unlock()
	d.code, d.until, d.tries = fmt.Sprintf("%08d", n), d.now().Add(codeFor), 0
	return d.code, d.until
}

var errCode = errors.New("this code does not work. Make a new one on the computer")

// join takes the code and gives a pass that only this phone's browser keeps.
func (d *phoneDoor) join(code string) (string, error) {
	code = strings.Map(func(r rune) rune {
		if r == ' ' {
			return -1
		}
		return r
	}, code)
	d.mutex.Lock()
	defer d.mutex.Unlock()
	if d.code == "" || !d.now().Before(d.until) {
		return "", errCode
	}
	if subtle.ConstantTimeCompare([]byte(code), []byte(d.code)) != 1 {
		if d.tries++; d.tries >= codeTries {
			d.code = ""
			return "", errCode
		}
		return "", errors.New("that is not the code. Look at the computer again")
	}
	for pass, ends := range d.phones {
		if !d.now().Before(ends) {
			delete(d.phones, pass)
		}
	}
	d.code = ""
	if len(d.phones) >= mostPhones {
		return "", errors.New("enough phones look at this already. Close the page on the computer and open it again")
	}
	secret := make([]byte, 32)
	if _, err := rand.Read(secret); err != nil {
		return "", err
	}
	pass := hex.EncodeToString(secret)
	d.phones[sha256.Sum256([]byte(pass))] = d.now().Add(phoneStays)
	if d.joined != nil {
		d.joined()
	}
	return pass, nil
}

func (d *phoneDoor) knows(r *http.Request) bool {
	pass, err := r.Cookie(phonePass)
	if err != nil {
		return false
	}
	d.mutex.Lock()
	defer d.mutex.Unlock()
	ends, ok := d.phones[sha256.Sum256([]byte(pass.Value))]
	return ok && d.now().Before(ends)
}

// fromTailnet refuses whoever is not in the private network. A computer also takes packets for its Tailscale address
// from the network beside it, for example in a café.
func (d *phoneDoor) fromTailnet(r *http.Request) bool {
	from, err := netip.ParseAddrPort(r.RemoteAddr)
	if err != nil {
		return false
	}
	if ip := from.Addr().Unmap(); d.at.Addr().IsLoopback() {
		return ip.IsLoopback()
	} else {
		return tailnet.Contains(ip)
	}
}

func (d *phoneDoor) handler() http.Handler {
	files, err := fs.Sub(phoneFiles, "phone")
	if err != nil {
		panic(err)
	}
	fonts, err := fs.Sub(pageFiles, "page")
	if err != nil {
		panic(err)
	}
	mux := http.NewServeMux()
	mux.Handle("GET /{$}", http.FileServerFS(files))
	for _, name := range []string{"phone.css", "phone.js"} {
		mux.Handle("GET /"+name, http.FileServerFS(files))
	}
	for _, name := range []string{"berkshire.woff2", "nunito.woff2", "coin.png"} {
		mux.Handle("GET /"+name, http.FileServerFS(fonts))
	}
	answer := func(w http.ResponseWriter, code int, out any) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(code)
		_ = json.NewEncoder(w).Encode(out)
	}
	mux.HandleFunc("POST /api/join", func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Origin") != "http://"+r.Host {
			answer(w, http.StatusForbidden, object{"error": "another page may not do this"})
			return
		}
		var ask struct{ Code string }
		if err := json.NewDecoder(r.Body).Decode(&ask); err != nil {
			answer(w, http.StatusBadRequest, object{"error": "this request cannot be read"})
			return
		}
		pass, err := d.join(ask.Code)
		if err != nil {
			answer(w, http.StatusForbidden, object{"error": err.Error()})
			return
		}
		// Not "Secure": the address is http, inside Tailscale's own encryption.
		http.SetCookie(w, &http.Cookie{Name: phonePass, Value: pass, Path: "/", MaxAge: int(phoneStays.Seconds()), HttpOnly: true, SameSite: http.SameSiteStrictMode})
		answer(w, http.StatusOK, object{})
	})
	mux.HandleFunc("GET /api/now", func(w http.ResponseWriter, r *http.Request) {
		if !d.knows(r) {
			answer(w, http.StatusUnauthorized, object{"error": "type the code first"})
			return
		}
		c, err := dial(r.Context(), d.node)
		if err == nil {
			var out any
			if out, err = c.health(r.Context()); err == nil {
				answer(w, http.StatusOK, out)
				return
			}
		}
		answer(w, http.StatusServiceUnavailable, object{"error": err.Error()})
	})
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !d.fromTailnet(r) || r.Host != d.at.String() {
			http.Error(w, "This answers inside its own Tailscale network only.", http.StatusMisdirectedRequest)
			return
		}
		h := w.Header()
		h.Set("Content-Security-Policy", "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Referrer-Policy", "no-referrer")
		h.Set("Cache-Control", "no-store")
		r.Body = http.MaxBytesReader(w, r.Body, 1<<10)
		mux.ServeHTTP(w, r)
	})
}

type healthView struct {
	ChainID   string    `json:"chainId"`
	Height    int64     `json:"height"`
	BlockTime time.Time `json:"blockTime"`
	Now       time.Time `json:"now"` // this computer's clock: a phone's own may differ
	Behind    bool      `json:"behind"`
	Peers     int       `json:"peers"`
	Mine      string    `json:"mine,omitempty"` // the operator whose blocks this computer signs
	Seats     any       `json:"seats"`
	Proposals []object  `json:"proposals"` // still under way, newest first
}

// health is all that the phone sees: what everybody on the chain can see, and how this node does.
func (c *chain) health(ctx context.Context) (*healthView, error) {
	status, err := c.Client.Status(ctx)
	if err != nil {
		return nil, errors.New("the node does not answer")
	}
	network, err := c.network(ctx)
	if err != nil {
		return nil, err
	}
	v := &healthView{ChainID: c.ChainID, Height: status.SyncInfo.LatestBlockHeight, BlockTime: status.SyncInfo.LatestBlockTime, Now: time.Now(),
		Behind: status.SyncInfo.CatchingUp, Seats: network.(object)["seats"], Proposals: []object{}}
	if net, ok := c.Client.(interface {
		NetInfo(context.Context) (*coretypes.ResultNetInfo, error)
	}); ok {
		if info, err := net.NetInfo(ctx); err == nil {
			v.Peers = info.NPeers
		}
	}
	if key := status.ValidatorInfo.PubKey; key != nil {
		for _, s := range network.(object)["seats"].([]*seat) {
			if s.Signer == publicText(key.Bytes()) {
				v.Mine = s.Operator
			}
		}
	}
	look, err := c.look(ctx, nil)
	if err != nil {
		return nil, err
	}
	for _, p := range slices.Backward(look.Proposals) {
		if len(v.Proposals) < 10 && p.State != "rejected" && p.State != "stopped" && (p.Wait == nil || !p.Wait.Done) && !(p.State == "passed" && len(p.Actions) == 0) {
			ends := uint64(0)
			if n := int(p.Round); p.State == "voting" && n >= 1 && n <= len(p.Rounds) {
				ends = p.Rounds[n-1].Closes
			}
			v.Proposals = append(v.Proposals, object{"id": p.ID, "title": printable(p.Title), "state": p.State, "ends": ends})
		}
	}
	return v, nil
}

// phoneAddress finds this computer's address in its Tailscale network. An address in the same range can also come from
// an internet provider, so the connection has to be Tailscale's by name.
func phoneAddress() (netip.Addr, error) {
	all, err := net.Interfaces()
	if err != nil {
		return netip.Addr{}, err
	}
	for _, i := range all {
		if !strings.HasPrefix(strings.ToLower(i.Name), "tailscale") && !strings.HasPrefix(i.Name, "utun") {
			continue
		}
		addresses, err := i.Addrs()
		if err != nil {
			continue
		}
		for _, a := range addresses {
			if p, err := netip.ParsePrefix(a.String()); err == nil && tailnet.Contains(p.Addr()) {
				return p.Addr(), nil
			}
		}
	}
	return netip.Addr{}, errors.New("this computer is not in a Tailscale network now. Start Tailscale here and on the phone, with the same account")
}

func servePhone(ctx context.Context, node string, here, withApp bool, in io.Reader, out io.Writer) error {
	at := netip.MustParseAddr("127.0.0.1")
	if !here {
		var err error
		if at, err = phoneAddress(); err != nil {
			return err
		}
	}
	d := &phoneDoor{node: node, at: netip.MustParseAddrPort(net.JoinHostPort(at.String(), phonePort)), now: time.Now, phones: map[[sha256.Size]byte]time.Time{}}
	l, err := net.Listen("tcp", d.at.String())
	if err != nil {
		return fmt.Errorf("%s is taken. Perhaps the page is open already", d.at)
	}
	var writing sync.Mutex
	show := func() {
		code, until := d.newCode()
		writing.Lock()
		defer writing.Unlock()
		if withApp {
			_ = json.NewEncoder(out).Encode(object{"url": "http://" + d.at.String(), "code": code, "until": until.Unix()})
			return
		}
		fmt.Fprintf(out, "\nOn the phone, open\n\n  http://%s\n\nand type this code:  %s %s\n\nIt works once, until %s. Press Enter for a new one.\n", d.at, code[:4], code[4:], until.Format("15:04"))
	}
	d.joined = func() {
		go func() {
			writing.Lock()
			defer writing.Unlock()
			if withApp {
				_ = json.NewEncoder(out).Encode(object{"joined": true})
				return
			}
			fmt.Fprintln(out, "A phone has come in. If that was not you, press Ctrl+C now.")
		}()
	}
	s := serveOn(l, d.handler())
	if !withApp {
		fmt.Fprintln(out, "The phone's page only shows things. It cannot sign, send or change anything. Ctrl+C closes it for every phone.")
	}
	show()
	ctx, stop := context.WithCancel(ctx)
	defer stop()
	go func() { // every line asks for a new code
		lines := bufio.NewScanner(in)
		for lines.Scan() {
			show()
		}
		if withApp {
			stop() // the app is gone
		}
	}()
	<-ctx.Done()
	last, end := context.WithTimeout(context.Background(), 3*time.Second)
	defer end()
	return s.Shutdown(last)
}

func (p *program) addPhone(root *cobra.Command) {
	var here, withApp bool
	c := &cobra.Command{Use: "phone", Short: "Show how your validator is doing on your phone, through Tailscale", Args: cobra.NoArgs,
		Long: "Opens a page on this computer's Tailscale address. It shows the chain, the validators and the open proposals. It\n" +
			"signs, sends and changes nothing, and no wallet is opened.",
		RunE: func(cmd *cobra.Command, _ []string) error {
			return servePhone(cmd.Context(), p.node, here, withApp, os.Stdin, os.Stdout)
		}}
	c.Flags().BoolVar(&here, "here", false, "only on this computer, to look at the page in its own browser")
	c.Flags().BoolVar(&withApp, "with-app", false, "write JSON lines, and end when the input ends")
	_ = c.Flags().MarkHidden("with-app")
	root.AddCommand(c)
}
