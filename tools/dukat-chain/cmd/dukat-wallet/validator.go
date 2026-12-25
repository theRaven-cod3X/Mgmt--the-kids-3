package main

import (
	"context"
	"crypto/ed25519"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"strings"
	"time"

	"cosmossdk.io/math"

	edkey "github.com/cosmos/cosmos-sdk/crypto/keys/ed25519"
	sdk "github.com/cosmos/cosmos-sdk/types"
	banktypes "github.com/cosmos/cosmos-sdk/x/bank/types"
	slashingtypes "github.com/cosmos/cosmos-sdk/x/slashing/types"
	stakingtypes "github.com/cosmos/cosmos-sdk/x/staking/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

// jail says why a validator does not sign blocks, and when it may again.
type jail struct {
	forGood bool // it signed two different blocks
	until   time.Time
}

// licensed is false while the jail has no end of its own: the chain holds a validator without a licence until
// the year 9999 (../../dukat/licences.go).
func (j jail) licensed() bool { return j.until.Year() < 9999 }

func (j jail) String() string {
	switch {
	case j.forGood:
		return "out for good: it signed two different blocks"
	case !j.licensed():
		return "out: it has no licence now"
	case j.until.Unix() <= 0: // the chain sets no time when the bond is gone
		return fmt.Sprintf("out: it needs %d DUKT of its operator's own, and has less. It may return as soon as they are there", bond)
	}
	return "out for staying away. It may return from " + j.until.Local().Format("2 January 2006, 15:04")
}

func (c *chain) jailOf(ctx context.Context, v stakingtypes.Validator) (jail, error) {
	if err := v.UnpackInterfaces(c.InterfaceRegistry); err != nil {
		return jail{}, err
	}
	signer, err := v.GetConsAddr()
	if err != nil {
		return jail{}, err
	}
	res, err := slashingtypes.NewQueryClient(c).SigningInfo(ctx, &slashingtypes.QuerySigningInfoRequest{ConsAddress: sdk.ConsAddress(signer).String()})
	if err != nil {
		return jail{}, plain(err)
	}
	return jail{res.ValSigningInfo.Tombstoned, res.ValSigningInfo.JailedUntil}, nil
}

// comeBack puts an operator's validator to work again after it stayed away. Every such jail takes a little of the
// stake, and the chain lets nobody back with less than the full bond, so what is missing is staked first.
func (c *chain) comeBack(ctx context.Context, from sdk.AccAddress) ([]sdk.Msg, error) {
	operator, staking := sdk.ValAddress(from).String(), stakingtypes.NewQueryClient(c)
	res, err := staking.Validator(ctx, &stakingtypes.QueryValidatorRequest{ValidatorAddr: operator})
	if err != nil {
		if strings.Contains(err.Error(), "not found") {
			return nil, errors.New("this wallet runs no validator")
		}
		return nil, plain(err)
	}
	v := res.Validator
	if !v.Jailed {
		return nil, errors.New("this validator is not in jail. If it signs no blocks, look at the node itself")
	}
	j, err := c.jailOf(ctx, v)
	if err != nil {
		return nil, err
	}
	status, err := c.Client.Status(ctx)
	if err != nil {
		return nil, errors.New("the node does not answer")
	}
	switch {
	case j.forGood:
		return nil, errors.New("this validator signed two different blocks. Its key and its licence are gone for good")
	case !j.licensed():
		return nil, errors.New("this validator has no licence now. The Assembly decides whether it gets one again")
	case status.SyncInfo.CatchingUp:
		return nil, errors.New("the node is still catching up. Come back when it has every block, or the validator is away again at once")
	case status.SyncInfo.LatestBlockTime.Before(j.until):
		return nil, fmt.Errorf("too early. This validator may return from %s", j.until.Local().Format("2 January 2006, 15:04"))
	}
	own := sdk.NewInt64Coin(dukat.Denom, 0)
	if d, err := staking.Delegation(ctx, &stakingtypes.QueryDelegationRequest{DelegatorAddr: from.String(), ValidatorAddr: operator}); err == nil {
		own = d.DelegationResponse.Balance
	} else if !strings.Contains(err.Error(), "not found") {
		return nil, plain(err)
	}
	var msgs []sdk.Msg
	if missing := v.MinSelfDelegation.Sub(own.Amount); missing.IsPositive() {
		free, err := banktypes.NewQueryClient(c).Balance(ctx, &banktypes.QueryBalanceRequest{Address: from.String(), Denom: dukat.Denom})
		if err != nil {
			return nil, plain(err)
		}
		if free.Balance.Amount.LTE(missing) {
			return nil, fmt.Errorf("your validator lacks %s of your own stake, and this wallet has %s free", inDukaty(missing), inDukaty(free.Balance.Amount))
		}
		// One millionth more, because shares of a validator that lost stake are rounded down.
		msgs = append(msgs, stakingtypes.NewMsgDelegate(from.String(), operator, sdk.NewCoin(dukat.Denom, missing.AddRaw(1))))
	}
	return append(msgs, slashingtypes.NewMsgUnjail(operator)), nil
}

// bondKept looks for a message that takes an operator's own stake below what the chain asks of its validator. The
// chain puts such a validator out in the same block. The last one that signs may not do that, because no block would
// ever follow. For the others it gives a warning.
func (c *chain) bondKept(ctx context.Context, from sdk.AccAddress, msgs []sdk.Msg) (string, error) {
	operator, leaves := sdk.ValAddress(from).String(), math.ZeroInt()
	for _, msg := range msgs {
		switch m := msg.(type) {
		case *stakingtypes.MsgUndelegate:
			if m.ValidatorAddress == operator {
				leaves = leaves.Add(m.Amount.Amount)
			}
		case *stakingtypes.MsgBeginRedelegate:
			if m.ValidatorSrcAddress == operator {
				leaves = leaves.Add(m.Amount.Amount)
			}
		}
	}
	if !leaves.IsPositive() {
		return "", nil
	}
	staking := stakingtypes.NewQueryClient(c)
	all, err := staking.Validators(ctx, &stakingtypes.QueryValidatorsRequest{Status: stakingtypes.BondStatusBonded})
	if err != nil {
		return "", plain(err)
	}
	var mine *stakingtypes.Validator
	for i := range all.Validators {
		if all.Validators[i].OperatorAddress == operator {
			mine = &all.Validators[i]
		}
	}
	if mine == nil { // it signs nothing anyway
		return "", nil
	}
	own, err := staking.Delegation(ctx, &stakingtypes.QueryDelegationRequest{DelegatorAddr: from.String(), ValidatorAddr: operator})
	if err != nil {
		return "", plain(err)
	}
	return bondWarning(own.DelegationResponse.Balance.Amount.Sub(leaves), mine.MinSelfDelegation, len(all.Validators) == 1)
}

func bondWarning(left, needed math.Int, last bool) (string, error) {
	switch {
	case !left.LT(needed):
		return "", nil
	case last:
		return "", fmt.Errorf("your validator is the only one that signs, and it needs %s of your own. With less, the chain would stop for good", inDukaty(needed))
	}
	return fmt.Sprintf("This puts your validator out: it needs %s of your own, and signs nothing with less", inDukaty(needed)), nil
}

// comeBackWords says what comeBack does.
func comeBackWords(msgs []sdk.Msg) string {
	if d, ok := msgs[0].(*stakingtypes.MsgDelegate); ok {
		return fmt.Sprintf("Stake the %s that your validator lacks, and put it to work again", inDukaty(d.Amount.Amount))
	}
	return "Put your validator to work again"
}

type card struct{ Name, Operator, Signer string }

// cardOf reads a card that "dukatd workshop identity" printed for this operator.
func cardOf(path string, who sdk.AccAddress) (card, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return card{}, err
	}
	var c card
	if json.Unmarshal(data, &c) != nil || c.Signer == "" {
		return card{}, errors.New("this file is no validator's card")
	}
	if operator, err := account(c.Operator); err != nil || !operator.Equals(who) {
		return card{}, errors.New("this card names another operator, so its key is not for your validator")
	}
	return c, nil
}

// signerOn reads the public signing key from such a card.
func signerOn(path string, who sdk.AccAddress) (string, error) {
	c, err := cardOf(path, who)
	return c.Signer, err
}

// newKey gives an operator's validator another key to sign blocks with. The chain sees to the rest: nobody else may
// use the key, it changes once in 21 days, and a lie told with the old key is still punished.
func newKey(from sdk.AccAddress, signer string) (sdk.Msg, error) {
	key, err := base64.StdEncoding.DecodeString(signer)
	if err != nil || len(key) != ed25519.PublicKeySize {
		return nil, errors.New("this is not the public half of a signing key")
	}
	return stakingtypes.NewMsgRotateConsPubKey(sdk.ValAddress(from).String(), &edkey.PubKey{Key: key})
}

// ---------- joining, and moving between validators ----------

const (
	// bond is what the Charter asks of a validator's own stake. pocketMoney pays the newcomer's first fees.
	bond        = 1_000
	pocketMoney = 1
	// most is the highest commission the chain accepts, in percent.
	most = 10
	// termYears is how long a licence runs if no other validator's licence says when the term ends.
	termYears = 3
)

func move(from sdk.AccAddress, in intent) (sdk.Msg, error) {
	n, err := amount(in.Amount)
	if err != nil {
		return nil, err
	}
	for _, v := range []string{in.From, in.Validator} {
		if _, err := sdk.ValAddressFromBech32(v); err != nil {
			return nil, errors.New("choose a validator")
		}
	}
	if in.From == in.Validator {
		return nil, errors.New("this is the same validator")
	}
	return stakingtypes.NewMsgBeginRedelegate(from.String(), in.From, in.Validator, n), nil
}

// createValidator makes this wallet the operator of a new validator. The chain checks the licence itself.
func createValidator(from sdk.AccAddress, in intent) (sdk.Msg, error) {
	key, err := base64.StdEncoding.DecodeString(in.Signer)
	if err != nil || len(key) != ed25519.PublicKeySize {
		return nil, errors.New("this is not the public half of a signing key")
	}
	n, err := amount(in.Amount)
	if err != nil {
		return nil, err
	}
	if n.Amount.LT(math.NewInt(bond * millionth)) {
		return nil, fmt.Errorf("a validator stakes at least %d DUKT of its own", bond)
	}
	keeps, err := math.LegacyNewDecFromStr(strings.TrimSpace(in.Keeps))
	if err != nil || keeps.IsNegative() || keeps.GT(math.LegacyNewDec(most)) {
		return nil, fmt.Errorf("a validator keeps 0 to %d percent of the pay", most)
	}
	if strings.TrimSpace(in.Name) == "" {
		return nil, errors.New("a validator needs a name")
	}
	limit := math.LegacyNewDecWithPrec(most, 2)
	return stakingtypes.NewMsgCreateValidator(sdk.ValAddress(from).String(), &edkey.PubKey{Key: key}, n,
		stakingtypes.Description{Moniker: strings.TrimSpace(in.Name)},
		stakingtypes.NewCommissionRates(keeps.QuoInt64(100), limit, math.LegacyNewDecWithPrec(1, 2)), math.NewInt(bond*millionth))
}

// readyToLetIn asks the chain what a proposal has to do before somebody can run a validator.
func (c *chain) readyToLetIn(ctx context.Context, p *proposal) error {
	who, err := account(p.Who)
	if err != nil {
		return err
	}
	var is struct{ Weight *uint64 }
	if err := c.ask(ctx, membersCode, object{"member": object{"addr": who.String()}}, &is); err != nil {
		return err
	}
	p.member = is.Weight != nil
	status, err := c.Client.Status(ctx)
	if err != nil {
		return errors.New("the node does not answer")
	}
	now := status.SyncInfo.LatestBlockTime
	all, err := dukat.NewQueryClient(c).Licences(ctx, &dukat.QueryLicencesRequest{})
	if err != nil {
		return plain(err)
	}
	p.until = now.AddDate(termYears, 0, 0).Unix()
	last := int64(0) // everybody's licence ends with the term
	for _, l := range all.Licences {
		if l.Operator == sdk.ValAddress(who).String() && !l.Revoked && l.Until > now.Unix() {
			return errors.New("this wallet may run a validator already")
		}
		last = max(last, l.Until)
	}
	if last > now.AddDate(0, 1, 0).Unix() {
		p.until = last
	}
	return nil
}

// letIn writes the next decision that brings somebody closer to a validator. The chain gives a licence only to a
// member of 30 days, so a stranger becomes a member first. The talk and the vote about the licence last longer than
// that, so it can be proposed as soon as they are one. With it come the test coins for the stake, if wanted.
func (p *proposal) letIn() ([]object, error) {
	who, err := account(p.Who)
	if err != nil {
		return nil, err
	}
	if !p.member {
		return []object{{"update_members": object{"add": []string{who.String()}, "remove": []string{}}}}, nil
	}
	do := []object{{"grant_licence": object{"operator": sdk.ValAddress(who).String(), "until": p.until}}}
	if p.Amount == "" {
		return do, nil
	}
	n, err := amount(p.Amount)
	if err != nil {
		return nil, err
	}
	return append(do, object{"spend": object{"to": who.String(), "amount": object{"denom": n.Denom, "amount": n.Amount.String()}}}), nil
}

// letAllIn writes one proposal that brings several people the same step closer to a validator, so that one vote is
// enough for all of them.
func (p *program) letAllIn(ctx context.Context, names []string) (string, error) {
	c, err := dial(ctx, p.node)
	if err != nil {
		return "", err
	}
	var all []object
	members, seen := 0, map[string]bool{}
	for _, name := range names {
		who, err := find(p.dir, name)
		if err != nil {
			return "", err
		}
		if seen[who.String()] {
			return "", fmt.Errorf("%s is named twice", name)
		}
		seen[who.String()] = true
		one := proposal{Who: who.String(), Amount: fmt.Sprint(bond + pocketMoney)}
		if err := c.readyToLetIn(ctx, &one); err != nil {
			return "", fmt.Errorf("%s: %w", name, err)
		}
		if one.member {
			members++
		}
		does, err := one.letIn()
		if err != nil {
			return "", err
		}
		all = append(all, does...)
	}
	if members != 0 && members != len(names) {
		return "", errors.New("some of them are members and some are not. Propose the others first, and these on their own")
	}
	text, err := json.Marshal(all)
	return string(text), err
}

// publicText writes a public signing key the way it stands on a card.
func publicText(key []byte) string { return base64.StdEncoding.EncodeToString(key) }
