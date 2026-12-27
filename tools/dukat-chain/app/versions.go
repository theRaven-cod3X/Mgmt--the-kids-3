package app

import "github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/daily"
import "github.com/theRaven-cod3X/Mgmt--the-kids-3/tools/dukat-chain/puzzle"

// versions lists every upgrade a running chain can take to reach this program, the oldest first. A change to the
// chain's rules adds one here, and nothing is ever taken out: a program that does not know the last upgrade of a chain
// refuses to go on with it. The steps are in ../README.md, "A new version of a running chain".
var versions = []step{
	{name: "shared-jobs"},
	{name: "endless-planets"}, // a ship that sails past the edge finds a new part of the planet (../realm/part.go)
	{name: "red-banners"},     // rivalry only between those who raise a banner, a second way to pay, honour for founders
	{name: "world-of-the-day", stores: []string{daily.StoreKey}},
	{name: "open-jobs"}, // more jobs for validators, and a daily question that shows who really does them (../dukat/register.go)
	// All validators grow one planet, a generation in each block (../mining/planet.go), and silence costs no stake any more.
	{name: "shared-planet", change: silenceIsFree},
	// A world grows on past 512 by 512, until its board is as wide as a planet (../mining/wide.go).
	{name: "boards-to-planets"},
	// A match against Pip asks how many squares will live, counts his survival too, and he draws on the next board only (../mining/match.go).
	// An owner may draw on the next board when a world grows (../mining/hand.go).
	{name: "fairer-pip"},
	// A member drawn by lot writes the case against each proposal (contracts/dao-jury).
	{name: "the-lantern"},
	// Pip looks for a close match, so that no drawing beats him nearly every time (../mining/pip.go).
	{name: "close-matches"},
	{name: "three-builders"}, // a bridge in each age that three members build together (../realm/bridge.go)
	// All planets lie on one map, and boards of 16,384 squares join it (../realm/joined.go).
	{name: "joined-map", change: partsBecomePlaces},
	{name: "lantern-game"}, // a world can begin with the lantern game of the website, six boards long (../mining/lantern.go)
	// Only who signed a block earns the validators' pay for it (../dukat/keeper.go). The contributor pool has a budget for the
	// year (../dukat/budget.go). A growth fee is shared by the solver, the validators and the pool (../mining/keeper.go).
	{name: "fair-pay"},
	// The validators' model chooses how Beep plays a lantern game, a day ahead (../dukat/proof.go), and he adapts to each
	// player (../mining/beep.go).
	{name: "beeps-plans"},
	// Staying away costs stake again, more each time in a year (../dukat/ground.go). A solver rests after three false
	// answers, the Assembly can ban one, and a stake waits seven days after its player left (../mining/standing.go).
	{name: "fair-penalties"},
	{name: "cities"},         // the owner of a land builds a city on it, and every validator plays its moves again (../realm/town.go)
	{name: "spirit-animals"}, // a wallet records its animal of the zodiac, which helps in its cities (../realm/spirit.go)
	// The lantern game is played on the chain, a transaction for every decision, and each board has a price (../mining/moves.go).
	// Chance is rolled in the block after the one that asks for it (../mining/chance.go).
	{name: "lantern-moves"},
	// Chance sets a player down at a place that only they know, and each camp costs twice as much as the one before
	// (../realm/setout.go).
	{name: "sealed-starts"},
	// The founder's first lantern game makes Slovjacko, the first planet, and the next chain takes it over (../realm/first.go).
	// A planet can have a name for adults beside one for everybody. A validator earns once it has made a world and mined a
	// board (../dukat/took.go).
	{name: "own-first-world"},
	// A wallet can go on from its sealed place without telling anybody where it is: it proves each walk, against a map on
	// which the validators' computers agree each day (../realm/unseen.go).
	{name: "hidden-ways"},
	// The same game goes on up to a planet: every board from 512 by 512 on has its lanterns, its drawing and its answers, and
	// the next one can be asked for when they are played (../mining/rounds.go).
	{name: "wide-rounds"},
	// A validator's computer that the player picks makes such a proof, for a groš once the chain accepts it (../realm/helper.go).
	{name: "proof-helpers"},
	// Who holds the ground of a lantern game decides the nature of its planet: meadows, forests or rock and swamp, and who
	// lives there (../realm/nature.go). An older planet keeps its land.
	{name: "land-and-life"},
	// A round on a wide board gives the lands it was played for to whoever holds them then, where nobody has a camp (../realm/nature.go).
	{name: "changing-hands"},
	// Finds lie along hidden ways. A wallet proves that it stands beside one and puts it into a store that only it can look
	// into (../realm/find.go).
	{name: "secret-finds"},
	// An owner can seal a second formation of a camp's guards and open it once a rival is bound (../realm/orders.go).
	{name: "sealed-orders"},
	// The number that a block draws for a city counts some days of the city later, so that a page can play on while the block
	// is on its way (../realm/city/city.go).
	{name: "cities-play-on"},
	// Miners search for a fair puzzle each day, and players prove that they solved it (../puzzle/keeper.go).
	{name: "puzzle-of-the-day", stores: []string{puzzle.StoreKey}},
	// A block comes every two seconds instead of five, and what counted blocks counts more of them. The planet takes its time as
	// before (../mining/planet.go).
	{name: "two-second-blocks", change: countMoreBlocks},
	// A validator whose job is to let others in says where, and the others knock there (../dukat/door.go).
	{name: "doors-to-knock-at"},
	// Once a day Beep does something small to the first planet, as the validators' AIs choose (../realm/event.go).
	{name: "beeps-day"},
	// Sealed ballots are opened with a proof and without a name (../ballot, teller.go). Only a new chain has them, because the
	// contracts take them from the first block on.
	{name: "ballots-without-names"},
}
