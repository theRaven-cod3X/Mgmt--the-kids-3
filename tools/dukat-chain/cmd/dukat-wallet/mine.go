package main

import (
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"maps"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"time"

	"cosmossdk.io/math"

	sdk "github.com/cosmos/cosmos-sdk/types"
	txtypes "github.com/cosmos/cosmos-sdk/types/tx"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
)

// Mining by itself: while the desktop app runs, this computer looks for the bigger boards that owners ask for, stakes for
// them, hands the answers in and earns the fees. It signs with a wallet of its own, whose key lies open in a folder of its
// own (practiceRing), so no passphrase is needed. That wallet holds only what its owner puts in, and the app sends
// everything back to the owner's wallet at a press. The owner's own keys stay locked. It never asks for a bigger board:
// that is the owner's press on "Grow it".

const (
	minerName  = "mining"
	digEvery   = 10 * time.Second
	digAfter   = time.Minute // after a trouble, because each try is work for the node
	digReserve = 20_000      // millionths that must be there beside the stake, for the fees of joining and handing in
	leastFee   = 1_000       // what somebody else's board has to pay at least: joining, handing in and leaving cost about 650
	leastSend  = 5_000       // less is not worth a payment
)

var errNothingInIt = errors.New("there is nothing in it that is worth the fee")

// digging is what a restart must not forget. There is no secret in it.
type digging struct {
	On     bool   `json:"on"`
	Half   bool   `json:"half"`   // half of the processors, not one
	Others bool   `json:"others"` // for other people's worlds too
	Home   string `json:"home"`   // the owner's wallet, where everything goes back to

	Chain string `json:"chain"` // the numbers below belong to it
	Found uint64 `json:"found"`
	Paid  string `json:"paid"` // in millionths
	// Owed is what still stood behind a world when everything was sent back, in millionths. It follows when its wait is over.
	Owed string `json:"owed,omitempty"`
}

// digView is what the window shows.
type digView struct {
	Address string `json:"address,omitempty"` // none before it is made
	Balance string `json:"balance,omitempty"`
	Stake   string `json:"stake"` // the least it puts behind a world
	On      bool   `json:"on"`
	Half    bool   `json:"half"`
	Others  bool   `json:"others"`
	Home    string `json:"home,omitempty"`
	Found   uint64 `json:"found"`
	Paid    string `json:"paid"`
	// Leaving are the stakes that left a world and have not arrived yet.
	Leaving []leavingView `json:"leaving,omitempty"`
	// State is off, battery, yours (a search that a person began goes first), coins (too few), nothing (nobody asks),
	// looking, handing (in) or trouble.
	State   string `json:"state"`
	Trouble string `json:"trouble,omitempty"`
	World   string `json:"world,omitempty"`
	Tries   uint64 `json:"tries,omitempty"`
	Seconds int64  `json:"seconds,omitempty"`
}

type digger struct {
	dir     string // its own
	purses  string // where the owner's wallets are
	node    string
	busy    func() bool // the owner's own search runs
	alone   bool        // a machine of its own, without the app (miner_machine.go)
	battery func() bool
	looking *miner

	acts sync.Mutex // one transaction after the other, and no setting in between

	mutex          sync.Mutex // guards what is below
	state, trouble string
	soon           chan struct{} // something was set
}

func newDigger(dir, node string, busy func() bool) *digger {
	d := &digger{dir: filepath.Join(dir, "mining"), purses: dir, node: node, busy: busy, battery: onBattery, state: "off", soon: make(chan struct{}, 1)}
	d.looking = newMiner(d.dir)
	d.looking.most = func() int {
		if s := d.read(); s.Half {
			return processors()
		}
		return 1
	}
	return d
}

func (d *digger) file() string { return filepath.Join(d.dir, "mining.json") }

func (d *digger) read() digging {
	s := digging{Others: true}
	if data, err := os.ReadFile(d.file()); err == nil {
		_ = json.Unmarshal(data, &s)
	}
	return s
}

func (d *digger) keep(s digging) error {
	data, err := json.Marshal(s)
	if err != nil {
		return err
	}
	next := d.file() + ".new"
	if err := os.WriteFile(next, data, 0o600); err != nil {
		return err
	}
	return os.Rename(next, d.file())
}

func (d *digger) address() (string, error) {
	list, err := readAddresses(d.dir)
	return list[minerName], err
}

func (d *digger) signer() (*signer, sdk.AccAddress, error) {
	at, err := d.address()
	if err != nil || at == "" {
		return nil, nil, cmp.Or(err, errors.New("there is no mining wallet yet"))
	}
	who, err := account(at)
	if err != nil {
		return nil, nil, err
	}
	ring, err := practiceRing(d.dir)
	if err != nil {
		return nil, nil, err
	}
	s, err := signerIn(ring, minerName, who)
	return s, who, err
}

func (d *digger) say(state, trouble string) {
	d.mutex.Lock()
	defer d.mutex.Unlock()
	d.state, d.trouble = state, trouble
}

// digSet is what the owner chose. What is missing stays as it was.
type digSet struct {
	On     *bool  `json:"on"`
	Half   *bool  `json:"half"`
	Others *bool  `json:"others"`
	Home   string `json:"home"`
}

// set keeps a choice. The first one makes the wallet. Its words are shown to nobody, because it is no place to keep coins.
func (d *digger) set(in digSet) error {
	d.acts.Lock()
	defer d.acts.Unlock()
	s := d.read()
	if in.Home != "" {
		if err := d.own(in.Home); err != nil {
			return err
		}
		s.Home = in.Home
	}
	if s.Home == "" {
		return errors.New("say first which of your wallets the coins go back to")
	}
	at, err := d.address()
	if err != nil {
		return err
	}
	if at == "" {
		ring, err := practiceRing(d.dir)
		if err != nil {
			return err
		}
		words, err := newWords()
		if err != nil {
			return err
		}
		if _, err := store(d.dir, ring, minerName, strings.Join(words, " ")); err != nil {
			return err
		}
	}
	if in.Half != nil && *in.Half != s.Half {
		s.Half = *in.Half
		d.looking.rest() // and goes on with the other number of processors
	}
	if in.Others != nil {
		s.Others = *in.Others
	}
	if in.On != nil {
		s.On = *in.On
		if s.On {
			s.Owed = "" // it works again
		}
	}
	if err := d.keep(s); err != nil {
		return err
	}
	if !s.On {
		d.looking.rest()
		d.say("off", "")
	}
	select {
	case d.soon <- struct{}{}:
	default:
	}
	return nil
}

// own refuses an address that is none of the owner's wallets on this computer.
func (d *digger) own(address string) error {
	list, err := readAddresses(d.purses)
	if err != nil {
		return err
	}
	if !slices.Contains(slices.Collect(maps.Values(list)), address) {
		return errors.New("the coins only go back to one of your own wallets on this computer")
	}
	return nil
}

// whileOpen mines until the context ends. What it gives waits for that.
func (d *digger) whileOpen(ctx context.Context) (ended func()) {
	var all sync.WaitGroup
	all.Go(func() {
		defer d.looking.rest()
		for ctx.Err() == nil {
			wait := digEvery
			var gone notAsked
			if state, err := d.step(ctx); errors.As(err, &gone) {
				d.say("nothing", "") // somebody else was faster
			} else if err != nil && ctx.Err() == nil {
				d.say("trouble", err.Error())
				wait = digAfter
			} else {
				d.say(state, "")
			}
			select {
			case <-ctx.Done():
			case <-d.soon:
			case <-d.looking.found():
			case <-time.After(wait):
			}
		}
	})
	return all.Wait
}

// claim is a world as the miner sees it.
type claim struct {
	id, owner string
	fee       math.Int
	staked    bool // the miner has a stake there
	asked     bool // somebody may hand in an answer
}

// choose finds the world to look for: the owner's own ones first, then the one it looks for already, then the best paid.
func choose(all []claim, own []string, others bool, now string) *claim {
	var best *claim
	rank := func(c *claim) int {
		switch {
		case slices.Contains(own, c.owner):
			return 2
		case c.id == now:
			return 1
		}
		return 0
	}
	for i := range all {
		c := &all[i]
		if !c.asked || rank(c) < 2 && (!others || c.fee.LT(math.NewInt(leastFee))) {
			continue
		}
		if best == nil || rank(c) > rank(best) || rank(c) == rank(best) && c.fee.GT(best.fee) {
			best = c
		}
	}
	return best
}

func (c *chain) claims(ctx context.Context, who sdk.AccAddress) (all []claim, least math.Int, err error) {
	ask := mining.NewQueryClient(c)
	rules, err := ask.Rules(ctx, &mining.QueryRulesRequest{})
	if err != nil {
		return nil, least, plain(err)
	}
	least, ok := math.NewIntFromString(rules.Rules.MinStake)
	if !ok {
		return nil, least, errors.New("the node gave no rules")
	}
	for after := ""; ; {
		some, err := ask.Worlds(ctx, &mining.QueryWorldsRequest{After: after})
		if err != nil {
			return nil, least, plain(err)
		}
		if len(some.Worlds) == 0 {
			return all, least, nil
		}
		for _, w := range some.Worlds {
			after = w.Id
			x := claim{id: w.Id, owner: w.Owner, fee: math.ZeroInt(), asked: w.Round != nil && !w.Round.Playing()}
			if x.asked {
				if fee, ok := math.NewIntFromString(w.Round.Fee); ok {
					x.fee = fee
				}
			}
			if w.Players > 0 {
				mine, err := ask.Stake(ctx, &mining.QueryStakeRequest{Id: w.Id, Player: who.String()})
				if err != nil {
					return nil, least, plain(err)
				}
				x.staked = mine.Stake != "0"
			}
			all = append(all, x)
		}
	}
}

// step does the next thing there is to do, and says what the miner is at.
func (d *digger) step(ctx context.Context) (state string, err error) {
	d.acts.Lock()
	defer d.acts.Unlock()
	s := d.read()
	if !s.On {
		d.looking.rest()
		if s.Owed != "" {
			_ = d.follow(ctx, s) // it is tried again until it works
		}
		return "off", nil
	}
	if d.busy() {
		d.looking.rest()
		return "yours", nil
	}
	if d.battery() {
		d.looking.rest()
		return "battery", nil
	}
	signs, who, err := d.signer()
	if err != nil {
		return "", err
	}
	c, err := dial(ctx, d.node)
	if err != nil {
		return "", err
	}
	if s.Chain != c.ChainID {
		s.Chain, s.Found, s.Paid = c.ChainID, 0, "0"
		if err := d.keep(s); err != nil {
			return "", err
		}
	}
	list, err := readAddresses(d.purses)
	if err != nil {
		return "", err
	}
	all, least, err := c.claims(ctx, who)
	if err != nil {
		return "", err
	}
	if d.alone {
		if err := c.sendsEarned(ctx, signs, who, s.Home, all, least); err != nil {
			return "", err
		}
		if err := c.spare(ctx, all, slices.Collect(maps.Values(list))); err != nil {
			return "", err
		}
	}
	pick := choose(all, slices.Collect(maps.Values(list)), s.Others, d.looking.world())
	// What stands behind another world comes back first: it may be the stake for this one.
	for _, w := range all {
		if w.staked && (pick == nil || w.id != pick.id) {
			if _, err := c.does(ctx, signs, who, intent{Do: "leave_world", World: w.id}); err != nil {
				return "", err
			}
		}
	}
	if pick == nil {
		d.looking.end()
		if !s.Others {
			return "nothing", nil
		}
		return d.puzzleOfTheDay(ctx, c, signs, who)
	}
	if !pick.staked {
		has, err := c.balance(ctx, who.String())
		if err != nil {
			return "", plain(err)
		}
		// A stake that left another world waits seven days, but the chain puts it behind the next world at once.
		if waits, _, err := c.leavingWorlds(ctx, who.String()); err == nil {
			has.Amount = has.Amount.Add(waits)
		}
		if has.Amount.LT(least.AddRaw(digReserve)) {
			d.looking.rest()
			return "coins", nil
		}
		if _, err := c.does(ctx, signs, who, intent{Do: "join_world", World: pick.id, Amount: strings.TrimSuffix(inDukaty(least), " DUKT")}); err != nil {
			return "", err
		}
	}
	if err := d.looking.seek(ctx, c, who, pick.id, false); err != nil {
		return "", err
	}
	nonce, ok := d.looking.answer()
	if !ok {
		return "looking", nil
	}
	d.say("handing", "")
	out, err := c.does(ctx, signs, who, intent{Do: "solve_world", World: pick.id, Nonce: nonce}) // looks at the answer once more
	if err != nil {
		return "", err
	}
	if out["accepted"] != true {
		return "", errors.New("the chain did not take the answer")
	}
	paid, _ := math.NewIntFromString(cmp.Or(s.Paid, "0"))
	s.Found++
	// Six ninths of the fee are the solver's. The validators get two and the contributor pool one (../../mining/keeper.go).
	s.Paid = paid.Add(pick.fee.Sub(pick.fee.MulRaw(2).QuoRaw(9)).Sub(pick.fee.QuoRaw(9))).String()
	return "looking", d.keep(s)
}

// does signs and sends one thing with an open key, and waits for its block.
func (c *chain) does(ctx context.Context, s *signer, who sdk.AccAddress, in intent) (object, error) {
	msgs, err := c.messages(ctx, who, in)
	if err != nil {
		return nil, err
	}
	return c.signAndSend(ctx, s, msgs...)
}

func (c *chain) signAndSend(ctx context.Context, s *signer, msgs ...sdk.Msg) (object, error) {
	d, err := c.prepare(ctx, s.public, msgs...)
	if err != nil {
		return nil, err
	}
	signature, err := s.sign(d)
	if err != nil {
		return nil, err
	}
	hash, err := c.send(d.Body, d.AuthInfo, signature)
	if err != nil {
		return nil, err
	}
	res, err := c.wait(ctx, hash)
	if err != nil {
		return nil, err
	}
	out := object{}
	return out, c.answered(res, out)
}

// empty stops the mining and sends everything back to the owner's wallet. A crumb may stay behind, because the fee is only known for sure when it is paid.
func (d *digger) empty(ctx context.Context) error {
	off := false
	if err := d.set(digSet{On: &off}); err != nil {
		return err
	}
	d.acts.Lock()
	defer d.acts.Unlock()
	home := d.read().Home
	if err := d.own(home); err != nil {
		return err
	}
	signs, who, err := d.signer()
	if err != nil {
		return err
	}
	c, err := dial(ctx, d.node)
	if err != nil {
		return err
	}
	all, _, err := c.claims(ctx, who)
	if err != nil {
		return err
	}
	for _, w := range all {
		if w.staked {
			if _, err := c.does(ctx, signs, who, intent{Do: "leave_world", World: w.id}); err != nil {
				return err
			}
		}
	}
	owed, _, err := c.leavingWorlds(ctx, who.String())
	if err != nil {
		return err
	}
	if owed.IsPositive() {
		s := d.read()
		s.Chain, s.Owed = c.ChainID, owed.String()
		if err := d.keep(s); err != nil {
			return err
		}
	}
	sent, err := c.sendHome(ctx, signs, who, home, nil)
	if err == nil && !sent && !owed.IsPositive() {
		return errNothingInIt
	}
	return err
}

// follow sends the owner what was still behind a world when everything went back, once the chain has paid it out.
// Nothing else: coins that were put in since then stay.
func (d *digger) follow(ctx context.Context, s digging) error {
	signs, who, err := d.signer()
	if err != nil {
		return err
	}
	c, err := dial(ctx, d.node)
	if err != nil {
		return err
	}
	if c.ChainID == s.Chain {
		waits, _, err := c.leavingWorlds(ctx, who.String())
		if err != nil || waits.IsPositive() {
			return err
		}
		if err := d.own(s.Home); err != nil {
			return err
		}
		owed, ok := math.NewIntFromString(s.Owed)
		if ok {
			if _, err := c.sendHome(ctx, signs, who, s.Home, &owed); err != nil {
				return err
			}
		}
	}
	s.Owed = ""
	return d.keep(s)
}

// leavingWorlds adds up the stakes of a player that have left a world and are not paid out yet, and lists them.
// A chain from before that wait has none.
func (c *chain) leavingWorlds(ctx context.Context, player string) (math.Int, []leavingView, error) {
	sum := math.ZeroInt()
	standing, err := mining.NewQueryClient(c).Solver(ctx, &mining.QuerySolverRequest{Address: player})
	if olderChain(err) {
		return sum, nil, nil
	} else if err != nil {
		return sum, nil, plain(err)
	}
	var list []leavingView
	for _, l := range standing.Leaving {
		if n, ok := math.NewIntFromString(l.Amount); ok {
			sum = sum.Add(n)
			list = append(list, leavingView{inDukaty(n), l.FreeAt})
		}
	}
	return sum, list, nil
}

// sendHome sends what is there, or at most so much, and says whether it was worth the fee.
func (c *chain) sendHome(ctx context.Context, signs *signer, who sdk.AccAddress, home string, most *math.Int) (bool, error) {
	has, err := c.balance(ctx, who.String())
	if err != nil {
		return false, plain(err)
	}
	left := has.Amount.SubRaw(leastSend)
	if !left.IsPositive() {
		return false, nil
	}
	send := func(n math.Int) intent {
		return intent{Do: "send", To: home, Amount: strings.TrimSuffix(inDukaty(n), " DUKT")}
	}
	// The fee depends on the amount, because a world carries the payment. So it is measured first.
	msgs, err := c.messages(ctx, who, send(left))
	if err != nil {
		return false, err
	}
	trial, err := c.prepare(ctx, signs.public, msgs...)
	if err != nil {
		return false, err
	}
	var info txtypes.AuthInfo
	if err := info.Unmarshal(trial.AuthInfo); err != nil {
		return false, err
	}
	if n := has.Amount.Sub(info.Fee.Amount.AmountOf(dukat.Denom).MulRaw(5).QuoRaw(4)); n.IsPositive() {
		left = n
	}
	if most != nil {
		left = math.MinInt(left, *most)
	}
	_, err = c.does(ctx, signs, who, send(left))
	return err == nil, err
}

// view shows the miner, also while no chain runs.
func (d *digger) view(ctx context.Context) (*digView, error) {
	s := d.read()
	at, err := d.address()
	if err != nil {
		return nil, err
	}
	d.mutex.Lock()
	v := &digView{Address: at, Stake: "1 DUKT", On: s.On, Half: s.Half, Others: s.Others, Home: s.Home, Found: s.Found, Paid: inWhole(cmp.Or(s.Paid, "0")), State: d.state, Trouble: d.trouble}
	d.mutex.Unlock()
	if v.State == "looking" {
		v.World, v.Tries, v.Seconds = d.looking.stands()
	}
	if at == "" {
		return v, nil
	}
	c, err := dial(ctx, d.node)
	if err != nil {
		return v, nil // the window says elsewhere that the chain does not answer
	}
	if has, err := c.balance(ctx, at); err == nil {
		v.Balance = inDukaty(has.Amount)
	}
	if _, list, err := c.leavingWorlds(ctx, at); err == nil {
		v.Leaving = list
	}
	if c.ChainID != s.Chain {
		v.Found, v.Paid = 0, inWhole("0")
	}
	return v, nil
}
