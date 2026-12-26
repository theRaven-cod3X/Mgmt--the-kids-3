package main

import (
	"context"
	"encoding/hex"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"cosmossdk.io/math"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	sdk "github.com/cosmos/cosmos-sdk/types"
	txtypes "github.com/cosmos/cosmos-sdk/types/tx"
	"github.com/cosmos/cosmos-sdk/types/tx/signing"
	authtypes "github.com/cosmos/cosmos-sdk/x/auth/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
)

// The lantern game on the chain (../../mining/moves.go). The player's wallet signs once, to begin a game. That
// transaction names a new key, which lies open in a folder of its own on this computer and signs the moves. It holds no
// coins, and the chain lets it do nothing but the moves of its game. What the game set aside pays their fees.

const (
	keptGameKeys = 30 * 24 * time.Hour
	blockLook    = 250 * time.Millisecond
	moveTakes    = 75 * time.Second
	mostTries    = 4 // of one move that the chain does not take
)

// tables are the lantern games that are played from this computer.
type tables struct {
	dir   string
	moves sync.Mutex // one move after the other
}

func newTables(dir string) *tables { return &tables{dir: filepath.Join(dir, "games")} }

// newKey makes the key for a game that is about to begin, and gives its address. Keys of games long past go away.
func (t *tables) newKey() (string, error) {
	if err := os.MkdirAll(t.dir, 0o700); err != nil {
		return "", err
	}
	if old, err := os.ReadDir(t.dir); err == nil {
		for _, f := range old {
			if info, err := f.Info(); err == nil && strings.HasSuffix(f.Name(), ".key") && time.Since(info.ModTime()) > keptGameKeys {
				_ = os.Remove(filepath.Join(t.dir, f.Name()))
			}
		}
	}
	key := secp256k1.GenPrivKey()
	who := sdk.AccAddress(key.PubKey().Address()).String()
	return who, os.WriteFile(t.file(who), []byte(hex.EncodeToString(key.Bytes())), 0o600)
}

func (t *tables) file(who string) string { return filepath.Join(t.dir, who+".key") }

// key finds the key of a game, or nil if it is not on this computer.
func (t *tables) key(address string) *secp256k1.PrivKey {
	if t == nil {
		return nil
	}
	if _, err := account(address); err != nil { // so it is no path either
		return nil
	}
	text, err := os.ReadFile(t.file(address))
	if err != nil {
		return nil
	}
	data, err := hex.DecodeString(string(text))
	if err != nil || len(data) != secp256k1.PrivKeySize {
		return nil
	}
	return &secp256k1.PrivKey{Key: data}
}

// lanternMove is what the player does in an open game.
type lanternMove struct {
	Do      string `json:"do"` // draw or grow. Without either, nothing is sent
	Board   uint32 `json:"board"`
	Half    uint32 `json:"half"`
	Squares []byte `json:"squares"`
}

// begunGame is the open lantern game of a player.
type begunGame struct {
	Number uint32          `json:"number"`
	Beep   mining.BeepsWay `json:"beep"`
	Color  uint32          `json:"color"`
	Board  uint32          `json:"board"`
	Half   uint32          `json:"half"`
	Next   string          `json:"next"` // chance, draw, pip, beep or grow
	// What was drawn so far, with the seeds of Pip's and Beep's answers. Whoever has them can play the game again.
	Drawings []lanternDrawing `json:"drawings"`
	// A round on a wide board of a world that is there: which one, where in it the squares of the round lie, as the piece of
	// 256 by 256 in their top left corner, its lanterns, and the squares as they are, written as the chain keeps them.
	On     string   `json:"on,omitempty"`
	East   uint32   `json:"east,omitempty"`
	South  uint32   `json:"south,omitempty"`
	Lamps  []uint32 `json:"lamps,omitempty"`
	Cells  []byte   `json:"cells,omitempty"`
	Lit    []uint32 `json:"lit,omitempty"`   // whose life reached each lantern: 0 nobody yet, 1 the player, 2 Pip, 3 Beep
	Aside  string   `json:"aside"`           // for boards and fees
	Price  string   `json:"price"`           // of the next board, or nothing
	Here   bool     `json:"here"`            // is its key on this computer?
	Height int64    `json:"height"`          // the block it began in
	World  string   `json:"world,omitempty"` // after the last board: what it became
}

type lanternDrawing struct {
	Drawn    []byte `json:"drawn"`
	Added    []byte `json:"added"`
	Seed     uint32 `json:"seed"`
	HalfSeed uint32 `json:"halfSeed"`
}

func (c *chain) openLanterns(ctx context.Context, player sdk.AccAddress) (*mining.LanternGame, error) {
	res, err := mining.NewQueryClient(c).LanternGame(ctx, &mining.QueryLanternGameRequest{Player: player.String()})
	if err != nil {
		return nil, plain(err)
	}
	if res.Game.Height == 0 {
		return nil, nil
	}
	return &res.Game, nil
}

func (t *tables) view(g *mining.LanternGame) *begunGame {
	if g == nil || g.Next == "chance" && len(g.Drawings) == 0 {
		return nil // the next block chooses its world, or where in it the round is played
	}
	v := &begunGame{Number: g.World, Beep: g.Beep, Color: g.Color, Board: g.Board, Half: g.Half, Next: g.Next, Drawings: []lanternDrawing{}, Height: g.Height, Here: t.key(g.Key) != nil}
	aside, fees := math.ZeroInt(), math.ZeroInt()
	if n, ok := math.NewIntFromString(g.Aside); ok {
		aside = n
	}
	if n, ok := math.NewIntFromString(g.Fees); ok {
		fees = n
	}
	v.Aside = inDukaty(aside.Add(fees))
	if g.On != "" {
		v.On, v.East, v.South, v.Lamps, v.Cells = g.On, g.Place&0xffff, g.Place>>16, g.Lamps, g.Squares
		for _, by := range g.Lit {
			v.Lit = append(v.Lit, uint32(by))
		}
	} else if price := mining.LanternPrice(g.Board + 1); price > 0 {
		v.Price = inDukaty(math.NewInt(price))
	}
	for _, d := range g.Drawings {
		v.Drawings = append(v.Drawings, lanternDrawing{d.Drawn, d.Added, d.Seed, d.HalfSeed})
	}
	return v
}

func pause(ctx context.Context, long time.Duration) error {
	select {
	case <-ctx.Done():
		return errors.New("no new block came in time. Your game waits on the chain. Try again in a moment")
	case <-time.After(long):
		return nil
	}
}

// play makes a move, if there is one, and everything that follows from it by itself: after a drawing, the answers of Pip
// and of Beep, which it sends behind the page's back. It looks at the game first, so a move that was sent already is not sent again, and an answer that somebody else has sent
// counts.
func (t *tables) play(ctx context.Context, c *chain, player sdk.AccAddress, m lanternMove) (*begunGame, error) {
	t.moves.Lock()
	defer t.moves.Unlock()
	ctx, stop := context.WithTimeout(ctx, moveTakes)
	defer stop()
	refused := 0
	for {
		g, err := c.openLanterns(ctx, player)
		if err != nil {
			return nil, err
		}
		if g == nil {
			return nil, errors.New("this wallet has no open game on the chain")
		}
		if m.Do == "draw" && g.Next == "pip" && g.Board == m.Board && g.Half == m.Half {
			// The chance is known, and so is what Pip and Beep will answer. The page shows it already, while they do.
			go func() { _, _ = t.play(context.WithoutCancel(ctx), c, player, lanternMove{}) }()
			return t.view(g), nil
		}
		msgs, done, err := following(g, player.String(), m)
		if err != nil {
			return nil, err
		}
		if done {
			return t.view(g), nil
		}
		if len(msgs) == 0 { // the next block gives the chance
			if err := pause(ctx, blockLook); err != nil {
				return nil, err
			}
			continue
		}
		key := t.key(g.Key)
		if key == nil {
			return nil, errors.New("this game was begun on another computer, and its key is there. Play on there, or end it and begin a new one here")
		}
		res, err := c.moves(ctx, key.PubKey().(*secp256k1.PubKey), func(d *draft) ([]byte, error) {
			text, err := d.signBytes()
			if err != nil {
				return nil, err
			}
			return key.Sign(text)
		}, msgs)
		if err != nil {
			// Perhaps somebody else's answer came first. Then the next look finds another move.
			if refused++; refused >= mostTries || ctx.Err() != nil {
				return nil, err
			}
			if err := pause(ctx, time.Second); err != nil {
				return nil, err
			}
			continue
		}
		if grow, ok := msgs[0].(*mining.MsgGrowLanterns); ok {
			out := object{}
			if err := c.answered(res, out); err != nil {
				return nil, err
			}
			if id, ok := out["world"].(string); ok && id != "" { // the last board: the game is over
				_ = os.Remove(t.file(g.Key))
				return &begunGame{Number: g.World, Beep: g.Beep, Color: g.Color, Board: grow.Board, Half: 1, Drawings: []lanternDrawing{}, World: id}, nil
			}
		}
	}
}

// following says what is to be sent now so that the player's move and what follows from it are done.
func following(g *mining.LanternGame, player string, m lanternMove) (msgs []sdk.Msg, done bool, err error) {
	decide := func(who string) sdk.Msg {
		return &mining.MsgDecideLanterns{Sender: g.Key, Player: player, Board: g.Board, Half: g.Half, Who: who}
	}
	past := g.Board > m.Board || g.Board == m.Board && g.Half > m.Half
	here := g.Board == m.Board && g.Half == m.Half
	switch g.Next {
	case "chance":
		return nil, false, nil
	case "pip":
		return []sdk.Msg{decide("pip"), decide("beep")}, false, nil
	case "beep":
		return []sdk.Msg{decide("beep")}, false, nil
	}
	switch {
	case m.Do == "":
		return nil, true, nil
	case m.Do == "draw" && here && g.Next == "draw":
		return []sdk.Msg{&mining.MsgDrawLanterns{Sender: g.Key, Player: player, Board: m.Board, Half: m.Half, Squares: m.Squares}}, false, nil
	case m.Do == "draw" && (past || here):
		return nil, true, nil
	case m.Do == "grow" && g.Board == m.Board && g.Next == "grow":
		return []sdk.Msg{&mining.MsgGrowLanterns{Sender: g.Key, Player: player, Board: m.Board}}, false, nil
	case m.Do == "grow" && g.Board > m.Board:
		return nil, true, nil
	}
	return nil, false, fmt.Errorf("the game on the chain is at another place: board %d", g.Board+1)
}

// moves signs moves, sends them one behind the other, and waits for the last. Their game pays the fees, whoever signs.
func (c *chain) moves(ctx context.Context, public *secp256k1.PubKey, sign func(*draft) ([]byte, error), msgs []sdk.Msg) (res *sdk.TxResponse, err error) {
	from := sdk.AccAddress(public.Address())
	number, sequence, err := c.AccountRetriever.GetAccountNumberSequence(c.WithCmdContext(ctx), from)
	if err != nil {
		return nil, plain(err)
	}
	price, err := c.gasPrice(ctx)
	if err != nil {
		return nil, plain(err)
	}
	var sent []string
	for i, msg := range msgs {
		b := c.TxConfig.NewTxBuilder()
		if err := b.SetMsgs(msg); err != nil {
			return nil, err
		}
		gas := mining.MoveGas(msg)
		b.SetGasLimit(gas)
		// The price can rise by an eighth in each block.
		b.SetFeeAmount(sdk.NewCoins(sdk.NewCoin(dukat.Denom, price.MulRaw(5).QuoRaw(4).Mul(math.NewIntFromUint64(gas)).QuoRaw(millionth).AddRaw(1))))
		b.SetFeeGranter(authtypes.NewModuleAddress(mining.ModuleName))
		if err := b.SetSignatures(signing.SignatureV2{PubKey: public, Sequence: sequence + uint64(i), Data: &signing.SingleSignatureData{SignMode: signing.SignMode_SIGN_MODE_DIRECT}}); err != nil {
			return nil, err
		}
		data, err := c.TxConfig.TxEncoder()(b.GetTx())
		if err != nil {
			return nil, err
		}
		var raw txtypes.TxRaw
		if err := raw.Unmarshal(data); err != nil {
			return nil, err
		}
		signature, err := sign(&draft{ChainID: c.ChainID, AccountNumber: number, Body: raw.BodyBytes, AuthInfo: raw.AuthInfoBytes})
		if err != nil {
			return nil, err
		}
		hash, err := c.send(raw.BodyBytes, raw.AuthInfoBytes, signature)
		if err != nil {
			if i > 0 { // the first is on its way, and the next look sends the rest
				break
			}
			return nil, err
		}
		sent = append(sent, hash)
	}
	for _, hash := range sent {
		if res, err = c.wait(ctx, hash); err != nil {
			return res, err
		}
	}
	return res, nil
}
