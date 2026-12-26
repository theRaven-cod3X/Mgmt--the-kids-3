package main

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"
)

// practiceVote lets all ten decide on one proposal at the end of its vote, one after the other.
func practiceVote(t *testing.T, p proposalView) (yes, no, abstain uint64) {
	t.Helper()
	p.ID, p.State, p.Round, p.Rounds = 1, "voting", 1, []round{{Opens: 0, Closes: 100}}
	for i := range practiceMembers {
		m := practiceMembers[i]
		m.forgets = false
		v := &view{ChainID: "dukat-workshop-test", Address: m.Name, Time: 99, Votes: true, Proposals: []proposalView{p}}
		steps := m.next(v, nil)
		require.Len(t, steps, 1, m.Name)
		require.Equal(t, "vote", steps[0].Do)
		switch steps[0].Choice {
		case "yes":
			p.Rounds[0].Yes++
		case "no":
			p.Rounds[0].No++
		default:
			p.Rounds[0].Abstain++
		}
	}
	return p.Rounds[0].Yes, p.Rounds[0].No, p.Rounds[0].Abstain
}

func TestPracticeMembersCanLoseAVote(t *testing.T) {
	pay := []json.RawMessage{json.RawMessage(`{"spend":{"to":"x","amount":{"denom":"udukat","amount":"1"}}}`)}
	why := strings.Repeat("because it helps ", 5)
	yes, no, _ := practiceVote(t, proposalView{Kind: "ordinary", Actions: pay})
	require.Greater(t, no, yes+1, "a payment without reasons is lost, also with the person's own yes")
	yes, no, _ = practiceVote(t, proposalView{Kind: "ordinary", Actions: pay, Summary: why})
	require.Greater(t, yes, no, "with reasons it passes")
	yes, no, abstain := practiceVote(t, proposalView{Kind: "charter", Summary: why})
	require.Greater(t, yes, no)
	require.NotZero(t, no, "David guards the Charter")
	require.NotZero(t, abstain, "Iris hears no advice")
}

func TestPracticeMembersWaitTheirTime(t *testing.T) {
	felix := practiceMembers[5]
	p := proposalView{ID: 3, State: "voting", Round: 1, Rounds: []round{{Opens: 0, Closes: 100, Yes: 1, No: 2}}}
	v := &view{Address: "me", Time: 79, Votes: true, Proposals: []proposalView{p}}
	require.Empty(t, felix.next(v, nil))
	v.Time = 81
	require.Equal(t, "no", felix.next(v, nil)[0].Choice)
	v.Proposals[0].Mine = "no"
	require.Empty(t, felix.next(v, nil), "one vote each")
	v.Proposals[0] = proposalView{ID: 3, State: "initiative", Proposer: "someone"}
	require.Equal(t, "endorse", felix.next(v, nil)[0].Do)
	v.Proposals[0].State = "passed"
	require.Empty(t, felix.next(v, nil), "what was decided is left to people")
}

func TestPracticeMembersStandAndVoteInAnElection(t *testing.T) {
	e := electionView{ID: 1, Occasion: "term", State: "nominations", Opens: 0, Closes: 100, VotesEnd: 200, OpenedBy: 300, RunoffEnds: 400}
	for n := range seatNames {
		e.Seats = append(e.Seats, uint32(n+1))
	}
	ours := map[string]bool{}
	for _, m := range practiceMembers {
		ours[m.Name] = true
	}
	at := func(m practiceMember, now int64) []step {
		return m.next(&view{ChainID: "c", Address: m.Name, Time: now, Votes: true, Senate: &senateView{Elections: []electionView{e}}}, ours)
	}
	alma, bruno, david, felix, jonas := practiceMembers[0], practiceMembers[1], practiceMembers[3], practiceMembers[5], practiceMembers[9]
	require.Equal(t, uint32(14), at(alma, 50)[0].Seat)
	require.Contains(t, at(alma, 50)[0].Name, "(practice member)")
	require.Empty(t, at(bruno, 50), "he waits for a person")
	require.Equal(t, uint32(9), at(bruno, 61)[0].Seat)

	e.Candidates = []candidateView{{Number: 1, Addr: "ana", Seat: 17, Name: "Ana", Endorsements: 9, Needed: 10}}
	for _, m := range []practiceMember{bruno, david} {
		steps := at(m, 50)
		require.Equal(t, "endorse_candidate", steps[0].Do)
		require.Equal(t, uint32(17), steps[1].Seat, "two stand against the person")
	}
	require.Len(t, at(felix, 50), 1, "and no third")

	e.Candidates = append(e.Candidates, candidateView{Number: 2, Addr: "bruno", Seat: 17, Endorsements: 10, Needed: 10},
		candidateView{Number: 3, Addr: "alma", Seat: 14, Endorsements: 3, Needed: 10})
	e.Candidates[0].Endorsements = 10
	e.State, e.Vote, e.May = "voting", 1, true
	seal := at(bruno, 199)[0]
	require.Equal(t, "seal_ballot", seal.Do)
	require.True(t, strings.HasPrefix(seal.Ballot, "17="))
	require.Contains(t, seal.Ballot, "2", "his own number")
	require.NotContains(t, seal.Ballot, "14=", "nobody backed Alma")
	e.Vote, e.Results = 2, []seatResult{{Seat: 17, Runoff: []uint32{1, 2}}}
	require.Equal(t, "17=2", at(bruno, 399)[0].Ballot)
	require.Contains(t, []string{"17=1", "17=2"}, at(alma, 399)[0].Ballot)
	e.State, e.Handed = "opening", true
	require.Equal(t, "open_ballot", at(alma, 401)[0].Do)
	e.State = "ready"
	require.Empty(t, at(alma, 500))
	require.Equal(t, "count", at(jonas, 500)[0].Do)
}

func TestPracticeMembersSitOnAJury(t *testing.T) {
	closes := uint64(500)
	juries := &juriesView{Days: 5, Cases: []caseView{{ID: 4, Stage: "open", Juror: true, Closes: &closes, Matter: matter{Fact: &factMatter{}}}}}
	v := &view{ChainID: "c", Address: "me", DaySeconds: 60, Juries: juries, Time: 205}
	alma, jonas := practiceMembers[0], practiceMembers[9]
	require.Empty(t, alma.next(v, nil))
	v.Time = 499
	require.Contains(t, []string{"true", "false", "between"}, alma.next(v, nil)[0].Choice)
	juries.Cases[0].SealUntil = new(uint64)
	*juries.Cases[0].SealUntil = 380
	v.Time = 379
	require.Equal(t, "seal_answer", alma.next(v, nil)[0].Do)
	juries.Cases[0].Handed = true
	require.Empty(t, alma.next(v, nil), "it is in")
	juries.Cases[0].Stage = "opening"
	require.Equal(t, "open_answer", alma.next(v, nil)[0].Do)
	juries.Cases[0] = caseView{ID: 6, Stage: "open", Juror: true, Closes: &closes, Matter: matter{Panel: &panelMatter{2}}}
	v.Time = 499
	require.Equal(t, "answer", alma.next(v, nil)[0].Do, "a panel answers openly")
	juries.Cases[0] = caseView{ID: 5, Stage: "lot", RoundAt: 480}
	require.Empty(t, jonas.next(v, nil), "a person may draw first")
	v.Time = 541
	require.Equal(t, "draw", jonas.next(v, nil)[0].Do)
	require.Empty(t, alma.next(v, nil))
}

func TestPracticeMembersCarryTheLantern(t *testing.T) {
	l := &lanternView{RoundAt: 480, Open: true}
	v := &view{ChainID: "c", Address: "me", DaySeconds: 60, Time: 500, Proposals: []proposalView{{ID: 2, State: "deliberation", Lantern: l}}}
	alma, jonas := practiceMembers[0], practiceMembers[9]
	require.Empty(t, jonas.next(v, nil), "a person may bring the number first")
	v.Time = 541
	require.Equal(t, "light_lantern", jonas.next(v, nil)[0].Do)
	require.Empty(t, alma.next(v, nil))
	l.Bearer = "another"
	require.Empty(t, jonas.next(v, nil))
	l.Bearer, l.Mine = "me", true
	require.Equal(t, "write_against", alma.next(v, nil)[0].Do)
	l.Text, l.Open = "No.", false
	require.Empty(t, alma.next(v, nil))
}

func TestPracticeKeysStayInTheirFolder(t *testing.T) {
	setPrefixes()
	dir := filepath.Join(t.TempDir(), "members")
	_, err := practiceIn(dir)
	require.ErrorContains(t, err, "practice make")
	first, err := makePractice(dir)
	require.NoError(t, err)
	again, err := makePractice(dir)
	require.NoError(t, err)
	require.Equal(t, first, again, "made once")
	seen := map[string]bool{}
	for _, m := range first {
		require.True(t, strings.HasPrefix(m.Address, "dukat1"))
		seen[m.Address] = true
	}
	require.Len(t, seen, 10)
	about, err := os.Stat(dir)
	require.NoError(t, err)
	require.Equal(t, os.FileMode(0o700), about.Mode().Perm())
}
