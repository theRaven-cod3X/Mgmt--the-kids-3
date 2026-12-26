package main

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"cosmossdk.io/math"

	sdk "github.com/cosmos/cosmos-sdk/types"
	banktypes "github.com/cosmos/cosmos-sdk/x/bank/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

// founderPart is how much of a gift goes to the Founder, in percent. The treasury gets the rest.
const founderPart = 20

const treasuryName, founderName = "the treasury", "the Founder"

type giving struct {
	Founder  string `json:"founder"`
	Timelock string `json:"timelock"`
}

func (c *chain) giving(ctx context.Context) (g giving, err error) {
	return g, c.ask(ctx, assemblyCode, object{"config": object{}}, &g)
}

// split shares a gift. What does not divide stays with the treasury.
func (g giving) split(n math.Int) (treasury, founder math.Int) {
	founder = n.MulRaw(founderPart).QuoRaw(100)
	return n.Sub(founder), founder
}

// gift is one message that pays both, so neither part can go without the other.
func (g giving) gift(from sdk.AccAddress, n sdk.Coin) (sdk.Msg, error) {
	treasury, founder := g.split(n.Amount)
	if !founder.IsPositive() {
		return nil, errors.New("this is too little to share")
	}
	out := func(to string, part math.Int) banktypes.Output {
		return banktypes.Output{Address: to, Coins: sdk.NewCoins(sdk.NewCoin(dukat.Denom, part))}
	}
	return banktypes.NewMsgMultiSend(banktypes.NewInput(from, sdk.NewCoins(n)), []banktypes.Output{out(g.Timelock, treasury), out(g.Founder, founder)}), nil
}

// tellShared says who gets what from a payment to several.
func (n validatorNames) tellShared(m *banktypes.MsgMultiSend, me string) string {
	var parts []string
	giver := len(m.Inputs) == 1 && m.Inputs[0].Address == me
	for _, out := range m.Outputs {
		some := inDukaty(out.Coins.AmountOf(dukat.Denom))
		if out.Address == me && !giver && len(m.Inputs) == 1 {
			return fmt.Sprintf("Receive %s from %s", some, m.Inputs[0].Address)
		}
		parts = append(parts, some+" to "+n.of(out.Address))
	}
	return "Give " + strings.Join(parts, " and ")
}
