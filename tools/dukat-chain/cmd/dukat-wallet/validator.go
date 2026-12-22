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

	edkey "github.com/cosmos/cosmos-sdk/crypto/keys/ed25519"
	sdk "github.com/cosmos/cosmos-sdk/types"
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
		// One millionth more, because shares of a validator that lost stake are rounded down.
		msgs = append(msgs, stakingtypes.NewMsgDelegate(from.String(), operator, sdk.NewCoin(dukat.Denom, missing.AddRaw(1))))
	}
	return append(msgs, slashingtypes.NewMsgUnjail(operator)), nil
}

// comeBackWords says what comeBack does.
func comeBackWords(msgs []sdk.Msg) string {
	if d, ok := msgs[0].(*stakingtypes.MsgDelegate); ok {
		return fmt.Sprintf("Stake the %s that your validator lost, and put it to work again", inDukaty(d.Amount.Amount))
	}
	return "Put your validator to work again"
}

// signerOn reads the public signing key from a card that "dukatd workshop identity" printed for this operator.
func signerOn(path string, who sdk.AccAddress) (string, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return "", err
	}
	var card struct{ Operator, Signer string }
	if json.Unmarshal(data, &card) != nil || card.Signer == "" {
		return "", errors.New("this file is no validator's card")
	}
	if operator, err := account(card.Operator); err != nil || !operator.Equals(who) {
		return "", errors.New("this card names another operator, so its key is not for your validator")
	}
	return card.Signer, nil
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
