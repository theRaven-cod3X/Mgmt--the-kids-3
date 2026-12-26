package realm_test

import (
	"encoding/json"
	"fmt"
	"os/exec"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/realm"
)

// The practice map and the website draw the same three places as the chain. Node.js lets 150 players join by the rule in
// public/planet-atlas.js, and the chain's rule has to come to every offer and name on the way.
func TestTheMapHasOneRule(t *testing.T) {
	out, err := exec.Command("node", "--input-type=module", "-e", `
		import { first, lay, nextDoor, nextTo, offers, readyName, ring } from '../../../public/planet-atlas.js';
		const map = [first()], steps = [], own = [];
		for (let n = 0; n < 150; n++) {
			const line = 'block ' + n, before = map.map((p) => [p.e, p.s, p.kind === 'player' ? 1 : 0]);
			const flat = (list) => list.map((o) => [o.kind, o.place.e, o.place.s]), three = offers(map, line);
			steps.push({ line, before, three: flat(three), beside: flat(own.length ? nextDoor(map, own, line) : []), own: own.map((p) => [p.e, p.s]), next: Object.values(nextTo(map, map[(n * 31) % map.length], line)), from: map[(n * 31) % map.length], name: readyName(line) });
			const pick = three[(n * 7919 + (n >> 2)) % 3].place;
			lay(map, { ...pick, kind: 'player', seed: line, name: 'Xx' }, () => 'Xx');
			if (n % 40 === 5) own.push(pick);
		}
		console.log(JSON.stringify({ steps, ring: ring({ e: 3, s: -2 }).map((p) => [p.e, p.s]) }));`).Output()
	require.NoError(t, err, "Node.js runs the page's rule")
	var page struct {
		Steps []struct {
			Line, Name    string
			Before        [][3]int32
			Own           [][2]int32
			Three, Beside [][3]any
			Next          [2]int32
			From          struct{ E, S int32 }
		}
		Ring [][2]int32
	}
	require.NoError(t, json.Unmarshal(out, &page))
	require.Len(t, page.Steps, 150)
	flat := func(offers []realm.Offer) (out [][3]any) {
		for _, o := range offers {
			out = append(out, [3]any{o.Kind, float64(o.Place.East), float64(o.Place.South)})
		}
		return out
	}
	for _, step := range page.Steps {
		spots, own := []realm.Spot{}, []realm.Place{}
		for _, p := range step.Before {
			spots = append(spots, realm.Spot{Place: realm.Place{East: p[0], South: p[1]}, Player: p[2] == 1})
		}
		for _, p := range step.Own {
			own = append(own, realm.Place{East: p[0], South: p[1]})
		}
		require.Equal(t, step.Three, flat(realm.Offers(spots, step.Line)), step.Line)
		if len(own) > 0 {
			require.Equal(t, step.Beside, flat(realm.NextDoor(spots, own, step.Line)), step.Line)
		}
		next := realm.NextTo(spots, realm.Place{East: step.From.E, South: step.From.S}, step.Line)
		require.Equal(t, step.Next, [2]int32{next.East, next.South}, step.Line)
		require.Equal(t, step.Name, realm.ReadyName(step.Line))
	}
	for i, p := range (realm.Place{East: 3, South: -2}).Ring() {
		require.Equal(t, page.Ring[i], [2]int32{p.East, p.South}, fmt.Sprint(i))
	}
}
