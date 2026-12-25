package mining

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/binary"
	"fmt"
	"sync"
	"time"

	"cosmossdk.io/math"

	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
)

// The race for new ground. While a race is open, every validator's node looks for a drawing of 256 by 256 squares that goes
// on developing for long, alone on a board of 512 by 512. Who has found one puts it into the next block it proposes, and the
// first in a block wins. Every node plays it. The signature under the block is the validator's word, so a false drawing is
// proved by the chain itself: the first time it only costs the race, and after that 5% of the stake as well. A node looks at
// its own answer before it gives it, so an honest one is never wrong. Whoever is silent loses nothing.

const (
	testSide = 512
	drawSide = 256

	// restFor is how long the search rests after each try, in tries. So it takes a quarter of one processor, and leaves the
	// rest to the blocks and to Pip's model.
	restFor = 3
)

// drawing is everything a drawing follows. The signer's address is part of it, so nobody can copy one.
type drawing struct {
	chain  string
	planet uint32
	side   uint32
	from   string // Planet.Seed
	signer string
	nonce  uint64
}

func (p Planet) drawing(chain, signer string, nonce uint64) drawing {
	return drawing{chain, p.Number, p.Side * 2, p.Seed, signer, nonce}
}

func (d drawing) seed() [32]byte {
	return sha256.Sum256(fmt.Appendf(nil, "pip-ground/1\n%s\n%d\n%d\n%s\n%s\n%d", d.chain, d.planet, d.side, d.from, d.signer, d.nonce))
}

func (d drawing) board() *board {
	b, seed := newBoard(testSide), d.seed()
	const edge = (testSide - drawSide) / 2
	var chunk [32]byte
	for i := range drawSide * drawSide {
		if i%32 == 0 {
			chunk = sha256.Sum256(binary.BigEndian.AppendUint32(append(seed[:], 'd'), uint32(i/32)))
		}
		if chunk[i%32] < 96 { // three in eight live
			b.set(edge+i%drawSide, edge+i/drawSide)
		}
	}
	return b
}

// open says that somebody still has to find the next ground.
func (p Planet) open() bool {
	return int(p.Side) < planetSide && (len(p.Grounds) == 0 || p.Grounds[len(p.Grounds)-1].Side <= p.Side)
}

// race is what the validators look for now, or nil.
func (g *ground) race(p Planet) *Race {
	if int(p.Side) >= planetSide || p.Generation >= g.times.ready {
		return nil
	}
	until := (p.Generation/g.times.stage + 1) * g.times.stage
	if until >= g.times.ready {
		return nil
	}
	return &Race{Side: p.Side * 2, Target: g.times.goal(int(p.Side) * 2), Until: until, Won: !p.open()}
}

func (k Keeper) fault(ctx context.Context, operator string) (f Fault, err error) {
	_, err = k.load(ctx, key(faultPrefix, operator), &f)
	return f, err
}

// ---------- In the block ----------

// An answer stands before the transactions of a block. It is none itself, so nobody else can send one.
var answerMark = []byte("pip-ground/1\n")

func answer(side uint32, nonce uint64) []byte {
	return binary.BigEndian.AppendUint64(binary.BigEndian.AppendUint32(bytes.Clone(answerMark), side), nonce)
}

// AnswerSize is how much room an answer takes in a block.
var AnswerSize = int64(len(answer(0, 0)))

func readAnswer(data []byte) (side uint32, nonce uint64, ok bool) {
	rest, ok := bytes.CutPrefix(data, answerMark)
	if !ok || len(rest) != 12 {
		return 0, 0, false
	}
	return binary.BigEndian.Uint32(rest), binary.BigEndian.Uint64(rest[4:]), true
}

// TakeGround judges the answer of a block's proposer. An answer that nobody waits for any more, because somebody else was
// faster, is left alone and costs nothing.
func (k Keeper) TakeGround(ctx context.Context, first []byte, signer sdk.ConsAddress) error {
	side, nonce, ok := readAnswer(first)
	if !ok {
		return nil
	}
	p, found, err := k.planet(ctx)
	if err != nil || !found {
		return err
	}
	race := k.ground.race(p)
	if race == nil || race.Won || race.Side != side {
		return nil
	}
	operator, err := k.validators.Operator(ctx, signer)
	if err != nil {
		return err
	}
	f, err := k.fault(ctx, operator)
	if err != nil || f.Planet == p.Number && f.Side == side { // it has given a false one for this ground
		return err
	}
	now := sdk.UnwrapSDKContext(ctx)
	if !p.drawing(now.ChainID(), signer.String(), nonce).board().develops(race.Target) {
		return k.falseGround(ctx, f, operator, signer, p.Number, side)
	}
	paid, err := k.validators.PayGround(ctx, operator)
	if err != nil {
		return err
	}
	p.Grounds = append(p.Grounds, Ground{Side: side, Operator: operator, Signer: signer.String(), Nonce: nonce, Height: now.BlockHeight(), Paid: paid.String()})
	now.EventManager().EmitEvent(sdk.NewEvent("ground_found", sdk.NewAttribute("planet", fmt.Sprint(p.Number)), sdk.NewAttribute("side", fmt.Sprint(side)),
		sdk.NewAttribute("operator", operator), sdk.NewAttribute("paid", paid.String())))
	return k.save(ctx, numbered(planetPrefix, p.Number), &p)
}

// falseGround is a warning the first time. After that it takes a part of the stake.
func (k Keeper) falseGround(ctx context.Context, f Fault, operator string, signer sdk.ConsAddress, planet, side uint32) error {
	now := sdk.UnwrapSDKContext(ctx)
	burned, ok := math.NewIntFromString(f.Burned)
	if !ok {
		burned = math.ZeroInt() // the first time
	}
	lost := math.ZeroInt()
	if f.Count > 0 {
		var err error
		if lost, err = k.validators.PunishGround(ctx, signer); err != nil {
			return err
		}
	}
	f = Fault{Operator: operator, Count: f.Count + 1, Planet: planet, Side: side, Height: now.BlockHeight(), Burned: burned.Add(lost).String()}
	now.EventManager().EmitEvent(sdk.NewEvent("false_ground", sdk.NewAttribute("side", fmt.Sprint(side)), sdk.NewAttribute("operator", operator),
		sdk.NewAttribute("count", fmt.Sprint(f.Count)), sdk.NewAttribute("burned", lost.String())))
	return k.save(ctx, key(faultPrefix, operator), &f)
}

func (k Keeper) faults(ctx context.Context) (all []Fault, err error) {
	it, err := k.store.OpenKVStore(ctx).Iterator(faultPrefix, storetypes.PrefixEndBytes(faultPrefix))
	if err != nil {
		return nil, err
	}
	defer it.Close()
	for ; it.Valid(); it.Next() {
		var f Fault
		if err := f.Unmarshal(it.Value()); err != nil {
			return nil, err
		}
		all = append(all, f)
	}
	return all, nil
}

// ---------- In the node ----------

// seeker looks for one drawing at a time. It is no part of the chain's rules: a node without it only never wins.
type seeker struct {
	mu     sync.Mutex
	signer string // of this node. It learns that when it proposes a block for the first time
	of     drawing
	stop   context.CancelFunc
	found  *uint64
}

// Answer is what this node puts into the block it proposes, or nothing.
func (k Keeper) Answer(ctx context.Context, signer sdk.ConsAddress) ([]byte, error) {
	s := &k.ground.seeker
	s.mu.Lock()
	s.signer = signer.String()
	s.mu.Unlock()
	race, err := k.seek(ctx)
	if err != nil || race == nil {
		return nil, err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.found == nil {
		return nil, nil
	}
	return answer(race.Side, *s.found), nil
}

// seek begins the search for the race that is open now, and ends any other. It gives nothing if there is none for this node.
func (k Keeper) seek(ctx context.Context) (*Race, error) {
	s := &k.ground.seeker
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.signer == "" {
		return nil, nil
	}
	end := func() {
		if s.stop != nil {
			s.stop()
		}
		s.stop, s.found, s.of = nil, nil, drawing{}
	}
	p, found, err := k.planet(ctx)
	if err != nil {
		return nil, err
	}
	race := k.ground.race(p)
	if !found || race == nil || race.Won {
		end()
		return nil, nil
	}
	signer, err := sdk.ConsAddressFromBech32(s.signer)
	if err != nil {
		return nil, err
	}
	// Whoever is no validator any more, or has given a false answer, need not look.
	if operator, err := k.validators.Operator(ctx, signer); err != nil {
		end()
		return nil, nil
	} else if f, err := k.fault(ctx, operator); err != nil {
		return nil, err
	} else if f.Planet == p.Number && f.Side == race.Side {
		end()
		return nil, nil
	}
	of := p.drawing(sdk.UnwrapSDKContext(ctx).ChainID(), s.signer, 0)
	if s.stop != nil && s.of == of {
		return race, nil
	}
	end()
	var searching context.Context
	searching, s.stop = context.WithCancel(context.Background())
	s.of = of
	go s.look(searching, of, race.Target)
	return race, nil
}

func (s *seeker) look(ctx context.Context, d drawing, target uint64) {
	var start [8]byte
	_, _ = rand.Read(start[:]) // after a restart it looks elsewhere
	of := d
	for d.nonce = binary.BigEndian.Uint64(start[:]); ctx.Err() == nil; d.nonce++ {
		began := time.Now()
		if d.board().develops(target) {
			s.mu.Lock()
			if s.of == of {
				s.found = &d.nonce
			}
			s.mu.Unlock()
			return
		}
		select {
		case <-ctx.Done():
		case <-time.After(restFor * time.Since(began)):
		}
	}
}
