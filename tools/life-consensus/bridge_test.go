// Test-only adapter. No public socket, persistent signer, or production command.
package rehearsal

import (
	"context"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os/exec"
	"strconv"
	"sync"
	"testing"
	"time"

	abci "github.com/cometbft/cometbft/abci/types"
	"github.com/cometbft/cometbft/types"
)

const engine = "../../scripts/life-abci.mjs"

type scenario struct {
	Genesis  json.RawMessage
	Queue    []json.RawMessage
	Expected []string
}

func loadScenario(t *testing.T) scenario {
	t.Helper()
	ctx, cancel := context.WithTimeout(t.Context(), 20*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, "node", engine, "--rehearsal-queue")
	cmd.Env = []string{}
	out, err := cmd.Output()
	if err != nil {
		t.Fatal(err)
	}
	var result scenario
	if json.Unmarshal(out, &result) != nil || len(result.Genesis) == 0 || len(result.Queue) != 16 || len(result.Expected) != 16 {
		t.Fatal("missing test scenario")
	}
	return result
}

type state struct {
	OK     bool
	Height int64
	Hash   string
	Powers []string
	Beeps  int
	Tx     string
}

func (s state) power(i int) (int64, error) {
	if len(s.Powers) != 4 {
		return 0, errors.New("expected four validators")
	}
	p, err := strconv.ParseInt(s.Powers[i], 10, 64)
	if err != nil || p < 1 || p > types.MaxTotalVotingPower/4 {
		return 0, errors.New("invalid voting power")
	}
	return p, nil
}

type bridge struct {
	abci.BaseApplication
	mu      sync.Mutex
	in      *json.Encoder
	out     *json.Decoder
	queue   []json.RawMessage
	keys    [][]byte
	current state
	pending *state
}

func newBridge(t *testing.T, data scenario, keys [][]byte) *bridge {
	t.Helper()
	// Each peer has an isolated application process and independent memory.
	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	t.Cleanup(cancel)
	cmd := exec.CommandContext(ctx, "node", engine, "--rehearsal-worker")
	cmd.Env = []string{}
	in, err := cmd.StdinPipe()
	if err != nil {
		t.Fatal(err)
	}
	out, err := cmd.StdoutPipe()
	if err != nil {
		t.Fatal(err)
	}
	if err := cmd.Start(); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		in.Close()
		if err := cmd.Wait(); err != nil {
			t.Error("application did not stop cleanly", err)
		}
	})
	b := &bridge{in: json.NewEncoder(in), out: json.NewDecoder(out), queue: data.Queue, keys: keys}
	b.current, err = b.send(data.Genesis)
	if err != nil || !b.current.OK || b.current.Height != 0 {
		t.Fatal("application genesis failed", err)
	}
	return b
}

func (b *bridge) send(message any) (state, error) {
	if err := b.in.Encode(message); err != nil {
		return state{}, err
	}
	var response state
	err := b.out.Decode(&response)
	return response, err
}

func (b *bridge) status() state {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.current
}

// No external transactions enter the queue. Only the test driver offers
// previously signed work and stake instructions, never a proposed world.
func (b *bridge) CheckTx(context.Context, *abci.RequestCheckTx) (*abci.ResponseCheckTx, error) {
	return &abci.ResponseCheckTx{Code: 1}, nil
}

func (b *bridge) PrepareProposal(_ context.Context, r *abci.RequestPrepareProposal) (*abci.ResponsePrepareProposal, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if r.Height != b.current.Height+1 {
		return nil, errors.New("wrong proposal height")
	}
	request := map[string]any{"op": "prepare", "height": r.Height}
	if r.Height <= int64(len(b.queue)) {
		request["batch"] = b.queue[r.Height-1]
	}
	s, err := b.send(request)
	if err != nil {
		return nil, err
	}
	if !s.OK || len(s.Tx) == 0 || int64(len(s.Tx)) > r.MaxTxBytes {
		return nil, errors.New("could not prepare a Life generation")
	}
	return &abci.ResponsePrepareProposal{Txs: [][]byte{[]byte(s.Tx)}}, nil
}

// Re-execute in FinalizeBlock even when ProcessProposal did not run locally.
func (b *bridge) check(op string, h int64, txs [][]byte) (state, error) {
	if len(txs) != 1 || len(txs[0]) > 131072 || h != b.current.Height+1 || b.pending != nil {
		return state{}, nil
	}
	return b.send(map[string]any{"op": op, "height": h, "tx": string(txs[0])})
}

func (b *bridge) ProcessProposal(_ context.Context, r *abci.RequestProcessProposal) (*abci.ResponseProcessProposal, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	s, err := b.check("process", r.Height, r.Txs)
	if err != nil {
		return nil, err
	}
	decision := abci.ResponseProcessProposal_REJECT
	if s.OK && s.Height == r.Height {
		decision = abci.ResponseProcessProposal_ACCEPT
	}
	return &abci.ResponseProcessProposal{Status: decision}, nil
}

func (b *bridge) FinalizeBlock(_ context.Context, r *abci.RequestFinalizeBlock) (*abci.ResponseFinalizeBlock, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	s, err := b.check("finalize", r.Height, r.Txs)
	if err != nil {
		return nil, err
	}
	hash, err := hex.DecodeString(s.Hash)
	if err != nil || !s.OK || len(hash) != 32 || s.Height != r.Height {
		return nil, fmt.Errorf("invalid generation at %d", r.Height)
	}
	response := &abci.ResponseFinalizeBlock{AppHash: hash, TxResults: []*abci.ExecTxResult{{Code: abci.CodeTypeOK}}}
	// CometBFT activates changes from H at H+2. Keep the mapping from
	// operator order to a distinct consensus key fixed throughout this trial.
	for i, key := range b.keys {
		power, err := s.power(i)
		if err != nil {
			return nil, err
		}
		prev, err := b.current.power(i)
		if err != nil {
			return nil, err
		}
		if power != prev {
			response.ValidatorUpdates = append(response.ValidatorUpdates, abci.Ed25519ValidatorUpdate(key, power))
		}
	}
	b.pending = &s
	return response, nil
}

func (b *bridge) Commit(context.Context, *abci.RequestCommit) (*abci.ResponseCommit, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.pending == nil {
		return nil, errors.New("commit before finalization")
	}
	s, err := b.send(map[string]any{"op": "commit", "height": b.pending.Height})
	if err != nil {
		return nil, err
	}
	if !s.OK || s.Hash != b.pending.Hash || s.Height != b.pending.Height {
		return nil, errors.New("state did not commit")
	}
	b.current = s
	b.pending = nil
	return &abci.ResponseCommit{}, nil
}
