package dukat

import "slices"

// Every job a validator's computer can have for a day. A new one is a line here, a name in ../app/versions.go, and a
// program that does it. Nothing else changes: jobs.go shares it out and pays it, proof.go looks whether it was done.
//
// Keeping blocks and growing the planet are not here, because every validator does both. Neither is the search for new
// ground, a race which each of them can win (../mining/race.go). Training for a
// task of the Assembly is paid by the task (training.go), and proofs of hidden walks by the players who ask for them
// (../realm/helper.go).

// Day is how long a day of the jobs lasts, in seconds. A rehearsal is built with a shorter one.
const Day = 86_400

const (
	jobTrain      = "train"
	jobAnswer     = "answer"
	jobCharacters = "characters"
	jobWatch      = "watch"
	jobTeach      = "teach"
	jobChronicle  = "chronicle"
	jobWorlds     = "worlds"
	jobGate       = "gate"
	jobWeather    = "weather"
	jobStory      = "story"
	jobPost       = "post"
	jobBeep       = "beep"
	jobMaps       = "maps"
	jobProofs     = "proofs"
)

// loose is how many places of a model's answer may differ from another computer's. Two processors now and then disagree
// about a close choice. It is a small part of the 32 places such an answer has.
const loose = 4

type dailyJob struct {
	name string
	// differs is how many places of two answers to the day's question may differ.
	differs int
	// door is a job without a question: other validators say whether they reached this computer.
	door bool
}

// daily are the jobs of a day. When nothing else decides, the first one goes first.
var daily = []dailyJob{
	{name: jobAnswer, differs: loose},     // answers questions as Pip
	{name: jobCharacters, differs: loose}, // Pip in a costume, and the gods
	{name: jobWatch},                      // answers the day's question of every other job it takes, so nobody is alone
	// Teaches Pip's model in the background. The question is a small lesson drawn for this day, and the answer says how
	// wrong the model still was after each of its 32 steps, in coarse levels. Processors differ a little there too.
	{name: jobTeach, differs: loose},
	{name: jobBeep, differs: 1}, // chooses how Beep plays tomorrow, a plan for each of the twelve animals (BeepsPlans), and his event of the day (event.go)
	{name: jobChronicle},        // keeps every block since the first
	{name: jobWorlds},           // the world game for members without a node of their own
	{name: jobGate, door: true}, // lets new computers in
	{name: jobMaps},             // where one can walk on the first planet tomorrow, for proofs of hidden ways (Maps)
	{name: jobWeather},          // the day's weather, by a fixed rule from the planet
	// The day's news: a checksum of what really happened, and which reviewed sentence the model chose for each of a few
	// facts. One of those choices may differ, and a checksum never differs in one place only.
	{name: jobStory, differs: 1},
	{name: jobPost, door: true}, // carries letters between cities
}

func dailyNamed(name string) (dailyJob, bool) {
	i := slices.IndexFunc(daily, func(j dailyJob) bool { return j.name == name })
	if i < 0 {
		return dailyJob{}, false
	}
	return daily[i], true
}

func jobNames() []string {
	names := []string{jobTrain, jobProofs}
	for _, j := range daily {
		names = append(names, j.name)
	}
	return names
}
