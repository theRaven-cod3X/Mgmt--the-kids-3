package worldchain

import (
	"bytes"
	"context"
	"encoding/binary"
	"encoding/json"
	"errors"
	"maps"
	"os/exec"
	"strings"
	"testing"

	"cosmossdk.io/core/header"
	"cosmossdk.io/core/store"
)

// Test-only SDK service. A nested transaction gets an isolated map and only
// the returned write function can publish it into the outer transaction.
type memory struct {
	store.KVStore // The append-only keeper uses only Has, Get, Set.
	rows          map[string][]byte
	failWork      bool
}

func (m *memory) Get(key []byte) ([]byte, error) { return bytes.Clone(m.rows[string(key)]), nil }
func (m *memory) Has(key []byte) (bool, error)   { _, ok := m.rows[string(key)]; return ok, nil }
func (m *memory) Set(key, value []byte) error {
	if m.failWork && bytes.Equal(key, []byte{0}) {
		return errors.New("injected work write error")
	}
	m.rows[string(key)] = bytes.Clone(value)
	return nil
}

type stateKey struct{}
type sdkFixture struct{ height int64 }

func (f *sdkFixture) GetHeaderInfo(context.Context) header.Info { return header.Info{Height: f.height} }
func (f *sdkFixture) OpenKVStore(ctx context.Context) store.KVStore {
	return ctx.Value(stateKey{}).(*memory)
}

func cache(ctx context.Context) (context.Context, func()) {
	parent := ctx.Value(stateKey{}).(*memory)
	child := &memory{rows: maps.Clone(parent.rows), failWork: parent.failWork}
	return context.WithValue(ctx, stateKey{}, child), func() { parent.rows = child.rows }
}

func fixture() (Keeper, *sdkFixture, *memory, context.Context) {
	f := &sdkFixture{height: 1}
	db := &memory{rows: map[string][]byte{}}
	return NewKeeper(f, f, cache), f, db, context.WithValue(context.Background(), stateKey{}, db)
}

// The only external test process runs a fixed, synthetic local fixture script.
// No network request, player files or exported account data are involved.
func TestJavaScriptChain(t *testing.T) {
	out, err := exec.Command("node", "../../scripts/world-chain.mjs", "--fixtures").Output()
	if err != nil {
		t.Fatal(err)
	}
	var chain []Block
	if err := json.Unmarshal(out, &chain); err != nil {
		t.Fatal(err)
	}
	if len(chain) != 3 {
		t.Fatal("expected three levels")
	}
	k, sdk, db, ctx := fixture()
	if work, err := k.Apply(ctx, chain); err != nil || work != 2466816 {
		t.Fatalf("JS parity work %d, error %v", work, err)
	}
	for i, b := range chain {
		got, ok, err := k.Get(ctx, b.ID)
		if err != nil || !ok || got != b || b.Level != i {
			t.Fatalf("wrong world at level %d", i)
		}
	}
	if _, err := k.Apply(ctx, chain[:1]); err == nil {
		t.Fatal("accepted duplicate in history")
	}
	if _, err := k.Apply(ctx, []Block{chain[1], chain[1]}); err == nil {
		t.Fatal("duplicate batch")
	}
	// Two forks share the same root. One child cannot supply a different parent board.
	sdk.height++
	child := chain[1]
	child.Color = 3
	child.Generations, child.Ending, child.End = replay(child, chain[0].End)
	child.ID = child.digest()
	if _, err := k.Apply(ctx, []Block{child}); err != nil {
		t.Fatal(err)
	}
	child.End = strings.Repeat("0", len(child.End))
	child.ID = child.digest()
	if _, err := k.Apply(ctx, []Block{child}); err == nil {
		t.Fatal("accepted incorrect end despite fresh ID")
	}
	if len(db.rows) != 5 {
		t.Fatalf("expected four worlds and work, got %d", len(db.rows))
	}

	k, _, db, ctx = fixture()
	if _, err := k.Apply(ctx, chain[1:]); err == nil {
		t.Fatal("orphaned child")
	}
	wrong := chain[2]
	wrong.Parent = chain[0].ID
	wrong.ID = wrong.digest()
	if _, err := k.Apply(ctx, []Block{chain[0], wrong}); err == nil || len(db.rows) != 0 {
		t.Fatal("skipped a level or retained a partial batch")
	}
	if _, err := k.Apply(ctx, chain[:1]); err != nil {
		t.Fatal(err)
	}
	db.rows[string(worldKey(chain[0].ID))] = []byte("{}")
	if _, err := k.Apply(ctx, chain[1:]); err == nil {
		t.Fatal("accepted damaged parent")
	}
}

func emptyBlock(color int) Block {
	b := Block{Version: 1, Small: strings.Repeat("0", 64), Big: strings.Repeat("0", 256), Color: color, Ending: "empty", End: strings.Repeat("0", 1024)}
	b.ID = b.digest()
	return b
}

func TestAtomicHeightBudget(t *testing.T) {
	k, sdk, db, ctx := fixture()
	b := emptyBlock(1)
	if _, err := k.Apply(ctx, []Block{b, b}); err == nil || len(db.rows) != 0 {
		t.Fatal("duplicate left partial state")
	}
	db.failWork = true
	if _, err := k.Apply(ctx, []Block{b}); err == nil || len(db.rows) != 0 {
		t.Fatal("failed work write retained world")
	}
	db.failWork = false
	cost, _ := ReplayWork(0)
	if cost != 32*32*33 {
		t.Fatal("wrong root work")
	}
	// Start at a full root's work below the ceiling, as if earlier transactions used the rest.
	state := binary.BigEndian.AppendUint64(nil, uint64(sdk.height))
	db.rows["\x00"] = binary.BigEndian.AppendUint64(state, MaxHeightWork-cost)
	if work, err := k.Apply(ctx, []Block{b}); err != nil || work != cost {
		t.Fatalf("exact limit %d: %v", work, err)
	}
	if _, err := k.Apply(ctx, []Block{emptyBlock(2)}); err == nil || len(db.rows) != 2 {
		t.Fatal("per-height cap bypassed across transactions")
	}
	sdk.height++
	if _, err := k.Apply(ctx, []Block{emptyBlock(2)}); err != nil {
		t.Fatal(err)
	}
	sdk.height--
	if _, err := k.Apply(ctx, []Block{emptyBlock(3)}); err == nil {
		t.Fatal("height regression")
	}
	sdk.height = 0
	if _, err := k.Apply(ctx, []Block{b}); err == nil {
		t.Fatal("zero height")
	}
}

func TestMalformedWorlds(t *testing.T) {
	k, _, db, ctx := fixture()
	for i, change := range []func(*Block){
		func(b *Block) { b.Version = 2 }, func(b *Block) { b.Parent = strings.Repeat("0", 64) },
		func(b *Block) { b.Level = -1 }, func(b *Block) { b.Level = 3 }, func(b *Block) { b.Color = 0 }, func(b *Block) { b.Color = 4 },
		func(b *Block) { b.Small = b.Small[1:] }, func(b *Block) { b.Big = "2" + b.Big[1:] },
		func(b *Block) { b.End = "4" + b.End[1:] }, func(b *Block) { b.End = "1" + b.End[1:] },
		func(b *Block) { b.Generations = 1 }, func(b *Block) { b.Generations = 34 }, func(b *Block) { b.Ending = "loop" },
	} {
		b := emptyBlock(1)
		change(&b)
		b.ID = b.digest()
		if _, err := k.Apply(ctx, []Block{b}); err == nil || len(db.rows) != 0 {
			t.Fatalf("accepted malformed world %d", i)
		}
	}
	b := emptyBlock(1)
	b.ID = strings.Repeat("a", 64)
	if _, err := k.Apply(ctx, []Block{b}); err == nil {
		t.Fatal("wrong ID")
	}
	data, _ := json.Marshal(emptyBlock(1))
	for _, text := range []string{
		`{"parent":"",` + string(data[1:]), `{"note":"extra",` + string(data[1:]),
		strings.Replace(string(data), `"level":0`, `"Level":0`, 1),
		strings.Replace(string(data), `"parent":""`, `"parent":null`, 1),
		strings.Replace(string(data), `"parent":"",`, "", 1),
	} {
		var bad Block
		if json.Unmarshal([]byte(text), &bad) == nil {
			t.Fatal("malformed wire object accepted")
		}
	}
}

func TestLifeEndingsAndWrap(t *testing.T) {
	for _, test := range []struct {
		sketch      string
		generations int
		ending      string
	}{
		{"", 0, "empty"}, {"1", 1, "empty"}, {"1100000011", 1, "still"}, {"111", 2, "loop"},
	} {
		b := emptyBlock(2)
		b.Small = test.sketch + b.Small[len(test.sketch):]
		gen, ending, _ := replay(b, "")
		if gen != test.generations || ending != test.ending {
			t.Fatalf("expected %s at %d, got %s at %d", test.ending, test.generations, ending, gen)
		}
	}
	board, next := make([]byte, 1024), make([]byte, 1024)
	board[1023], board[992], board[993] = 3, 2, 1
	step(board, next, 32)
	if next[0] != 3 || next[992] != 2 {
		t.Fatal("wrap, first parent or survivor colour")
	}
	board[993] = 2
	step(board, next, 32)
	if next[0] != 2 {
		t.Fatal("birth should inherit majority colour")
	}
}
