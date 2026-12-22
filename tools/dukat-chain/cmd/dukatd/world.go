package main

import (
	"context"
	"errors"
	"fmt"
	"math/big"
	"os"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"cosmossdk.io/math"
	"github.com/spf13/cobra"

	"github.com/cosmos/cosmos-sdk/client"
	"github.com/cosmos/cosmos-sdk/client/flags"
	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/app"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/mining"
)

// worldCommand prints unsigned transactions. Like the rest of this program it holds no wallet key.
func worldCommand() *cobra.Command {
	cmd := &cobra.Command{
		Use:   "world",
		Short: "Play, grow and mine worlds of the Game of Life",
		Long: "Every command but \"mine\" prints a transaction that nobody has signed yet. \"mine\" first looks for an answer.\n" +
			"Sign it with your own wallet, and send it with \"dukatd broadcast\". ADDRESS is the wallet's public address.",
		RunE: client.ValidateCmd,
	}
	add := func(use, short string, args int, gas uint64, build func(who string, a []string) (sdk.Msg, error)) {
		c := &cobra.Command{Use: use, Short: short, Args: cobra.ExactArgs(args), RunE: func(cmd *cobra.Command, a []string) error {
			ctx, err := client.GetClientQueryContext(cmd)
			if err != nil {
				return err
			}
			who, err := app.Operator(a[0])
			if err != nil {
				return errors.New("ADDRESS is a public address that starts with dukat1 or cosmos1")
			}
			msg, err := build(who.String(), a[1:])
			if err != nil {
				return err
			}
			return printUnsigned(ctx, msg, gas)
		}}
		flags.AddQueryFlagsToCmd(c)
		cmd.AddCommand(c)
	}
	add("play ADDRESS SMALL BIG COLOUR GUESS", "Play one game against Pip: two drawings of 0 and 1, a colour from 1 to 3, and lives or dies", 5, 300_000,
		func(who string, a []string) (sdk.Msg, error) {
			color, err := strconv.ParseUint(a[2], 10, 32)
			return &mining.MsgPlayPip{Player: who, Small: a[0], Big: a[1], Color: uint32(color), Guess: a[3]}, err
		})
	add("mint ADDRESS WORLD.json", "Make a finished 32 by 32 game an NFT", 2, 400_000, func(who string, a []string) (sdk.Msg, error) {
		data, err := os.ReadFile(a[0])
		return &mining.MsgMintWorld{Owner: who, World: strings.TrimSpace(string(data))}, err
	})
	add("transfer ADDRESS ID TO", "Give a world to someone else", 3, 200_000, func(who string, a []string) (sdk.Msg, error) {
		return &mining.MsgTransferWorld{Owner: who, Id: a[0], To: a[1]}, nil
	})
	add("open ADDRESS ID MAX_FEE", "Ask others to grow your world, and set the fee aside (micro-dukáty)", 3, 200_000, func(who string, a []string) (sdk.Msg, error) {
		return &mining.MsgOpenWorld{Owner: who, Id: a[0], MaxFee: a[1]}, nil
	})
	add("close ADDRESS ID", "Stop asking, and take the fee back", 2, 200_000, func(who string, a []string) (sdk.Msg, error) {
		return &mining.MsgCloseWorld{Owner: who, Id: a[0]}, nil
	})
	add("join ADDRESS ID STAKE", "Put a stake behind a world, to solve it (micro-dukáty)", 3, 200_000, func(who string, a []string) (sdk.Msg, error) {
		return &mining.MsgJoinWorld{Player: who, Id: a[0], Stake: a[1]}, nil
	})
	add("leave ADDRESS ID", "Take your stake back", 2, 200_000, func(who string, a []string) (sdk.Msg, error) {
		return &mining.MsgLeaveWorld{Player: who, Id: a[0]}, nil
	})
	cmd.AddCommand(mineCommand())
	return cmd
}

func printUnsigned(ctx client.Context, msg sdk.Msg, gas uint64) error {
	price, err := dukat.NewQueryClient(ctx).Fee(context.Background(), &dukat.QueryFeeRequest{})
	if err != nil {
		return err
	}
	perMillion, ok := new(big.Int).SetString(price.GasPrice, 10)
	if !ok {
		return errors.New("the node gave no gas price")
	}
	// A quarter more than now: the price may rise by an eighth a block. What is too much goes out as a tip.
	fee := new(big.Int).Mul(perMillion, new(big.Int).SetUint64(gas))
	fee.Mul(fee, big.NewInt(5)).Div(fee, big.NewInt(4_000_000)).Add(fee, big.NewInt(1))
	b := ctx.TxConfig.NewTxBuilder()
	if err := b.SetMsgs(msg); err != nil {
		return err
	}
	b.SetGasLimit(gas)
	b.SetFeeAmount(sdk.NewCoins(sdk.NewCoin(dukat.Denom, math.NewIntFromBigInt(fee))))
	data, err := ctx.TxConfig.TxJSONEncoder()(b.GetTx())
	if err != nil {
		return err
	}
	fmt.Println(string(data))
	return nil
}

func mineCommand() *cobra.Command {
	var cpus int
	cmd := &cobra.Command{
		Use:   "mine ADDRESS ID",
		Short: "Look for an answer that grows a world, with this computer's processors",
		Args:  cobra.ExactArgs(2),
		RunE: func(cmd *cobra.Command, args []string) error {
			ctx, err := client.GetClientQueryContext(cmd)
			if err != nil {
				return err
			}
			who, err := app.Operator(args[0])
			if err != nil {
				return errors.New("ADDRESS is a public address that starts with dukat1 or cosmos1")
			}
			ask := mining.NewQueryClient(ctx)
			got, err := ask.World(cmd.Context(), &mining.QueryWorldRequest{Id: args[1]})
			if err != nil {
				return err
			}
			w := got.World
			if w.Round == nil {
				return errors.New("the owner is not asking for this world to grow")
			}
			status, err := ctx.Client.Status(cmd.Context())
			if err != nil {
				return err
			}
			p := mining.Puzzle{Chain: status.NodeInfo.Network, World: w.Id, Head: w.Head, Solver: who.String(),
				Revision: w.Round.Revision, Target: w.Round.Target, Board: got.Board}
			fmt.Fprintf(os.Stderr, "Looking for a %d by %d board that still develops after %d generations, for %s micro-dukáty.\n",
				w.Round.Side, w.Round.Side, w.Round.Target, w.Round.Fee)
			begin := time.Now()
			nonce, tries, err := search(cmd.Context(), p, cpus)
			if err != nil {
				return err
			}
			fmt.Fprintf(os.Stderr, "Found %d after %d tries in %s.\n", nonce, tries, time.Since(begin).Round(time.Millisecond))
			// 600,000 covers storing the biggest board.
			return printUnsigned(ctx, &mining.MsgSolveWorld{Solver: p.Solver, Id: w.Id, Revision: p.Revision, Target: p.Target, Nonce: nonce}, w.Round.Work/100+600_000)
		},
	}
	cmd.Flags().IntVar(&cpus, "cpus", max(1, runtime.NumCPU()-1), "how many processors to use")
	flags.AddQueryFlagsToCmd(cmd)
	return cmd
}

// search tries 0, 1, 2 and so on until one is an answer.
func search(ctx context.Context, p mining.Puzzle, cpus int) (nonce, tries uint64, err error) {
	ctx, done := context.WithCancel(ctx)
	defer done()
	var next atomic.Uint64
	found := make(chan uint64, max(1, cpus))
	var all sync.WaitGroup
	for range max(1, cpus) {
		all.Add(1)
		go func() {
			defer all.Done()
			for ctx.Err() == nil {
				if n := next.Add(1) - 1; p.Try(n) {
					found <- n
					done()
				}
			}
		}()
	}
	all.Wait()
	select {
	case n := <-found:
		return n, next.Load(), nil
	default:
		return 0, next.Load(), ctx.Err()
	}
}
