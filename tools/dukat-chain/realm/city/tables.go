// Package city plays the city game for the chain. The page plays freely in the browser and writes every move down
// (page/moves.js). When a player saves, each validator plays the same moves again here and comes to the same city, or
// refuses it. So this package and the page's modules follow the same rules in the same order, and test/city-chain.test.js
// and city_test.go hold them together. docs/CITY-ON-CHAIN.md explains it.
//
// The rules count with fractions. Every computer gets the same result from +, -, / and one rounded * as IEEE 754 says,
// but a compiler may join a product and a sum into one step that rounds only once. So every product goes through x, and
// TestProducts reads this package's source and fails if one does not. Nothing here uses sines, powers, maps in random
// order, the clock or chance from outside.
package city

import (
	_ "embed"
	"encoding/json"
	"slices"
)

// x multiplies. The conversion makes the product round before anything is added to it, on every processor.
func x(a, b float64) float64 { return float64(a * b) }

type part struct {
	Good good
	N    float64
}

// good is a place in the list of goods.
type good int

func (g *good) UnmarshalJSON(text []byte) error {
	var name string
	if err := json.Unmarshal(text, &name); err != nil {
		return err
	}
	*g = goodOf(name)
	return nil
}

type kindRow struct {
	ID    string
	Wide  int
	Line  bool
	Cost  []part
	Time  float64
	On    []string
	Hands int
	Takes []part
	Gives []part
	Uses  []part
	Beast string
	Stage int
	Step  string
	Keep  []part

	field, tooled, gate, under bool
}

//go:embed tables.json
var tablesText []byte

// GoodNames are the goods in the order in which this package counts them.
var GoodNames = func() []string {
	var t struct{ Goods []string }
	must(json.Unmarshal(tablesText, &t))
	return t.Goods
}()

const goodsAll = 18

func goodOf(name string) good {
	at := slices.Index(GoodNames, name)
	if at < 0 || len(GoodNames) != goodsAll {
		panic("city: there is no " + name)
	}
	return good(at)
}

// t holds every number of the game. scripts/city-tables.mjs writes the file from the page's modules.
var t = func() (t struct {
	Worth                           []float64
	Enough, Ship, Left, Eats, Feast []part
	From                            []struct {
		Good good
		Step string
	}
	Lands    [][]part
	Patterns [][2]string // practice lands: a letter for each plot, and its height
	Kinds    []kindRow
	Stages   []struct{ From, Crafts, Builders int }
	Folk     struct {
		Every, Soon, First, Larder, Hungry, Leave, Stay int
	}
	Repairs struct {
		Home, Work  []part
		Spare, Worn float64
	}
	Idle struct {
		From             int
		Free, Each, Most float64
	}
	Weighs struct {
		Water, Wolves, Quarrel, Raiders, AtOnce, Drought, Gate, Part, Most float64
	}
	Temple     [][]part
	SpareGrain struct{ Above, Each, Full float64 }
	FeastFor   float64
	Wear       float64
	Fair       struct {
		Day, Again, Lasts int
		Full, Keep, Least float64
	}
	Loads  struct{ Of, Every int }
	Wishes int
	Deed   int
	Bread  float64
	Laws   []lawRow
	Tolls  []struct {
		Good *good
		N    float64
		Come float64
	}
	Steps []struct {
		ID    string
		Needs []string
		Cost  []part
		Time  int
	}
	Units []struct {
		ID              string
		Arms            float64
		Time, Way, Hold int
	}
	Places []struct {
		ID              string
		Days, Way, Hold int
		Step            string
		Asks, Holds     []part
	}
	Orders []string
	Wanted []struct {
		ID, Side   string
		Gives      []part
		Days       int
		All, Party bool
	}
	People []struct {
		ID     string
		Gift   part
		Wishes []string
	}
	Longings []struct {
		ID, Kind string
		Far      int
	}
	Says, Roles []string
	Hands       []int
	Animals     []struct{ ID, At string }
	Own         float64 // how much more content homes are with the animal of the player's own year
	Deeds       []struct {
		ID    string
		Felt  float64
		Works float64
		Lasts int
	}
	Goals []struct {
		ID   string
		Need int
		Gift []part
	}
	Moves []string
}) {
	must(json.Unmarshal(tablesText, &t))
	for i := range t.Kinds {
		k := &t.Kinds[i]
		k.field = k.ID == "farm" || k.ID == "flax"
		k.tooled = slices.Contains([]string{"camp", "quarry", "bloomery", "farm", "flax"}, k.ID)
		k.gate = k.ID == "toll" || k.ID == "tower"
		k.under = slices.Contains([]string{"road", "wall", "spikes", "dike"}, k.ID)
	}
	return t
}()

type lawRow struct {
	ID                                string
	Room, Builds, Works, Eats, Endure float64
}

func must(err error) {
	if err != nil {
		panic("city: " + err.Error())
	}
}

func kindOf(id string) int {
	at := slices.IndexFunc(t.Kinds, func(k kindRow) bool { return k.ID == id })
	if at < 0 {
		panic("city: there is no " + id)
	}
	return at
}

var (
	grain, timber, stone, fish, flax  = goodOf("grain"), goodOf("timber"), goodOf("stone"), goodOf("fish"), goodOf("flax")
	beer, iron, amber, meat, fruit    = goodOf("beer"), goodOf("iron"), goodOf("amber"), goodOf("meat"), goodOf("fruit")
	flour, bread, cakes, smoked       = goodOf("flour"), goodOf("bread"), goodOf("cakes"), goodOf("smoked food")
	boards, tools, arms, travel       = goodOf("boards"), goodOf("tools"), goodOf("arms"), goodOf("travel food")
	market, home, road, well, orchard = kindOf("market"), kindOf("home"), kindOf("road"), kindOf("well"), kindOf("orchard")
	farm, camp, lodge, bakehouse      = kindOf("farm"), kindOf("camp"), kindOf("lodge"), kindOf("bakehouse")
	smokehouse, sawmill, academy      = kindOf("smokehouse"), kindOf("sawmill"), kindOf("academy")
	sports, granary, drill, shrine    = kindOf("sports"), kindOf("granary"), kindOf("drill"), kindOf("shrine")
	quay, moot, masks, temple         = kindOf("quay"), kindOf("moot"), kindOf("masks"), kindOf("temple")
	dike, spikes, wall, toll, tower   = kindOf("dike"), kindOf("spikes"), kindOf("wall"), kindOf("toll"), kindOf("tower")
	quarry                            = kindOf("quarry")
	enough, left                      = spread(t.Enough), spread(t.Left)
	cakesFrom, cakesTo                = []part{{flour, 3}, {fruit, 2}}, []part{{cakes, 3}}
	smokedMeat, smokedFish            = smokes(meat), smokes(fish)
)

func spread(list []part) (all [goodsAll]float64) {
	for _, p := range list {
		all[p.Good] = p.N
	}
	return all
}

func smokes(what good) []part {
	of := t.Kinds[kindOf("smokehouse")].Takes // meat and timber
	return []part{{what, of[0].N}, of[1]}
}

// numbers is another name for t.
var numbers = &t
