package rehearsal

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net"
	"os"
	"path/filepath"
	"testing"
	"time"

	abci "github.com/cometbft/cometbft/abci/types"
	cfg "github.com/cometbft/cometbft/config"
	"github.com/cometbft/cometbft/crypto/ed25519"
	"github.com/cometbft/cometbft/libs/log"
	"github.com/cometbft/cometbft/node"
	"github.com/cometbft/cometbft/p2p"
	"github.com/cometbft/cometbft/proxy"
	"github.com/cometbft/cometbft/types"
)

func TestProposalReplay(t *testing.T) {
	fixture := loadScenario(t)
	b := newBridge(t, fixture, nil)
	ctx := t.Context()
	p, err := b.PrepareProposal(ctx, &abci.RequestPrepareProposal{Height: 1, MaxTxBytes: 131072})
	if err != nil {
		t.Fatal(err)
	}
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(p.Txs[0], &fields); err != nil {
		t.Fatal(err)
	}
	fields["world"] = json.RawMessage("{}")
	altered, err := json.Marshal(fields)
	if err != nil {
		t.Fatal(err)
	}
	for _, txs := range [][][]byte{nil, {altered}, {p.Txs[0], p.Txs[0]}, {[]byte("malformed")}} {
		r, err := b.ProcessProposal(ctx, &abci.RequestProcessProposal{Height: 1, Txs: txs})
		if err != nil || r.Status != abci.ResponseProcessProposal_REJECT {
			t.Fatal("unexpected proposal acceptance")
		}
	}
	for range 2 {
		r, err := b.ProcessProposal(ctx, &abci.RequestProcessProposal{Height: 1, Txs: p.Txs})
		if err != nil || r.Status != abci.ResponseProcessProposal_ACCEPT || b.status().Height != 0 {
			t.Fatal("round recheck advanced state")
		}
	}
	if _, err := b.Commit(ctx, &abci.RequestCommit{}); err == nil {
		t.Fatal("premature commit")
	}
	if _, err := b.FinalizeBlock(ctx, &abci.RequestFinalizeBlock{Height: 1, Txs: p.Txs}); err != nil {
		t.Fatal(err)
	}
	if b.status().Height != 0 {
		t.Fatal("exposed uncommitted state")
	}
	if _, err := b.Commit(ctx, &abci.RequestCommit{}); err != nil {
		t.Fatal(err)
	}
	if b.status().Hash != fixture.Expected[0] {
		t.Fatal("different Life tip")
	}
}

type peer struct {
	app     *bridge
	host    *node.Node
	address *p2p.NetAddress
}

func start(t *testing.T, app *bridge, document types.GenesisDoc, signer types.MockPV, existing []peer) peer {
	t.Helper()
	root := t.TempDir()
	for _, sub := range []string{"config", "data"} {
		if err := os.Mkdir(filepath.Join(root, sub), 0700); err != nil {
			t.Fatal(err)
		}
	}
	config := cfg.TestConfig().SetRoot(root)
	config.DBBackend = "memdb"
	config.RPC.ListenAddress = ""
	config.RPC.GRPCListenAddress = ""
	config.RPC.PprofListenAddress = ""
	config.RPC.Unsafe = false
	config.Instrumentation.Prometheus = false
	config.P2P.PexReactor = false
	config.P2P.AddrBookStrict = false
	config.P2P.AllowDuplicateIP = true
	config.Consensus.TimeoutPropose = 600 * time.Millisecond
	config.Consensus.TimeoutPrevote = 150 * time.Millisecond
	config.Consensus.TimeoutPrecommit = 150 * time.Millisecond
	config.Consensus.TimeoutCommit = 180 * time.Millisecond
	config.Consensus.SkipTimeoutCommit = false
	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	config.P2P.ListenAddress = "tcp://" + listener.Addr().String()
	if err := listener.Close(); err != nil {
		t.Fatal(err)
	}
	key := &p2p.NodeKey{PrivKey: ed25519.GenPrivKey()}
	address, err := p2p.NewNetAddressString(p2p.IDAddressString(key.ID(), config.P2P.ListenAddress))
	if err != nil {
		t.Fatal(err)
	}
	provider := func() (*types.GenesisDoc, error) { return &document, nil }
	host, err := node.NewNode(config, signer, key, proxy.NewLocalClientCreator(app), provider, cfg.DefaultDBProvider, node.DefaultMetricsProvider(config.Instrumentation), log.NewNopLogger())
	if err != nil {
		t.Fatal(err)
	}
	if err := host.Start(); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if host.IsRunning() {
			if err := host.Stop(); err != nil {
				t.Error(err)
			}
		}
		host.Wait()
	})
	for _, other := range existing {
		if err := host.Switch().DialPeerWithAddress(other.address); err != nil {
			t.Fatal(err)
		}
	}
	return peer{app, host, address}
}

func reach(t *testing.T, peers []peer, target int64) {
	t.Helper()
	deadline := time.Now().Add(35 * time.Second)
	for time.Now().Before(deadline) {
		all := true
		for _, p := range peers {
			if p.app.status().Height < target {
				all = false
			}
		}
		if all {
			return
		}
		time.Sleep(40 * time.Millisecond)
	}
	for i, p := range peers {
		t.Logf("peer %d: height %d, links %d", i, p.app.status().Height, p.host.Switch().Peers().Size())
	}
	t.Fatalf("did not agree up to %d", target)
}

func TestLifeNetwork(t *testing.T) {
	fixture := loadScenario(t)
	var signers []types.MockPV
	var keys [][]byte
	var validators []types.GenesisValidator
	// Disposable in-memory test credentials from CometBFT. No key files.
	for range 4 {
		pv := types.NewMockPV()
		pub, err := pv.GetPubKey()
		if err != nil {
			t.Fatal(err)
		}
		signers = append(signers, pv)
		keys = append(keys, pub.Bytes())
		validators = append(validators, types.GenesisValidator{Address: pub.Address(), PubKey: pub, Power: 1000000000})
	}
	binding, err := json.Marshal([]any{fixture.Genesis, keys})
	if err != nil {
		t.Fatal(err)
	}
	id := sha256.Sum256(binding)
	gen := types.GenesisDoc{GenesisTime: time.Now().UTC(), ChainID: fmt.Sprintf("life-rehearsal-%x", id[:16]), InitialHeight: 1,
		Validators: validators, ConsensusParams: types.DefaultConsensusParams(), AppState: fixture.Genesis}
	if err := gen.ValidateAndComplete(); err != nil {
		t.Fatal(err)
	}
	var peers []peer
	for i, pv := range signers {
		app := newBridge(t, fixture, keys)
		for j, v := range validators {
			if power, err := app.current.power(j); err != nil || power != v.Power {
				t.Fatal("different starting stake")
			}
		}
		peers = append(peers, start(t, app, gen, pv, peers))
		if i == 1 {
			// Two validators lack a quorum. Give them time to exchange proposals.
			time.Sleep(1300 * time.Millisecond)
			for _, p := range peers {
				if p.app.status().Height != 0 {
					t.Fatal("finality without quorum")
				}
			}
		}
	}
	reach(t, peers, 5)
	for _, p := range peers {
		if p.host.Switch().Peers().Size() != 3 {
			t.Fatal("expected a full local mesh")
		}
	}
	if err := peers[3].host.Stop(); err != nil {
		t.Fatal(err)
	}
	peers[3].host.Wait()
	stopped := peers[3].app.status().Height
	if stopped >= 16 {
		t.Fatal("did not exercise missing validator during compute")
	}
	remaining := peers[:3]
	// Block 21 carries the commit for header 20, which authenticates
	// the result of applying generation 19 on the observer.
	reach(t, remaining, 21)
	// Rebuild a fresh application from the public genesis and certified blocks.
	// It has no signer, no work queue and no prior simulation results.
	observer := newBridge(t, scenario{Genesis: fixture.Genesis}, keys)
	var previous []byte
	// Confirm block H's state via the signed app hash in block H+1. Verify
	// every certificate against the expected set, including the H+2 lag.
	for h := int64(1); h <= 20; h++ {
		v := make([]*types.Validator, 4)
		for i, val := range validators {
			power := val.Power
			if i == 1 && h >= 3 {
				power = 1010000000
			}
			if i == 1 && h >= 4 {
				power = 1005000000
			}
			v[i] = types.NewValidator(val.PubKey, power)
		}
		set := types.NewValidatorSet(v)
		var agreed []byte
		for i, p := range remaining {
			store := p.host.BlockStore()
			block := store.LoadBlock(h)
			commit := store.LoadBlockCommit(h)
			if block == nil || commit == nil || !bytes.Equal(block.Hash(), commit.BlockID.Hash) || !bytes.Equal(set.Hash(), block.ValidatorsHash) {
				t.Fatalf("invalid header at %d", h)
			}
			if err := set.VerifyCommit(gen.ChainID, commit.BlockID, h, commit); err != nil {
				t.Fatal(err)
			}
			if err := block.ValidateBasic(); err != nil {
				t.Fatal(err)
			}
			if !bytes.Equal(block.LastBlockID.Hash, previous) || block.Height != h || block.ChainID != gen.ChainID {
				t.Fatalf("disconnected block at %d", h)
			}
			if i == 0 && h > 1 && hex.EncodeToString(block.AppHash) != observer.status().Hash {
				t.Fatalf("observer disagreed at %d", h-1)
			}
			if i == 0 && h < 20 {
				if _, err := observer.FinalizeBlock(t.Context(), &abci.RequestFinalizeBlock{Height: h, Txs: block.Txs.ToSliceOfBytes()}); err != nil {
					t.Fatal(err)
				}
				if _, err := observer.Commit(t.Context(), &abci.RequestCommit{}); err != nil {
					t.Fatal(err)
				}
			}
			if agreed != nil && !bytes.Equal(agreed, block.Hash()) {
				t.Fatal("conflicting histories")
			}
			agreed = block.Hash()
			if h > 1 && h <= 17 && hex.EncodeToString(block.AppHash) != fixture.Expected[h-2] {
				t.Fatalf("Life divergence at %d", h-1)
			}
			if h > stopped+1 {
				for _, sig := range commit.Signatures {
					if bytes.Equal(sig.ValidatorAddress, validators[3].Address) {
						t.Fatal("unexpected offline signature")
					}
				}
			}
		}
		previous = agreed
	}
	if observer.status().Height != 19 || observer.status().Beeps != 14748 {
		t.Fatal("observer failed to restore work ledger")
	}
	for _, p := range remaining {
		if p.app.status().Beeps != 14748 {
			t.Fatal("incorrect work credit")
		}
	}
	t.Logf("4 local CometBFT peers. Two could not finalize. One stopped at height %d, three reached 21. Verified 20 signed headers. A fresh observer replayed 19 generations, 16 jobs and 14,748 test Beeps.", stopped)
}
