package ballot

import (
	"context"
	"errors"
	"strings"
	"sync"

	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"

	codectypes "github.com/cosmos/cosmos-sdk/codec/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
	txtypes "github.com/cosmos/cosmos-sdk/types/tx"
	authtypes "github.com/cosmos/cosmos-sdk/x/auth/types"
)

const (
	ModuleName = "ballot"

	// MostNames is how many seats and candidates a paper may name, and mostPaper how long it may be in bytes. A paper with all
	// 27 seats and six candidates for each fits.
	MostNames = 200
	mostPaper = 2_000
)

// Address is the teller's own. The two contracts with secret votes take opened ballots from nobody else.
func Address() string { return authtypes.NewModuleAddress(ModuleName).String() }

func (m *MsgOpenBallot) vote(chain string) Vote {
	return Vote{Chain: chain, Kind: m.Vote, ID: m.Id, Stage: m.Stage}
}

func (m *MsgOpenBallot) once() (n [32]byte) {
	copy(n[:], m.Once)
	return n
}

// namesOn counts the seats and the candidates of a paper such as "3=1,4;14=".
func namesOn(paper string) int { return strings.Count(paper, "=") + strings.Count(paper, ",") }

// PaperFits tells whether a paper is short enough to be counted. A wallet asks before it seals one.
func PaperFits(paper string) bool {
	return paper != "" && len(paper) <= mostPaper && namesOn(paper) <= MostNames
}

// Gas is the limit of the transaction that opens a ballot with this paper. Each candidate is written anew, with all that they said.
func Gas(paper string) uint64 { return 2_000_000 + 120_000*uint64(namesOn(paper)) }

// ValidateBasic looks only at the message itself.
func (m *MsgOpenBallot) ValidateBasic() error {
	if m.Teller != Address() {
		return sdkerrors.ErrInvalidAddress.Wrap("the chain's teller opens ballots, and nobody else")
	}
	if !(m.Vote == Election && (m.Stage == 1 || m.Stage == 2) && m.Id <= 1<<32-1 || m.Vote == Proposal && m.Stage == 1) {
		return sdkerrors.ErrInvalidRequest.Wrap("there is no such secret vote")
	}
	if !PaperFits(m.Paper) || len(m.Once) != 32 || len(m.Proof) != ProofSize {
		return sdkerrors.ErrInvalidRequest.Wrap("a ballot has a paper, a number and a proof")
	}
	return nil
}

// Transaction carries the message. It has no fee, no sender and no signature, so there is one way only to write it.
func Transaction(m *MsgOpenBallot) ([]byte, error) {
	msg, err := codectypes.NewAnyWithValue(m)
	if err != nil {
		return nil, err
	}
	body, err := (&txtypes.TxBody{Messages: []*codectypes.Any{msg}}).Marshal()
	if err != nil {
		return nil, err
	}
	auth, err := (&txtypes.AuthInfo{Fee: &txtypes.Fee{GasLimit: Gas(m.Paper)}}).Marshal()
	if err != nil {
		return nil, err
	}
	return (&txtypes.TxRaw{BodyBytes: body, AuthInfoBytes: auth}).Marshal()
}

// Teller opens the ballots of the two contracts with secret votes.
type Teller struct {
	// Seals, Opened and Count speak to the contract of the vote. Seals fails unless its ballots are being opened, and from then
	// on the seals stay as they are.
	Seals  func(ctx context.Context, v Vote) ([]string, error)
	Opened func(ctx context.Context, v Vote, once string) (bool, error)
	Count  func(ctx context.Context, v Vote, once, paper string) error

	mu    sync.Mutex
	trees map[Vote]*Seals
}

// mostTrees is how many votes are kept in memory. The largest has four megabytes.
const mostTrees = 8

func (t *Teller) tree(ctx context.Context, v Vote) (*Seals, error) {
	t.mu.Lock()
	defer t.mu.Unlock()
	if known := t.trees[v]; known != nil {
		return known, nil
	}
	list, err := t.Seals(ctx, v)
	if err != nil {
		return nil, err
	}
	tree, err := NewSeals(list)
	if err != nil {
		return nil, err
	}
	if t.trees == nil || len(t.trees) >= mostTrees {
		t.trees = map[Vote]*Seals{}
	}
	t.trees[v] = tree
	return tree, nil
}

// free asks without charging gas. What a node remembers must not change what a transaction uses.
func free(ctx context.Context) sdk.Context {
	return sdk.UnwrapSDKContext(ctx).WithGasMeter(storetypes.NewInfiniteGasMeter())
}

// Check tells before a block whether a ballot would open.
func (t *Teller) Check(ctx sdk.Context, m *MsgOpenBallot) error {
	v, asks := m.vote(ctx.ChainID()), free(ctx)
	opened, err := t.Opened(asks, v, number32(m.once()))
	if err != nil {
		return err
	}
	if opened {
		return sdkerrors.ErrInvalidRequest.Wrap("this ballot is open already")
	}
	tree, err := t.tree(asks, v)
	if err != nil {
		return err
	}
	return tree.Verify(v, m.Paper, m.once(), m.Proof)
}

type server struct{ teller *Teller }

func (s server) OpenBallot(ctx context.Context, m *MsgOpenBallot) (*MsgOpenBallotResponse, error) {
	if err := m.ValidateBasic(); err != nil {
		return nil, err
	}
	v := m.vote(sdk.UnwrapSDKContext(ctx).ChainID())
	// The seals come first: with the last ballot of a recall its vote is over, and the contract shows them no more. But the
	// contract has the first word. It says no in the same way on every computer, also on one that remembers the seals of a
	// vote that is over. When the proof is wrong, nothing of this stays.
	tree, unread := s.teller.tree(free(ctx), v)
	if err := s.teller.Count(ctx, v, number32(m.once()), m.Paper); err != nil {
		return nil, err
	}
	if unread != nil {
		return nil, unread
	}
	if err := tree.Verify(v, m.Paper, m.once(), m.Proof); err != nil {
		if errors.Is(err, ErrProof) {
			return nil, sdkerrors.ErrUnauthorized.Wrap(err.Error())
		}
		return nil, err
	}
	return &MsgOpenBallotResponse{}, nil
}
