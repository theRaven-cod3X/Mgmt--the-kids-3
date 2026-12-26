package main

import (
	"context"
	"errors"
	"fmt"
	"path/filepath"
	"time"

	"cosmossdk.io/math"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	sdk "github.com/cosmos/cosmos-sdk/types"
	"github.com/cosmos/cosmos-sdk/x/authz"
	"github.com/cosmos/cosmos-sdk/x/feegrant"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

// Each building in a city is a transaction (docs/CITY-ON-CHAIN.md). The player's wallet signs the first of a day. With it,
// it lets a new key hand in the steps of its cities, and nothing else, for one day. That key lies open in a folder of its
// own on this computer and holds no coins. The Cosmos SDK's own modules do all of this: authz lets the key act for the
// wallet, and feegrant lets the wallet pay the key's fees up to a limit.

const (
	mayorStays = 24 * time.Hour
	mayorFees  = 200_000 // the most that the key may spend on the network's fees, in micro-dukáty: 20 groše
	mayorLeast = 10_000  // with less left than this, the wallet signs again
)

var saves, execs = sdk.MsgTypeURL(&realm.MsgSaveCity{}), sdk.MsgTypeURL(&authz.MsgExec{})

func newMayors(dir string) *tables { return &tables{dir: filepath.Join(dir, "cities")} }

// appoint writes what a wallet signs to let a key hand in the steps of its cities.
func appoint(owner sdk.AccAddress, key string, until time.Time) ([]sdk.Msg, error) {
	who, err := account(key)
	if err != nil {
		return nil, err
	}
	until = until.UTC().Truncate(time.Second)
	acts, err := authz.NewMsgGrant(owner, who, authz.NewGenericAuthorization(saves), &until)
	if err != nil {
		return nil, err
	}
	fees, err := feegrant.NewAllowedMsgAllowance(&feegrant.BasicAllowance{SpendLimit: coinsOf(mayorFees), Expiration: &until}, []string{execs})
	if err != nil {
		return nil, err
	}
	pays, err := feegrant.NewMsgGrantAllowance(fees, owner, who)
	return []sdk.Msg{acts, pays}, err
}

func coinsOf(n int64) sdk.Coins { return sdk.NewCoins(sdk.NewInt64Coin(dukat.Denom, n)) }

// appoints says whether messages begin with what appoint writes, and with nothing that goes further.
func appoints(msgs []sdk.Msg) bool {
	if len(msgs) < 2 {
		return false
	}
	acts, ok1 := msgs[0].(*authz.MsgGrant)
	pays, ok2 := msgs[1].(*feegrant.MsgGrantAllowance)
	if !ok1 || !ok2 || acts.Grant.Authorization == nil || pays.Allowance == nil || acts.Grantee != pays.Grantee || acts.Granter != pays.Granter {
		return false
	}
	soon := func(t *time.Time) bool { return t != nil && time.Until(*t) <= mayorStays+time.Minute }
	may, ok := acts.Grant.Authorization.GetCachedValue().(*authz.GenericAuthorization)
	if !ok || may.Msg != saves || !soon(acts.Grant.Expiration) {
		return false
	}
	some, ok := pays.Allowance.GetCachedValue().(*feegrant.AllowedMsgAllowance)
	if !ok || len(some.AllowedMessages) != 1 || some.AllowedMessages[0] != execs || some.Allowance == nil {
		return false
	}
	fees, ok := some.Allowance.GetCachedValue().(*feegrant.BasicAllowance)
	return ok && soon(fees.Expiration) && !fees.SpendLimit.IsZero() && coinsOf(mayorFees).IsAllGTE(fees.SpendLimit)
}

func appointWords() string {
	// Keplr shows this as the memo, which holds 256 letters.
	return fmt.Sprintf("For one day, a key on this computer may hand in my cities' steps, %s each, and spend up to %s on network fees. Nothing else",
		inDukaty(math.NewInt(realm.CityFee)), inDukaty(math.NewInt(mayorFees)))
}

// mayor is the key on this computer that still acts for a wallet's cities, or nil.
func (t *tables) mayor(ctx context.Context, c *chain, owner sdk.AccAddress) (*secp256k1.PrivKey, error) {
	res, err := authz.NewQueryClient(c).GranterGrants(ctx, &authz.QueryGranterGrantsRequest{Granter: owner.String()})
	if err != nil {
		return nil, plain(err)
	}
	for _, g := range res.Grants {
		key := t.key(g.Grantee)
		if key == nil || g.Expiration == nil || time.Until(*g.Expiration) < time.Minute {
			continue
		}
		pays, err := feegrant.NewQueryClient(c).Allowance(ctx, &feegrant.QueryAllowanceRequest{Granter: g.Granter, Grantee: g.Grantee})
		if err != nil || pays.Allowance == nil || pays.Allowance.UnpackInterfaces(c.InterfaceRegistry) != nil || pays.Allowance.Allowance == nil {
			continue // used up
		}
		some, ok := pays.Allowance.Allowance.GetCachedValue().(*feegrant.AllowedMsgAllowance)
		if !ok || some.Allowance == nil {
			continue
		}
		if fees, ok := some.Allowance.GetCachedValue().(*feegrant.BasicAllowance); ok && fees.SpendLimit.AmountOf(dukat.Denom).GTE(math.NewInt(mayorLeast)) {
			return key, nil
		}
	}
	return nil, nil
}

// cityStep is what the page hands in without the wallet.
type cityStep struct {
	Planet uint32 `json:"planet"`
	Land   uint32 `json:"land"`
	Number uint32 `json:"number"`
	Log    []byte `json:"log"`
}

// handIn signs a step of a city with the key of the day, sends it and waits for its block. It answers {"ended": true} if there
// is no such key and the wallet has to sign, and {"refused": why} if the chain says no.
func (t *tables) handIn(ctx context.Context, c *chain, owner sdk.AccAddress, s cityStep) (any, error) {
	t.moves.Lock()
	defer t.moves.Unlock()
	ctx, stop := context.WithTimeout(ctx, moveTakes)
	defer stop()
	key, err := t.mayor(ctx, c, owner)
	if err != nil {
		return nil, err
	}
	if key == nil {
		return object{"ended": true}, nil
	}
	public := key.PubKey().(*secp256k1.PubKey)
	does := authz.NewMsgExec(sdk.AccAddress(public.Address()), []sdk.Msg{&realm.MsgSaveCity{Planet: s.Planet, Owner: owner.String(), Land: s.Land, Number: s.Number, Log: s.Log}})
	d, err := c.writeFor(ctx, public, owner, []sdk.Msg{&does})
	var no refusal
	if errors.As(err, &no) {
		return object{"refused": no.Error()}, nil
	}
	if err != nil {
		return nil, err
	}
	text, err := d.signBytes()
	if err != nil {
		return nil, err
	}
	signature, err := key.Sign(text)
	if err != nil {
		return nil, err
	}
	hash, err := c.send(d.Body, d.AuthInfo, signature)
	if err != nil {
		return nil, err
	}
	res, err := c.wait(ctx, hash)
	if res != nil && res.Code != 0 {
		return object{"refused": err.Error()}, nil
	}
	if err != nil {
		return nil, err
	}
	return object{"height": res.Height, "fee": d.Fee}, nil
}
