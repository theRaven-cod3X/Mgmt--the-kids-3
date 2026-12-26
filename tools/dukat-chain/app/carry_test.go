package app

import (
	"encoding/base64"
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"slices"
	"testing"
	"time"

	"cosmossdk.io/log/v2"
	abci "github.com/cometbft/cometbft/abci/types"
	cmtproto "github.com/cometbft/cometbft/proto/tendermint/types"
	dbm "github.com/cosmos/cosmos-db"
	"github.com/stretchr/testify/require"

	"github.com/cosmos/cosmos-sdk/baseapp"
	"github.com/cosmos/cosmos-sdk/crypto/keys/ed25519"
	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	simtestutil "github.com/cosmos/cosmos-sdk/testutil/sims"
	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/dukat"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

func TestWorldsAndLicencesMoveToANewChain(t *testing.T) {
	data, err := exec.Command("node", "../../../scripts/world-chain.mjs", "--fixtures").Output()
	require.NoError(t, err, "Node.js makes the synthetic worlds")
	var worlds []json.RawMessage
	require.NoError(t, json.Unmarshal(data, &worlds))

	c := newChain(t, 4, nil)
	guest := secp256k1.GenPrivKey()
	require.NoError(t, c.grant(guest, start.AddDate(1, 0, 0)))
	for _, w := range worlds {
		res := c.send(c.operators[0], &dukat.MsgRecordWorld{Sender: account(c.operators[0]).String(), World: string(w)})
		require.Zero(t, res.Code, res.Log)
	}
	c.block(5*time.Second, []abci.Misbehavior{{Type: abci.MisbehaviorType_DUPLICATE_VOTE, Height: 2, Time: c.now, TotalVotingPower: 4000,
		Validator: abci.Validator{Address: c.signers[3].PubKey().Address(), Power: 1000}}})
	c.block(5*time.Second, nil)
	carried, err := c.Carry("dukat-workshop-test")
	require.NoError(t, err)
	require.Len(t, carried.Worlds, 3)
	require.Len(t, carried.Licences, 5)

	card := func(i int) Identity {
		return Identity{Name: string(rune('a' + i)), Operator: account(c.operators[i]).String(), Signer: base64.StdEncoding.EncodeToString(c.signers[i].PubKey().Bytes())}
	}
	later := start.AddDate(0, 6, 0)
	try := func(id string, at time.Time, with *Carried, cards ...Identity) (*App, error) {
		next := New(log.NewNopLogger(), dbm.NewMemDB(), true, simtestutil.NewAppOptionsWithFlagHome(t.TempDir()), baseapp.SetChainID(id))
		genesis, err := next.WorkshopGenesis(id, at, cards, Start{Carried: with})
		if err != nil {
			return nil, err
		}
		params := genesis.Consensus.Params.ToProto()
		if _, err := next.InitChain(&abci.RequestInitChain{ChainId: id, Time: at, InitialHeight: 1, ConsensusParams: &params, AppStateBytes: genesis.AppState}); err != nil {
			return nil, err
		}
		_, err = next.FinalizeBlock(&abci.RequestFinalizeBlock{Height: 1, Time: at.Add(5 * time.Second)})
		require.NoError(t, err)
		_, err = next.Commit()
		require.NoError(t, err)
		return next, nil
	}
	next, err := try("dukat-workshop-next", later, carried, card(0), card(1))
	require.NoError(t, err)
	again, err := next.Carry("dukat-workshop-next")
	require.NoError(t, err)
	require.Equal(t, carried.Worlds, again.Worlds, "one to one")
	require.Equal(t, carried.Licences, again.Licences, "with the same end, and what each operator did")

	// The founder makes the first planet there, and nobody earns before they have a world and have mined a board.
	at := func(a *App) sdk.Context {
		return a.NewUncachedContext(false, cmtproto.Header{ChainID: "dukat-workshop-next", Height: 1, Time: later})
	}
	require.Nil(t, carried.First)
	require.Nil(t, again.First, "not yet")
	genesis, err := next.WorkshopGenesis("dukat-workshop-next", later, []Identity{card(0), card(1)}, Start{Carried: carried})
	require.NoError(t, err)
	var state struct {
		Realm struct{ Founder, Seed string }
	}
	require.NoError(t, json.Unmarshal(genesis.AppState, &state))
	require.Equal(t, account(c.operators[0]).String(), state.Realm.Founder)
	require.Empty(t, state.Realm.Seed)
	require.Empty(t, again.Took)
	for _, k := range c.operators[:2] {
		require.NoError(t, next.Dukat.Recorded(at(next), account(k)))
	}
	require.NoError(t, next.Dukat.Mined(at(next), account(c.operators[0])))
	again, err = next.Carry("dukat-workshop-next")
	require.NoError(t, err)
	require.Len(t, again.Took, 2)
	again.First = &realm.Made{Seed: "Pip", Founder: account(c.operators[1]).String()}
	third, err := try("dukat-workshop-third", later, again, card(0), card(1))
	require.NoError(t, err)
	kept, err := third.Carry("dukat-workshop-third")
	require.NoError(t, err)
	require.Equal(t, again.First, kept.First, "the land is made once")
	require.Equal(t, again.Took, kept.Took)

	_, err = try("dukat-workshop-test", later, carried, card(0))
	require.ErrorContains(t, err, "new chain ID")
	_, err = try("dukat-workshop-next", later, carried, card(0), card(3))
	require.ErrorContains(t, err, "taken back", "whoever lied stays out")
	_, err = try("dukat-workshop-next", start.AddDate(4, 0, 0), carried, card(0))
	require.ErrorContains(t, err, "run out")

	// A world somebody changed on the way stops the new chain, and so does a child without its parent.
	broken := *carried
	broken.Worlds = append([]string{}, carried.Worlds...)
	broken.Worlds[0], broken.Worlds[1] = broken.Worlds[1], broken.Worlds[0]
	require.Panics(t, func() { _, _ = try("dukat-workshop-next", later, &broken, card(0)) })
}

// A chain that began before the program had a part must still hand its members and licences over. A part's store is
// taken out of a chain here, as if the program that began it had never had it.
func TestAChainWithoutTheNewestPartsMovesOn(t *testing.T) {
	db, first := dbm.NewMemDB(), t.TempDir()
	open := func(home string, more ...func(*baseapp.BaseApp)) *App {
		return New(log.NewNopLogger(), db, true, simtestutil.NewAppOptionsWithFlagHome(home), append(more, baseapp.SetChainID("dukat-workshop-test"))...)
	}
	old := open(first)
	who := account(secp256k1.GenPrivKey()).String()
	card := Identity{Name: "a", Operator: who, Signer: base64.StdEncoding.EncodeToString(ed25519.GenPrivKey().PubKey().Bytes())}
	assembly, err := NewFounding([]string{who}, false, nil)
	require.NoError(t, err)
	genesis, err := old.WorkshopGenesis("dukat-workshop-test", start, []Identity{card}, Start{Assembly: assembly})
	require.NoError(t, err)
	params := genesis.Consensus.Params.ToProto()
	_, err = old.InitChain(&abci.RequestInitChain{ChainId: "dukat-workshop-test", Time: start, InitialHeight: 1, ConsensusParams: &params, AppStateBytes: genesis.AppState})
	require.NoError(t, err)
	_, err = old.FinalizeBlock(&abci.RequestFinalizeBlock{Height: 1, Time: start.Add(5 * time.Second)})
	require.NoError(t, err)
	_, err = old.Commit()
	require.NoError(t, err)
	whole, err := old.Carry("dukat-workshop-test")
	require.NoError(t, err)

	at := fmt.Appendf(nil, "s/%d", old.LastBlockHeight())
	data, err := db.Get(at)
	require.NoError(t, err)
	var last storetypes.CommitInfo
	require.NoError(t, last.Unmarshal(data))
	last.StoreInfos = slices.DeleteFunc(last.StoreInfos, func(i storetypes.StoreInfo) bool { return slices.Contains(newerStores, i.Name) })
	data, err = last.Marshal()
	require.NoError(t, err)
	require.NoError(t, db.Set(at, data))
	for _, name := range newerStores {
		prefix := []byte("s/k:" + name + "/")
		it, err := db.Iterator(prefix, storetypes.PrefixEndBytes(prefix))
		require.NoError(t, err)
		var keys [][]byte
		for ; it.Valid(); it.Next() {
			keys = append(keys, slices.Clone(it.Key()))
		}
		require.NoError(t, it.Close())
		require.NotEmpty(t, keys)
		for _, k := range keys {
			require.NoError(t, db.Delete(k))
		}
	}

	require.Panics(t, func() { open(t.TempDir()) }, "a node of this program does not go on with that chain")
	copied := t.TempDir() // the first program still has the contracts' files open
	require.NoError(t, os.CopyFS(copied, os.DirFS(first)))
	carried, err := open(copied, OlderStores).Carry("dukat-workshop-test")
	require.NoError(t, err)
	require.Equal(t, whole.Licences, carried.Licences)
	require.Equal(t, whole.Assembly, carried.Assembly)
	require.Len(t, carried.Assembly.Members, 1)
}
