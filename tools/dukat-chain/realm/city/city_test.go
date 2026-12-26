package city

import (
	"cmp"
	"encoding/json"
	"fmt"
	"go/ast"
	"go/importer"
	"go/parser"
	"go/token"
	"go/types"
	"os"
	"reflect"
	"slices"
	"strings"
	"testing"
)

type example struct {
	Name       string
	Land, Days int
	Seed       uint32
	Log        []byte
	City       map[string]any
	Spirit     *animal
	Turn       *struct {
		At     int
		Seed   uint32
		Spirit *animal
	}
}

type animal struct {
	Animal string
	Yours  bool
}

// begin is the new camp in which this player played.
func (e example) begin(grounds []*Ground) *City {
	c := Fresh(grounds[e.Land], e.Seed)
	if e.Spirit != nil {
		c.Spirit, c.Own = Animal(e.Spirit.Animal), e.Spirit.Yours
	}
	if n := e.Turn; n != nil {
		c.Turn = &Turn{At: n.At, Seed: n.Seed, Spirit: -1}
		if n.Spirit != nil {
			c.Turn.Spirit, c.Turn.Own = Animal(n.Spirit.Animal), n.Spirit.Yours
		}
	}
	return c
}

// examples are cities that the page played (scripts/city-logs.mjs), with the grounds they stand on.
func examples(t testing.TB) (grounds []*Ground, logs []example) {
	file := cmp.Or(os.Getenv("CITY_LOGS"), "testdata/logs.json")
	text, err := os.ReadFile(file)
	if err != nil {
		t.Fatal(err)
	}
	var all struct {
		Grounds [][2]string
		Logs    []example
	}
	if err := json.Unmarshal(text, &all); err != nil {
		t.Fatal(err)
	}
	for _, g := range all.Grounds {
		grounds = append(grounds, GroundFrom(g))
	}
	return grounds, all.Logs
}

// lean drops what is empty, as bare in page/chain-city.js does.
func lean(v any) any {
	switch v := v.(type) {
	case []any:
		for i := range v {
			v[i] = lean(v[i])
		}
	case map[string]any:
		for k, o := range v {
			switch o = lean(o); o {
			case nil, 0.0, false, "":
				delete(v, k)
				continue
			}
			if r := reflect.ValueOf(o); (r.Kind() == reflect.Map || r.Kind() == reflect.Slice) && r.Len() == 0 || k == "own" || k == "words" {
				delete(v, k)
			}
		}
	}
	return v
}

func seen(t testing.TB, c *City) any {
	text, err := json.Marshal(c.View())
	if err != nil {
		t.Fatal(err)
	}
	var v any
	if err := json.Unmarshal(text, &v); err != nil {
		t.Fatal(err)
	}
	return lean(v)
}

func differ(at string, a, b any, say func(string)) {
	switch x := a.(type) {
	case map[string]any:
		if y, ok := b.(map[string]any); ok {
			for k := range x {
				differ(at+"."+k, x[k], y[k], say)
			}
			for k := range y {
				if _, ok := x[k]; !ok {
					say(fmt.Sprintf("%s.%s: chain nothing, page %v", at, k, y[k]))
				}
			}
			return
		}
	case []any:
		if y, ok := b.([]any); ok && len(x) == len(y) {
			for k := range x {
				differ(fmt.Sprint(at, "[", k, "]"), x[k], y[k], say)
			}
			return
		}
	}
	if !reflect.DeepEqual(a, b) {
		say(fmt.Sprintf("%s: chain %v, page %v", at, a, b))
	}
}

// TestPage plays the logs of the page again. Both have to come to the same city, in every digit.
func TestPage(t *testing.T) {
	grounds, logs := examples(t)
	for _, e := range logs {
		t.Run(e.Name, func(t *testing.T) {
			t.Parallel()
			c := e.begin(grounds)
			if err := c.Play(e.Log, e.Days*Day, func(uint64) {}); err != nil {
				t.Error(err)
			}
			n := 0
			differ("city", seen(t, c), lean(e.City), func(s string) {
				if n++; n < 25 {
					t.Error(s)
				}
			})
		})
	}
}

// TestProducts reads this package: every product of fractions has to go through x, or two processors could round differently.
func TestProducts(t *testing.T) {
	set := token.NewFileSet()
	var files []*ast.File
	names, err := os.ReadDir(".")
	if err != nil {
		t.Fatal(err)
	}
	for _, n := range names {
		if strings.HasSuffix(n.Name(), ".go") && !strings.HasSuffix(n.Name(), "_test.go") {
			f, err := parser.ParseFile(set, n.Name(), nil, 0)
			if err != nil {
				t.Fatal(err)
			}
			files = append(files, f)
		}
	}
	info := &types.Info{Types: map[ast.Expr]types.TypeAndValue{}, Uses: map[*ast.Ident]types.Object{}}
	conf := types.Config{Importer: importer.ForCompiler(set, "source", nil)}
	if _, err := conf.Check("city", set, files, info); err != nil {
		t.Fatal(err)
	}
	products := 0
	for _, f := range files {
		ast.Inspect(f, func(n ast.Node) bool {
			var of ast.Expr
			at := token.NoPos
			switch n := n.(type) {
			case *ast.FuncDecl:
				if n.Name.Name == "x" {
					products++
					return false
				}
			case *ast.BinaryExpr:
				if n.Op == token.MUL {
					of, at = n.X, n.Pos()
				}
			case *ast.AssignStmt:
				if n.Tok == token.MUL_ASSIGN {
					of, at = n.Lhs[0], n.Pos()
				}
			case *ast.SelectorExpr:
				if o := info.Uses[n.Sel]; o != nil && o.Pkg() != nil && o.Pkg().Path() == "math" && !slices.Contains([]string{"Floor", "Ceil", "Trunc", "Abs", "Inf", "Float64bits", "Float64frombits", "MaxInt32"}, n.Sel.Name) {
					t.Errorf("%s: math.%s may differ from one processor to the next", set.Position(n.Pos()), n.Sel.Name)
				}
			}
			if of == nil || info.Types[of].Value != nil {
				return true
			}
			if b, ok := info.Types[of].Type.Underlying().(*types.Basic); ok && b.Info()&types.IsFloat != 0 {
				t.Errorf("%s: a product of fractions that does not go through x", set.Position(at))
			}
			return true
		})
	}
	if products != 1 {
		t.Error("x is missing")
	}
}

// TestSaves cuts a log into saves. The city that comes back from the store goes on as if nothing had happened.
func TestSaves(t *testing.T) {
	grounds, logs := examples(t)
	e := logs[1]
	c, most, cuts := e.begin(grounds), 0, 0
	for at := 0; at < len(e.Log); {
		end, begun := at, c.Minutes
		for end < len(e.Log) { // one move after the other, until a day has gone by
			next := end
			for e.Log[next] > 127 {
				next++
			}
			next += 2 + arguments[numbers.Moves[e.Log[next+1]]]
			if err := c.Play(e.Log[end:next], Day, func(uint64) {}); err != nil {
				t.Fatal(err)
			}
			if end = next; c.Minutes >= begun+Day {
				break
			}
		}
		at = end
		data := c.Bytes()
		back, err := Read(data, grounds[e.Land])
		if err != nil {
			t.Fatal(err)
		}
		if !slices.Equal(back.Bytes(), data) {
			t.Fatal("a city came back from the store as another one")
		}
		c, most, cuts = back, max(most, len(data)), cuts+1
	}
	differ("city", seen(t, c), lean(e.City), func(s string) { t.Error(s) })
	t.Logf("%d saves, %d bytes at most", cuts, most)
}

// TestFalse changes logs. None may be taken for a city that never was, and none may break the program.
func TestFalse(t *testing.T) {
	grounds, logs := examples(t)
	e, refused := logs[4], 0
	for k := range e.Log {
		if k%7 > 0 {
			continue
		}
		log := slices.Clone(e.Log[:min(len(e.Log), k+40)])
		log[k] ^= byte(1 + k%255)
		if c := e.begin(grounds); c.Play(log, 3*Day, func(uint64) {}) != nil {
			refused++
		}
	}
	if refused < 50 {
		t.Errorf("only %d false logs were refused", refused)
	}
	if err := Fresh(grounds[0], 1).Play([]byte{0xa1, 0x02, 0}, Day, func(uint64) {}); err == nil {
		t.Error("a save may hold more days than the limit")
	}
	if _, err := Read([]byte{version, 1, 2, 3}, grounds[0]); err == nil {
		t.Error("a broken city can be read")
	}
}

func BenchmarkDays(b *testing.B) {
	grounds, logs := examples(b)
	for _, e := range logs {
		b.Run(e.Name, func(b *testing.B) {
			work := uint64(0)
			for range b.N {
				c := e.begin(grounds)
				work = 0
				if err := c.Play(e.Log, e.Days*Day, func(n uint64) { work += n }); err != nil {
					b.Fatal(err)
				}
			}
			b.ReportMetric(float64(b.Elapsed().Milliseconds())/float64(b.N*e.Days), "ms/day")
			b.ReportMetric(float64(b.Elapsed().Nanoseconds())/float64(b.N)/float64(work), "ns/work")
		})
	}
}

// crowds are cities that nobody builds, to see that the chain takes enough for the worst ones.
func crowds(ground *Ground) map[string]*City {
	all := map[string]*City{}
	for name, kinds := range map[string][]int{"homes": {home}, "works": {farm, quarry, camp}, "roads": {road}, "mixed": {home, farm, home, road, road, home, sawmill, bakehouse}} {
		c := Fresh(ground, 7)
		c.Best, c.Known = 3, []int{0, 1, 2, 3, 4, 5, 6, 7}
		for y := 0; y < Side; {
			high := 1
			for x, k := 0, y; x < Side; k++ {
				kind := kinds[k%len(kinds)]
				w := numbers.Kinds[kind].Wide
				free := x+w <= Side && y+w <= Side
				for v := 0; free && v < w; v++ {
					for u := 0; free && u < w; u++ {
						free = c.what(x+u, y+v) == nil && ground.Kind[(y+v)*Side+x+u] != Water
					}
				}
				if free {
					c.add(&item{Kind: kind, X: x, Y: y, People: 5 * one(kind == home), Mood: 60})
					high = max(high, w)
				}
				x += w
			}
			y += high
		}
		for g := range c.Goods {
			c.Goods[g] = 1e6
		}
		all[name] = c
	}
	return all
}

func BenchmarkCrowds(b *testing.B) {
	grounds, _ := examples(b)
	for name, c := range crowds(grounds[0]) {
		b.Run(name, func(b *testing.B) {
			work, data := uint64(0), c.Bytes()
			for range b.N {
				c, _ := Read(data, grounds[0])
				work = 0
				if err := c.Play([]byte{0xa0, 0x02, 0}, Day, func(n uint64) { work += n }); err != nil {
					b.Fatal(err)
				}
			}
			b.ReportMetric(float64(b.Elapsed().Nanoseconds())/float64(b.N)/float64(work), "ns/work")
			b.ReportMetric(float64(work)/1e6, "Mwork")
			b.ReportMetric(float64(len(c.Items)), "items")
			b.ReportMetric(float64(len(data)), "bytes")
		})
	}
}

// BenchmarkMoves is a log full of moves without time between them, which cost the validators work too.
func BenchmarkMoves(b *testing.B) {
	grounds, logs := examples(b)
	big := logs[0].begin(grounds)
	if err := big.Play(logs[0].Log, 100*Day, func(uint64) {}); err != nil {
		b.Fatal(err)
	}
	var road, home *item
	for _, i := range big.Items {
		if i.Kind == 2 {
			road = i
		} else if i.Kind == 1 {
			home = i
		}
	}
	for name, one := range map[string][]byte{
		"road":  {0, 2, byte(road.X), byte(road.Y), 0, 1, 2, byte(road.X), byte(road.Y)},
		"feast": {0, 8, 0}, "answer": {0, 7, 1}, "home": {0, 2, byte(home.X), byte(home.Y), 0, 1, 1, byte(home.X), byte(home.Y)},
	} {
		b.Run(name, func(b *testing.B) {
			work := uint64(0)
			for range b.N {
				c, err := Read(big.Bytes(), grounds[logs[0].Land])
				if err != nil {
					b.Fatal(err)
				}
				for g := range c.Goods {
					c.Goods[g] = 1e6
				}
				work = 0
				_ = c.Play(slices.Repeat(one, 1000), Day, func(n uint64) { work += n })
			}
			b.ReportMetric(float64(b.Elapsed().Nanoseconds())/float64(b.N)/float64(work), "ns/work")
			b.ReportMetric(float64(work)/1e3, "kwork")
		})
	}
}
