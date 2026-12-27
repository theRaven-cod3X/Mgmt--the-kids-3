package mining

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"errors"
	"fmt"
	"math/bits"
	"runtime"
	"slices"
	"sync"

	"cosmossdk.io/core/store"
	"cosmossdk.io/math"

	storetypes "github.com/cosmos/cosmos-sdk/store/v2/types"
	sdk "github.com/cosmos/cosmos-sdk/types"
	sdkerrors "github.com/cosmos/cosmos-sdk/types/errors"
)

// A planet is one board that nobody owns. All validators grow it together, one generation every five seconds, and it is ready
// after 16,000. Then it changes no more, and the next one begins. The rules of Life leave no choice, so there is nothing
// to find in a generation: every validator computes it, and the block after holds only where they agree. When the board
// doubles, there is something to find: a drawing that goes on developing for long. That is a race (race.go).
// docs/PLANET.md has the rules and what was measured.
//
// The board stays in memory, because it is far too big to write down in every block. The chain keeps its hash of each
// generation, and the whole board now and then. A node that starts plays on from there.

const (
	planetSide = 16_384
	// PlanetReady is the generation at which the planet can be played on, and also the way to the next planet.
	PlanetReady = 16_000

	pieceSide = 256 // of one land in ../realm
	pieceSize = pieceSide * pieceSide / 8

	pageOfPlanted = 100
)

var (
	planetPrefix  = []byte{0x08} // by number. The last one is growing
	groundPrefix  = []byte{0x09} // a planet's board in pieces, by its number
	plantedPrefix = []byte{0x0a} // by the planet's number and the world
	faultPrefix   = []byte{0x0b}
	livedPrefix   = []byte{0x0c} // what a world had lived when it was planted last
	picturePrefix = []byte{0x0d} // of a planet that is ready, by its number
	growingKey    = []byte{0x0e} // the number of the last planet
)

// timetable says when the planet doubles. Tests have a shorter one.
type timetable struct {
	side  int    // at the beginning
	stage uint64 // generations between two doublings
	keep  uint64 // generations between two boards that the chain writes down
	step  int64  // milliseconds from one generation to the next
	ready uint64
	// goal is how many generations a drawing lives that makes the planet so wide.
	goal func(side int) uint64
}

// The five stages have the same length, so the widest board has 3,200 generations to calm down. Each search takes about
// three times as long as the one before.
var planetTimes = timetable{side: 1024, stage: PlanetReady / 5, keep: 400, step: 5_000, ready: PlanetReady, goal: func(side int) uint64 {
	return 18_000 + 2_000*uint64(bits.Len(uint(side/2048))-1)
}}

// Validators is what the planet has to know and do about them (../dukat/ground.go).
type Validators interface {
	Operator(ctx context.Context, signer sdk.ConsAddress) (string, error)
	PayGround(ctx context.Context, operator string) (math.Int, error)
	PunishGround(ctx context.Context, signer sdk.ConsAddress) (math.Int, error)
	TopUpBy(ctx context.Context, operator string) (int64, error)
}

// ground is what a node has in memory. Only one thing here ever reaches a block by itself, a drawing it has found, and
// everybody checks that.
type ground struct {
	times  timetable
	seeker seeker

	mu     sync.Mutex
	number uint32
	at     uint64 // the generation of run
	hash   string
	run    *run

	picture   []byte // of the board with this hash
	pictureOf string
}

func numbered(prefix []byte, n uint32) []byte {
	return binary.BigEndian.AppendUint32(slices.Clone(prefix), n)
}

// planet is the one that grows now, or that is ready since this block.
func (k Keeper) planet(ctx context.Context) (p Planet, found bool, err error) {
	return k.planetBy(ctx, 0)
}

// planetBy is a planet by its number. 0 is the one that grows now.
func (k Keeper) planetBy(ctx context.Context, number uint32) (p Planet, found bool, err error) {
	if number == 0 {
		data, err := k.store.OpenKVStore(ctx).Get(growingKey)
		if err != nil || len(data) != 4 {
			return p, false, err
		}
		number = binary.BigEndian.Uint32(data)
	}
	found, err = k.load(ctx, numbered(planetPrefix, number), &p)
	return p, found, err
}

// SharedBoard is the hash of a planet's finished board. Before it is ready there is none.
func (k Keeper) SharedBoard(ctx context.Context, number uint32) (string, bool, error) {
	p, found, err := k.planetBy(ctx, max(1, number))
	if err != nil || !found || p.Generation < k.ground.times.ready {
		return "", false, err
	}
	return p.BoardHash, true, nil
}

// SharedPiece is one land of a finished board. It always comes from the store, so it costs the same on every node.
func (k Keeper) SharedPiece(ctx context.Context, number uint32, x, y int) ([]byte, error) {
	if _, ready, err := k.SharedBoard(ctx, number); err != nil {
		return nil, err
	} else if !ready || x < 0 || y < 0 || x >= planetSide/pieceSide || y >= planetSide/pieceSide {
		return nil, sdkerrors.ErrInvalidRequest.Wrap("this shared planet has no such land yet")
	}
	data, err := piece(k.store.OpenKVStore(ctx), numbered(groundPrefix, number), x, y)
	return data, err
}

// growPlanet plays the planet's next generation once its time has come. A planet that is ready is followed by the next one,
// and the first begins in the first block that knows of planets.
func (k Keeper) growPlanet(ctx context.Context) error {
	p, found, err := k.planet(ctx)
	if err != nil {
		return err
	}
	g := k.ground
	g.mu.Lock()
	defer g.mu.Unlock()
	now := sdk.UnwrapSDKContext(ctx)
	at := now.BlockTime().UnixMilli()
	if found && at < p.NextStep {
		return nil
	}
	// It keeps to its times, whichever blocks they fall into. After a pause it goes on from now and doesn't catch up.
	due := p.NextStep + g.times.step
	if due <= at {
		due = at + g.times.step
	}
	if !found || p.Generation >= g.times.ready {
		p = Planet{Number: p.Number + 1, Began: now.BlockHeight(), Side: uint32(g.times.side), NextStep: due}
		p.Seed = p.nextSeed(now)
		b := newBoard(g.times.side)
		b.sow(p.drawing(now.ChainID(), "", 0), 0)
		if err := k.plantWorlds(ctx, &p, b, 0); err != nil {
			return err
		}
		g.number, g.run = p.Number, newRun(b)
		now.EventManager().EmitEvent(sdk.NewEvent("planet_began", sdk.NewAttribute("planet", fmt.Sprint(p.Number)), sdk.NewAttribute("side", fmt.Sprint(p.Side))))
		if err := k.store.OpenKVStore(ctx).Set(growingKey, binary.BigEndian.AppendUint32(nil, p.Number)); err != nil {
			return err
		}
		return k.keepPlanet(ctx, &p, true)
	}
	if err := k.remember(ctx, p); err != nil {
		return err
	}
	g.run.step()
	p.Generation++
	p.NextStep = due
	wider := int(p.Side) < planetSide && p.Generation < g.times.ready && p.Generation%g.times.stage == 0
	if wider {
		if err := k.widen(ctx, &p); err != nil {
			return err
		}
	}
	if err := k.keepPlanet(ctx, &p, wider || p.Generation%g.times.keep == 0 || p.Generation == g.times.ready); err != nil {
		return err
	}
	if p.Generation == g.times.ready {
		now.EventManager().EmitEvent(sdk.NewEvent("planet_ready", sdk.NewAttribute("planet", fmt.Sprint(p.Number)), sdk.NewAttribute("board", p.BoardHash)))
		if err := k.store.OpenKVStore(ctx).Set(numbered(picturePrefix, p.Number), g.run.now.picture()); err != nil {
			return err
		}
		g.run = nil // up to 64 MB
	}
	return nil
}

// keepPlanet writes down where the planet is, and the board too if it is time for that.
func (k Keeper) keepPlanet(ctx context.Context, p *Planet, whole bool) error {
	g := k.ground
	p.BoardHash = g.run.now.hash()
	g.at, g.hash = p.Generation, p.BoardHash
	if whole {
		if err := g.run.now.keep(k.store.OpenKVStore(ctx), numbered(groundPrefix, p.Number)); err != nil {
			return err
		}
		p.Kept = p.Generation
	}
	return k.save(ctx, numbered(planetPrefix, p.Number), p)
}

// remember makes sure that the board in memory is the planet's. A node that has just started plays the generations since
// the chain wrote the board down.
func (k Keeper) remember(ctx context.Context, p Planet) error {
	g := k.ground
	if g.run != nil && g.number == p.Number && g.at == p.Generation && g.hash == p.BoardHash {
		return nil
	}
	b, err := openPieces(k.store.OpenKVStore(ctx), numbered(groundPrefix, p.Number), int(p.Side))
	if err != nil {
		return err
	}
	r := newRun(b)
	for range p.Generation - p.Kept {
		r.step()
	}
	if hash := r.now.hash(); hash != p.BoardHash {
		return fmt.Errorf("this computer's board of generation %d is %s, and the chain's is %s", p.Generation, hash, p.BoardHash)
	}
	g.number, g.at, g.hash, g.run = p.Number, p.Generation, p.BoardHash, r
	return nil
}

// widen makes the planet twice as wide. The board it had stays in the top left quarter. The other three are new ground: hashed
// squares that follow the drawing, the drawing itself in the middle of the last quarter, and in the first two the worlds of
// players that are not on the planet yet.
func (k Keeper) widen(ctx context.Context, p *Planet) error {
	now, old := sdk.UnwrapSDKContext(ctx), k.ground.run.now
	if p.open() { // nobody has found any, so the chain draws the ground itself
		p.Grounds = append(p.Grounds, Ground{Side: p.Side * 2, Height: now.BlockHeight(), Paid: "0"})
	}
	found := p.Grounds[len(p.Grounds)-1]
	d := p.drawing(now.ChainID(), found.Signer, found.Nonce)
	b := newBoard(old.n * 2)
	for y := range old.n {
		copy(b.cells[y*b.w:], old.cells[y*old.w:][:old.w])
	}
	b.sow(d, old.n)
	b.lay(d.board().bytes(), testSide, old.n+(old.n-testSide)/2, old.n+(old.n-testSide)/2)
	if err := k.plantWorlds(ctx, p, b, old.n); err != nil {
		return err
	}
	p.Side *= 2
	p.Seed = p.nextSeed(now)
	k.ground.run = newRun(b)
	now.EventManager().EmitEvent(sdk.NewEvent("planet_grew", sdk.NewAttribute("planet", fmt.Sprint(p.Number)), sdk.NewAttribute("side", fmt.Sprint(p.Side)),
		sdk.NewAttribute("generation", fmt.Sprint(p.Generation)), sdk.NewAttribute("operator", found.Operator)))
	return nil
}

// nextSeed is new in this block: it holds the fingerprint of everything the block before did.
func (p Planet) nextSeed(now sdk.Context) string {
	sum := sha256.Sum256(fmt.Appendf(nil, "pip-planet/1\n%s\n%d\n%d\n%s\n%x", now.ChainID(), p.Number, p.Side, p.BoardHash, now.BlockHeader().AppHash))
	return hex.EncodeToString(sum[:])
}

// sow fills the board with hashed squares, three in eight alive, except for the corner of the board before.
func (b *board) sow(d drawing, before int) {
	seed := d.seed()
	var all sync.WaitGroup
	for part := range split(b.n) {
		all.Go(func() {
			var hashed [96]byte // 256 squares need three hashes, because three in eight live
			for y := part.from; y < part.to; y++ {
				row := b.cells[y*b.w:][:b.w]
				for x := range row {
					if y < before && x < before/64 {
						continue
					}
					if x%4 == 0 {
						for i := range 3 {
							sum := sha256.Sum256(binary.BigEndian.AppendUint32(append(seed[:], 'w', byte(i)), uint32(y*b.w+x)))
							copy(hashed[i*32:], sum[:])
						}
					}
					one := func(i int) uint64 { return binary.LittleEndian.Uint64(hashed[i*32+x%4*8:]) }
					row[x] = (one(0) | one(1)) & one(2)
				}
			}
		})
	}
	all.Wait()
}

// ---------- The players' worlds ----------

// plantWorlds puts worlds onto the planet's new ground, the biggest first: those that were never planted, and those that
// have lived on since they were planted on a planet before. At the beginning that
// is the whole board, and later the quarters beside and below the old one. Who finds no room waits for the next doubling.
func (k Keeper) plantWorlds(ctx context.Context, p *Planet, b *board, before int) error {
	kv := k.store.OpenKVStore(ctx)
	type one struct {
		id, owner string
		side      int
		lived     uint64
		wide      uint32 // how wide its board is, past 512 by 512. Only its first 512 by 512 squares are planted, so that everybody finds room
	}
	var all []one
	it, err := kv.Iterator(worldPrefix, storetypes.PrefixEndBytes(worldPrefix))
	if err != nil {
		return err
	}
	for ; it.Valid(); it.Next() {
		var w World
		if err := w.Unmarshal(it.Value()); err != nil {
			return errors.Join(err, it.Close())
		}
		if w.Generations > 0 { // a match that the next block settles has no board yet
			all = append(all, one{w.Id, w.Owner, min(w.Width(), testSide), w.Generations, w.Side})
		}
	}
	if err := it.Close(); err != nil {
		return err
	}
	slices.SortStableFunc(all, func(a, b one) int { return b.side - a.side }) // and by ID, as the store has them
	free, room := 0, b.n*b.n/firstSide/firstSide                              // in places for the smallest board
	if before > 0 {
		room = 2 * before * before / firstSide / firstSide
	}
	for _, w := range all {
		places := w.side * w.side / firstSide / firstSide
		if free+places > room {
			continue // a smaller one may still fit
		}
		at := append(numbered(plantedPrefix, p.Number), w.id...)
		if there, err := kv.Has(at); err != nil {
			return err
		} else if there {
			continue
		}
		if had, err := kv.Get(key(livedPrefix, w.id)); err != nil {
			return err
		} else if had != nil && binary.BigEndian.Uint64(had) >= w.lived {
			continue
		}
		if err := kv.Set(key(livedPrefix, w.id), binary.BigEndian.AppendUint64(nil, w.lived)); err != nil {
			return err
		}
		var packed []byte
		if w.wide > 0 {
			packed, err = part(kv, w.id, w.wide, 0, 0)
		} else {
			packed, err = kv.Get(key(boardPrefix, w.id))
		}
		if err != nil {
			return err
		}
		if len(packed) != w.side*w.side/8 {
			return sdkerrors.ErrLogic.Wrapf("world %s has no board", w.id)
		}
		// The places follow each other in squares of squares. All sides are 32 times a power of two and the biggest comes first, so
		// every world lies in one piece.
		x, y := unfold(free)
		if before > 0 {
			quarter := before * before / firstSide / firstSide
			x, y = unfold(free % quarter)
			if free < quarter {
				x += before / firstSide
			} else {
				y += before / firstSide
			}
		}
		x, y, free = x*firstSide, y*firstSide, free+places
		b.lay(packed, w.side, x, y)
		if err := k.save(ctx, at, &Planted{World: w.id, Owner: w.owner, X: uint32(x), Y: uint32(y), Side: uint32(w.side), Generation: p.Generation, Planet: p.Number, Lived: w.lived}); err != nil {
			return err
		}
		sdk.UnwrapSDKContext(ctx).EventManager().EmitEvent(sdk.NewEvent("world_planted", sdk.NewAttribute("world", w.id), sdk.NewAttribute("owner", w.owner),
			sdk.NewAttribute("x", fmt.Sprint(x)), sdk.NewAttribute("y", fmt.Sprint(y)), sdk.NewAttribute("side", fmt.Sprint(w.side))))
	}
	return nil
}

// unfold takes the even bits of a place for x and the odd ones for y.
func unfold(at int) (x, y int) {
	for i := range 16 {
		x |= at >> (2 * i) & 1 << i
		y |= at >> (2*i + 1) & 1 << i
	}
	return x, y
}

// ---------- The board in pieces ----------

// pieceKey is where one piece of a board lies. The prefix is the board's: of the planet, or of a world (wide.go).
func pieceKey(prefix []byte, x, y int) []byte {
	return binary.BigEndian.AppendUint16(binary.BigEndian.AppendUint16(slices.Clone(prefix), uint16(y)), uint16(x))
}

// piece is one of them, packed as in QueryWorldResponse.
func piece(kv store.KVStore, prefix []byte, x, y int) ([]byte, error) {
	data, err := kv.Get(pieceKey(prefix, x, y))
	if data == nil {
		data = make([]byte, pieceSize)
	}
	return data, err
}

// lay puts a packed board of side n on b, with its corner at left and top. All three are multiples of 64, or of 32 if n is 32.
func (b *board) lay(packed []byte, n, left, top int) {
	if n < 64 {
		for y := range n {
			at, half := (top+y)*b.w+left/64, uint(left%64)
			b.cells[at] = b.cells[at]&^(0xffffffff<<half) | uint64(binary.LittleEndian.Uint32(packed[y*4:]))<<half
		}
		return
	}
	for y := range n {
		for x := range n / 64 {
			b.cells[(top+y)*b.w+left/64+x] = binary.LittleEndian.Uint64(packed[(y*n/64+x)*8:])
		}
	}
}

// cut is the reverse of lay.
func (b *board) cut(n, left, top int) []byte {
	out := make([]byte, 0, n*n/8)
	for y := range n {
		for x := range n / 64 {
			out = binary.LittleEndian.AppendUint64(out, b.cells[(top+y)*b.w+left/64+x])
		}
	}
	return out
}

// keep writes the pieces that have changed. One without life takes no room.
func (b *board) keep(kv store.KVStore, prefix []byte) error {
	for y := range b.n / pieceSide {
		for x := range b.n / pieceSide {
			at, now := pieceKey(prefix, x, y), b.cut(pieceSide, x*pieceSide, y*pieceSide)
			was, err := kv.Get(at)
			if err != nil {
				return err
			}
			switch {
			case Living(now) == 0:
				if was != nil {
					err = kv.Delete(at)
				}
			case !bytes.Equal(was, now):
				err = kv.Set(at, now)
			}
			if err != nil {
				return err
			}
		}
	}
	return nil
}

// openPieces lays them on a board of this side, from the top left corner.
func openPieces(kv store.KVStore, prefix []byte, side int) (*board, error) {
	b := newBoard(side)
	it, err := kv.Iterator(prefix, storetypes.PrefixEndBytes(prefix))
	if err != nil {
		return nil, err
	}
	defer it.Close()
	for ; it.Valid(); it.Next() {
		at := it.Key()[len(prefix):]
		if len(at) != 4 || len(it.Value()) != pieceSize {
			return nil, sdkerrors.ErrLogic.Wrap("a piece of a board is damaged")
		}
		b.lay(it.Value(), pieceSide, int(binary.BigEndian.Uint16(at[2:]))*pieceSide, int(binary.BigEndian.Uint16(at))*pieceSide)
	}
	return b, nil
}

type rows struct{ from, to int }

// split shares the rows of a board among this computer's processors, in whole tiles. The result never depends on how many
// there are.
func split(n int) func(yield func(rows) bool) {
	parts, tiles := 1, n/tileRows
	if n >= 2048 {
		parts = max(1, min(runtime.GOMAXPROCS(0), 8))
	}
	return func(yield func(rows) bool) {
		for i := range parts {
			if !yield(rows{tiles * i / parts * tileRows, tiles * (i + 1) / parts * tileRows}) {
				return
			}
		}
	}
}

// ---------- Showing ----------

const pictureSide = 512

// PlanetPiece is one land's part of the planet, packed as in QueryWorldResponse, and its generation.
func (k Keeper) PlanetPiece(ctx context.Context, number, x, y uint32) (uint64, []byte, error) {
	p, found, err := k.planetBy(ctx, number)
	if err != nil {
		return 0, nil, err
	}
	if most := p.Side / pieceSide; !found || x >= most || y >= most {
		return 0, nil, sdkerrors.ErrInvalidRequest.Wrap("the planet has no such piece")
	}
	g := k.ground
	g.mu.Lock()
	defer g.mu.Unlock()
	if g.run != nil && g.number == p.Number && int(max(x, y)) < g.run.now.n/pieceSide {
		return g.at, g.run.now.cut(pieceSide, int(x)*pieceSide, int(y)*pieceSide), nil
	}
	data, err := piece(k.store.OpenKVStore(ctx), numbered(groundPrefix, p.Number), int(x), int(y))
	return p.Kept, data, err
}

func (k Keeper) planetPicture(ctx context.Context, number uint32) (*QueryPlanetPictureResponse, error) {
	p, found, err := k.planetBy(ctx, number)
	if err != nil {
		return nil, err
	}
	if !found {
		return nil, sdkerrors.ErrNotFound.Wrap("this chain has no such planet yet")
	}
	if p.Generation >= k.ground.times.ready {
		points, err := k.store.OpenKVStore(ctx).Get(numbered(picturePrefix, p.Number))
		return &QueryPlanetPictureResponse{Generation: p.Generation, Side: p.Side, Points: points}, err
	}
	g := k.ground
	g.mu.Lock()
	defer g.mu.Unlock()
	res := &QueryPlanetPictureResponse{Generation: p.Kept, Side: p.Side}
	of := fmt.Sprintf("%d kept %d", p.Number, p.Kept)
	var b *board
	if g.run != nil && g.number == p.Number {
		b, res.Generation, res.Side, of = g.run.now, g.at, uint32(g.run.now.n), g.hash
	}
	if of != g.pictureOf {
		if b == nil {
			if b, err = openPieces(k.store.OpenKVStore(ctx), numbered(groundPrefix, p.Number), int(p.Side)); err != nil {
				return nil, err
			}
		}
		g.picture, g.pictureOf = b.picture(), of
	}
	res.Points = g.picture
	return res, nil
}

// picture shrinks a wide board to 512 by 512 points.
func (b *board) picture() []byte {
	out, scale := make([]byte, pictureSide*pictureSide), b.n/pictureSide
	for y := range pictureSide {
		for x := range pictureSide {
			alive := 0
			for row := range scale {
				line := b.cells[(y*scale+row)*b.w:][:b.w]
				if scale >= 64 {
					for _, word := range line[x*scale/64 : (x+1)*scale/64] {
						alive += bits.OnesCount64(word)
					}
				} else {
					alive += bits.OnesCount64(line[x*scale/64] >> (x * scale % 64) & (1<<scale - 1))
				}
			}
			out[y*pictureSide+x] = byte((alive*255 + scale*scale - 1) / (scale * scale))
		}
	}
	return out
}

// hash takes the board line by line, because a copy of the widest one is 32 MB.
func (b *board) hash() string {
	sum := sha256.New()
	line := make([]byte, 0, b.w*8)
	for y := range b.n {
		line = line[:0]
		for _, word := range b.cells[y*b.w:][:b.w] {
			line = binary.LittleEndian.AppendUint64(line, word)
		}
		sum.Write(line)
	}
	return hex.EncodeToString(sum.Sum(nil))
}
