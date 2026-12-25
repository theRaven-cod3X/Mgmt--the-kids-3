package main

import dbm "github.com/cosmos/cosmos-db"

// wholeDB keeps each change of a store in one piece until it is written.
//
// The store's tree writes a change to disk whenever it has gathered 100 kB, and its root last. A piece of a planet's board
// is larger than that in every block, so a node that was cut off in between found a block without its root and could not
// start again ("version does not exist"). The tree asks the batch for its size, and here the answer is always zero: it then
// writes once, and the database writes a batch wholly or not at all.
type wholeDB struct{ dbm.DB }

func (d wholeDB) NewBatch() dbm.Batch              { return wholeBatch{d.DB.NewBatch()} }
func (d wholeDB) NewBatchWithSize(n int) dbm.Batch { return wholeBatch{d.DB.NewBatchWithSize(n)} }

type wholeBatch struct{ dbm.Batch }

func (wholeBatch) GetByteSize() (int, error) { return 0, nil }
