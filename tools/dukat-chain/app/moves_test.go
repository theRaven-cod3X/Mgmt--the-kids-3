package app

import (
	"encoding/binary"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/cosmos/cosmos-sdk/client/tx"
	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	sdk "github.com/cosmos/cosmos-sdk/types"
	"github.com/cosmos/cosmos-sdk/types/tx/signing"
	authsigning "github.com/cosmos/cosmos-sdk/x/auth/signing"
	authtypes "github.com/cosmos/cosmos-sdk/x/auth/types"
	banktypes "github.com/cosmos/cosmos-sdk/x/bank/types"

	abci "github.com/cometbft/cometbft/abci/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
)

// lanternPlayer plays a lantern game with a key that holds nothing.
type lanternPlayer struct {
	*chain
	who, key *secp256k1.PrivKey
	gas      int64 // what its moves have asked for
	memo     string
}

func (p *lanternPlayer) me() string { return account(p.who).String() }

func (p *lanternPlayer) game() mining.LanternGame {
	p.t.Helper()
	var got mining.QueryLanternGameResponse
	p.ask("/pip.mining.v1.Query/LanternGame", &mining.QueryLanternGameRequest{Player: p.me()}, &got)
	return got.Game
}

func (p *lanternPlayer) waiting() []mining.WaitingLantern {
	p.t.Helper()
	var got mining.QueryWaitingLanternsResponse
	p.ask("/pip.mining.v1.Query/WaitingLanterns", &mining.QueryWaitingLanternsRequest{}, &got)
	return got.Waiting
}

// signed is a transaction whose fee the game pays. later counts the sender's others in the same block.
func (p *lanternPlayer) signed(key *secp256k1.PrivKey, later, gas uint64, fee int64, msgs ...sdk.Msg) []byte {
	p.t.Helper()
	who := p.Accounts.GetAccount(p.ctx(), account(key))
	require.NotNil(p.t, who)
	b := p.TxConfig().NewTxBuilder()
	require.NoError(p.t, b.SetMsgs(msgs...))
	b.SetGasLimit(gas)
	b.SetMemo(p.memo)
	b.SetFeeAmount(sdk.NewCoins(sdk.NewInt64Coin(dukat.Denom, fee)))
	b.SetFeeGranter(authtypes.NewModuleAddress(mining.ModuleName))
	mode, at := signing.SignMode_SIGN_MODE_DIRECT, who.GetSequence()+later
	require.NoError(p.t, b.SetSignatures(signing.SignatureV2{PubKey: key.PubKey(), Data: &signing.SingleSignatureData{SignMode: mode}, Sequence: at}))
	sig, err := tx.SignWithPrivKey(p.ctx(), mode, authsigning.SignerData{Address: account(key).String(), ChainID: "dukat-workshop-test", AccountNumber: who.GetAccountNumber(), Sequence: at, PubKey: key.PubKey()}, b, key, p.TxConfig(), at)
	require.NoError(p.t, err)
	require.NoError(p.t, b.SetSignatures(sig))
	data, err := p.TxConfig().TxEncoder()(b.GetTx())
	require.NoError(p.t, err)
	return data
}

// asks is the gas and the fee of a move: what the chain names for it, and a fifth over the lowest price.
func asks(msg sdk.Msg) (uint64, int64) {
	gas := mining.MoveGas(msg)
	return gas, int64(gas)/1000 + int64(gas)/5000 + 2
}

func (p *lanternPlayer) paidByTheGame(key *secp256k1.PrivKey, msg sdk.Msg) *abci.ExecTxResult {
	p.t.Helper()
	gas, fee := asks(msg)
	return p.block(5*time.Second, nil, p.signed(key, 0, gas, fee, msg)).TxResults[0]
}

// move sends moves with the game's key, all in one block.
func (p *lanternPlayer) move(msgs ...sdk.Msg) []*abci.ExecTxResult {
	p.t.Helper()
	var all [][]byte
	for i, msg := range msgs {
		gas, fee := asks(msg)
		all = append(all, p.signed(p.key, uint64(i), gas, fee, msg))
	}
	res := p.block(5*time.Second, nil, all...).TxResults
	for _, r := range res {
		p.gas += r.GasUsed
	}
	return res
}

func (p *lanternPlayer) draw(squares ...int) *mining.MsgDrawLanterns {
	g := p.game()
	msg := &mining.MsgDrawLanterns{Sender: account(p.key).String(), Player: p.me(), Board: g.Board, Half: g.Half}
	for _, i := range squares {
		msg.Squares = binary.BigEndian.AppendUint16(msg.Squares, uint16(i))
	}
	return msg
}

func (p *lanternPlayer) decide(who string) *mining.MsgDecideLanterns {
	g := p.game()
	return &mining.MsgDecideLanterns{Sender: account(p.key).String(), Player: p.me(), Board: g.Board, Half: g.Half, Who: who}
}

func (p *lanternPlayer) grow() *mining.MsgGrowLanterns {
	return &mining.MsgGrowLanterns{Sender: account(p.key).String(), Player: p.me(), Board: p.game().Board}
}

// goodDraw finds three free squares that no lantern keeps closed, by asking the chain without changing it.
func (p *lanternPlayer) goodDraw() *mining.MsgDrawLanterns {
	for i := range 60 {
		msg := p.draw(i, i+1, i+2)
		ctx, _ := p.ctx().CacheContext()
		if _, err := p.MsgServiceRouter().Handler(msg)(ctx, msg); err == nil {
			return msg
		}
	}
	p.t.Fatal("no free squares")
	return nil
}

func lanternChain(t *testing.T) (*lanternPlayer, func(*secp256k1.PrivKey) *abci.ExecTxResult) {
	player := secp256k1.GenPrivKey()
	p := &lanternPlayer{chain: newChain(t, 1, give(account(player), 100)), who: player}
	return p, func(key *secp256k1.PrivKey) *abci.ExecTxResult {
		p.key = key
		return p.send(player, &mining.MsgOpenLanterns{Player: p.me(), Key: account(key).String(), Color: 2})
	}
}

func (c *chain) module(name string) int64 { return c.balance(authtypes.NewModuleAddress(name)) }

func TestEveryDecisionOfALanternGameIsATransaction(t *testing.T) {
	p, open := lanternChain(t)
	had := p.balance(account(p.who))
	require.Zero(t, open(secp256k1.GenPrivKey()).Code)
	opened := had - p.balance(account(p.who)) - sendFee
	require.Equal(t, "chance", p.game().Next, "nobody knows the world in the block of the first transaction")
	require.Zero(t, p.balance(account(p.key)))
	p.block(5*time.Second, nil)
	var seeds []uint32
	moves, id := 0, ""
	for board := range uint32(6) {
		for half := range uint32(2) {
			g := p.game()
			require.Equal(t, []any{"draw", board, half}, []any{g.Next, g.Board, g.Half})
			msg := p.draw()
			if board == 0 && half == 0 {
				msg = p.goodDraw()
			}
			require.Zero(t, p.move(msg)[0].Code)
			require.Equal(t, "chance", p.game().Next)
			require.Empty(t, p.waiting())
			// The next block rolls the chance before its transactions, so both answers fit into it.
			answers := p.move(p.decide("pip"), p.decide("beep"))
			for _, a := range answers {
				require.Zero(t, a.Code, a.Log)
				var data sdk.TxMsgData
				require.NoError(t, data.Unmarshal(a.Data))
				var said mining.MsgDecideLanternsResponse
				require.NoError(t, said.Unmarshal(data.MsgResponses[0].Value))
				seeds = append(seeds, said.Seed)
			}
			moves += 3
		}
		grown := p.move(p.grow())[0]
		require.Zero(t, grown.Code, grown.Log)
		var data sdk.TxMsgData
		require.NoError(t, data.Unmarshal(grown.Data))
		var said mining.MsgGrowLanternsResponse
		require.NoError(t, said.Unmarshal(data.MsgResponses[0].Value))
		id = said.Id
		moves++
	}
	require.Equal(t, 42, moves)
	different := map[uint32]bool{}
	for _, seed := range seeds {
		different[seed] = true
	}
	require.Len(t, different, 12, "each pair of answers has its own chance")
	t.Log("gas of all moves", p.gas)

	w := miners{p.chain, t}.world(id).World
	require.Equal(t, p.me(), w.Owner)
	require.Len(t, w.Lanterns.Rounds, 6)
	again := mining.Lanterns{World: w.Lanterns.World, Color: 2, Drawings: w.Lanterns.Drawings, Beep: w.Lanterns.Beep}
	_, _, err := again.Play()
	require.NoError(t, err)
	require.Equal(t, w.Lanterns.Rounds, again.Rounds, "anyone can play it again from what is on the chain")

	require.EqualValues(t, 270_000, opened)
	paid := had - p.balance(account(p.who)) - sendFee
	t.Log("paid in micro-dukáty", paid)
	require.Greater(t, paid, int64(210_000), "21 groše and the network's fees")
	require.Less(t, paid, opened, "the rest came back")
	require.Zero(t, p.module(mining.ModuleName), "nothing is left aside")
	require.Zero(t, p.game().Height)
}

func TestALanternGameRefusesToBeCheated(t *testing.T) {
	p, open := lanternChain(t)
	require.Zero(t, open(secp256k1.GenPrivKey()).Code)
	refused := func(why string, msg sdk.Msg) {
		t.Helper()
		before := p.game()
		res := p.move(msg)[0]
		require.NotZero(t, res.Code, why)
		after := p.game()
		before.Fees, after.Fees = "", ""
		require.Equal(t, before, after, why)
	}
	p.block(5*time.Second, nil)
	first := p.goodDraw()
	refused("Pip before the player", p.decide("pip"))
	refused("a growth out of turn", p.grow())
	refused("a square outside", p.draw(64))
	refused("a square twice", p.draw(3, 3))
	refused("too many squares", p.draw(upTo(35)...))
	refused("nothing at all", p.draw())
	other := *first
	other.Board = 1
	refused("another board", &other)
	stranger := *first
	stranger.Sender = account(p.operators[0]).String()
	require.NotZero(t, p.send(p.operators[0], &stranger).Code, "somebody else's move")
	require.NotZero(t, p.paidByTheGame(p.operators[0], &stranger).Code)

	// A drawing is final, and its chance comes only afterwards.
	require.Zero(t, p.move(first)[0].Code)
	p.block(5*time.Second, nil)
	second := *first
	refused("another drawing instead", &second)
	refused("Beep before Pip", p.decide("beep"))
	require.Len(t, p.waiting(), 1)
	require.Equal(t, mining.WaitingLantern{Player: p.me(), Who: "pip"}, p.waiting()[0])
	// A sender who lets the answer fail learns nothing new: it is the same one the next time, whoever sends it.
	seed := p.game().Drawings[0].Seed
	require.NotZero(t, seed)
	require.NotZero(t, p.block(5*time.Second, nil, p.signed(p.key, 0, 80_000, 100, p.decide("pip"))).TxResults[0].Code, "out of gas")
	require.Equal(t, seed, p.game().Drawings[0].Seed)
	pip := p.decide("pip")
	pip.Sender = account(p.operators[0]).String()

	// A stranger may send an answer too, but none that fails at the cost of the game.
	fees := p.game().Fees
	gas, fee := asks(pip)
	for why, asked := range map[string]uint64{"too little gas": 80_000, "a little too little": gas - 1, "more than a block has": 10 * gas} {
		require.NotZero(t, p.block(5*time.Second, nil, p.signed(p.operators[0], 0, asked, int64(asked)/1000+1, pip)).TxResults[0].Code, why)
	}
	bare := len(p.signed(p.operators[0], 0, gas, fee, pip))
	t.Log("an answer has", bare, "bytes")
	p.memo = strings.Repeat("x", mostMoveSize-bare)
	require.NotZero(t, p.paidByTheGame(p.operators[0], pip).Code, "a memo that uses up the gas")
	require.Equal(t, fees, p.game().Fees)
	p.memo = p.memo[:len(p.memo)-3] // its own field takes three bytes. This is the longest that a game pays for
	require.Zero(t, p.paidByTheGame(p.operators[0], pip).Code, "a validator's computer sends it, and the game pays")
	p.memo = ""
	refused("Pip twice", p.decide("pip"))
	require.Equal(t, "beep", p.waiting()[0].Who)

	// The key can do nothing but moves, and the game's coins pay for nothing else.
	fees = p.game().Fees
	for why, msg := range map[string]sdk.Msg{
		"a transfer": banktypes.NewMsgSend(account(p.key), account(p.operators[0]), sdk.NewCoins(sdk.NewInt64Coin(dukat.Denom, 1))), "another game": &mining.MsgOpenLanterns{Player: account(p.key).String(), Color: 1},
	} {
		require.NotZero(t, p.block(5*time.Second, nil, p.signed(p.key, 0, 200_000, 240, msg)).TxResults[0].Code, why)
	}
	require.NotZero(t, p.block(5*time.Second, nil, p.signed(p.key, 0, 200_000, 20_001, p.decide("beep"))).TxResults[0].Code, "a fee that is too high")
	require.NotZero(t, p.block(5*time.Second, nil, p.signed(p.key, 0, 400_000, 500, p.decide("beep"), p.decide("beep"))).TxResults[0].Code, "two moves in one")
	require.Equal(t, fees, p.game().Fees)

	require.NotZero(t, open(p.key).Code, "a key is for one game")
	had := p.balance(account(p.who))
	aside := p.module(mining.ModuleName)
	require.Zero(t, p.send(p.who, &mining.MsgLeaveLanterns{Sender: p.me(), Player: p.me()}).Code)
	require.Equal(t, had+aside-sendFee, p.balance(account(p.who)), "what the boards have not cost comes back")
	require.Empty(t, p.waiting())
	require.NotZero(t, p.move(&mining.MsgDecideLanterns{Sender: account(p.key).String(), Player: p.me(), Who: "beep"})[0].Code)

	// A new game ends the one before it, and pays back what is left of that.
	require.Zero(t, open(secp256k1.GenPrivKey()).Code)
	aside = p.module(mining.ModuleName)
	require.Zero(t, open(secp256k1.GenPrivKey()).Code)
	require.Equal(t, aside, p.module(mining.ModuleName))
}

func upTo(n int) (all []int) {
	for i := range n {
		all = append(all, i)
	}
	return all
}
