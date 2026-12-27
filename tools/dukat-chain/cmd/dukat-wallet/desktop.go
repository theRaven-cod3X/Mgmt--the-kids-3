package main

import (
	"bufio"
	"cmp"
	"context"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"maps"
	"os"
	"slices"
	"strings"
	"sync"
	"time"

	wasmtypes "github.com/CosmWasm/wasmd/x/wasm/types"
	abci "github.com/cometbft/cometbft/abci/types"

	"github.com/cosmos/cosmos-sdk/crypto/keyring"
	sdk "github.com/cosmos/cosmos-sdk/types"
	"github.com/cosmos/cosmos-sdk/types/bech32"
	banktypes "github.com/cosmos/cosmos-sdk/x/bank/types"
	distrtypes "github.com/cosmos/cosmos-sdk/x/distribution/types"
	slashingtypes "github.com/cosmos/cosmos-sdk/x/slashing/types"
	stakingtypes "github.com/cosmos/cosmos-sdk/x/staking/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

// The desktop app (apps/dukat) starts this program and talks to it over its input and output, one JSON object a
// line. So the app, the terminal and the page for Keplr use the same wallets and write the same transactions, and no
// port is open. The keys stay in this process: the app asks for a signature by the number of a draft it has shown.
//
//	{"id":1,"do":"look","with":{"address":"dukat1..."}}    asked
//	{"id":1,"out":{...}} or {"id":1,"error":"..."}         answered, in any order
//
// Nothing here writes a log, because secret words and passphrases come through.

const (
	// idle is how long the wallets stay open without a signature.
	idle         = 10 * time.Minute
	historyShown = 25
)

var (
	errLocked   = errors.New("the wallets are locked")
	errNoWallet = errors.New("there is no wallet here yet")
)

type desk struct {
	dir, node string
	looking   *miner
	mines     *digger
	games     *tables
	chores    *chores
	wait      time.Duration // instead of idle, in tests

	mutex  sync.Mutex // guards everything below
	ring   keyring.Keyring
	closes *time.Timer
	making *newWallet
	// gone forgets the secret words of making when they were on the screen for too long.
	gone   *time.Timer
	draft  *waitingDraft
	drafts uint64
}

// newWallet is shown on the screen and not kept yet.
type newWallet struct {
	name  string
	words []string
	ask   []int
}

// waitingDraft is the one transaction the person looks at now.
type waitingDraft struct {
	number uint64
	wallet string
	who    sdk.AccAddress
	draft  *draft
	made   time.Time
	// An opened ballot has nobody to sign it, and so no draft. Its key says in ballots.json which one it was.
	ballot    []byte
	ballotKey string
}

type ask struct {
	Address    string      `json:"address"`
	Wallet     string      `json:"wallet"`
	Name       string      `json:"name"`
	Words      string      `json:"words"`
	Answers    []string    `json:"answers"`
	Passphrase string      `json:"passphrase"`
	Next       string      `json:"next"` // renew_lock: the new passphrase
	Intent     intent      `json:"intent"`
	Draft      uint64      `json:"draft"`
	Proposal   uint64      `json:"proposal"` // try
	World      string      `json:"world"`
	Round      int         `json:"round"`
	Day        uint32      `json:"day"`    // today: an earlier one
	Film       bool        `json:"film"`   // today: its pictures up to now too
	Planet     bool        `json:"planet"` // search: for this game's planet, not for a bigger board
	Mining     digSet      `json:"mining"` // mining_set
	Move       lanternMove `json:"move"`   // lanterns
	Number     uint32      `json:"number"` // planet, planet_picture: which one, 0 for the one that grows
}

func serveDesktop(ctx context.Context, dir, node string, in io.Reader, out io.Writer) error {
	if err := notOnServer(); err != nil {
		return err
	}
	// Libraries may write their complaints here. The app shows the answer instead.
	if null, err := os.OpenFile(os.DevNull, os.O_RDWR, 0); err == nil {
		os.Stderr = null
	}
	d := &desk{dir: dir, node: node, looking: newMiner(dir), games: newTables(dir), chores: &chores{program: program{dir: dir, node: node}}}
	d.mines = newDigger(dir, node, d.looking.runs)
	ctx, stop := context.WithCancel(ctx)
	defer d.looking.whileOpen(ctx, node)()
	defer d.mines.whileOpen(ctx)()
	defer d.chores.whileOpen(ctx)()
	defer stop() // the app is gone, so nothing goes on
	var writing sync.Mutex
	lines := bufio.NewScanner(in)
	lines.Buffer(nil, 2*maxAsk)
	for lines.Scan() {
		var q struct {
			ID   uint64 `json:"id"`
			Do   string `json:"do"`
			With ask    `json:"with"`
		}
		if json.Unmarshal(lines.Bytes(), &q) != nil {
			return errors.New("this is for the desktop app. For a person there is \"dukat-wallet --help\"")
		}
		go func() {
			answer := object{"id": q.ID}
			if res, err := d.answer(ctx, q.Do, q.With); err != nil {
				answer["error"] = err.Error()
			} else {
				answer["out"] = res
			}
			data, err := json.Marshal(answer)
			if err != nil {
				data, _ = json.Marshal(object{"id": q.ID, "error": "the answer cannot be written"})
			}
			writing.Lock()
			defer writing.Unlock()
			_, _ = out.Write(append(data, '\n'))
		}()
	}
	return lines.Err()
}

func (d *desk) answer(ctx context.Context, do string, a ask) (any, error) {
	switch do {
	case "wallets":
		return d.wallets()
	case "unlock":
		return d.unlocked(a.Passphrase)
	case "four_words":
		text, err := fourWords()
		return object{"passphrase": text}, err
	case "renew_lock":
		return d.renewed(a.Passphrase, a.Next)
	case "lock":
		d.lock()
		return d.wallets()
	case "words":
		return d.words(a.Name)
	case "keep":
		return d.keep(a)
	case "restore":
		return d.restore(a)
	case "forget":
		return d.forget(a)
	case "drop":
		d.mutex.Lock()
		defer d.mutex.Unlock()
		d.forgetWords()
		d.draft = nil
		return object{}, nil
	case "search_end":
		d.looking.end()
		return object{}, nil
	case "mining":
		return d.mines.view(ctx)
	case "mining_set":
		if err := d.mines.set(a.Mining); err != nil {
			return nil, err
		}
		return d.mines.view(ctx)
	case "mining_empty":
		if err := d.mines.empty(ctx); err != nil {
			return nil, err
		}
		return d.mines.view(ctx)
	}
	c, err := dial(ctx, d.node)
	if err != nil {
		return nil, err
	}
	c.tables = d.games
	var who sdk.AccAddress
	if a.Address != "" {
		if who, err = account(a.Address); err != nil {
			return nil, err
		}
	}
	switch do {
	case "look":
		v, err := c.look(ctx, who)
		if err != nil {
			return nil, err
		}
		return v, v.remember(d.dir)
	case "network":
		return c.network(ctx)
	case "history":
		if who == nil {
			return nil, errors.New("whose history?")
		}
		return c.history(ctx, who)
	case "game":
		v, err := c.game(ctx, who)
		if err != nil {
			return nil, err
		}
		v.Search = d.looking.look(v.ChainID, v.Worlds)
		return v, nil
	case "world":
		return c.picture(ctx, a.World)
	case "ground": // a piece of a wide world, for the match against Beep
		return c.ground(ctx, a.World, a.Round)
	case "film":
		return c.film(ctx, a.World, a.Round)
	case "today": // the world of the day, or of the day with this number
		return c.today(ctx, a.Day, a.Film, time.Now())
	case "search":
		return object{}, d.looking.seek(ctx, c, who, a.World, a.Planet)
	case "jobs":
		now, err := c.jobsOf(ctx, who, pipStatus)
		if err != nil {
			return nil, err
		}
		return d.chores.tell(now), nil
	case "planet":
		return c.planet(ctx, who, a.Number)
	case "planet_picture":
		return c.planetPicture(ctx, a.Number)
	case "try": // a proposal by its number, or the one in the intent. Nothing is signed or sent
		return c.try(ctx, a.Proposal, a.Intent.Proposal)
	case "lanterns": // a move in the open lantern game. Its own key signs it
		who, err := account(a.Address)
		if err != nil {
			return nil, err
		}
		return d.games.play(ctx, c, who, a.Move)
	case "prepare":
		return d.prepare(ctx, c, a.Wallet, a.Intent)
	case "send":
		return d.send(ctx, c, a.Draft)
	}
	return nil, fmt.Errorf("%q is not something this program does", do)
}

// ---------- the wallets ----------

func (d *desk) wallets() (any, error) {
	list, err := readAddresses(d.dir)
	if err != nil {
		return nil, err
	}
	all := []object{}
	for _, name := range slices.Sorted(maps.Keys(list)) {
		who, err := account(list[name])
		if err != nil {
			return nil, err
		}
		same, err := bech32.ConvertAndEncode("cosmos", who)
		if err != nil {
			return nil, err
		}
		all = append(all, object{"name": name, "address": who.String(), "cosmos": same})
	}
	d.mutex.Lock()
	defer d.mutex.Unlock()
	locked, old, err := lockState(d.dir)
	if err != nil {
		return nil, err
	}
	return object{"wallets": all, "open": d.ring != nil, "hasPassphrase": locked, "oldLock": old}, nil
}

func (d *desk) hold(ring keyring.Keyring) {
	d.ring = ring
	if d.closes != nil {
		d.closes.Stop()
	}
	d.closes = time.AfterFunc(idle, d.lock)
}

func (d *desk) lock() {
	d.mutex.Lock()
	defer d.mutex.Unlock()
	d.ring, d.draft = nil, nil
	d.forgetWords()
	if d.closes != nil {
		d.closes.Stop()
	}
}

// forgetWords takes the words of a wallet that was not kept out of the memory. The caller holds the mutex.
func (d *desk) forgetWords() {
	if d.making != nil {
		clear(d.making.words)
	}
	d.making = nil
	if d.gone != nil {
		d.gone.Stop()
	}
}

func (d *desk) unlocked(passphrase string) (any, error) {
	if locked, _, err := lockState(d.dir); err != nil || !locked {
		return nil, cmp.Or(err, errNoWallet)
	}
	d.mutex.Lock()
	ring, err := openRing(d.dir, passphrase)
	if err == nil {
		d.hold(ring)
	}
	d.mutex.Unlock()
	if err != nil {
		return nil, err
	}
	return d.wallets()
}

// renewed gives the wallets a new lock and leaves them open.
func (d *desk) renewed(passphrase, next string) (any, error) {
	d.mutex.Lock()
	ring, err := renewLock(d.dir, passphrase, next)
	if ring != nil {
		d.hold(ring)
	}
	d.mutex.Unlock()
	if err != nil {
		return nil, err
	}
	return d.wallets()
}

// words makes the secret words of a new wallet. They are kept only after the person has read three of them back.
func (d *desk) words(name string) (any, error) {
	if err := freeName(d.dir, name); err != nil {
		return nil, err
	}
	words, err := newWords()
	if err != nil {
		return nil, err
	}
	places, err := someOf(words)
	if err != nil {
		return nil, err
	}
	d.mutex.Lock()
	defer d.mutex.Unlock()
	d.forgetWords()
	made := &newWallet{name, words, places}
	d.making = made
	d.gone = time.AfterFunc(d.patience(), func() {
		d.mutex.Lock()
		defer d.mutex.Unlock()
		if d.making == made { // and not the words of a later one
			d.forgetWords()
		}
	})
	// The answer has its own list, because this one is wiped.
	return object{"words": slices.Clone(words), "ask": places}, nil
}

// patience is how long new words are kept without being read back.
func (d *desk) patience() time.Duration { return cmp.Or(d.wait, idle) }

func (d *desk) keep(a ask) (any, error) {
	d.mutex.Lock()
	defer d.mutex.Unlock()
	m := d.making
	if m == nil {
		return nil, errors.New("make the words first")
	}
	if len(a.Answers) != len(m.ask) {
		return nil, errors.New("three words are missing")
	}
	for i, place := range m.ask {
		if strings.ToLower(strings.TrimSpace(a.Answers[i])) != m.words[place] {
			return nil, fmt.Errorf("word number %d is another one. Look at your paper", place+1)
		}
	}
	who, err := d.add(m.name, strings.Join(m.words, " "), a.Passphrase)
	if err != nil {
		return nil, err
	}
	d.forgetWords()
	return who, nil
}

func (d *desk) restore(a ask) (any, error) {
	if err := freeName(d.dir, a.Name); err != nil {
		return nil, err
	}
	phrase, err := written(a.Words)
	if err != nil {
		return nil, err
	}
	d.mutex.Lock()
	defer d.mutex.Unlock()
	return d.add(a.Name, phrase, a.Passphrase)
}

func (d *desk) add(name, phrase, passphrase string) (any, error) {
	ring, err := openRing(d.dir, passphrase)
	if err != nil {
		return nil, err
	}
	who, err := store(d.dir, ring, name, phrase)
	if err != nil {
		return nil, err
	}
	d.hold(ring)
	return object{"name": name, "address": who.String()}, nil
}

func (d *desk) forget(a ask) (any, error) {
	d.mutex.Lock()
	defer d.mutex.Unlock()
	list, err := readAddresses(d.dir)
	if err != nil {
		return nil, err
	}
	if _, ok := list[a.Name]; !ok {
		return nil, fmt.Errorf("there is no wallet called %q here", a.Name)
	}
	ring, err := openRing(d.dir, a.Passphrase)
	if err != nil {
		return nil, err
	}
	if err := ring.Delete(a.Name); err != nil {
		return nil, err
	}
	delete(list, a.Name)
	return object{}, writeAddresses(d.dir, list)
}

// ---------- signing ----------

// prepare writes the transaction and says in words what is in it. Nothing is signed yet.
func (d *desk) prepare(ctx context.Context, c *chain, wallet string, in intent) (any, error) {
	list, err := readAddresses(d.dir)
	if err != nil {
		return nil, err
	}
	if _, ok := list[wallet]; !ok {
		return nil, fmt.Errorf("there is no wallet called %q here", wallet)
	}
	who, err := account(list[wallet])
	if err != nil {
		return nil, err
	}
	s, err := d.signer(wallet, who)
	if err != nil {
		return nil, err
	}
	if isSecret(in.Do) {
		if err := c.secret(ctx, s, d.dir, who, &in); err != nil {
			return nil, err
		}
	}
	if tx, err := c.unnamed(ctx, in); err != nil {
		return nil, err
	} else if tx != nil {
		words, err := c.unnamedWords(ctx, in)
		if err != nil {
			return nil, err
		}
		d.mutex.Lock()
		defer d.mutex.Unlock()
		d.drafts++
		d.draft = &waitingDraft{number: d.drafts, wallet: wallet, who: who, draft: &draft{ChainID: c.ChainID, Fee: nothing}, made: time.Now(),
			ballot: tx, ballotKey: voteKey(c.ChainID, who.String(), in)}
		return object{"draft": d.drafts, "does": strings.SplitN(words, "\n", 2), "fee": d.draft.draft.Fee, "nameless": true, "chainId": c.ChainID, "from": who.String()}, nil
	}
	if in.Do == "report_day" { // the count of the Pip on this computer, whatever the window says
		if in.Waited, err = askPip(ctx, pipStatus); err != nil {
			return nil, err
		}
	}
	if in.Do == "begin_lanterns" {
		if in.gameKey, err = d.games.newKey(); err != nil {
			return nil, err
		}
	}
	if in.Do == "offer_jobs" && len(in.Jobs) > 0 { // the app does them by itself, with a key of their own
		if in.To, err = makeHelper(d.chores.helperDir(), sdk.ValAddress(who).String()); err != nil {
			return nil, err
		}
	}
	var msgs []sdk.Msg
	if in.Do == "played" {
		msgs, err = c.played(in.Body)
	} else {
		msgs, err = c.messages(ctx, who, in)
	}
	if err != nil {
		return nil, err
	}
	names, err := c.names(ctx)
	if err != nil {
		return nil, err
	}
	written, err := c.prepare(ctx, s.public, msgs...)
	if err != nil {
		return nil, err
	}
	does, plain := []string{}, msgs
	if appoints(msgs) {
		does, plain = append(does, appointWords()), msgs[2:]
	}
	for _, m := range plain {
		does = append(does, names.tell(m, who.String()))
	}
	if inside, err := c.inside(ctx, in); err != nil {
		return nil, err
	} else if inside != "" {
		does = append(does, inside)
	}
	d.mutex.Lock()
	defer d.mutex.Unlock()
	d.drafts++
	d.draft = &waitingDraft{number: d.drafts, wallet: wallet, who: who, draft: written, made: time.Now()}
	return object{"draft": d.drafts, "does": does, "fee": written.Fee, "free": written.Free, "warning": written.Warning, "chainId": c.ChainID, "from": who.String()}, nil
}

func (d *desk) signer(wallet string, who sdk.AccAddress) (*signer, error) {
	d.mutex.Lock()
	defer d.mutex.Unlock()
	if d.ring == nil {
		return nil, errLocked
	}
	d.hold(d.ring)
	return signerIn(d.ring, wallet, who)
}

// send signs the draft the person has just read, once, and waits for its block.
func (d *desk) send(ctx context.Context, c *chain, number uint64) (any, error) {
	d.mutex.Lock()
	w := d.draft
	d.draft = nil
	d.mutex.Unlock()
	if w == nil || w.number != number {
		return nil, errors.New("this is not what you looked at last. Begin again")
	}
	if time.Since(w.made) > idle || w.draft.ChainID != c.ChainID {
		return nil, errors.New("this has waited too long. Begin again")
	}
	hash, err := d.sendDraft(c, w)
	if err != nil {
		return nil, err
	}
	res, err := c.wait(ctx, hash)
	if err != nil {
		return nil, err
	}
	if w.ballot != nil {
		if err := openedOne(d.dir, w.ballotKey); err != nil {
			return nil, err
		}
	}
	out := object{"height": res.Height, "hash": hash, "fee": w.draft.Fee, "rides": ridesOf(res.Events)}
	return out, c.answered(res, out)
}

func (d *desk) sendDraft(c *chain, w *waitingDraft) (string, error) {
	if w.ballot != nil {
		return c.sendBallot(d.dir, w.ballotKey, w.ballot)
	}
	s, err := d.signer(w.wallet, w.who)
	if err != nil {
		return "", err
	}
	signature, err := s.sign(w.draft)
	if err != nil {
		return "", err
	}
	return c.send(w.draft.Body, w.draft.AuthInfo, signature)
}

// ---------- in words ----------

// validatorNames names validators by their operator's address, and the two that share a gift (donate.go).
type validatorNames map[string]string

func (c *chain) names(ctx context.Context) (validatorNames, error) {
	all, err := stakingtypes.NewQueryClient(c).Validators(ctx, &stakingtypes.QueryValidatorsRequest{})
	if err != nil {
		return nil, plain(err)
	}
	names := validatorNames{}
	for _, v := range all.Validators {
		names[v.OperatorAddress] = printable(v.Description.Moniker)
	}
	if g, err := c.giving(ctx); err == nil { // a chain without an Assembly has nobody to name
		names[g.Timelock], names[g.Founder] = treasuryName, founderName
	}
	return names, nil
}

func (n validatorNames) of(operator string) string {
	if name := n[operator]; name != "" {
		return name
	}
	return operator
}

// tell says what a message does, for the wallet "me". It reads the message itself, so the words cannot differ from
// what is signed. One it does not know is shown as the chain has it.
func (n validatorNames) tell(msg sdk.Msg, me string) string {
	switch m := msg.(type) {
	case *banktypes.MsgSend:
		if m.ToAddress == me {
			return fmt.Sprintf("Receive %s from %s", inDukaty(m.Amount.AmountOf(dukat.Denom)), m.FromAddress)
		}
		return fmt.Sprintf("Send %s to %s", inDukaty(m.Amount.AmountOf(dukat.Denom)), m.ToAddress)
	case *banktypes.MsgMultiSend:
		return n.tellShared(m, me)
	case *stakingtypes.MsgDelegate:
		return fmt.Sprintf("Stake %s with %s", inDukaty(m.Amount.Amount), n.of(m.ValidatorAddress))
	case *stakingtypes.MsgUndelegate:
		return fmt.Sprintf("Take %s back from %s. They are free after 21 days", inDukaty(m.Amount.Amount), n.of(m.ValidatorAddress))
	case *stakingtypes.MsgBeginRedelegate:
		return fmt.Sprintf("Move %s of stake from %s to %s", inDukaty(m.Amount.Amount), n.of(m.ValidatorSrcAddress), n.of(m.ValidatorDstAddress))
	case *distrtypes.MsgWithdrawDelegatorReward:
		return "Collect the rewards from " + n.of(m.ValidatorAddress)
	case *slashingtypes.MsgUnjail:
		return "Put your validator to work again"
	case *stakingtypes.MsgRotateConsPubKey:
		return "Replace your validator's signing key. This costs 1 DUKT, which is burned, and the key cannot change again for 21 days"
	case *stakingtypes.MsgCreateValidator:
		return fmt.Sprintf("Begin the validator %q with %s of your own. It keeps %s%% of the pay. If it signs two different blocks, it loses 5%% and its licence",
			printable(m.Description.Moniker), inDukaty(m.Value.Amount), strings.TrimSuffix(strings.TrimRight(m.Commission.Rate.MulInt64(100).String(), "0"), "."))
	case *wasmtypes.MsgExecuteContract:
		return callInWords(m.Msg)
	}
	if words := jobWords(msg); words != "" {
		return words
	}
	if words := gameWords([]sdk.Msg{msg}); words != "" {
		return words
	}
	data, _ := json.Marshal(msg)
	return "Do exactly this: " + sdk.MsgTypeURL(msg) + " " + string(data)
}

// callInWords says what a call to one of the Assembly's contracts does.
func callInWords(raw []byte) string {
	if words := daoInWords(raw); words != "" {
		return words
	}
	var m struct {
		Propose *struct {
			Kind, Title string
			Actions     []json.RawMessage
		}
		Endorse, Queue, Execute *struct{ ID uint64 }
		Vote                    *struct {
			ID     uint64
			Choice string
		}
		Open *struct{ Matter matter }
		Draw *struct{ Case uint64 }
		// The contract calls this answer "contested".
		Answer *struct {
			Case   uint64
			Answer string
		}
		Close *struct{ Case uint64 }
	}
	if json.Unmarshal(raw, &m) == nil {
		switch {
		case m.Propose != nil:
			words := "Propose: " + printable(m.Propose.Title)
			if m.Propose.Kind == "charter" {
				words = "Propose a change to the Charter: " + printable(m.Propose.Title)
			}
			if m.Propose.Kind == "recall" {
				words = "Propose a recall, which is voted in secret: " + printable(m.Propose.Title)
			}
			for _, a := range m.Propose.Actions {
				words += "\nIf it passes: " + inWords(a)
			}
			return words
		case m.Endorse != nil:
			return fmt.Sprintf("Support proposal %d", m.Endorse.ID)
		case m.Queue != nil:
			return fmt.Sprintf("Hand proposal %d to the timelock", m.Queue.ID)
		case m.Execute != nil:
			return fmt.Sprintf("Carry out decision %d of the timelock", m.Execute.ID)
		case m.Vote != nil:
			return fmt.Sprintf("Vote %s on proposal %d. A ballot is final, and everyone can see it", m.Vote.Choice, m.Vote.ID)
		case m.Open != nil:
			return "Bring this case to a jury: " + strings.Join(append([]string{m.Open.Matter.question()}, m.Open.Matter.about()...), "\n")
		case m.Draw != nil:
			return fmt.Sprintf("Draw the jury of case %d", m.Draw.Case)
		case m.Answer != nil:
			return fmt.Sprintf("Answer %q in case %d. An answer is final, and everyone can see it", m.Answer.Answer, m.Answer.Case)
		case m.Close != nil:
			return fmt.Sprintf("Close case %d", m.Close.Case)
		}
	}
	return "Do exactly this: " + string(raw)
}

// ---------- what only the app shows ----------

type happened struct {
	Hash   string   `json:"hash"`
	Height int64    `json:"height"`
	Does   []string `json:"does"`
	Rides  []ride   `json:"rides,omitempty"`
	Failed bool     `json:"failed,omitempty"`
}

// ride says how one payment travelled: carried by a world, by the common world, or in a world where its fee still "waits".
type ride struct {
	World string `json:"world,omitempty"`
	How   string `json:"how"`
}

// ridesOf reads them from the events of a transaction (envelope/payment.go).
func ridesOf(events []abci.Event) (all []ride) {
	for _, e := range events {
		if e.Type != "payment_carried" {
			continue
		}
		var r ride
		for _, a := range e.Attributes {
			switch a.Key {
			case "world":
				r.World = a.Value
			case "how":
				r.How = a.Value
			}
		}
		all = append(all, r)
	}
	return all
}

// history reads a wallet's last transactions: what it signed, and what it was sent.
func (c *chain) history(ctx context.Context, who sdk.AccAddress) (any, error) {
	names, err := c.names(ctx)
	if err != nil {
		return nil, err
	}
	me, page, size := who.String(), 1, historyShown
	found := map[string]happened{}
	for _, query := range []string{"message.sender='" + me + "'", "transfer.recipient='" + me + "'"} {
		res, err := c.Client.TxSearch(ctx, query, false, &page, &size, "desc")
		if err != nil {
			return nil, plain(err)
		}
		for _, x := range res.Txs {
			tx, err := c.TxConfig.TxDecoder()(x.Tx)
			if err != nil {
				return nil, err
			}
			h := happened{Hash: strings.ToUpper(hex.EncodeToString(x.Hash)), Height: x.Height, Does: []string{}, Rides: ridesOf(x.TxResult.Events), Failed: x.TxResult.Code != abci.CodeTypeOK}
			for _, m := range tx.GetMsgs() {
				h.Does = append(h.Does, names.tell(m, me))
			}
			found[h.Hash] = h
		}
	}
	all := slices.SortedFunc(maps.Values(found), func(a, b happened) int {
		if a.Height != b.Height {
			return int(b.Height - a.Height)
		}
		return strings.Compare(a.Hash, b.Hash)
	})
	// Of nothing the app gets an empty list, not null.
	return object{"items": append([]happened{}, all[:min(len(all), historyShown)]...)}, nil
}

type seat struct {
	Operator string `json:"operator"`
	Account  string `json:"account"`
	Name     string `json:"name"`             // none while a licence waits for its validator
	Until    int64  `json:"until"`            // the end of its licence
	Revoked  bool   `json:"revoked"`          // the licence was taken back
	Signer   string `json:"signer"`           // the public key it signs blocks with
	Power    int64  `json:"power"`            // whole dukáty that count for the next block
	Missed   int64  `json:"missed"`           // of the last window of blocks
	Window   int64  `json:"window"`           // how many blocks the chain looks back
	Jailed   string `json:"jailed,omitempty"` // why it signs nothing
}

// network shows who may run a validator, who does, and how well.
func (c *chain) network(ctx context.Context) (any, error) {
	licences, err := dukat.NewQueryClient(c).Licences(ctx, &dukat.QueryLicencesRequest{})
	if err != nil {
		return nil, plain(err)
	}
	reserve, err := dukat.NewQueryClient(c).Reserve(ctx, &dukat.QueryReserveRequest{})
	if err != nil {
		return nil, plain(err)
	}
	slashing := slashingtypes.NewQueryClient(c)
	params, err := slashing.Params(ctx, &slashingtypes.QueryParamsRequest{})
	if err != nil {
		return nil, plain(err)
	}
	all, err := stakingtypes.NewQueryClient(c).Validators(ctx, &stakingtypes.QueryValidatorsRequest{})
	if err != nil {
		return nil, plain(err)
	}
	seats := map[string]*seat{}
	for _, l := range licences.Licences {
		operator, err := sdk.ValAddressFromBech32(l.Operator)
		if err != nil {
			return nil, err
		}
		seats[l.Operator] = &seat{Operator: l.Operator, Account: sdk.AccAddress(operator).String(), Until: l.Until, Revoked: l.Revoked, Window: params.Params.SignedBlocksWindow}
	}
	for _, v := range all.Validators {
		s := seats[v.OperatorAddress]
		if s == nil {
			continue // the chain lets nobody run one without a licence
		}
		if err := v.UnpackInterfaces(c.InterfaceRegistry); err != nil {
			return nil, err
		}
		key, err := v.ConsPubKey()
		if err != nil {
			return nil, err
		}
		s.Name, s.Signer = printable(v.Description.Moniker), publicText(key.Bytes())
		if v.IsBonded() {
			s.Power = v.Tokens.QuoRaw(millionth).Int64()
		}
		info, err := slashing.SigningInfo(ctx, &slashingtypes.QuerySigningInfoRequest{ConsAddress: sdk.ConsAddress(key.Address()).String()})
		if err == nil { // there is none before its first block
			s.Missed = info.ValSigningInfo.MissedBlocksCounter
		}
		if v.Jailed {
			j, err := c.jailOf(ctx, v)
			if err != nil {
				return nil, err
			}
			s.Jailed = j.String()
		}
	}
	list := slices.SortedFunc(maps.Values(seats), func(a, b *seat) int {
		if a.Power != b.Power {
			return int(b.Power - a.Power)
		}
		return strings.Compare(a.Operator, b.Operator)
	})
	signers, err := c.signers(ctx)
	if err != nil {
		return nil, err
	}
	return object{"chainId": c.ChainID, "seats": list, "signers": signers, "reserve": inWhole(reserve.Balance), "bond": fmt.Sprint(bond), "letInAmount": fmt.Sprint(bond + pocketMoney)}, nil
}

// signers lists the public keys that count for the next block. A replaced key is in this list a block before the
// staking records name it, and a chain that cannot go on without that key stands still just there.
func (c *chain) signers(ctx context.Context) ([]string, error) {
	page, each, keys := 1, 100, []string{}
	for {
		set, err := c.Client.Validators(ctx, nil, &page, &each)
		if err != nil {
			return nil, plain(err)
		}
		for _, v := range set.Validators {
			keys = append(keys, publicText(v.PubKey.Bytes()))
		}
		if len(set.Validators) == 0 || len(keys) >= set.Total {
			return keys, nil
		}
		page++
	}
}
