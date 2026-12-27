//! The Senate's and the common life's numbers (the Charter, Parts III, VI, VII, XI and XII; public/governance.js and
//! public/civic.js), the calendar of terms, and the seal on a secret ballot.

use cosmwasm_schema::cw_serde;
use cosmwasm_std::{Decimal, Uint128};
use sha2::{Digest, Sha256};

use crate::DAY;

/// The seats, in the Charter's order. Seat 1 is mathematics. The names are for people: a contract knows the numbers.
pub const SEATS: [&str; 27] = [
    "mathematics", "physics", "chemistry", "life", "earth", "medicine", "computing", "engineering", "economics", "law", "politics",
    "mind", "society", "education", "philosophy", "history", "languages", "beliefs", "literature", "visual", "music", "stage",
    "architecture", "games", "food", "media", "future",
];
pub fn seat_ok(seat: u8) -> bool {
    (1..=SEATS.len()).contains(&(seat as usize))
}

/// A term is three years. No vote moves it (Part I).
pub const TERM_YEARS: u32 = 3;
/// In rehearsal a year is not in the calendar: a term is as many Charter days as the founding term.
pub const TERM_DAYS: u64 = 1096;

/// Days to open sealed ballots once a secret vote has closed. A ballot nobody opens is not counted.
pub const OPENING_DAYS: u64 = 7;
/// The short calendar for a seat that fell empty and after a censure: all of it inside the Charter's 60 days.
pub const QUICK_NOMINATION_DAYS: u64 = 14;
pub const QUICK_VOTING_DAYS: u64 = 21;
pub const QUICK_RUNOFF_DAYS: u64 = 7;
/// An objection to a grant's work, or to an honour, can be raised for this long before the second half is paid.
pub const OBJECTION_DAYS: u64 = 7;
/// Work that nobody publishes within a year gives the second half back to the treasury.
pub const GRANT_DAYS: u64 = 365;

/// The rules of the Senate that an ordinary vote may change (RULES and BOUNDS in governance.js).
#[cw_serde]
pub struct SenateRules {
    /// Days before the term ends when nominations open and close.
    pub nominations_open_days: u64,
    pub nominations_close_days: u64,
    pub voting_days: u64,
    pub runoff_days: u64,
    /// Members who must endorse a candidate.
    pub endorsements: u64,
    /// Nobody serves more terms in a row than this.
    pub term_limit: u32,
    /// A seat that falls empty with more than this many days left gets a by-election.
    pub by_election_days: u64,
    pub petition_days: u64,
    /// The share of the seated senators who may pause the game's writes.
    pub pause_share: Decimal,
    /// The longest pause the Assembly may ratify at a time.
    pub ratified_pause_days: u64,
}
impl SenateRules {
    pub fn charter() -> Self {
        SenateRules {
            nominations_open_days: 120,
            nominations_close_days: 60,
            voting_days: 21,
            runoff_days: 7,
            endorsements: 10,
            term_limit: 2,
            by_election_days: 180,
            petition_days: 30,
            pause_share: Decimal::from_ratio(2u128, 3u128),
            ratified_pause_days: 30,
        }
    }
    pub fn problem(&self) -> Option<String> {
        let checks: [(bool, &str); 11] = [
            ((60..=240).contains(&self.nominations_open_days), "nominations_open_days must be between 60 and 240"),
            ((30..=120).contains(&self.nominations_close_days), "nominations_close_days must be between 30 and 120"),
            (self.nominations_open_days >= self.nominations_close_days + 14, "nominations stay open for at least 14 days"),
            ((7..=42).contains(&self.voting_days), "voting_days must be between 7 and 42"),
            ((3..=21).contains(&self.runoff_days), "runoff_days must be between 3 and 21"),
            (
                self.voting_days + self.runoff_days + 2 * OPENING_DAYS <= self.nominations_close_days,
                "the vote, the runoff and the opening of the ballots must fit between the nominations and the end of the term",
            ),
            ((1..=1000).contains(&self.endorsements), "endorsements must be between 1 and 1,000"),
            ((1..=3).contains(&self.term_limit), "term_limit must be between 1 and 3"),
            ((30..=365).contains(&self.by_election_days), "by_election_days must be between 30 and 365"),
            ((7..=60).contains(&self.petition_days) && (7..=60).contains(&self.ratified_pause_days), "petition_days and ratified_pause_days must be between 7 and 60"),
            (self.pause_share >= Decimal::percent(60) && self.pause_share <= Decimal::one(), "pause_share must be between 60% and 100%"),
        ];
        checks.iter().find(|(ok, _)| !ok).map(|(_, why)| why.to_string())
    }
}

/// The rules of grants and Games that an ordinary vote may change (CIVIC in civic.js).
#[cw_serde]
pub struct CivicRules {
    /// The share of the treasury, as it stood when the year began, for all fields together.
    pub fields_share: Decimal,
    /// The most one grant takes of its field's yearly budget.
    pub max_grant_share: Decimal,
    pub games_days: u64,
}
impl CivicRules {
    pub fn charter() -> Self {
        CivicRules { fields_share: Decimal::percent(5), max_grant_share: Decimal::percent(25), games_days: 30 }
    }
    pub fn problem(&self) -> Option<String> {
        let checks: [(bool, &str); 3] = [
            (self.fields_share <= Decimal::percent(10), "fields_share must be between 0% and 10%"),
            (self.max_grant_share >= Decimal::percent(5) && self.max_grant_share <= Decimal::percent(50), "max_grant_share must be between 5% and 50%"),
            ((7..=60).contains(&self.games_days), "games_days must be between 7 and 60"),
        ];
        checks.iter().find(|(ok, _)| !ok).map(|(_, why)| why.to_string())
    }
    /// One field's budget for a year (fieldBudget in civic.js).
    pub fn field_budget(&self, treasury_at_year_start: Uint128) -> Uint128 {
        treasury_at_year_start.mul_floor(self.fields_share) / Uint128::from(SEATS.len() as u128)
    }
}

/// One grant in a field's programme. What it pays for is published for everyone to use.
#[cw_serde]
pub struct Grant {
    pub to: String,
    pub amount: Uint128,
    /// What will be made, in a sentence.
    pub purpose: String,
}

/// The Charter's nine honours (Part XI).
#[cw_serde]
#[derive(Copy, Eq)]
pub enum Honour {
    /// The pebble: sitting on a jury that gave its verdict.
    Juror,
    /// The panel: serving on a citizens' panel that published its advice.
    Panelist,
    /// The seat: a full term in the Senate.
    Senator,
    /// The watch: keeping the chain for a full term without a lie.
    Validator,
    /// The bridge: a translation taken into the game.
    Translator,
    /// The work: a grant's work delivered and published.
    Grantee,
    /// The starting line: taking part in the Games of Life.
    Player,
    /// The olive wreath: winning an event of the Games.
    Wreath,
    /// The first stone: founding the game. There is one.
    Founder,
}
impl Honour {
    pub fn key(&self) -> &'static str {
        match self {
            Honour::Juror => "juror",
            Honour::Panelist => "panelist",
            Honour::Senator => "senator",
            Honour::Validator => "validator",
            Honour::Translator => "translator",
            Honour::Grantee => "grantee",
            Honour::Player => "player",
            Honour::Wreath => "wreath",
            Honour::Founder => "founder",
        }
    }
}

/// The same day `years` later, in seconds: terms follow the calendar. Our terms begin on 25 April, never on 29 February.
pub fn years_later(at: u64, years: u32) -> u64 {
    let days = (at / DAY) as i64;
    // civil from days, and back (Howard Hinnant's algorithms)
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let y = yoe + era * 400 + i64::from(years);
    let (era, yoe) = (y.div_euclid(400), y.rem_euclid(400));
    let back = era * 146_097 + yoe * 365 + yoe / 4 - yoe / 100 + doy - 719_468;
    back as u64 * DAY + at % DAY
}

/// The terms of one chain. Term 0 is the founding term.
#[cw_serde]
pub struct Terms {
    pub started: u64,
    pub founding_until: u64,
    pub day_secs: u64,
}
impl Terms {
    /// When a term begins and ends.
    pub fn of(&self, term: u32) -> (u64, u64) {
        if term == 0 {
            return (self.started, self.founding_until);
        }
        let edge = |n: u32| {
            if self.day_secs == DAY {
                years_later(self.founding_until, n * TERM_YEARS)
            } else {
                self.founding_until + u64::from(n) * TERM_DAYS * self.day_secs
            }
        };
        (edge(term - 1), edge(term))
    }
    pub fn at(&self, now: u64) -> u32 {
        if now < self.founding_until {
            return 0;
        }
        let mut term = ((now - self.founding_until) / (TERM_DAYS * self.day_secs)) as u32;
        term = term.max(1);
        while self.of(term).1 <= now {
            term += 1;
        }
        while term > 1 && self.of(term).0 > now {
            term -= 1;
        }
        term
    }
}

/// The seal on a secret ballot: SHA-256, in hex, of these six lines. The salt is known to the voter alone until they
/// open it. The voter's address is inside, so a copied seal is worth nothing.
pub fn seal(vote: &str, id: u64, stage: u8, voter: &str, ballot: &str, salt: &str) -> String {
    let text = format!("{vote}\n{id}\n{stage}\n{voter}\n{ballot}\n{salt}");
    Sha256::digest(text).iter().map(|b| format!("{b:02x}")).collect()
}
/// What a member hears who would open a ballot in their own name, where the chain has a teller.
pub const HIDDEN_ONLY: &str = "On this chain a proof opens a ballot, and nobody learns whose it is.";
/// How many ballots a teller can count in one vote (depth in tools/dukat-chain/ballot).
pub const MOST_HIDDEN: u64 = 65_536;
pub const FULL: &str = "This vote holds as many secret ballots as can be counted.";
/// A salt is 32 random bytes in hex: with less, somebody could try every ballot against the seal.
pub fn salt_ok(salt: &str) -> bool {
    crate::checksum_ok(salt)
}

pub fn text_problem(what: &str, text: &str, most: usize) -> Option<String> {
    let n = text.chars().count();
    (text.trim().is_empty() || n > most).then(|| format!("{what} has 1 to {most} letters."))
}
pub fn link_problem(link: &Option<String>) -> Option<String> {
    let l = link.as_ref()?;
    (l.len() > 300 || !(l.starts_with("https://") || l.starts_with("ipfs://"))).then(|| "A link is https:// or ipfs://, at most 300 characters.".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::HANDOVER;

    #[test]
    fn charter_rules_are_in_bounds() {
        assert_eq!(SenateRules::charter().problem(), None);
        assert_eq!(CivicRules::charter().problem(), None);
        assert!(SenateRules { nominations_close_days: 30, ..SenateRules::charter() }.problem().is_some());
        assert!(CivicRules { fields_share: Decimal::percent(11), ..CivicRules::charter() }.problem().is_some());
        let quick = QUICK_NOMINATION_DAYS + QUICK_VOTING_DAYS + QUICK_RUNOFF_DAYS + 2 * OPENING_DAYS;
        assert!(quick <= 60, "a new Senate within 60 days of a censure");
    }

    #[test]
    fn a_field_has_a_27th_of_five_percent() {
        assert_eq!(CivicRules::charter().field_budget(Uint128::new(9_333_333_600_000)).u128(), 9_333_333_600_000 / 20 / 27);
    }

    #[test]
    fn terms_follow_the_calendar() {
        let t = Terms { started: crate::FOUNDING_START, founding_until: HANDOVER, day_secs: DAY };
        assert_eq!(years_later(crate::FOUNDING_START, 3), HANDOVER);
        // 25 April 2033, 2036 and 2039: the last has no leap day before it
        assert_eq!([1, 2, 3].map(|n| (t.of(n).1 - t.of(n).0) / DAY), [1096, 1096, 1095]);
        for n in 0..12 {
            let (from, to) = t.of(n);
            assert_eq!((t.at(from), t.at(to - 1), t.at(to)), (n, n, n + 1));
        }
        let quick = Terms { started: 1000, founding_until: 1000 + 130 * 60, day_secs: 60 };
        assert_eq!((quick.at(1000), quick.at(8799), quick.at(8800), quick.at(8800 + 1096 * 60)), (0, 0, 1, 2));
    }

    #[test]
    fn a_seal_hides_and_binds() {
        // The same vector as cmd/dukat-wallet/senate_test.go.
        let s = seal("election", 1, 1, "dukat1abc", "3=1,2;14=", &"ab".repeat(32));
        assert_eq!(s, "7cd6a11ef682630ccb5be82e9ddec774f26a837b6a450b6f32855b8feaae3f8d");
        assert_ne!(s, seal("election", 1, 1, "dukat1abd", "3=1,2;14=", &"ab".repeat(32)));
        assert!(salt_ok(&"ab".repeat(32)) && !salt_ok("short"));
    }
}
