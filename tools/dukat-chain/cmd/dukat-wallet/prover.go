package main

import (
	"bytes"
	"context"
	"errors"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"time"

	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden/prove"
)

// Proofs of hidden walks by somebody else (../../realm/helper.go). The player's program seals the walk for the validator
// whom the player picked and makes no proof itself. That validator's computer, if it took the job "proofs", opens
// the walk, makes the proof and hands it in. It learns the walk, so the page says so before the player signs.

// ---------- the player's side ----------

type helperView struct {
	Operator string `json:"operator"`
	Name     string `json:"name"`
}

type wishView struct {
	Operator string `json:"operator"`
	Again    int64  `json:"again"` // in how many seconds the player can take it back
}

// told is a place of a hidden way, by its note, with the helper that learned it.
type told struct {
	Note     []byte
	Operator string
}

func (s sealed) told(note []byte) string {
	for _, t := range slices.Backward(s.Told) {
		if bytes.Equal(t.Note, note) {
			return t.Operator
		}
	}
	return ""
}

func wishOf(w *realm.ProofWish, now time.Time) *wishView {
	if w == nil {
		return nil
	}
	return &wishView{w.Operator, max(0, w.Asked+realm.HelpWait-now.Unix())}
}

func (c *chain) helpers(ctx context.Context) ([]helperView, error) {
	all, err := realm.NewQueryClient(c).Proofs(ctx, &realm.QueryProofsRequest{})
	if err != nil {
		return nil, plain(err)
	}
	if len(all.Helpers) == 0 {
		return nil, nil
	}
	names, err := c.names(ctx)
	if err != nil {
		return nil, err
	}
	var list []helperView
	for _, h := range all.Helpers {
		list = append(list, helperView{h.Operator, names.of(h.Operator)})
	}
	return list, nil
}

func (c *chain) helper(ctx context.Context, operator string) (*realm.ProofHelper, error) {
	all, err := realm.NewQueryClient(c).Proofs(ctx, &realm.QueryProofsRequest{})
	if err != nil {
		return nil, plain(err)
	}
	i := slices.IndexFunc(all.Helpers, func(h realm.ProofHelper) bool { return h.Operator == operator })
	if i < 0 || len(all.Helpers[i].Key) != hidden.LetterKey {
		return nil, errors.New("this validator makes no proofs now. Choose another one, or this computer")
	}
	return &all.Helpers[i], nil
}

// asked writes the message that asks a helper for the proof of a walk.
func asked(walk hidden.Walk, chain string, who sdk.AccAddress, u *unseen, helper *realm.ProofHelper) (*realm.MsgAskProof, error) {
	letter, err := prove.Write(walk, hidden.Bind(chain, who.String(), u.planet, u.number), helper.Key)
	if err != nil {
		return nil, err
	}
	to, err := hidden.Note(walk.Path[len(walk.Path)-1], walk.NewSalt)
	if err != nil {
		return nil, err
	}
	return &realm.MsgAskProof{Player: who.String(), Planet: u.planet, Operator: helper.Operator, To: to[:], Tide: u.tide, Letter: letter}, nil
}

func shownAsk(m *realm.MsgAskProof) string {
	return "Let the computer of validator " + m.Operator + " prove my hidden walk" + onPlanet(m.Planet) + " for " + inWhole(strconv.Itoa(realm.WalkFee+realm.HelpFee)) + ". It learns where I walk, and nobody else does"
}

// ---------- the helper's side ----------

const (
	proofsEvery = 3 * time.Second
	proofTries  = 3
)

type prover struct {
	operator string
	who      string // the helper's address
	key      prove.LetterKey

	look  func(ctx context.Context, operator string) (*realm.QueryProofsResponse, error)
	jobs  func(context.Context) (*dukat.QueryJobsResponse, error)
	prove func(ctx context.Context, wish realm.ProofWish, key prove.LetterKey) ([]byte, error)
	send  func(context.Context, sdk.Msg) error
	say   func(string, ...any)

	tried map[string]int // how often a wish failed, by its end, which no two have in common
}

func operatorOf(dir string) (string, error) {
	day, err := readWorkday(dir)
	return day.Operator, err
}

// letterKey is the key with which players seal their walks for this computer. A new one makes the letters of the old one
// unreadable, and their players take their wishes back.
func letterKey(dir string) (key prove.LetterKey, err error) {
	at := filepath.Join(dir, "letters.key")
	if secret, err := os.ReadFile(at); err == nil {
		if key, err = prove.ReadLetterKey(secret); err == nil {
			return key, nil
		}
	}
	if key, err = prove.NewLetterKey(); err != nil {
		return key, err
	}
	secret, err := key.Secret()
	if err != nil {
		return key, err
	}
	return key, os.WriteFile(at, secret, 0o600)
}

// step makes every proof that players wait for.
func (h *prover) step(ctx context.Context) error {
	now, err := h.look(ctx, h.operator)
	if err != nil {
		return err
	}
	if !slices.ContainsFunc(now.Helpers, func(o realm.ProofHelper) bool { return o.Operator == h.operator && bytes.Equal(o.Key, h.key.Public()) }) {
		today, err := h.jobs(ctx)
		if err != nil {
			return err
		}
		if !slices.ContainsFunc(today.Workers, func(w dukat.Worker) bool {
			return w.Operator == h.operator && w.Helper == h.who && slices.Contains(w.Jobs, "proofs")
		}) {
			return nil
		}
		if err := h.send(ctx, &realm.MsgOfferProofs{Sender: h.who, Operator: h.operator, Key: h.key.Public()}); err != nil {
			return err
		}
		h.say("Players can now pick this computer for proofs of their hidden walks.")
		return nil
	}
	var trouble error
	waiting := map[string]int{}
	for _, wish := range now.Wishes {
		name := string(wish.To)
		waiting[name] = h.tried[name]
		if waiting[name] >= proofTries {
			continue // its player takes it back
		}
		proof, err := h.prove(ctx, wish, h.key)
		if err == nil {
			err = h.send(ctx, &realm.MsgHandProof{Sender: h.who, Operator: h.operator, Player: wish.Player, Planet: wish.Planet, Proof: proof})
		}
		if err != nil {
			waiting[name]++
			trouble = err // the others may still work
			continue
		}
		h.say("Proved a hidden walk, for %s.", inWhole(strconv.Itoa(realm.HelpFee)))
	}
	h.tried = waiting
	return trouble
}

// run looks for wishes until the program ends. The same trouble twice in a row is told, once, as in decider.go.
func (h *prover) run(ctx context.Context) {
	last, told := "", ""
	for {
		trouble := ""
		if err := h.step(ctx); err != nil && ctx.Err() == nil {
			trouble = err.Error()
		}
		if trouble != "" && trouble == last && trouble != told {
			h.say("A proof for a player did not work: %s", trouble)
			told = trouble
		}
		last = trouble
		select {
		case <-ctx.Done():
			return
		case <-time.After(proofsEvery):
		}
	}
}

func (p *program) proofs(ctx context.Context, operator string) (*realm.QueryProofsResponse, error) {
	c, err := dial(ctx, p.node)
	if err != nil {
		return nil, err
	}
	return everyWish(func(from uint32) (*realm.QueryProofsResponse, error) {
		res, err := realm.NewQueryClient(c).Proofs(ctx, &realm.QueryProofsRequest{Operator: operator, From: from})
		if err != nil {
			return nil, plain(err)
		}
		return res, nil
	})
}

// everyWish asks for all wishes, page after page. Otherwise a hundred that nobody can fulfil would hide the others.
func everyWish(ask func(from uint32) (*realm.QueryProofsResponse, error)) (*realm.QueryProofsResponse, error) {
	all, err := ask(0)
	for last := all; err == nil && len(last.Wishes) == realm.WishesShown; {
		if last, err = ask(uint32(len(all.Wishes))); err == nil {
			all.Wishes = append(all.Wishes, last.Wishes...)
		}
	}
	return all, err
}

// proveFor makes the proof for one wish. It keeps nothing of the walk, neither on the disk nor in what it says.
func (p *program) proveFor(ctx context.Context, wish realm.ProofWish, key prove.LetterKey) ([]byte, error) {
	c, err := dial(ctx, p.node)
	if err != nil {
		return nil, err
	}
	whose := hidden.Bind(c.ChainID, wish.Player, wish.Planet, wish.Walk)
	walk, err := key.Read(wish.Letter, whose)
	if err != nil {
		return nil, err
	}
	if to, err := hidden.Note(walk.Path[len(walk.Path)-1], walk.NewSalt); err != nil || !bytes.Equal(to[:], wish.To) {
		return nil, errors.New("the letter says another end than its wish")
	}
	q := realm.NewQueryClient(c)
	now, err := q.Realm(ctx, &realm.QueryRealmRequest{Planet: wish.Planet})
	if err != nil {
		return nil, plain(err)
	}
	player, err := q.Player(ctx, &realm.QueryPlayerRequest{Planet: wish.Planet, Address: wish.Player})
	if err != nil {
		return nil, plain(err)
	}
	i := slices.IndexFunc(player.Maps, func(m realm.GroundMap) bool { return m.Tide == wish.Tide })
	if i < 0 || player.SettingOut == nil {
		return nil, errors.New("the sea has risen since a player asked")
	}
	if walk.Salt == nil {
		walk.Chance = player.SettingOut.Chance
	}
	w := c.worldOf(now)
	w.Tide = int(wish.Tide)
	t := terrainOf(p.dir, w)
	if t.err != nil {
		return nil, t.err
	}
	if !t.is(player.Maps[i]) {
		return nil, errOtherMap
	}
	proof, _, err := prove.Prove(t.ground, t.starts, walk, whose)
	return proof, err
}

var errOtherMap = errors.New("the validators agreed on another map than this computer sees")

// is tells whether this is the map that the chain keeps.
func (t terrain) is(m realm.GroundMap) bool {
	ground, starts := t.ground.Root(), t.starts.Root()
	return bytes.Equal(ground[:], m.Ground) && bytes.Equal(starts[:], m.Starts)
}
