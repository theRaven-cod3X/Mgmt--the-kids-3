package app

import (
	"encoding/base64"
	"encoding/json"
	"os"
	"slices"
	"testing"

	"github.com/cosmos/cosmos-sdk/crypto/keys/secp256k1"
	authtypes "github.com/cosmos/cosmos-sdk/x/auth/types"
	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/envelope"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/city"
	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm/pilot"
)

func (w walkers) city(land uint32) realm.City {
	var res realm.QueryCityResponse
	w.ask("City", &realm.QueryCityRequest{Land: land}, &res)
	return res.City
}

// The log of some days in which nobody does anything.
func firstDays(days int) []byte {
	log := []byte{}
	for range days {
		log = append(log, 0xa0, 0x02, 0) // 288 times five minutes, and nothing
	}
	return log
}

func TestACityIsSavedOnALand(t *testing.T) {
	player, rival := secp256k1.GenPrivKey(), secp256k1.GenPrivKey()
	w := walkers{miners{newChain(t, 1, func(state map[string]json.RawMessage, a *App) {
		for _, p := range []*secp256k1.PrivKey{player, rival} {
			give(account(p), 50)(state, a)
		}
	}), t}}
	purse := func() int64 { return w.balance(authtypes.NewModuleAddress(envelope.PurseName)) }
	gate := realm.Gates("Pip")[2]
	p, err := pilot.Trip(realm.Start{World: realm.World{Seed: "Pip"}, Player: account(player).String(), Number: 1, X: gate.X, Y: gate.Y, Friend: -1, Room: realm.LandsEach})
	require.NoError(t, err)
	w.must(player, &realm.MsgTrip{Player: account(player).String(), Number: 1, Start: landOf(gate.X, gate.Y), Log: p.Log})
	land := w.lands()[0]

	begin := w.city(land.Number)
	require.Zero(t, begin.Saves)
	require.Empty(t, begin.Data)
	require.Equal(t, land.X, begin.X)
	save := &realm.MsgSaveCity{Owner: account(player).String(), Land: land.Number, Log: firstDays(2)}
	for what, change := range map[string]func(*realm.MsgSaveCity){
		"a later session":  func(m *realm.MsgSaveCity) { m.Number = 1 },
		"nobody's land":    func(m *realm.MsgSaveCity) { m.Land = 3 },
		"no such planet":   func(m *realm.MsgSaveCity) { m.Planet = 9 },
		"a cut log":        func(m *realm.MsgSaveCity) { m.Log = m.Log[:len(m.Log)-1] },
		"a false move":     func(m *realm.MsgSaveCity) { m.Log = append(m.Log, 0, 1, 2, 44, 44) }, // a road through the market square
		"time after it":    func(m *realm.MsgSaveCity) { m.Log = append(m.Log, 0, 1, 2, 50, 40, 1, 0) },
		"two buildings":    func(m *realm.MsgSaveCity) { m.Log = append(m.Log, 0, 1, 3, 52, 50, 0, 1, 3, 55, 50) },
		"too many days":    func(m *realm.MsgSaveCity) { m.Log = firstDays(realm.CityDays + 1) },
		"nothing happened": func(m *realm.MsgSaveCity) { m.Log = nil },
	} {
		bad := *save
		bad.Log = slices.Clone(save.Log)
		change(&bad)
		require.NotZero(t, w.send(player, &bad).Code, what)
	}
	other := *save
	other.Owner = account(rival).String()
	require.NotZero(t, w.send(rival, &other).Code, "only the owner")
	require.Zero(t, w.city(land.Number).Saves)

	had, saved := w.balance(account(player)), purse()
	res := w.must(player, save)
	t.Logf("two days took %d gas", res.GasUsed)
	require.Equal(t, int64(realm.CityFee+sendFee), had-w.balance(account(player)), "a groš, and the network's fee")
	require.Equal(t, int64(realm.CityFee/2), purse()-saved)
	require.NotZero(t, w.send(player, save).Code, "a session counts once")

	one := w.city(land.Number)
	require.EqualValues(t, 1, one.Saves)
	c, err := one.Open(realm.Planet{Seed: "Pip"})
	require.NoError(t, err)
	require.Equal(t, 480+2*city.Day, c.Minutes)
	require.Equal(t, seedOf(t, begin), c.Seed, "the old number counts for some days")
	turn := c.Turn
	require.NotNil(t, turn, "the block brings a new one")
	require.Equal(t, 6*city.Day, turn.At, "from the first midnight on that is three days away")
	require.NotEqual(t, c.Seed, turn.Seed)

	// It goes on from there, and it goes along with the land.
	save.Number, save.Log = 1, []byte{0xa0, 0x02, 0}
	w.must(player, save)
	c, err = w.city(land.Number).Open(realm.Planet{Seed: "Pip"})
	require.NoError(t, err)
	require.Equal(t, turn, c.Turn, "nobody can save again until a number suits")
	w.must(player, &realm.MsgGiveLand{Owner: save.Owner, Number: land.Number, To: account(rival).String()})
	// A road is laid in one transaction, in the block that has it, though no time went by.
	had = w.balance(account(rival))
	w.must(rival, &realm.MsgSaveCity{Owner: account(rival).String(), Land: land.Number, Number: 2, Log: []byte{0, 1, 2, 50, 40, 0, 1, 2, 50, 39}})
	require.Equal(t, int64(realm.CityFee+sendFee), had-w.balance(account(rival)))
	save.Number = 3
	require.NotZero(t, w.send(player, save).Code, "it is the rival's now")
	save.Owner = account(rival).String()
	w.must(rival, save)
	require.EqualValues(t, 4, w.city(land.Number).Saves)
	save.Number, save.Log = 4, firstDays(2)
	w.must(rival, save)
	c, err = w.city(land.Number).Open(realm.Planet{Seed: "Pip"})
	require.NoError(t, err)
	require.Equal(t, turn.Seed, c.Seed, "its time has come")
	require.Greater(t, c.Turn.At, c.Minutes, "and the next one waits")
	require.Equal(t, one.Founded, w.city(land.Number).Founded)
}

func (w walkers) spirit(who *secp256k1.PrivKey) realm.Spirit {
	var res realm.QuerySpiritResponse
	w.ask("Spirit", &realm.QuerySpiritRequest{Address: account(who).String()}, &res)
	return res.Spirit
}

func TestAWalletRecordsItsAnimal(t *testing.T) {
	player := secp256k1.GenPrivKey()
	w := walkers{miners{newChain(t, 1, give(account(player), 50)), t}}
	keep := func(s realm.Spirit) *realm.MsgKeepSpirit {
		return &realm.MsgKeepSpirit{Owner: account(player).String(), Spirit: s}
	}
	require.Empty(t, w.spirit(player))
	for what, bad := range map[string]realm.Spirit{
		"no animal":            {},
		"a cat":                {Animal: "cat"},
		"gold":                 {Animal: "ox", Element: "gold"},
		"own without element":  {Animal: "ox", Own: true},
		"a date in its place":  {Animal: "ox", Element: "1985-05-05"},
		"a date by the animal": {Animal: "ox 1985"},
	} {
		require.NotZero(t, w.send(player, keep(bad)).Code, what)
	}
	require.Empty(t, w.spirit(player))

	had := w.balance(account(player))
	ox := realm.Spirit{Animal: "ox", Element: "wood", Own: true}
	w.must(player, keep(ox))
	require.Equal(t, int64(realm.SpiritFee+sendFee), had-w.balance(account(player)), "a groš, and the network's fee")
	require.Equal(t, ox, w.spirit(player))
	require.NotZero(t, w.send(player, keep(ox)).Code, "it is there already")
	require.Empty(t, w.spirit(secp256k1.GenPrivKey()), "nobody else has it")

	// A city takes the animal in with a save, and not in the middle of one.
	gate := realm.Gates("Pip")[2]
	p, err := pilot.Trip(realm.Start{World: realm.World{Seed: "Pip"}, Player: account(player).String(), Number: 1, X: gate.X, Y: gate.Y, Friend: -1, Room: realm.LandsEach})
	require.NoError(t, err)
	w.must(player, &realm.MsgTrip{Player: account(player).String(), Number: 1, Start: landOf(gate.X, gate.Y), Log: p.Log})
	land := w.lands()[0].Number
	in := func() (int, bool) {
		c, err := w.city(land).Open(realm.Planet{Seed: "Pip"})
		require.NoError(t, err)
		return c.Spirit, c.Own
	}
	animal, own := in()
	require.Equal(t, -1, animal)
	require.False(t, own)
	w.must(player, &realm.MsgSaveCity{Owner: account(player).String(), Land: land, Log: firstDays(1)})
	animal, _ = in()
	require.Equal(t, -1, animal, "it is on its way")
	w.must(player, &realm.MsgSaveCity{Owner: account(player).String(), Land: land, Number: 1, Log: firstDays(5)})
	animal, own = in()
	require.Equal(t, city.Animal("ox"), animal)
	require.True(t, own)
	w.must(player, keep(realm.Spirit{Animal: "pig", Element: "wood"}))
	animal, _ = in()
	require.Equal(t, city.Animal("ox"), animal, "the city is still as it was saved")
	w.must(player, &realm.MsgSaveCity{Owner: account(player).String(), Land: land, Number: 2, Log: firstDays(8)})
	w.must(player, &realm.MsgSaveCity{Owner: account(player).String(), Land: land, Number: 3, Log: firstDays(8)})
	animal, own = in()
	require.Equal(t, city.Animal("pig"), animal)
	require.False(t, own)
}

func seedOf(t *testing.T, one realm.City) uint32 {
	c, err := one.Open(realm.Planet{Seed: "Pip"})
	require.NoError(t, err)
	return c.Seed
}

type animalOf struct {
	Animal string
	Yours  bool
}

// The most that an ordinary save asks of the validators: the last days of a big city that the page played.
func TestABigCityFitsIntoABlock(t *testing.T) {
	text, err := os.ReadFile("../realm/city/testdata/logs.json")
	require.NoError(t, err)
	var all struct {
		Grounds [][2]string
		Logs    []struct {
			Land int
			Seed uint32
			Log  string

			Spirit *animalOf
			Turn   *struct {
				At     int
				Seed   uint32
				Spirit *animalOf
			}
		}
	}
	require.NoError(t, json.Unmarshal(text, &all))
	for _, l := range all.Logs {
		log, err := base64.StdEncoding.DecodeString(l.Log)
		require.NoError(t, err)
		c, work := city.Fresh(city.GroundFrom(all.Grounds[l.Land]), l.Seed), uint64(0)
		if l.Spirit != nil {
			c.Spirit, c.Own = city.Animal(l.Spirit.Animal), l.Spirit.Yours
		}
		if n := l.Turn; n != nil {
			c.Turn = &city.Turn{At: n.At, Seed: n.Seed, Spirit: -1}
			if n.Spirit != nil {
				c.Turn.Spirit, c.Turn.Own = city.Animal(n.Spirit.Animal), n.Spirit.Yours
			}
		}
		require.NoError(t, c.Play(log, 100*city.Day, func(uint64) {}))
		ten := []byte{}
		for range realm.CityDays {
			ten = append(ten, 0xa0, 0x02, 0)
		}
		require.NoError(t, c.Play(ten, realm.CityDays*city.Day, func(n uint64) { work += n }))
		t.Logf("ten more days of a city: %d gas", work/2)
		require.Less(t, work/2, uint64(maxBlockGas/2))
	}
}
