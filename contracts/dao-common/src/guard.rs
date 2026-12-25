//! Which changes of the DAO's own rules loosen what protects its members (loosens() in public/governance.js). Those are
//! decided like a change to the Charter: two votes, two thirds each time. Making a rule stricter stays an ordinary
//! decision. Each check compares a new rule with the one in force and names the first thing that would give way.

use crate::life::{CivicRules, SenateRules};
use crate::{JuryRules, TimelockRules, VoteRules};

fn first(checks: &[(bool, &'static str)]) -> Option<&'static str> {
    checks.iter().find(|(looser, _)| *looser).map(|(_, what)| *what)
}

impl VoteRules {
    pub fn loosens(&self, now: &VoteRules) -> Option<&'static str> {
        let (q, m) = (&self.quorum, &self.majority);
        first(&[
            (self.opinion_days < now.opinion_days, "less time to discuss a proposal"),
            (self.voting_days < now.voting_days, "less time to vote"),
            (self.charter_gap_days < now.charter_gap_days, "less time between the two votes on the Charter"),
            (q.ordinary < now.quorum.ordinary || q.charter < now.quorum.charter || q.recall < now.quorum.recall, "a decision by fewer members"),
            (m.ordinary < now.majority.ordinary || m.charter < now.majority.charter || m.recall < now.majority.recall, "a decision by a smaller majority"),
            (
                self.initiative_share > now.initiative_share || self.initiative_minimum > now.initiative_minimum,
                "more signatures for a members' initiative",
            ),
        ])
    }
}

impl TimelockRules {
    pub fn loosens(&self, now: &TimelockRules) -> Option<&'static str> {
        first(&[
            (
                self.delay_ordinary_days < now.delay_ordinary_days || self.delay_charter_days < now.delay_charter_days || self.spend_delay_days < now.spend_delay_days,
                "a shorter wait before a decision is carried out",
            ),
            (self.yearly_spend_share > now.yearly_spend_share, "more spending from the treasury in a year"),
            (self.big_spend_share > now.big_spend_share, "bigger spends by an ordinary vote"),
        ])
    }
}

impl JuryRules {
    /// What a juror is paid protects nobody, so it is not looked at.
    pub fn loosens(&self, now: &JuryRules) -> Option<&'static str> {
        first(&[
            (self.seats < now.seats, "smaller juries"),
            (self.days < now.days, "less time for a jury"),
            (self.share < now.share, "a verdict by fewer jurors"),
        ])
    }
}

impl SenateRules {
    pub fn loosens(&self, now: &SenateRules) -> Option<&'static str> {
        let nominations = |r: &SenateRules| r.nominations_open_days.saturating_sub(r.nominations_close_days);
        first(&[
            (nominations(self) < nominations(now), "less time to stand for the Senate"),
            (self.voting_days < now.voting_days || self.runoff_days < now.runoff_days, "less time to elect the Senate"),
            (self.endorsements > now.endorsements, "more signatures to stand for the Senate"),
            (self.term_limit > now.term_limit, "more terms in a row for a senator"),
            (self.by_election_days > now.by_election_days, "longer empty seats in the Senate"),
            (self.petition_days > now.petition_days, "a later answer to a petition"),
            (self.pause_share < now.pause_share, "an emergency pause by fewer senators"),
            (self.ratified_pause_days > now.ratified_pause_days, "a longer emergency pause"),
        ])
    }
}

impl CivicRules {
    /// How much goes to the fields, and how long the Games last, stay ordinary decisions, as the Charter says.
    pub fn loosens(&self, now: &CivicRules) -> Option<&'static str> {
        first(&[(self.max_grant_share > now.max_grant_share, "a bigger part of a field's budget for one grant")])
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use cosmwasm_std::{Decimal, Uint128};

    #[test]
    fn stricter_is_ordinary_and_looser_is_not() {
        let v = VoteRules::charter();
        assert_eq!(v.loosens(&v), None);
        let mut strict = v.clone();
        (strict.opinion_days, strict.voting_days, strict.charter_gap_days) = (28, 21, 40);
        (strict.quorum.ordinary, strict.majority.charter) = (Decimal::percent(15), Decimal::percent(75));
        (strict.initiative_minimum, strict.initiative_share) = (5, Decimal::permille(5));
        assert_eq!(strict.loosens(&v), None);
        assert!(v.loosens(&strict).is_some(), "and the way back is loosening");
        let looser: [fn(&mut VoteRules); 8] = [
            |r| r.opinion_days = 20,
            |r| r.voting_days = 13,
            |r| r.quorum.ordinary = Decimal::percent(9),
            |r| r.quorum.charter = Decimal::percent(19),
            |r| r.quorum.recall = Decimal::percent(19),
            |r| r.initiative_share = Decimal::percent(2),
            |r| r.initiative_minimum = 11,
            |r| r.majority.recall = Decimal::percent(66),
        ];
        for change in looser {
            // stricter in everything else does not buy one thing that is looser
            let mut r = VoteRules { charter_gap_days: 60, ..v.clone() };
            change(&mut r);
            assert!(r.loosens(&v).is_some(), "{r:?}");
        }

        let t = TimelockRules::charter();
        assert_eq!(TimelockRules { delay_ordinary_days: 5, yearly_spend_share: Decimal::percent(10), ..t.clone() }.loosens(&t), None);
        for r in [
            TimelockRules { delay_ordinary_days: 2, ..t.clone() },
            TimelockRules { delay_charter_days: 13, ..t.clone() },
            TimelockRules { spend_delay_days: 6, ..t.clone() },
            TimelockRules { yearly_spend_share: Decimal::percent(21), ..t.clone() },
            TimelockRules { big_spend_share: Decimal::percent(6), ..t.clone() },
        ] {
            assert!(r.loosens(&t).is_some(), "{r:?}");
        }

        let j = JuryRules::charter();
        assert_eq!(JuryRules { seats: 27, pay: Uint128::new(1), ..j.clone() }.loosens(&j), None);
        for r in [JuryRules { seats: 24, ..j.clone() }, JuryRules { days: 6, ..j.clone() }, JuryRules { share: Decimal::percent(59), ..j.clone() }] {
            assert!(r.loosens(&j).is_some(), "{r:?}");
        }

        let s = SenateRules::charter();
        assert_eq!(SenateRules { voting_days: 30, term_limit: 1, pause_share: Decimal::percent(80), endorsements: 5, ..s.clone() }.loosens(&s), None);
        for r in [
            SenateRules { nominations_open_days: 119, ..s.clone() },
            SenateRules { nominations_close_days: 61, ..s.clone() },
            SenateRules { voting_days: 20, ..s.clone() },
            SenateRules { runoff_days: 6, ..s.clone() },
            SenateRules { endorsements: 11, ..s.clone() },
            SenateRules { term_limit: 3, ..s.clone() },
            SenateRules { by_election_days: 181, ..s.clone() },
            SenateRules { petition_days: 31, ..s.clone() },
            SenateRules { pause_share: Decimal::percent(60), ..s.clone() },
            SenateRules { ratified_pause_days: 31, ..s.clone() },
        ] {
            assert!(r.loosens(&s).is_some(), "{r:?}");
        }

        let c = CivicRules::charter();
        assert_eq!(CivicRules { fields_share: Decimal::percent(8), games_days: 20, ..c.clone() }.loosens(&c), None);
        assert!(CivicRules { max_grant_share: Decimal::percent(26), ..c.clone() }.loosens(&c).is_some());
    }
}
