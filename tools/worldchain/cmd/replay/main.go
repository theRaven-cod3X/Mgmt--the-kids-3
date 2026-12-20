// Command replay validates one self-contained array of exported Pip worlds offline.
package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"

	"cosmossdk.io/core/header"
	"cosmossdk.io/core/store"
	db "github.com/cosmos/cosmos-db"
	world "github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/worldchain"
)

const maxBytes = 8 << 20

// One input is one local height with an empty starting store. The working
// database stays private to the transaction until its write callback runs.
type rehearsal struct {
	committed, working *db.MemDB
}
type childKey struct{}

func (r *rehearsal) OpenKVStore(ctx context.Context) store.KVStore {
	if ctx.Value(childKey{}) == r {
		return r.working
	}
	return r.committed
}
func (r *rehearsal) GetHeaderInfo(context.Context) header.Info { return header.Info{Height: 1} }
func (r *rehearsal) cache(ctx context.Context) (context.Context, func()) {
	return context.WithValue(ctx, childKey{}, r), func() { r.committed, r.working = r.working, r.committed }
}

type summary struct {
	Height int64    `json:"height"`
	Work   uint64   `json:"work"`
	Count  int      `json:"count"`
	IDs    []string `json:"ids"`
}

func run(in io.Reader, out io.Writer) error {
	data, err := io.ReadAll(io.LimitReader(in, maxBytes+1))
	if err != nil || len(data) > maxBytes {
		return errors.New("expected at most 8 MiB on stdin")
	}
	d := json.NewDecoder(bytes.NewReader(data))
	if token, err := d.Token(); err != nil || token != json.Delim('[') {
		return errors.New("expected an array of world records")
	}
	cheapest, _ := world.ReplayWork(0)
	var batch []world.Block
	for d.More() {
		if uint64(len(batch)) >= world.MaxHeightWork/cheapest {
			return errors.New("too many world records")
		}
		var b world.Block
		if err := d.Decode(&b); err != nil {
			return fmt.Errorf("invalid world record %d", len(batch))
		}
		batch = append(batch, b)
	}
	if token, err := d.Token(); err != nil || token != json.Delim(']') || len(batch) == 0 {
		return errors.New("expected a complete nonempty array")
	}
	if _, err := d.Token(); err != io.EOF {
		return errors.New("unexpected data after the array")
	}

	ctx := context.Background()
	r := &rehearsal{committed: db.NewMemDB(), working: db.NewMemDB()}
	defer r.committed.Close()
	defer r.working.Close()
	k := world.NewKeeper(r, r, r.cache)
	work, err := k.Apply(ctx, batch)
	if err != nil {
		return err
	}
	result := summary{Height: r.GetHeaderInfo(ctx).Height, Work: work, Count: len(batch), IDs: make([]string, len(batch))}
	for i, b := range batch {
		result.IDs[i] = b.ID
	}
	return json.NewEncoder(out).Encode(result)
}

func main() {
	if len(os.Args) != 1 {
		fmt.Fprintln(os.Stderr, "usage: replay < worlds.json")
		os.Exit(2)
	}
	if err := run(os.Stdin, os.Stdout); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
