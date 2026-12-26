package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"time"

	"cosmossdk.io/math"

	"github.com/spf13/cobra"

	sdk "github.com/cosmos/cosmos-sdk/types"
	banktypes "github.com/cosmos/cosmos-sdk/x/bank/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
)

// A machine that only mines (deploy/dukat-miners.sh). It joins a validator's node, signs no blocks, and does what the app's
// own mining does (mine.go) without a window: the key of its small wallet lies open in its own folder, and what it earns
// goes to the owner's wallet by itself. The owner's keys are never in that folder, only the public address.

const (
	minerKeeps = 2_000_000 // millionths: a stake for one world, and enough for the fees until its wait is over
	minerSends = 100_000   // what it earned goes home from here on, so that the fees stay small beside it
	standFile  = "stand.json"
	tellEvery  = 5 * time.Second
	mostMiners = 9
)

func (p *program) addMinerMachine(root *cobra.Command) {
	var back, address bool
	c := &cobra.Command{Use: "miner OWNER", Short: "Mine without a window, for a machine that has nothing else to do (docs/MINERS.md)", Args: cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, a []string) error {
			owner, err := account(a[0])
			if err != nil {
				return err
			}
			if address {
				at, err := minerWallet(p.dir, owner)
				if err == nil {
					fmt.Println(at)
				}
				return err
			}
			return mineAlone(cmd.Context(), p.dir, p.node, owner, back)
		}}
	c.Flags().BoolVar(&back, "back", false, "send everything back to OWNER, also what still stands behind a world, and end")
	c.Flags().BoolVar(&address, "address", false, "only make its wallet, and print its public address")
	c.Hidden = true
	root.AddCommand(c)
}

func newMinerMachine(dir, node string, owner sdk.AccAddress) (*digger, error) {
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return nil, err
	}
	// Somebody's wallets are no place for this: the list of their addresses would be lost.
	list, err := readAddresses(dir)
	if err != nil {
		return nil, err
	}
	if _, ours := list["owner"]; len(list) > 1 || len(list) == 1 && !ours {
		return nil, errors.New("this folder holds wallets. A mining machine needs one of its own: --home")
	}
	if err := writeAddresses(dir, map[string]string{"owner": owner.String()}); err != nil {
		return nil, err
	}
	d := newDigger(dir, node, func() bool { return false })
	d.alone = true
	return d, nil
}

func minerWallet(dir string, owner sdk.AccAddress) (string, error) {
	d, err := newMinerMachine(dir, "", owner)
	if err != nil {
		return "", err
	}
	if err := d.set(digSet{Home: owner.String()}); err != nil {
		return "", err
	}
	return d.address()
}

// mineAlone mines until the context ends. With back it brings everything home and ends when nothing is left to wait for.
func mineAlone(ctx context.Context, dir, node string, owner sdk.AccAddress, back bool) error {
	d, err := newMinerMachine(dir, node, owner)
	if err != nil {
		return err
	}
	on := !back
	was := d.read().On
	if err := d.set(digSet{Home: owner.String()}); err != nil { // makes the wallet the first time
		return err
	}
	if back {
		if was {
			if err := d.empty(ctx); err != nil && !errors.Is(err, errNothingInIt) {
				// The next start has to try again.
				_ = d.set(digSet{On: &was})
				return err
			}
		}
	} else if err := d.set(digSet{On: &on}); err != nil {
		return err
	}
	ctx, stop := context.WithCancel(ctx)
	ended := d.whileOpen(ctx)
	defer func() {
		stop()
		ended()
		d.tell(context.WithoutCancel(ctx))
	}()
	for {
		d.tell(ctx)
		if back && d.read().Owed == "" {
			return nil
		}
		select {
		case <-ctx.Done():
			return nil
		case <-time.After(tellEvery):
		}
	}
}

// tell writes down how it stands, for the script and the desktop app. There is no secret in it.
func (d *digger) tell(ctx context.Context) {
	ctx, stop := context.WithTimeout(ctx, tellEvery)
	defer stop()
	v, err := d.view(ctx)
	if err != nil {
		return
	}
	data, err := json.Marshal(struct {
		*digView
		At int64 `json:"at"`
	}{v, time.Now().Unix()})
	if err != nil {
		return
	}
	at := filepath.Join(d.purses, standFile)
	if os.WriteFile(at+".new", data, 0o600) == nil {
		_ = os.Rename(at+".new", at)
	}
}

// spare leaves out the owner's worlds as long as the owner's validator still needs a board that its own wallet mined:
// without one it earns nothing (../../dukat/took.go), and a machine would be faster.
func (c *chain) spare(ctx context.Context, all []claim, own []string) error {
	for _, at := range own {
		if !slices.ContainsFunc(all, func(w claim) bool { return w.asked && w.owner == at }) {
			continue
		}
		who, err := account(at)
		if err != nil {
			return err
		}
		if !slices.Contains(c.before(ctx, who), "board") {
			continue
		}
		for i := range all {
			if all[i].owner == at {
				all[i].asked = false
			}
		}
	}
	return nil
}

// sendsEarned brings home what is more than the machine needs.
func (c *chain) sendsEarned(ctx context.Context, signs *signer, who sdk.AccAddress, home string, all []claim, least math.Int) error {
	has, err := c.balance(ctx, who.String())
	if err != nil {
		return plain(err)
	}
	waits, _, err := c.leavingWorlds(ctx, who.String())
	if err != nil {
		return err
	}
	sum := has.Amount.Add(waits)
	for _, w := range all {
		if w.staked {
			sum = sum.Add(least)
		}
	}
	more := math.MinInt(sum.SubRaw(minerKeeps), has.Amount.SubRaw(digReserve))
	if more.LT(math.NewInt(minerSends)) {
		return nil
	}
	_, err = c.sendHome(ctx, signs, who, home, &more)
	return err
}

// supply pays the same to several addresses with one signature. The app uses it to give mining machines their first coins.
func supply(from sdk.AccAddress, each []string, n sdk.Coin) (sdk.Msg, error) {
	if len(each) == 0 || len(each) > mostMiners {
		return nil, fmt.Errorf("one payment reaches 1 to %d addresses", mostMiners)
	}
	var out []banktypes.Output
	for _, at := range each {
		to, err := account(at)
		if err != nil {
			return nil, err
		}
		if to.Equals(from) {
			return nil, errors.New("this is the same wallet")
		}
		if slices.ContainsFunc(out, func(o banktypes.Output) bool { return o.Address == to.String() }) {
			return nil, errors.New("one address is there twice")
		}
		out = append(out, banktypes.Output{Address: to.String(), Coins: sdk.NewCoins(n)})
	}
	whole := sdk.NewCoins(sdk.NewCoin(dukat.Denom, n.Amount.MulRaw(int64(len(out)))))
	return banktypes.NewMsgMultiSend(banktypes.NewInput(from, whole), out), nil
}
