package mining

import (
	"context"
	"sync"
	"sync/atomic"
)

// Search tries 0, 1, 2 and so on until one is an answer. It counts in tries, which others may read meanwhile.
func (p Puzzle) Search(ctx context.Context, cpus int, tries *atomic.Uint64) (uint64, error) {
	if err := p.check(); err != nil {
		return 0, err
	}
	ctx, done := context.WithCancel(ctx)
	defer done()
	found := make(chan uint64, max(1, cpus))
	var all sync.WaitGroup
	for range max(1, cpus) {
		all.Add(1)
		go func() {
			defer all.Done()
			for ctx.Err() == nil {
				if n := tries.Add(1) - 1; p.Try(n) {
					found <- n
					done()
				}
			}
		}()
	}
	all.Wait()
	select {
	case n := <-found:
		return n, nil
	default:
		return 0, ctx.Err()
	}
}
