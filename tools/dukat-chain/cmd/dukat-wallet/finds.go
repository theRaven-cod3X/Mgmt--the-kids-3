package main

import (
	"bytes"
	"context"
	"errors"
	"slices"
	"strconv"
	"strings"
	"sync"

	sdk "github.com/cosmos/cosmos-sdk/types"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/hidden/prove"
)

// Finds along hidden ways, and the secret store that they go into (../../realm/find.go). What is in that store stands on this
// computer only, and the chain keeps its seal.

// secretStore is what is in a secret store when the chain keeps this note. Its salt opens that.
type secretStore struct {
	Goods      hidden.Goods
	Note, Salt []byte
}

var goodNames = [hidden.Kinds]string{"wood", "ore", "fish", "grain"}

var findLists sync.Map // by the planet's seed

func findsOf(w realm.World) *hidden.FindList {
	if have, ok := findLists.Load(w.Seed); ok {
		return have.(*hidden.FindList)
	}
	list := w.Finds()
	findLists.Store(w.Seed, list)
	return list
}

// sign is a find that a wallet can walk to from where it is. The place is the open square nearest to it.
type sign struct {
	X     int `json:"x"`
	Y     int `json:"y"`
	Steps int `json:"steps"`
	find  int
}

// signs are the ones near a place, and the place that they were worked out for.
type signs struct {
	planet uint32
	tide   int
	at     hidden.Place
	all    []sign
}

func signsAt(w realm.World, at hidden.Place) (all []sign) {
	open := func(p hidden.Place) bool {
		return p.X >= 0 && p.Y >= 0 && p.X < realm.Side && p.Y < realm.Side && func() bool { t := w.Look(p.X, p.Y, 1, 1).Tiles[0]; return realm.Dry(t) && t != realm.Snow }()
	}
	for i, f := range findsOf(w).Places {
		if max(f.X-at.X, at.X-f.X, f.Y-at.Y, at.Y-f.Y) > hidden.Steps+hidden.Near {
			continue
		}
		if goal, ok := around(f, open); ok {
			if way := hidden.Way(w.Open, at, goal); way != nil {
				all = append(all, sign{goal.X, goal.Y, len(way) - 1, i})
			}
		}
	}
	slices.SortFunc(all, func(a, b sign) int { return a.Steps - b.Steps })
	return all
}

// around is the nearest open square from which one can take a find.
func around(f hidden.Place, open func(hidden.Place) bool) (hidden.Place, bool) {
	for far := range hidden.Near + 1 {
		for dy := -far; dy <= far; dy++ {
			for dx := -far; dx <= far; dx++ {
				if p := (hidden.Place{X: f.X + dx, Y: f.Y + dy}); max(dx, -dx, dy, -dy) == far && open(p) {
					return p, true
				}
			}
		}
	}
	return f, false
}

// foundView is what the page may say about finds. All of it is for the player alone.
type foundView struct {
	Signs []sign `json:"signs,omitempty"`
	// Good is what lies beside the wallet now, if there is anything.
	Good   string `json:"good,omitempty"`
	Pieces int    `json:"pieces"`
	Taken  int    `json:"taken"`
}

// finds looks for them around a wallet on its hidden way. The caller holds the lock.
func (all *walks) finds(w realm.World, chain, address string, planet uint32, out *realm.SettingOut, at hidden.Place) *foundView {
	v := &foundView{Pieces: hidden.FindSize, Taken: len(out.Spent)}
	secret := all.secret(address, chain, planet, out)
	if secret == nil {
		return v
	}
	taken := func(find int) bool {
		mark, err := hidden.Spent(secret, find)
		return err != nil || slices.ContainsFunc(out.Spent, func(old []byte) bool { return bytes.Equal(old, mark[:]) })
	}
	if which := findsOf(w).Beside(at); which >= 0 && out.Walks > uint32(len(out.Spent)) && !taken(which) {
		if kind, err := hidden.KindOf(secret, out.Chance, which); err == nil {
			v.Good = goodNames[kind]
		}
	}
	near := all.signs[address]
	if near == nil || near.planet != planet || near.at != at || near.tide != w.Tide {
		near = &signs{planet, w.Tide, at, signsAt(w, at)}
		all.signs[address] = near
	}
	beside := findsOf(w).Beside(at)
	for _, s := range near.all {
		if s.find != beside && !taken(s.find) {
			v.Signs = append(v.Signs, s)
		}
	}
	return v
}

// storeView is a wallet's secret store. Lost says that what is in it stands on another computer.
type storeView struct {
	Goods realm.Goods `json:"goods"`
	Lost  bool        `json:"lost,omitempty"`
}

func (all *walks) storeOf(chain, address string, planet uint32, p *realm.QueryPlayerResponse) *storeView {
	if len(p.SecretStore) == 0 {
		return nil
	}
	have, ok := all.secretStore(chain, address, planet, p.SecretStore)
	return &storeView{realm.Unsealed(have.Goods), !ok}
}

func (all *walks) secretStore(chain, address string, planet uint32, note []byte) (secretStore, bool) {
	if len(note) == 0 {
		return secretStore{Note: hidden.EmptyStore[:], Salt: make([]byte, len(hidden.Number{}))}, true
	}
	stores := all.sealed(address, chain).Stores[planetKey(planet)]
	if i := slices.IndexFunc(stores, func(s secretStore) bool { return bytes.Equal(s.Note, note) }); i >= 0 {
		return stores[i], true
	}
	return secretStore{}, false
}

// keepStore writes down what a store will hold, before anybody signs it. The one that the chain knows now always stays.
// The caller holds the lock.
func (all *walks) keepStore(chain, address string, planet uint32, now []byte, next secretStore) error {
	have, key := all.sealed(address, chain), planetKey(planet)
	stores := newest(append(slices.Clone(have.Stores[key]), next), keptStops, func(s secretStore) bool { return bytes.Equal(s.Note, now) })
	if have.Stores == nil {
		have.Stores = map[string][]secretStore{}
	}
	have.Stores[key] = stores
	return all.keepSealed(address, have)
}

// newest are the last few of a list, and an older one that is still in use.
func newest[T any](list []T, most int, used func(T) bool) []T {
	cut := max(0, len(list)-most)
	return append(slices.DeleteFunc(slices.Clone(list[:cut]), func(one T) bool { return !used(one) }), list[cut:]...)
}

// takeFind makes the proof that a wallet stands beside a find, and the message with it.
func (all *walks) takeFind(ctx context.Context, c *chain, who sdk.AccAddress, planet uint32, fresh bool) (sdk.Msg, error) {
	now, _, _, err := c.realm(ctx, planet)
	if err != nil {
		return nil, err
	}
	p, err := realm.NewQueryClient(c).Player(ctx, &realm.QueryPlayerRequest{Planet: planet, Address: who.String()})
	if err != nil {
		return nil, plain(err)
	}
	out := p.SettingOut
	if out == nil || !out.Hidden || out.Used || out.Walks == 0 {
		return nil, errors.New("only on a hidden way can you find something, after its first walk")
	}
	w, me := c.worldOf(now), who.String()
	all.mutex.Lock()
	defer all.mutex.Unlock()
	_, at, salt, err := all.hiddenAt(w, c.ChainID, me, planet, p)
	if err != nil {
		return nil, err
	}
	secret, next := all.secret(me, c.ChainID, planet, out), hidden.Fresh()
	if secret == nil {
		return nil, errLost
	}
	note := p.SecretStore
	store, ok := all.secretStore(c.ChainID, me, planet, note)
	switch {
	case !ok && !fresh:
		return nil, errors.New("what is in your secret store stands on another computer. Take this find there, or begin a new store")
	case ok:
		fresh = false
	default:
		store, _ = all.secretStore(c.ChainID, me, planet, nil)
	}
	proof, public, after, err := prove.Find(findsOf(w), hidden.Find{At: hidden.Place{X: int(at.X), Y: int(at.Y)}, Salt: salt, Secret: secret, Chance: out.Chance,
		Store: store.Goods, StoreSalt: store.Salt, AfterSalt: next[:]}, hidden.BindFind(c.ChainID, me, planet))
	if err != nil {
		return nil, err
	}
	if err := all.keepStore(c.ChainID, me, planet, note, secretStore{after, public.After[:], next[:]}); err != nil {
		return nil, err
	}
	return &realm.MsgTakeFind{Player: me, Planet: planet, Spent: public.Spent[:], After: public.After[:], Proof: proof, Fresh: fresh}, nil
}

// openStore makes the proof that a secret store holds what comes out of it, and the message with it.
func (all *walks) openStore(ctx context.Context, c *chain, who sdk.AccAddress, planet uint32, goods *realm.Goods) (sdk.Msg, error) {
	if goods == nil || *goods == (realm.Goods{}) {
		return nil, errors.New("choose what to bring out first")
	}
	p, err := realm.NewQueryClient(c).Player(ctx, &realm.QueryPlayerRequest{Planet: planet, Address: who.String()})
	if err != nil {
		return nil, plain(err)
	}
	take, ok := goods.Secret()
	if !ok {
		return nil, errors.New("there is not so much in your secret store")
	}
	me, next := who.String(), hidden.Fresh()
	all.mutex.Lock()
	defer all.mutex.Unlock()
	store, ok := all.secretStore(c.ChainID, me, planet, p.SecretStore)
	if !ok {
		return nil, errors.New("what is in your secret store stands on another computer, so only that one can open it")
	}
	proof, public, left, err := prove.Take(store.Goods, take, store.Salt, next[:], hidden.BindTake(c.ChainID, me, planet))
	if err != nil {
		return nil, err
	}
	if err := all.keepStore(c.ChainID, me, planet, p.SecretStore, secretStore{left, public.After[:], next[:]}); err != nil {
		return nil, err
	}
	return &realm.MsgOpenStore{Player: me, Planet: planet, Goods: *goods, After: public.After[:], Proof: proof}, nil
}

func shownFind(m *realm.MsgTakeFind) string {
	words := "Put what I found on my hidden way" + onPlanet(m.Planet) + " into my secret store. Nobody learns where I am or what it is"
	if m.Fresh {
		words += ". The store is a new one, and what was in the old one is lost"
	}
	return words
}

func shownOpen(m *realm.MsgOpenStore) string {
	var parts []string
	for i, n := range []uint64{m.Goods.Wood, m.Goods.Ore, m.Goods.Fish, m.Goods.Grain} {
		if n > 0 {
			parts = append(parts, strconv.FormatUint(n, 10)+" "+goodNames[i])
		}
	}
	return "Bring " + strings.Join(parts, ", ") + " from my secret store" + onPlanet(m.Planet) + " into my ordinary one. Everybody sees that, and nobody sees what stays"
}
