package app

// versions lists every upgrade a running chain can take to reach this program, the oldest first. A change to the
// chain's rules adds one here, and nothing is ever taken out: a program that does not know the last upgrade of a chain
// refuses to go on with it. The steps are in ../README.md, "A new version of a running chain".
var versions = []step{
	{name: "shared-jobs"},
	{name: "endless-planets"}, // a ship that sails past the edge finds a new part of the planet (../realm/part.go)
	{name: "red-banners"},     // rivalry only between those who raise a banner, a second way to pay, honour for founders
	{name: "the-lantern"},     // a member drawn by lot writes the case against each proposal (contracts/dao-jury)
}
