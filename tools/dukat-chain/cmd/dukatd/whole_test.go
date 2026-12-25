package main

import (
	"fmt"
	"testing"

	"github.com/stretchr/testify/require"

	"cosmossdk.io/log/v2"
	dbm "github.com/cosmos/cosmos-db"

	"github.com/cosmos/cosmos-sdk/store/v2/rootmulti"
	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
)

// cutDB loses every batch after the first few, as a disk does when the power goes.
type cutDB struct {
	dbm.DB
	left *int
}

func (d cutDB) NewBatch() dbm.Batch              { return cutBatch{d.DB.NewBatch(), d.left} }
func (d cutDB) NewBatchWithSize(n int) dbm.Batch { return cutBatch{d.DB.NewBatchWithSize(n), d.left} }

type cutBatch struct {
	dbm.Batch
	left *int
}

func (b cutBatch) Write() error {
	if *b.left--; *b.left < 0 {
		return nil
	}
	return b.Batch.Write()
}

func (b cutBatch) WriteSync() error { return b.Write() }

func TestANodeStartsAgainAfterAPowerCutInABigBlock(t *testing.T) {
	keys := storetypes.NewKVStoreKeys("bank", "mining", "staking")
	open := func(db dbm.DB) *rootmulti.Store {
		s := rootmulti.NewStore(wholeDB{db}, log.NewNopLogger())
		for _, k := range keys {
			s.MountStoreWithDB(k, storetypes.StoreTypeIAVL, nil)
		}
		s.SetIAVLDisableFastNode(true)
		require.NoError(t, s.LoadLatestVersion())
		return s
	}
	// A block that changes about a megabyte, as a generation of a planet does.
	block := func(s *rootmulti.Store, height int) []byte {
		for _, k := range keys {
			for i := range 256 {
				s.GetKVStore(k).Set(fmt.Appendf(nil, "piece %d", i), append(make([]byte, 4_096), byte(i), byte(height)))
			}
		}
		return s.Commit().Hash
	}
	whole := open(dbm.NewMemDB())
	block(whole, 1)
	want := block(whole, 2)

	for cut := range 8 {
		disk, left := dbm.NewMemDB(), 1_000
		s := open(cutDB{disk, &left})
		block(s, 1)
		left = cut
		block(s, 2)
		again := open(disk)
		if again.LastCommitID().Version == 2 {
			require.GreaterOrEqual(t, cut, 4, "three stores and the block's own line")
			require.Equal(t, want, again.LastCommitID().Hash)
			continue
		}
		require.Equal(t, want, block(again, 2), "cut after %d writes", cut)
	}
}
