package main

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/ballot"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/ballot/prove"
)

// Ballots without names (docs/SECRET-BALLOTS.md). A member seals in their own name, and opens with a proof that says only: this
// is one of the sealed ballots. The transaction that carries it has no sender, no fee and no signature.

// hides tells whether this chain counts the ballots of a contract without names. One that began before has no teller, and there
// everyone opens their own by name.
func (c *chain) hides(ctx context.Context, code uint64) (bool, error) {
	var about struct{ Teller *string }
	err := c.ask(ctx, code, object{"config": object{}}, &about)
	return about.Teller != nil, err
}

// sealOn is what this wallet hands in.
func (c *chain) sealOn(ctx context.Context, vote string, id uint64, stage uint8, voter, paper, salt string) (string, error) {
	code := uint64(assemblyCode)
	if vote == ballot.Election {
		code = senateCode
	}
	hidden, err := c.hides(ctx, code)
	if err != nil {
		return "", err
	}
	if !hidden {
		return seal(vote, id, stage, voter, paper, salt), nil
	}
	if !ballot.PaperFits(paper) {
		return "", errors.New("this ballot names too many. Leave some out")
	}
	return ballot.NewSecret(salt).Seal(paper), nil
}

// unnamed makes the transaction that opens a ballot. It gives nil when the wish is another one, or when this chain opens ballots
// by name.
func (c *chain) unnamed(ctx context.Context, in intent) ([]byte, error) {
	code := uint64(assemblyCode)
	if in.Do == "open_ballot" {
		code = senateCode
	} else if in.Do != "open_vote" {
		return nil, nil
	}
	if hidden, err := c.hides(ctx, code); err != nil || !hidden {
		return nil, err
	}
	v, paper, about := ballot.Vote{Chain: c.ChainID, Kind: ballot.Proposal, ID: in.ID, Stage: 1}, in.Choice, object{"id": in.ID}
	if code == senateCode {
		v.Kind, v.Stage, paper, about = ballot.Election, uint32(in.Stage), in.Ballot, object{"election": in.ID, "stage": in.Stage}
	}
	if !saltOK(in.Salt) || paper == "" {
		return nil, errors.New("this ballot is empty")
	}
	const most = 500
	var list []string
	for about["limit"] = most; ; {
		var page [][2]string // whose it is, and the seal
		if err := c.ask(ctx, code, object{"closed_seals": about}, &page); err != nil {
			return nil, err
		}
		for _, one := range page {
			list, about["start_after"] = append(list, one[1]), one[0]
		}
		if len(page) < most {
			break
		}
	}
	seals, err := ballot.NewSeals(list)
	if err != nil {
		return nil, err
	}
	secret := ballot.NewSecret(in.Salt)
	proof, err := prove.Prove(seals, v, paper, secret)
	if err != nil {
		return nil, err
	}
	once := secret.Once(v)
	return ballot.Transaction(&ballot.MsgOpenBallot{Teller: ballot.Address(), Vote: v.Kind, Id: v.ID, Stage: v.Stage, Paper: paper, Once: once[:], Proof: proof})
}

// unnamedWords is what a person reads before such a ballot goes out.
func (c *chain) unnamedWords(ctx context.Context, in intent) (string, error) {
	inside, err := c.inside(ctx, in)
	return "Open a sealed ballot without a name. Everyone can read what is on it, and nobody whose it is\n" + inside, err
}

// nothing is the fee of an opened ballot.
const nothing = "0 DUKT"

const openedMark = " opened"

func (c *chain) sendBallot(dir, key string, tx []byte) (string, error) {
	hash, err := c.broadcast(tx)
	if err != nil && strings.Contains(err.Error(), "open already") { // the answer to an earlier try got lost
		return "", errors.Join(err, openedOne(dir, key))
	}
	return hash, err
}

func voteKey(chainID, who string, in intent) string {
	if in.Do == "open_vote" {
		return fmt.Sprintf("%s %s proposal %d", chainID, who, in.ID)
	}
	return ballotKey(chainID, who, in.ID, in.Stage)
}

// openedOne notes that a ballot of this wallet is open, because the chain cannot tell. What was on it is forgotten here.
func openedOne(dir, key string) error {
	return changeBallots(dir, func(list map[string]string) {
		delete(list, key)
		list[key+openedMark] = "yes"
	})
}
