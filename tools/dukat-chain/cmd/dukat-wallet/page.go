package main

import (
	"context"
	"embed"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/cosmos/gogogateway"
	"github.com/grpc-ecosystem/grpc-gateway/runtime"

	wasmtypes "github.com/CosmWasm/wasmd/x/wasm/types"

	abci "github.com/cometbft/cometbft/abci/types"

	"github.com/cosmos/cosmos-sdk/client/grpc/cmtservice"
	sdk "github.com/cosmos/cosmos-sdk/types"
	txtypes "github.com/cosmos/cosmos-sdk/types/tx"
	authtx "github.com/cosmos/cosmos-sdk/x/auth/tx"
	authtypes "github.com/cosmos/cosmos-sdk/x/auth/types"
	banktypes "github.com/cosmos/cosmos-sdk/x/bank/types"
	distrtypes "github.com/cosmos/cosmos-sdk/x/distribution/types"
	stakingtypes "github.com/cosmos/cosmos-sdk/x/staking/types"
)

// The page never sees a key or a secret word. It asks this program to write a transaction, Keplr shows it and
// signs it, and this program hands it to the node. Everything listens on 127.0.0.1 only.

const (
	pageAt = "127.0.0.1:8119"
	// restAt is where Keplr reads balances. The node keeps its own REST door shut, so this program answers.
	restAt = "127.0.0.1:1317"
	// awayAt is where dukat-net (tools/dukat-net) finds the page for the owner's own phone.
	awayAt = "127.0.0.1:8122"
	// maxAsk is far more than any transaction this chain takes from a wallet.
	maxAsk = 256 << 10
)

//go:embed page
var pageFiles embed.FS

// place is where the pages are, as the browser and Keplr see it.
type place struct {
	hosts     []string // the names it answers to
	scheme    string
	rpc, rest string
	frame     string // the windows that may show the pages inside them, or nothing
}

func placeHere(node string) place {
	return place{hosts: names(pageAt), scheme: "http", rpc: strings.TrimSuffix(node, "/"), rest: "http://" + restAt}
}

// placeAway is an https address inside the owner's private network. dukat-net answers there, asks who calls, sends the
// questions for the node to it, and everything else here.
func placeAway(at string) (place, error) {
	u, err := url.Parse(at)
	if err != nil || u.Scheme != "https" || u.Host == "" || u.Port() != "" || u.Path != "" || !strings.HasSuffix(u.Host, ".ts.net") {
		return place{}, fmt.Errorf("%q is not an https address inside a Tailscale network", at)
	}
	return place{hosts: []string{u.Host}, scheme: "https", rpc: at + "/rpc", rest: at + "/rest"}, nil
}

// serveAway serves the same pages for a phone, and Keplr's questions beside them. A phone cannot reach 127.0.0.1.
func serveAway(ctx context.Context, node, dir, at string) error {
	p, err := placeAway(at)
	if err != nil {
		return err
	}
	l, err := net.Listen("tcp", awayAt)
	if err != nil {
		return fmt.Errorf("%s is taken. Perhaps the page for your phone is open already", awayAt)
	}
	files, err := fs.Sub(pageFiles, "page")
	if err != nil {
		return err
	}
	looking := newMiner(dir)
	defer looking.whileOpen(ctx, node)()
	s := serveOn(l, awayHandler(node, dir, files, p, looking))
	fmt.Printf("The page for your phone waits for dukat-net at %s.\n", awayAt)
	<-ctx.Done()
	last, stop := context.WithTimeout(context.Background(), 3*time.Second)
	defer stop()
	return s.Shutdown(last)
}

func awayHandler(node, dir string, files fs.FS, p place, looking *miner) http.Handler {
	mux := http.NewServeMux()
	mux.Handle("GET /rest/", onlyFor(p.hosts, http.StripPrefix("/rest", (&restDoor{node: node}).answers())))
	mux.Handle("/", pageHandler(node, dir, files, nil, p, looking))
	return mux
}

// servePage serves the pages, and the web build of another shell for the world if "game" names its folder. Trips are kept
// in "dir". With "app", the desktop app's window may show them.
func servePage(ctx context.Context, node, dir, game string, app bool) error {
	page, err := net.Listen("tcp", pageAt)
	if err != nil {
		return fmt.Errorf("%s is taken. Perhaps the page is already open: http://%s", pageAt, pageAt)
	}
	files, err := fs.Sub(pageFiles, "page")
	if err != nil {
		return err
	}
	var shell fs.FS
	if game != "" {
		if _, err := os.Stat(filepath.Join(game, "index.html")); err != nil {
			return fmt.Errorf("%s holds no web build: there is no index.html", game)
		}
		root, err := os.OpenRoot(game) // no link leads out of it
		if err != nil {
			return err
		}
		defer root.Close()
		shell = root.FS()
	}
	looking := newMiner(dir)
	defer looking.whileOpen(ctx, node)()
	here := placeHere(node)
	if app {
		here.frame = appWindow
	}
	servers := []*http.Server{serveOn(page, pageHandler(node, dir, files, shell, here, looking))}
	fmt.Printf("The page is open. In the browser that has Keplr, go to\n\n  http://%s\n\n", pageAt)
	if shell != nil {
		fmt.Printf("The other game is at\n\n  http://%s/shell/\n\n", pageAt)
	}
	if rest, err := net.Listen("tcp", restAt); err != nil {
		fmt.Printf("Something else answers on %s. Keplr shows balances only if that is this chain's node.\n", restAt)
	} else {
		servers = append(servers, serveOn(rest, (&restDoor{node: node}).handler()))
	}
	if _, err := dial(ctx, node); err != nil {
		fmt.Printf("Not ready yet: %v.\n", err)
	}
	fmt.Println("Keep this running while you use it. Ctrl+C closes the page.")
	<-ctx.Done()
	last, stop := context.WithTimeout(context.Background(), 3*time.Second)
	defer stop()
	for _, s := range servers {
		_ = s.Shutdown(last)
	}
	return nil
}

func serveOn(l net.Listener, h http.Handler) *http.Server {
	s := &http.Server{Handler: h, ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 10 * time.Second, WriteTimeout: 30 * time.Second,
		IdleTimeout: 2 * time.Minute} // without it a connection closes after ReadTimeout, perhaps just as a request comes
	go func() { _ = s.Serve(l) }()
	return s
}

// names are what this computer calls itself.
func names(at string) []string {
	_, port, _ := net.SplitHostPort(at)
	return []string{at, "localhost:" + port}
}

// onlyFor refuses a request that reached this computer under another name. A website could otherwise point its own
// name at 127.0.0.1 and read the answers.
func onlyFor(hosts []string, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !slices.Contains(hosts, r.Host) {
			http.Error(w, "This answers on "+hosts[0]+" only.", http.StatusMisdirectedRequest)
			return
		}
		r.Body = http.MaxBytesReader(w, r.Body, maxAsk)
		next.ServeHTTP(w, r)
	})
}

// appWindow is what the desktop app's window calls itself, on Linux and macOS and on Windows.
const appWindow = "tauri://localhost http://tauri.localhost"

func pageHandler(node, dir string, files, shell fs.FS, at place, looking *miner) http.Handler {
	mux := http.NewServeMux()
	frame := "'none'"
	if at.frame != "" {
		frame = at.frame
	}
	out := &walks{all: map[string]*walk{}, sails: map[string]*crossing{}, planets: map[uint32]planet{}, guests: map[string]bool{}, seals: map[string]sealed{}, heard: map[string]*echo{}, unseen: map[string]*unseen{}, signs: map[string]*signs{}, dir: dir}
	adult := adultSwitch(dir)
	static := func(files fs.FS, more string) http.Handler {
		serve := http.FileServerFS(files)
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			h := w.Header()
			h.Set("Content-Security-Policy", "default-src 'none'; script-src 'self'"+more+"; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors "+frame)
			h.Set("X-Content-Type-Options", "nosniff")
			h.Set("Referrer-Policy", "no-referrer")
			h.Set("Cache-Control", "no-cache")
			serve.ServeHTTP(w, r)
		})
	}
	mux.Handle("GET /", static(files, ""))
	if shell != nil { // a game engine's build runs WebAssembly
		mux.Handle("GET /shell/", http.StripPrefix("/shell", static(shell, " 'wasm-unsafe-eval'")))
	}
	games, mayors := newTables(dir), newMayors(dir)
	solving := &solvers{}
	// here answers without the chain. A trip asks several times a second.
	here := func(path string, do func(*http.Request) (any, error)) {
		mux.HandleFunc(path, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			w.Header().Set("Cache-Control", "no-store")
			// A page elsewhere may not use this one's doors.
			if from := r.Header.Get("Origin"); from != "" && from != at.scheme+"://"+r.Host {
				w.WriteHeader(http.StatusForbidden)
				return
			}
			out, err := func() (out any, err error) {
				defer func() {
					if e := recover(); e != nil {
						missing, ok := e.(noPiece) // atlas.go
						if !ok {
							panic(e)
						}
						err = missing.error
					}
				}()
				return do(r)
			}()
			if err != nil {
				w.WriteHeader(http.StatusBadRequest)
				out = object{"error": err.Error()}
			}
			_ = json.NewEncoder(w).Encode(out)
		})
	}
	answer := func(path string, do func(*http.Request, *chain) (any, error)) {
		here(path, func(r *http.Request) (any, error) {
			c, err := dial(r.Context(), node)
			if err != nil {
				return nil, err
			}
			c.tables = games
			return do(r, c)
		})
	}
	// whose is the wallet a question is about. There may be none.
	whose := func(r *http.Request) (sdk.AccAddress, error) {
		if text := r.URL.Query().Get("address"); text != "" {
			return account(text)
		}
		return nil, nil
	}
	answer("GET /api/look", func(r *http.Request, c *chain) (any, error) {
		who, err := whose(r)
		if err != nil {
			return nil, err
		}
		return c.look(r.Context(), who)
	})
	answer("GET /api/puzzle", func(r *http.Request, c *chain) (any, error) {
		who, err := whose(r)
		if err != nil {
			return nil, err
		}
		return c.puzzles(r.Context(), who)
	})
	answer("POST /api/puzzle/prove", solving.prove)
	answer("GET /api/game", func(r *http.Request, c *chain) (any, error) {
		who, err := whose(r)
		if err != nil {
			return nil, err
		}
		v, err := c.game(r.Context(), who)
		if err != nil {
			return nil, err
		}
		v.Search = looking.look(v.ChainID, v.Worlds)
		return v, nil
	})
	answer("POST /api/lanterns", func(r *http.Request, c *chain) (any, error) {
		var ask struct {
			Address string      `json:"address"`
			Move    lanternMove `json:"move"`
		}
		if err := json.NewDecoder(http.MaxBytesReader(nil, r.Body, 1<<16)).Decode(&ask); err != nil {
			return nil, errors.New("this request cannot be read")
		}
		who, err := account(ask.Address)
		if err != nil {
			return nil, err
		}
		return games.play(r.Context(), c, who, ask.Move)
	})
	answer("GET /api/world", func(r *http.Request, c *chain) (any, error) { return c.picture(r.Context(), r.URL.Query().Get("id")) })
	answer("GET /api/ground", func(r *http.Request, c *chain) (any, error) {
		place, _ := strconv.Atoi(r.URL.Query().Get("place")) // none is the first
		return c.ground(r.Context(), r.URL.Query().Get("id"), place)
	})
	answer("GET /api/film", func(r *http.Request, c *chain) (any, error) {
		round, _ := strconv.Atoi(r.URL.Query().Get("round")) // none is the first part
		return c.film(r.Context(), r.URL.Query().Get("id"), round)
	})
	answer("GET /api/today", func(r *http.Request, c *chain) (any, error) {
		day, _ := strconv.ParseUint(r.URL.Query().Get("day"), 10, 32) // none is the newest
		return c.today(r.Context(), uint32(day), r.URL.Query().Has("film"), time.Now())
	})
	answer("POST /api/search", func(r *http.Request, c *chain) (any, error) {
		var ask struct {
			Address string `json:"address"`
			World   string `json:"world"`  // none ends the search
			Planet  bool   `json:"planet"` // look for this game's planet, not for a bigger board
		}
		if err := json.NewDecoder(r.Body).Decode(&ask); err != nil {
			return nil, errors.New("this request cannot be read")
		}
		if ask.World == "" {
			looking.end()
			return object{}, nil
		}
		who, err := account(ask.Address)
		if err != nil {
			return nil, err
		}
		return object{}, looking.seek(r.Context(), c, who, ask.World, ask.Planet)
	})
	answer("GET /api/realm", func(r *http.Request, c *chain) (any, error) {
		who, err := whose(r)
		if err != nil {
			return nil, err
		}
		number, err := planetIn(r)
		if err != nil {
			return nil, err
		}
		return out.look(r.Context(), c, number, who)
	})
	answer("GET /api/realm/echoes", func(r *http.Request, c *chain) (any, error) {
		who, err := whose(r)
		if err != nil {
			return nil, err
		}
		number, err := planetIn(r)
		if err != nil {
			return nil, err
		}
		return out.echoes(r.Context(), c, number, r.URL.Query().Get("start"), who)
	})
	answer("GET /api/planets", func(r *http.Request, c *chain) (any, error) {
		who, err := whose(r)
		if err != nil {
			return nil, err
		}
		return out.list(r.Context(), c, who)
	})
	answer("GET /api/map", func(r *http.Request, c *chain) (any, error) {
		who, err := whose(r)
		if err != nil {
			return nil, err
		}
		return out.atlas(r.Context(), c, who)
	})
	answer("GET /api/cities", func(r *http.Request, c *chain) (any, error) {
		who, err := whose(r)
		if err != nil {
			return nil, err
		}
		return c.citiesOf(r, who)
	})
	// A step of a city, signed by the key that the wallet has let act for a day (mayors.go).
	answer("POST /api/cities", func(r *http.Request, c *chain) (any, error) {
		var ask struct {
			Address string   `json:"address"`
			Step    cityStep `json:"step"`
		}
		if err := json.NewDecoder(http.MaxBytesReader(nil, r.Body, 1<<18)).Decode(&ask); err != nil {
			return nil, errors.New("this request cannot be read")
		}
		who, err := account(ask.Address)
		if err != nil {
			return nil, err
		}
		return mayors.handIn(r.Context(), c, who, ask.Step)
	})
	answer("GET /api/spirit", func(r *http.Request, c *chain) (any, error) {
		who, err := whose(r)
		if err != nil {
			return nil, err
		}
		return c.spiritOf(r.Context(), who)
	})
	answer("GET /api/ships", func(r *http.Request, c *chain) (any, error) {
		who, err := whose(r)
		if err != nil {
			return nil, err
		}
		return out.harbour(r.Context(), c, who)
	})
	answer("POST /api/ships/sail", out.sail)
	here("POST /api/ships/steer", out.steer)
	here("GET /api/names", adult)
	here("POST /api/names", adult)
	here("GET /api/realm/map", out.ground)
	here("GET /api/realm/land", out.land)
	answer("GET /api/realm/weather", func(r *http.Request, c *chain) (any, error) {
		number, err := strconv.Atoi(r.URL.Query().Get("number"))
		if err != nil {
			return nil, errors.New("there is no such land")
		}
		return c.weather(r.Context(), number)
	})
	answer("POST /api/realm/begin", out.begin)
	answer("POST /api/realm/unseen", out.goUnseen)
	here("GET /api/realm/guest", func(*http.Request) (any, error) { return object{"address": out.guest()}, nil })
	here("POST /api/realm/do", out.do)
	here("GET /api/realm/puzzle", out.puzzle)
	here("POST /api/realm/bridge", out.bridgePuzzle)
	here("POST /api/realm/scene", scenes(pipAt))
	answer("GET /api/chain", func(_ *http.Request, c *chain) (any, error) { return keplrChain(c.ChainID, at), nil })
	// written gives the messages of an intent. Those of a trip and a voyage come from what this program has seen.
	written := func(r *http.Request, c *chain, who sdk.AccAddress, in intent) (msgs []sdk.Msg, err error) {
		switch in.Do {
		case "begin_lanterns":
			in.gameKey, err = games.newKey()
		case "save_city":
			if in.Appoint {
				in.gameKey, err = mayors.newKey()
			}
		case "trip":
			in.trip, err = out.message(who.String(), c.ChainID)
		case "set_out":
			in.setOut, err = out.seal(r.Context(), c, who, in.Planet, in.Unseen)
		case "walk_hidden":
			in.unseen, err = out.walked(who.String(), in.Planet)
		case "drill":
			in.orders, err = out.sealOrders(r.Context(), c, who, in.Planet, in.Land, in.Orders)
		case "show_orders":
			in.unseen, err = out.openOrders(r.Context(), c, who, in.Planet, in.Land)
		case "take_find":
			in.unseen, err = out.takeFind(r.Context(), c, who, in.Planet, in.Fresh)
		case "open_store":
			in.unseen, err = out.openStore(r.Context(), c, who, in.Planet, in.Goods)
		case "solve_puzzle":
			in.solved, err = solving.solved(who.String())
		case "patron":
			err = out.idle(who.String(), c.ChainID, in.Planet)
		case "sail":
			in.sail, err = out.voyage(who.String(), c.ChainID)
		}
		if err != nil {
			return nil, err
		}
		return c.messages(r.Context(), who, in)
	}
	type wish struct {
		Address   string `json:"address"`
		PublicKey []byte `json:"publicKey"`
		Intent    intent `json:"intent"`
	}
	answer("POST /api/prepare", func(r *http.Request, c *chain) (any, error) {
		var ask wish
		if err := json.NewDecoder(r.Body).Decode(&ask); err != nil {
			return nil, errors.New("this request cannot be read")
		}
		who, err := account(ask.Address)
		if err != nil {
			return nil, err
		}
		msgs, err := written(r, c, who, ask.Intent)
		if err != nil {
			return nil, err
		}
		d, err := c.prepare(r.Context(), ask.PublicKey, msgs...)
		if err == nil && d.Warning != "" { // Keplr cannot show it
			return nil, errors.New(d.Warning + ". If you want that, use dukat-wallet in the terminal")
		}
		return d, err
	})
	// A sealed ballot is opened by a proof that this program makes, and Keplr has nothing to sign. Without an answer the chain
	// opens ballots by name, as any other transaction.
	answer("POST /api/ballot", func(r *http.Request, c *chain) (any, error) {
		var ask wish
		if err := json.NewDecoder(r.Body).Decode(&ask); err != nil {
			return nil, errors.New("this request cannot be read")
		}
		tx, err := c.unnamed(r.Context(), ask.Intent)
		if err != nil || tx == nil {
			return object{}, err
		}
		hash, err := c.broadcast(tx)
		return object{"hash": hash}, err
	})
	// The desktop app reads, prices and signs it itself (desktop.go).
	answer("POST /api/write", func(r *http.Request, c *chain) (any, error) {
		var ask wish
		if err := json.NewDecoder(r.Body).Decode(&ask); err != nil {
			return nil, errors.New("this request cannot be read")
		}
		who, err := account(ask.Address)
		if err != nil {
			return nil, err
		}
		msgs, err := written(r, c, who, ask.Intent)
		if err != nil {
			return nil, err
		}
		body, err := bodyOf(msgs)
		return object{"body": body}, err
	})
	answer("POST /api/send", func(r *http.Request, c *chain) (any, error) {
		var ask struct {
			Body      []byte `json:"body"`
			AuthInfo  []byte `json:"authInfo"`
			Signature []byte `json:"signature"`
		}
		if err := json.NewDecoder(r.Body).Decode(&ask); err != nil {
			return nil, errors.New("this request cannot be read")
		}
		hash, err := c.send(ask.Body, ask.AuthInfo, ask.Signature)
		return object{"hash": hash}, err
	})
	answer("GET /api/result", func(r *http.Request, c *chain) (any, error) {
		res, err := c.result(r.Context(), r.URL.Query().Get("hash"))
		if err != nil || res == nil {
			return object{}, err
		}
		out := object{"height": res.Height}
		return out, c.answered(res, out)
	})
	return onlyFor(at.hosts, mux)
}

// keplrChain is what Keplr needs to know to show this chain.
func keplrChain(id string, at place) object {
	coin := func(more object) object {
		out := object{"coinDenom": "DUKT", "coinMinimalDenom": "udukat", "coinDecimals": 6}
		for k, v := range more {
			out[k] = v
		}
		return out
	}
	// A price for one gas, in millionths. The chain never asks less than 0.001. A payment that Keplr makes by itself also has to
	// cover the world that carries it: "low" does for up to 10 dukáty, "average" up to 1,000, "high" for any amount.
	fee := coin(object{"gasPriceStep": object{"low": 0.0025, "average": 0.005, "high": 0.01}})
	return object{
		"chainId": id, "chainName": "Dukát practice (" + strings.TrimPrefix(id, practice) + ")",
		"rpc": at.rpc, "rest": at.rest,
		"bip44": object{"coinType": 118},
		"bech32Config": object{
			"bech32PrefixAccAddr": prefix, "bech32PrefixAccPub": prefix + "pub",
			"bech32PrefixValAddr": prefix + "valoper", "bech32PrefixValPub": prefix + "valoperpub",
			"bech32PrefixConsAddr": prefix + "valcons", "bech32PrefixConsPub": prefix + "valconspub",
		},
		"currencies": []object{coin(nil)}, "feeCurrencies": []object{fee}, "stakeCurrency": coin(nil),
		"features": []string{"cosmwasm"},
	}
}

// restDoor answers Keplr's questions over the node's RPC, in the form the SDK's own REST server uses.
type restDoor struct {
	node  string
	mutex sync.Mutex
	id    string // the chain that mux is for
	mux   *runtime.ServeMux
}

func (d *restDoor) handler() http.Handler {
	next := d.answers()
	return onlyFor(names(restAt), http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// A browser lets an extension read this if its origin is named. A website gets no such permission.
		if from := r.Header.Get("Origin"); strings.HasPrefix(from, "chrome-extension://") || strings.HasPrefix(from, "moz-extension://") {
			w.Header().Set("Access-Control-Allow-Origin", from)
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
			w.Header().Add("Vary", "Origin")
			if r.Method == http.MethodOptions {
				w.WriteHeader(http.StatusNoContent)
				return
			}
		}
		next.ServeHTTP(w, r)
	}))
}

func (d *restDoor) answers() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mux, err := d.ready(r.Context())
		if err != nil {
			http.Error(w, err.Error(), http.StatusServiceUnavailable)
			return
		}
		mux.ServeHTTP(w, r)
	})
}

func (d *restDoor) ready(ctx context.Context) (*runtime.ServeMux, error) {
	c, err := dial(ctx, d.node)
	if err != nil {
		return nil, err
	}
	d.mutex.Lock()
	defer d.mutex.Unlock()
	if d.mux != nil && d.id == c.ChainID {
		return d.mux, nil
	}
	mux := runtime.NewServeMux(
		runtime.WithMarshalerOption(runtime.MIMEWildcard, &gateway.JSONPb{EmitDefaults: true, OrigName: true, AnyResolver: c.InterfaceRegistry}),
		runtime.WithProtoErrorHandler(runtime.DefaultHTTPProtoErrorHandler))
	simulate := func(tx []byte) (sdk.GasInfo, *sdk.Result, error) {
		return c.simulate(context.Background(), tx)
	}
	query := func(ctx context.Context, q *abci.RequestQuery) (*abci.ResponseQuery, error) {
		res, err := c.QueryABCI(*q)
		return &res, err
	}
	all := context.Background()
	for _, err := range []error{
		txtypes.RegisterServiceHandlerServer(all, mux, authtx.NewTxServer(c.Context, simulate, c.InterfaceRegistry)),
		cmtservice.RegisterServiceHandlerServer(all, mux, cmtservice.NewQueryServer(c.Context, c.InterfaceRegistry, query)),
		authtypes.RegisterQueryHandlerClient(all, mux, authtypes.NewQueryClient(c)),
		banktypes.RegisterQueryHandlerClient(all, mux, banktypes.NewQueryClient(c)),
		stakingtypes.RegisterQueryHandlerClient(all, mux, stakingtypes.NewQueryClient(c)),
		distrtypes.RegisterQueryHandlerClient(all, mux, distrtypes.NewQueryClient(c)),
		wasmtypes.RegisterQueryHandlerClient(all, mux, wasmtypes.NewQueryClient(c)),
	} {
		if err != nil {
			return nil, err
		}
	}
	d.id, d.mux = c.ChainID, mux
	return mux, nil
}
