package envelope

import (
	"context"
	"encoding/binary"
	"fmt"

	"cosmossdk.io/core/store"
	"cosmossdk.io/math"

	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
	authtypes "github.com/cosmos/cosmos-sdk/x/auth/types"
	bankkeeper "github.com/cosmos/cosmos-sdk/x/bank/keeper"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
)

const (
	// ModuleName is also the account that holds what owners have earned, their deposits, and the fees that wait.
	ModuleName = "envelope"
	StoreKey   = ModuleName
	// PurseName is Pip's purse. Nobody has a key to it. It only ever helps worlds to grow.
	PurseName = "pip_purse"

	// carryGas is what finding a world for a payment costs. It is always the same, so an estimate is right.
	carryGas = 20_000
	// walkSides is how far a living world moves on at a time, in sides of generations.
	walkSides = 4
	// walkWork is how many cells the worlds that move on may cost in one block. One world always may.
	walkWork = 1 << 30
	// expirePerBlock is how many worlds' old fees one block looks at.
	expirePerBlock = 100

	day = 24 * 60 * 60
)

var (
	carrierPrefix = []byte{0x01}
	freePrefix    = []byte{0x02} // worlds with room: board size, turn
	linePrefix    = []byte{0x03} // worlds where a fee may wait: board size, turn
	lifePrefix    = []byte{0x04} // worlds that have used all their room and may live on
	oldPrefix     = []byte{0x05} // days whose fees wait, and where
	rulesKey      = []byte{0x06}
	turnKey       = []byte{0x07}
	totalsKey     = []byte{0x08}
)

func queueKey(prefix []byte, level uint32, turn uint64) []byte {
	return binary.BigEndian.AppendUint64(append(append([]byte{}, prefix...), byte(level)), turn)
}

func idKey(prefix []byte, id string) []byte { return append(append([]byte{}, prefix...), id...) }

func oldKey(day uint64, id string) []byte {
	return append(binary.BigEndian.AppendUint64(append([]byte{}, oldPrefix...), day), id...)
}

type Keeper struct {
	store     store.KVStoreService
	bank      bankkeeper.Keeper
	worlds    mining.Keeper
	free      map[string]bool
	authority string
}

// NewKeeper makes a keeper. Coins to and from the free addresses are not payments: the chain's own accounts, and the
// Assembly's contracts, because taking part in decisions costs nothing here.
func NewKeeper(kv store.KVStoreService, bank bankkeeper.Keeper, worlds mining.Keeper, free map[string]bool, authority string) Keeper {
	return Keeper{kv, bank, worlds, free, authority}
}

var _ mining.Carrier = Keeper{}

// ---------- State ----------

type record interface {
	Marshal() ([]byte, error)
	Unmarshal([]byte) error
}

func (k Keeper) load(ctx context.Context, at []byte, into record) (bool, error) {
	data, err := k.store.OpenKVStore(ctx).Get(at)
	if err != nil || data == nil {
		return false, err
	}
	return true, into.Unmarshal(data)
}

func (k Keeper) save(ctx context.Context, at []byte, from record) error {
	data, err := from.Marshal()
	if err != nil {
		return err
	}
	return k.store.OpenKVStore(ctx).Set(at, data)
}

func (k Keeper) GetRules(ctx context.Context) (r Rules, err error) {
	found, err := k.load(ctx, rulesKey, &r)
	if err == nil && !found {
		err = sdkerrors.ErrLogic.Wrap("this chain has no rules for carrying payments")
	}
	return r, err
}

func (k Keeper) carrier(ctx context.Context, id string) (c Carrier, err error) {
	found, err := k.load(ctx, idKey(carrierPrefix, id), &c)
	if err == nil && !found {
		err = sdkerrors.ErrNotFound.Wrap("this world carries no payments yet")
	}
	return c, err
}

func (k Keeper) keep(ctx context.Context, c Carrier) error {
	return k.save(ctx, idKey(carrierPrefix, c.Id), &c)
}

func (k Keeper) count(ctx context.Context, change func(*Totals)) error {
	var t Totals
	if _, err := k.load(ctx, totalsKey, &t); err != nil {
		return err
	}
	change(&t)
	return k.save(ctx, totalsKey, &t)
}

func (k Keeper) nextTurn(ctx context.Context) (uint64, error) {
	kv := k.store.OpenKVStore(ctx)
	data, err := kv.Get(turnKey)
	if err != nil {
		return 0, err
	}
	turn := uint64(1)
	if data != nil {
		turn = binary.BigEndian.Uint64(data) + 1
	}
	return turn, kv.Set(turnKey, binary.BigEndian.AppendUint64(nil, turn))
}

func (c Carrier) waiting() (n uint64) {
	for _, w := range c.Line {
		n += w.Payments
	}
	return n
}

// add changes an amount that is kept as text.
func add(to *string, n math.Int) error {
	was, ok := number(*to)
	if !ok || was.Add(n).IsNegative() {
		return sdkerrors.ErrLogic.Wrapf("%q and %s", *to, n)
	}
	*to = was.Add(n).String()
	return nil
}

func amount(text string) math.Int {
	n, ok := number(text)
	if !ok {
		panic("a kept amount is not a number: " + text)
	}
	return n
}

// ---------- Coins ----------

func coins(n math.Int) sdk.Coins { return sdk.NewCoins(sdk.NewCoin(dukat.Denom, n)) }

func (k Keeper) move(ctx context.Context, from, to string, n math.Int) error {
	if from == to || n.IsZero() {
		return nil
	}
	return k.bank.SendCoinsFromModuleToModule(ctx, from, to, coins(n))
}

func (k Keeper) burn(ctx context.Context, from string, n math.Int) error {
	if n.IsZero() {
		return nil
	}
	return k.bank.BurnCoins(ctx, from, coins(n))
}

// split shares out fees that lie in a module's account. x/distribution shares the validators' part by stake, as it
// does with every other fee. What belongs to nobody is burned.
func (k Keeper) split(ctx context.Context, r Rules, from string, fees, owners math.Int) (pip math.Int, err error) {
	validators := percentOf(fees, r.Validators)
	pip = percentOf(fees, r.Pip)
	if err := k.move(ctx, from, authtypes.FeeCollectorName, validators); err != nil {
		return pip, err
	}
	if err := k.move(ctx, from, PurseName, pip); err != nil {
		return pip, err
	}
	if err := k.move(ctx, from, ModuleName, owners); err != nil {
		return pip, err
	}
	return pip, k.burn(ctx, from, fees.Sub(validators).Sub(pip).Sub(owners))
}

// carried pays out the fees of n payments that a world has just carried.
func (k Keeper) carried(ctx context.Context, r Rules, c *Carrier, n uint64, from string, fees math.Int) error {
	owners := r.owners(c.Carried, n, fees)
	pip, err := k.split(ctx, r, from, fees, owners)
	if err != nil {
		return err
	}
	c.Carried += n
	c.Room -= n
	if err := add(&c.PurseCredit, pip); err != nil {
		return err
	}
	if c.Automatic {
		// A part of what comes in fills the deposit up to what the next growth costs.
		w, err := k.worlds.Find(ctx, c.Id)
		if err != nil {
			return err
		}
		_, cost, can, err := k.worlds.Next(ctx, w)
		if err != nil {
			return err
		}
		if short := cost.Sub(amount(c.Deposit)); can && short.IsPositive() {
			refill := math.MinInt(short, percentOf(owners, r.Refill))
			if err := add(&c.Deposit, refill); err != nil {
				return err
			}
			owners = owners.Sub(refill)
		}
	}
	return add(&c.Earned, owners)
}

// ---------- Places ----------

// leave takes a world out of the queues.
func (k Keeper) leave(ctx context.Context, c *Carrier) error {
	kv := k.store.OpenKVStore(ctx)
	if c.FreeTurn != 0 {
		if err := kv.Delete(queueKey(freePrefix, c.Level, c.FreeTurn)); err != nil {
			return err
		}
	}
	if c.LineTurn != 0 {
		if err := kv.Delete(queueKey(linePrefix, c.LineLevel, c.LineTurn)); err != nil {
			return err
		}
	}
	c.FreeTurn, c.LineTurn, c.LineLevel = 0, 0, 0
	return nil
}

// mostWaiting is how many payments may wait for a world: a few for each one it has carried, but never more than its
// next board has room for.
func (r Rules) mostWaiting(c Carrier, next mining.Round) uint64 {
	return min(uint64(r.LineTimes)*c.Carried, next.Target)
}

// place puts a world at the end of the queue where it belongs now, and keeps it.
func (k Keeper) place(ctx context.Context, r Rules, c *Carrier) error {
	if err := k.leave(ctx, c); err != nil {
		return err
	}
	kv := k.store.OpenKVStore(ctx)
	enter := func(prefix []byte, level uint32, turn *uint64) (err error) {
		if *turn, err = k.nextTurn(ctx); err != nil {
			return err
		}
		return kv.Set(queueKey(prefix, level, *turn), []byte(c.Id))
	}
	if c.Room > 0 {
		if err := enter(freePrefix, c.Level, &c.FreeTurn); err != nil {
			return err
		}
		return k.keep(ctx, *c)
	}
	w, err := k.worlds.Find(ctx, c.Id)
	if err != nil {
		return err
	}
	next, _, can, err := k.worlds.Next(ctx, w)
	if err != nil {
		return err
	}
	most, level := uint64(0), mining.Size(w.Revision+1)
	if can {
		most = r.mostWaiting(*c, next)
	}
	if _, lanterns := w.RoundDue(); !c.Settled && w.Round == nil && !lanterns {
		// The next block finds out whether it lives on. A fee can wait that long.
		if err := kv.Set(idKey(lifePrefix, c.Id), []byte{1}); err != nil {
			return err
		}
		most, level = min(uint64(r.LineTimes)*c.Carried, walkFar(c.Level)), c.Level
	}
	if c.waiting() < most {
		c.LineLevel = level
		if err := enter(linePrefix, level, &c.LineTurn); err != nil {
			return err
		}
	}
	return k.keep(ctx, *c)
}

// first is the world whose turn it is, on a board of at least this size, the smallest first.
func (k Keeper) first(ctx context.Context, prefix []byte, level int) (string, error) {
	from := append(append([]byte{}, prefix...), byte(level))
	it, err := k.store.OpenKVStore(ctx).Iterator(from, storetypes.PrefixEndBytes(prefix))
	if err != nil {
		return "", err
	}
	defer it.Close()
	if !it.Valid() {
		return "", nil
	}
	return string(it.Value()), nil
}

// ---------- Carrying ----------

// carry finds the world for one payment, by a rule that gives every validator the same answer: a world that has room and the
// right size, then a bigger one, then one where the fee may wait, and else the common world, which nobody owns. The
// fee lies in the fee collector.
func (k Keeper) carry(ctx context.Context, r Rules, class int, fee math.Int) (world, how string, err error) {
	id, err := k.first(ctx, freePrefix, class)
	if err != nil {
		return "", "", err
	}
	if id != "" {
		c, err := k.carrier(ctx, id)
		if err != nil {
			return "", "", err
		}
		if err := k.carried(ctx, r, &c, 1, authtypes.FeeCollectorName, fee); err != nil {
			return "", "", err
		}
		if err := k.count(ctx, func(t *Totals) { t.Carried++ }); err != nil {
			return "", "", err
		}
		return id, "carried", k.place(ctx, r, &c)
	}
	if id, err = k.first(ctx, linePrefix, class); err != nil {
		return "", "", err
	}
	if id != "" {
		c, err := k.carrier(ctx, id)
		if err != nil {
			return "", "", err
		}
		if err := k.move(ctx, authtypes.FeeCollectorName, ModuleName, fee); err != nil {
			return "", "", err
		}
		today := uint64(sdk.UnwrapSDKContext(ctx).BlockTime().Unix() / day)
		if n := len(c.Line); n == 0 || c.Line[n-1].Day != today {
			c.Line = append(c.Line, Waiting{Day: today})
			if err := k.store.OpenKVStore(ctx).Set(oldKey(today, id), []byte{1}); err != nil {
				return "", "", err
			}
		}
		last := &c.Line[len(c.Line)-1]
		last.Payments++
		if err := add(&last.Fees, fee); err != nil {
			return "", "", err
		}
		if err := k.count(ctx, func(t *Totals) { t.Waiting++ }); err != nil {
			return "", "", err
		}
		if err := k.place(ctx, r, &c); err != nil {
			return "", "", err
		}
		return id, "waits", k.growByItself(ctx, r, &c)
	}
	return "", "common", k.common(ctx, r, 1, authtypes.FeeCollectorName, fee)
}

func (k Keeper) common(ctx context.Context, r Rules, n uint64, from string, fees math.Int) error {
	if _, err := k.split(ctx, r, from, fees, math.ZeroInt()); err != nil {
		return err
	}
	return k.count(ctx, func(t *Totals) { t.Common += n })
}

// clearLine carries what waits, as far as there is room.
func (k Keeper) clearLine(ctx context.Context, r Rules, c *Carrier) error {
	var left []Waiting
	done := uint64(0)
	for _, w := range c.Line {
		n := min(w.Payments, c.Room)
		if n > 0 {
			fees := amount(w.Fees)
			some := fees.Mul(math.NewIntFromUint64(n)).Quo(math.NewIntFromUint64(w.Payments))
			if err := k.carried(ctx, r, c, n, ModuleName, some); err != nil {
				return err
			}
			done += n
			w.Payments, w.Fees = w.Payments-n, fees.Sub(some).String()
		}
		if w.Payments > 0 {
			left = append(left, w)
		} else if err := k.store.OpenKVStore(ctx).Delete(oldKey(w.Day, c.Id)); err != nil {
			return err
		}
	}
	c.Line = left
	if done == 0 {
		return nil
	}
	return k.count(ctx, func(t *Totals) { t.Waiting -= done; t.Carried += done })
}

// ---------- Growing by itself ----------

// Why a world does not grow by itself now.
const (
	holdOff     = "off"
	holdAlive   = "alive"
	holdGrowing = "growing"
	holdBiggest = "biggest"
	holdWaiting = "waiting"
	holdDeposit = "deposit"
)

// outlook is what growing a world would take and bring.
type outlook struct {
	next         mining.Round
	can          bool
	cost, helped math.Int
	worth        math.Int
	holds        string // empty: it can grow now
}

func (k Keeper) help(ctx context.Context, c Carrier, cost math.Int) math.Int {
	purse := k.bank.GetBalance(ctx, authtypes.NewModuleAddress(PurseName), dukat.Denom).Amount
	return math.MinInt(cost, math.MinInt(purse, amount(c.PurseCredit)))
}

func (k Keeper) look(ctx context.Context, r Rules, c Carrier, w mining.World) (o outlook, err error) {
	if o.next, o.cost, o.can, err = k.worlds.Next(ctx, w); err != nil {
		return o, err
	}
	o.helped, o.worth = k.help(ctx, c, o.cost), math.ZeroInt()
	at := c.Carried
	for _, l := range c.Line {
		o.worth = o.worth.Add(r.owners(at, l.Payments, amount(l.Fees)))
		at += l.Payments
	}
	switch {
	case !c.Automatic:
		o.holds = holdOff
	case w.Round != nil:
		o.holds = holdGrowing
	case !o.can:
		o.holds = holdBiggest
	case c.Room > 0 || !c.Settled:
		o.holds = holdAlive
	case o.worth.LT(o.cost) || len(c.Line) == 0:
		o.holds = holdWaiting
	case amount(c.Deposit).Add(o.helped).LT(o.cost):
		o.holds = holdDeposit
	}
	return o, nil
}

// growByItself opens a round as soon as the owner's part of the waiting fees covers its cost. Pip's purse gives back what this
// world has brought it, and the owner's deposit pays the rest.
func (k Keeper) growByItself(ctx context.Context, r Rules, c *Carrier) error {
	if !c.Automatic {
		return nil
	}
	w, err := k.worlds.Find(ctx, c.Id)
	if err != nil {
		return err
	}
	o, err := k.look(ctx, r, *c, w)
	if err != nil || o.holds != "" {
		return err
	}
	own := o.cost.Sub(o.helped)
	if err := k.move(ctx, PurseName, mining.ModuleName, o.helped); err != nil {
		return err
	}
	if err := k.move(ctx, ModuleName, mining.ModuleName, own); err != nil {
		return err
	}
	if err := add(&c.PurseCredit, o.helped.Neg()); err != nil {
		return err
	}
	if err := add(&c.Deposit, own.Neg()); err != nil {
		return err
	}
	if err := k.worlds.OpenFor(ctx, c.Id, authtypes.NewModuleAddress(ModuleName), o.helped); err != nil {
		return err
	}
	return k.place(ctx, r, c)
}

// ---------- What happens to worlds (mining.Carrier) ----------

func (k Keeper) Checked(ctx context.Context, w mining.World, generations uint64) error {
	r, err := k.GetRules(ctx)
	if err != nil {
		return err
	}
	c := Carrier{Id: w.Id}
	if _, err := k.load(ctx, idKey(carrierPrefix, w.Id), &c); err != nil {
		return err
	}
	if err := k.leave(ctx, &c); err != nil {
		return err
	}
	c.Level, c.Settled = mining.Size(w.Revision), false
	c.Room += generations
	if err := k.clearLine(ctx, r, &c); err != nil {
		return err
	}
	return k.place(ctx, r, &c)
}

func (k Keeper) Given(ctx context.Context, w mining.World) error {
	var c Carrier
	if found, err := k.load(ctx, idKey(carrierPrefix, w.Id), &c); err != nil || !found {
		return err
	}
	if err := k.pay(ctx, w.Owner, amount(c.Earned).Add(amount(c.Deposit))); err != nil {
		return err
	}
	c.Earned, c.Deposit, c.Automatic = "", "", false
	return k.keep(ctx, c)
}

func (k Keeper) pay(ctx context.Context, owner string, n math.Int) error {
	if n.IsZero() {
		return nil
	}
	return k.bank.SendCoinsFromModuleToAccount(ctx, ModuleName, sdk.MustAccAddressFromBech32(owner), coins(n))
}

func (k Keeper) Help(ctx context.Context, w mining.World, fee math.Int) (math.Int, error) {
	c, err := k.carrier(ctx, w.Id)
	if err != nil {
		return math.Int{}, err
	}
	helped := k.help(ctx, c, fee)
	if err := k.move(ctx, PurseName, mining.ModuleName, helped); err != nil {
		return helped, err
	}
	if err := add(&c.PurseCredit, helped.Neg()); err != nil {
		return helped, err
	}
	return helped, k.keep(ctx, c)
}

func (k Keeper) Opened(ctx context.Context, w mining.World) error { return k.again(ctx, w.Id) }

// again gives a world its right place after its round opened or closed.
func (k Keeper) again(ctx context.Context, id string) error {
	r, err := k.GetRules(ctx)
	if err != nil {
		return err
	}
	c, err := k.carrier(ctx, id)
	if err != nil {
		return err
	}
	return k.place(ctx, r, &c)
}

func (k Keeper) Closed(ctx context.Context, w mining.World, own, helped math.Int) error {
	c, err := k.carrier(ctx, w.Id)
	if err != nil {
		return err
	}
	if err := k.move(ctx, mining.ModuleName, PurseName, helped); err != nil {
		return err
	}
	if err := k.move(ctx, mining.ModuleName, ModuleName, own); err != nil {
		return err
	}
	if err := add(&c.PurseCredit, helped); err != nil {
		return err
	}
	// The deposit was paid back in full when the owner paused, so what comes later is simply theirs to collect.
	to := &c.Earned
	if c.Automatic {
		to = &c.Deposit
	}
	if err := add(to, own); err != nil {
		return err
	}
	if err := k.keep(ctx, c); err != nil {
		return err
	}
	return k.again(ctx, w.Id)
}

// ---------- Every block ----------

func (k Keeper) keys(ctx context.Context, from, to []byte, most int) (all [][]byte, err error) {
	it, err := k.store.OpenKVStore(ctx).Iterator(from, to)
	if err != nil {
		return nil, err
	}
	defer it.Close()
	for ; it.Valid() && len(all) < most; it.Next() {
		all = append(all, append([]byte{}, it.Key()...))
	}
	return all, nil
}

// BeginBlock moves worlds on that have used up what was checked, and lets go of fees that waited too long.
func (k Keeper) BeginBlock(ctx context.Context) error {
	r, err := k.GetRules(ctx)
	if err != nil {
		return err
	}
	if err := k.walk(ctx, r); err != nil {
		return err
	}
	return k.letGo(ctx, r)
}

func (k Keeper) walk(ctx context.Context, r Rules) error {
	all, err := k.keys(ctx, lifePrefix, storetypes.PrefixEndBytes(lifePrefix), 1_000)
	if err != nil {
		return err
	}
	for i, work := 0, uint64(0); i < len(all); i++ {
		id := string(all[i][len(lifePrefix):])
		c, err := k.carrier(ctx, id)
		if err != nil {
			return err
		}
		far := walkFar(c.Level)
		if work += mining.WalkWork(c.Level, far); i > 0 && work > walkWork {
			return nil // the others have their turn in the next block
		}
		if err := k.store.OpenKVStore(ctx).Delete(all[i]); err != nil {
			return err
		}
		w, err := k.worlds.Find(ctx, id)
		if err != nil {
			return err
		}
		if _, lanterns := w.RoundDue(); c.Room > 0 || c.Settled || w.Round != nil || lanterns {
			continue
		}
		alive, err := k.worlds.Walk(ctx, id, far)
		if err != nil {
			return err
		}
		if alive {
			c.Room = far
			if err := k.clearLine(ctx, r, &c); err != nil {
				return err
			}
		} else {
			c.Settled = true
			if _, _, can, err := k.worlds.Next(ctx, w); err != nil {
				return err
			} else if !can { // nothing to wait for any more
				for _, l := range c.Line {
					if err := k.release(ctx, r, id, l); err != nil {
						return err
					}
				}
				c.Line = nil
			}
			sdk.UnwrapSDKContext(ctx).EventManager().EmitEvent(sdk.NewEvent("world_settled",
				sdk.NewAttribute("world", id), sdk.NewAttribute("carried", fmt.Sprint(c.Carried))))
		}
		if err := k.place(ctx, r, &c); err != nil {
			return err
		}
		if err := k.growByItself(ctx, r, &c); err != nil {
			return err
		}
	}
	return nil
}

// walkFar is how many generations a living world of this size moves on at a time.
func walkFar(level uint32) uint64 { return uint64(walkSides * max(mining.Side(level), 64)) }

// release gives the fees of one day to the common world.
func (k Keeper) release(ctx context.Context, r Rules, id string, w Waiting) error {
	if err := k.store.OpenKVStore(ctx).Delete(oldKey(w.Day, id)); err != nil {
		return err
	}
	if err := k.common(ctx, r, w.Payments, ModuleName, amount(w.Fees)); err != nil {
		return err
	}
	return k.count(ctx, func(t *Totals) { t.Waiting -= w.Payments })
}

func (k Keeper) letGo(ctx context.Context, r Rules) error {
	today := uint64(sdk.UnwrapSDKContext(ctx).BlockTime().Unix() / day)
	if today <= uint64(r.WaitDays) {
		return nil
	}
	all, err := k.keys(ctx, oldPrefix, oldKey(today-uint64(r.WaitDays), ""), expirePerBlock)
	if err != nil {
		return err
	}
	for _, at := range all {
		came, id := binary.BigEndian.Uint64(at[len(oldPrefix):]), string(at[len(oldPrefix)+8:])
		c, err := k.carrier(ctx, id)
		if err != nil {
			return err
		}
		var left []Waiting
		for _, w := range c.Line {
			if w.Day != came {
				left = append(left, w)
				continue
			}
			if err := k.release(ctx, r, id, w); err != nil {
				return err
			}
		}
		c.Line = left
		if err := k.place(ctx, r, &c); err != nil {
			return err
		}
	}
	return nil
}
