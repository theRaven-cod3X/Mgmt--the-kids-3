//! What the DAO's contracts share: the Charter's numbers and the bounds no vote can move, the timelock's actions, and
//! the messages each contract answers, so one contract can call another without depending on its code.
//!
//! The numbers here are the same as the model in `public/economy.js`, `public/governance.js` and `public/timelock.js`
//! (the specification); `dao-tests` checks the contracts against them. Docs: docs/NEUTRON.md, docs/CHARTER.md.

use cosmwasm_schema::cw_serde;
use cosmwasm_std::{Binary, Coin, Decimal, Uint128};

pub mod msg;
pub mod proto;

/// One day, in seconds. In rehearsal mode (testnets only) a "day" of the Charter lasts a minute instead.
pub const DAY: u64 = 86_400;
pub const REHEARSAL_DAY: u64 = 60;
/// Chains where rehearsal mode is refused: the Charter's waits are real there.
pub const MAINNET_CHAIN_IDS: [&str; 1] = ["neutron-1"];
/// Our own chain's IDs start like this (tools/dukat-chain). Its workshops use test coins only.
pub const HOME_CHAIN: &str = "dukat-";
pub const HOME_WORKSHOP: &str = "dukat-workshop-";

/// Licences, the validators' reserve and training tasks exist on our own chain only.
pub fn is_home(chain_id: &str) -> bool {
    chain_id.starts_with(HOME_CHAIN)
}

/// How long a Charter "day" lasts on this chain. Rehearsal (a minute a day) only on a testnet.
pub fn day_secs(rehearsal: bool, chain_id: &str) -> Result<u64, String> {
    if !rehearsal {
        return Ok(DAY);
    }
    if MAINNET_CHAIN_IDS.contains(&chain_id) || (is_home(chain_id) && !chain_id.starts_with(HOME_WORKSHOP)) {
        return Err(format!("Rehearsal mode is for testnets: on {chain_id} the Charter's days are real days."));
    }
    Ok(REHEARSAL_DAY)
}

// ---------- the dukát (public/economy.js, docs/TOKENOMICS.md) ----------

/// The sub-denomination on Neutron's token factory: the coin is `factory/<dukat-token address>/udukat`.
pub const SUBDENOM: &str = "udukat";
/// Six decimals: one dukát is 1,000,000 udukat.
pub const DECIMALS: u32 = 6;
/// The supply at genesis, 11,666,667 dukáty, in udukat. Not a cap: inflation adds to it (at most 5% a year).
pub const GENESIS_SUPPLY: u128 = 11_666_667_000_000;
/// The two pools, in hundredths of a percent: the project's treasury 80%, the team 20% (the Charter, Part IX).
pub const SHARES: [(&str, u128); 2] = [("treasury", 8000), ("team", 2000)];
/// The pool locked in dukat-vesting.
pub const TEAM_POOL: &str = "team";
/// The seed: the part of the team's 20% that opens before 25 April 2027 (PLAN in public/economy.js), in udukat.
/// 49% of the supply over the 1,217 days to the handover, for 121 of those days.
pub const SEED: u128 = 568_378_542_670;

/// Each pool's amount at genesis, as `genesisPools()` counts it: the parts add up to the supply exactly, and any
/// rounding remainder goes to the treasury.
pub fn genesis_pools() -> [(&'static str, Uint128); 2] {
    let mut out = SHARES.map(|(k, s)| (k, Uint128::new(GENESIS_SUPPLY * s / 10_000)));
    let given: u128 = out.iter().map(|(_, a)| a.u128()).sum();
    out[0].1 += Uint128::new(GENESIS_SUPPLY - given);
    out
}
pub fn pool_amount(name: &str) -> Option<Uint128> {
    genesis_pools().iter().find(|(k, _)| *k == name).map(|(_, a)| *a)
}
/// The team's whole share, 20%.
pub fn team_share() -> Uint128 {
    pool_amount(TEAM_POOL).unwrap()
}

/// 25 December 2026, 00:00 UTC: the seed begins to open.
pub const SEED_START: u64 = 1_798_156_800;
/// 25 April 2027, 00:00 UTC: the founding term begins (the Charter, Part XIV).
pub const FOUNDING_START: u64 = 1_808_611_200;
/// 25 April 2030, 00:00 UTC: the handover. The founding term ends; the Founder proposes nothing more on his own.
pub const HANDOVER: u64 = 1_903_305_600;

/// Inflation the Assembly may set: one number between 0% and 5% a year (MONEY_BOUNDS.inflation).
pub fn inflation_ok(rate: Decimal) -> bool {
    rate <= Decimal::percent(5)
}
/// The Charter's inflation in the founding term: none. The treasury pays the validators until the handover;
/// then the Assembly sets the rate (docs/REWARDS-PROPOSAL.md).
pub fn default_inflation() -> Decimal {
    Decimal::zero()
}

// ---------- votes (public/governance.js) ----------

/// Which majority a decision needs. Kinds of the model map to these three: ordinary (also rules, discharge…),
/// charter (also dissolution) and recall (also censure).
#[cw_serde]
#[derive(Copy, Eq, Hash)]
pub enum Kind {
    Ordinary,
    Charter,
    Recall,
}

#[cw_serde]
#[derive(Copy)]
pub struct PerKind<T> {
    pub ordinary: T,
    pub charter: T,
    pub recall: T,
}
impl<T: Copy> PerKind<T> {
    pub fn of(&self, kind: Kind) -> T {
        match kind {
            Kind::Ordinary => self.ordinary,
            Kind::Charter => self.charter,
            Kind::Recall => self.recall,
        }
    }
}

/// The Assembly's rules a vote may change, inside the bounds below (RULES and VOTE_BOUNDS in governance.js).
#[cw_serde]
pub struct VoteRules {
    /// Deliberation: days between a proposal and the opening of its vote (the Senate's opinion; no veto).
    pub opinion_days: u64,
    /// Days a vote stays open.
    pub voting_days: u64,
    /// A change to the Charter is voted twice; the second vote opens at least this many days after the first closed.
    pub charter_gap_days: u64,
    /// Share of the electorate that must take part; abstaining counts.
    pub quorum: PerKind<Decimal>,
    /// Ordinary: more than this share of yes among yes and no. Charter and recall: at least this share.
    pub majority: PerKind<Decimal>,
    /// An initiative needs this share of the electorate as endorsers…
    pub initiative_share: Decimal,
    /// …and never fewer than this many.
    pub initiative_minimum: u64,
}

impl VoteRules {
    /// The Charter's first rules.
    pub fn charter() -> Self {
        VoteRules {
            opinion_days: 21,
            voting_days: 14,
            charter_gap_days: 30,
            quorum: PerKind { ordinary: Decimal::percent(10), charter: Decimal::percent(20), recall: Decimal::percent(20) },
            majority: PerKind {
                ordinary: Decimal::percent(50),
                charter: Decimal::from_ratio(2u128, 3u128),
                recall: Decimal::from_ratio(2u128, 3u128),
            },
            initiative_share: Decimal::percent(1),
            initiative_minimum: 10,
        }
    }

    /// What is out of bounds, or None. The bounds themselves are entrenched: no vote moves them.
    pub fn problem(&self) -> Option<String> {
        let within = |v: Decimal, lo: Decimal, hi: Decimal| v >= lo && v <= hi;
        let two_thirds = Decimal::from_ratio(2u128, 3u128);
        let checks: [(bool, &str); 11] = [
            ((7..=42).contains(&self.opinion_days), "opinion_days must be between 7 and 42"),
            ((7..=42).contains(&self.voting_days), "voting_days must be between 7 and 42"),
            ((30..=365).contains(&self.charter_gap_days), "charter_gap_days must be between 30 and 365"),
            (within(self.quorum.ordinary, Decimal::percent(5), Decimal::percent(50)), "the ordinary quorum must be between 5% and 50%"),
            (within(self.quorum.charter, Decimal::percent(15), Decimal::percent(60)), "the charter quorum must be between 15% and 60%"),
            (within(self.quorum.recall, Decimal::percent(15), Decimal::percent(60)), "the recall quorum must be between 15% and 60%"),
            (within(self.majority.ordinary, Decimal::percent(50), Decimal::percent(60)), "the ordinary majority must be between 50% and 60%"),
            (within(self.majority.charter, two_thirds, Decimal::percent(80)), "the charter majority must be between two thirds and 80%"),
            (within(self.majority.recall, two_thirds, Decimal::percent(80)), "the recall majority must be between two thirds and 80%"),
            (within(self.initiative_share, Decimal::permille(1), Decimal::percent(5)), "initiative_share must be between 0.1% and 5%"),
            ((1..=10_000).contains(&self.initiative_minimum), "initiative_minimum must be between 1 and 10,000"),
        ];
        checks.iter().find(|(ok, _)| !ok).map(|(_, why)| why.to_string())
    }
}

/// Did a vote pass? One ballot is one vote; abstaining counts towards the quorum, not the majority. Ordinary votes
/// need more than the majority share; charter and recall votes at least it (tally() in governance.js).
pub fn passed(rules: &VoteRules, kind: Kind, yes: u64, no: u64, abstain: u64, electorate: u64) -> bool {
    if electorate == 0 {
        return false;
    }
    let turnout = Decimal::from_ratio(yes + no + abstain, electorate);
    if turnout < rules.quorum.of(kind) || yes + no == 0 {
        return false;
    }
    let share = Decimal::from_ratio(yes, yes + no);
    match kind {
        Kind::Ordinary => share > rules.majority.ordinary,
        _ => share >= rules.majority.of(kind),
    }
}

/// Charter II counts all members when an initiative opens.
pub fn initiative_threshold(rules: &VoteRules, members: u64) -> u64 {
    let need = Decimal::from_ratio(members, 1u64) * rules.initiative_share;
    let whole = need.to_uint_ceil().u128() as u64;
    whole.max(rules.initiative_minimum)
}

// ---------- juries (public/governance.js, the Charter, Parts V and VIII) ----------

/// Contested is an honest answer, not a failure.
#[cw_serde]
#[derive(Copy, Eq)]
pub enum Verdict {
    True,
    False,
    Contested,
}

/// jurySize, juryDays and verdictShare. The Assembly may change them inside the bounds.
#[cw_serde]
pub struct JuryRules {
    pub seats: u32,
    pub days: u64,
    /// The share of the whole jury that makes a verdict true or false.
    pub share: Decimal,
}
impl JuryRules {
    pub fn charter() -> Self {
        JuryRules { seats: 25, days: 7, share: Decimal::percent(60) }
    }
    pub fn problem(&self) -> Option<String> {
        let checks: [(bool, &str); 3] = [
            ((9..=501).contains(&self.seats), "a jury must have between 9 and 501 seats"),
            ((3..=21).contains(&self.days), "a jury must have between 3 and 21 days"),
            (self.share >= Decimal::percent(55) && self.share <= Decimal::percent(90), "a verdict's share must be between 55% and 90%"),
        ];
        checks.iter().find(|(ok, _)| !ok).map(|(_, why)| why.to_string())
    }
    /// How many of these seats a verdict needs (juryThreshold() in governance.js).
    pub fn needed(&self, seats: u32) -> u32 {
        (Decimal::from_ratio(seats, 1u32) * self.share).to_uint_ceil().u128() as u32
    }
}

/// The kinds of facts the Founder proposes at genesis (STARTING_TRAITS).
pub const STARTING_KINDS: [&str; 3] = ["Pattern", "Myth", "Epoch"];

/// What only our own chain can tell a contract (tools/dukat-chain/app/contracts.go).
#[cw_serde]
pub enum HomeQuery {
    /// The first lot whose blocks all come after this height.
    Lot { after: u64 },
    /// Has the chain replayed and kept this world?
    World { id: String },
}
impl cosmwasm_std::CustomQuery for HomeQuery {}

#[cw_serde]
pub struct LotResponse {
    pub first: u64,
    pub last: u64,
    /// In hex, once the last of these blocks is there.
    pub seed: Option<String>,
}

/// New members' votes start after this many days (maturityDays, bounds 0 to 90).
pub const MATURITY_DAYS: u64 = 30;
pub fn maturity_ok(days: u64) -> bool {
    days <= 90
}
/// An emergency pause of the registrar's writes ends by itself after 7 days (pauseDays).
pub const PAUSE_DAYS: u64 = 7;

// ---------- the timelock (public/timelock.js, public/economy.js) ----------

#[cw_serde]
pub struct TimelockRules {
    /// Days between counting and carrying out, by kind (executionDelayDays). Recalls never reach the timelock.
    pub delay_ordinary_days: u64,
    pub delay_charter_days: u64,
    /// A spend moves at the earliest this many days after its vote (spendDelayDays).
    pub spend_delay_days: u64,
    /// All spends of one coin in one year stay under this share of what the treasury held when the year began.
    pub yearly_spend_share: Decimal,
    /// A spend above this share of the treasury is decided like a change to the Charter.
    pub big_spend_share: Decimal,
}
/// The most that may go to the validators' reserve in a year: 3% of what the treasury held when the year began
/// (the Charter, Part X). Inside the yearly ceiling, and no vote moves it.
pub fn reserve_share() -> Decimal {
    Decimal::percent(3)
}
impl TimelockRules {
    pub fn charter() -> Self {
        TimelockRules {
            delay_ordinary_days: 3,
            delay_charter_days: 14,
            spend_delay_days: 7,
            yearly_spend_share: Decimal::percent(20),
            big_spend_share: Decimal::percent(5),
        }
    }
    pub fn problem(&self) -> Option<String> {
        let within = |v: Decimal, lo: Decimal, hi: Decimal| v >= lo && v <= hi;
        let checks: [(bool, &str); 5] = [
            ((1..=14).contains(&self.delay_ordinary_days), "delay_ordinary_days must be between 1 and 14"),
            ((7..=60).contains(&self.delay_charter_days), "delay_charter_days must be between 7 and 60"),
            ((3..=30).contains(&self.spend_delay_days), "spend_delay_days must be between 3 and 30"),
            (within(self.yearly_spend_share, Decimal::percent(5), Decimal::percent(25)), "yearly_spend_share must be between 5% and 25%"),
            (within(self.big_spend_share, Decimal::percent(1), Decimal::percent(10)), "big_spend_share must be between 1% and 10%"),
        ];
        checks.iter().find(|(ok, _)| !ok).map(|(_, why)| why.to_string())
    }
}

/// What an adopted proposal may do. Each is checked when it is queued and again when it is carried out. There is no
/// way to set a member's weight (every member weighs one), to give a contract's admin to anyone but the timelock, or
/// to migrate to code the Assembly did not approve by its checksum.
#[cw_serde]
pub enum Action {
    /// Pay from the treasury, inside the yearly ceiling.
    Spend { to: String, amount: Coin },
    /// Add or remove members. No weight: every member weighs one.
    UpdateMembers { add: Vec<String>, remove: Vec<String> },
    /// Who may add members for the game (the server's key), and how many a day.
    SetRegistrar { registrar: Option<String>, daily_cap: u32 },
    /// Days before a new member's vote counts (0 to 90).
    SetMaturity { days: u64 },
    SetVoteRules { rules: VoteRules },
    SetTimelockRules { rules: TimelockRules },
    /// The dukát's yearly inflation, 0% to 5%.
    SetInflation { rate: Decimal },
    /// Who receives the yearly new dukáty; none means none are made.
    SetIssueRecipient { recipient: Option<String> },
    /// Code (by its SHA-256, 64 hex signs) that the DAO's contracts may be migrated to.
    ApproveCode { checksum: String },
    /// Migrate a contract whose admin is the timelock, only to approved code.
    Migrate { contract: String, code_id: u64, msg: Binary },
    /// Start a new contract from approved code. Its admin is the timelock, and it begins without coins.
    Instantiate { code_id: u64, label: String, msg: Binary },
    /// Call another contract (for example the book NFTs). Not the DAO's own contracts, which have their own actions;
    /// any funds count as a spend.
    Execute { contract: String, msg: Binary, funds: Vec<Coin> },

    // On our own chain only: messages to its dukat module (tools/dukat-chain/proto).
    /// Grant a validator's licence, or confirm it for the next term, until this moment (Unix seconds).
    GrantLicence { operator: String, until: u64 },
    /// Take a licence back. Only by a recall: two thirds, and at once.
    RevokeLicence { operator: String },
    /// Move dukáty from the treasury to the validators' reserve or the contributor pool. Counts as a spend.
    FundPool { pool: Pool, amount: Coin },
    /// Post a training task: who audits it, and how many independent trainers must reach the same result.
    PostTask { id: String, reward: Uint128, spec_hash: String, auditor: String, trainers_needed: u32 },
    CancelTask { id: String },
    /// How much of the treasury the validators hold in all, in equal parts. It replaces the amount decided before.
    StakeTreasury { amount: Uint128 },
}

#[cw_serde]
#[derive(Copy, Eq)]
pub enum Pool {
    Validators,
    Training,
}
impl Pool {
    pub fn name(&self) -> &'static str {
        match self {
            Pool::Validators => "validators",
            Pool::Training => "training",
        }
    }
}

impl Action {
    /// Does it wait the seven days of a spend? Stake is not spent, but a validator who lies loses a part of it.
    pub fn is_spend(&self) -> bool {
        match self {
            Action::Spend { .. } | Action::FundPool { .. } | Action::StakeTreasury { .. } => true,
            Action::Execute { funds, .. } => !funds.is_empty(),
            _ => false,
        }
    }
    /// Does it need our own chain?
    pub fn is_home_only(&self) -> bool {
        matches!(
            self,
            Action::GrantLicence { .. }
                | Action::RevokeLicence { .. }
                | Action::FundPool { .. }
                | Action::PostTask { .. }
                | Action::CancelTask { .. }
                | Action::StakeTreasury { .. }
        )
    }
}

/// Checksum of stored code: 64 lowercase hex signs.
pub fn checksum_ok(text: &str) -> bool {
    text.len() == 64 && text.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}

/// Seconds since the Unix epoch, as the contracts keep time.
pub fn secs(t: cosmwasm_std::Timestamp) -> u64 {
    t.seconds()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn genesis_adds_up() {
        let p = genesis_pools();
        assert_eq!(p[0].1.u128(), 9_333_333_600_000);
        assert_eq!(p[1].1.u128(), 2_333_333_400_000);
        assert_eq!(p.iter().map(|(_, a)| a.u128()).sum::<u128>(), GENESIS_SUPPLY);
        assert_eq!(team_share().u128(), 2_333_333_400_000);
        assert_eq!(SEED, GENESIS_SUPPLY * 49 / 100 * 121 / 1217);
    }

    #[test]
    fn charter_rules_are_in_bounds() {
        assert_eq!(VoteRules::charter().problem(), None);
        assert_eq!(TimelockRules::charter().problem(), None);
        let mut r = VoteRules::charter();
        r.majority.ordinary = Decimal::percent(40);
        assert!(r.problem().is_some());
    }

    #[test]
    fn tally_like_the_model() {
        let r = VoteRules::charter();
        // ordinary: more than half; exactly half fails
        assert!(passed(&r, Kind::Ordinary, 6, 4, 0, 100));
        assert!(!passed(&r, Kind::Ordinary, 5, 5, 0, 100));
        // quorum 10%: 9 of 100 is too few, abstaining counts
        assert!(!passed(&r, Kind::Ordinary, 9, 0, 0, 100));
        assert!(passed(&r, Kind::Ordinary, 9, 0, 1, 100));
        // charter: two thirds exactly passes
        assert!(passed(&r, Kind::Charter, 20, 10, 0, 100));
        assert!(!passed(&r, Kind::Charter, 19, 10, 0, 100));
        assert!(!passed(&r, Kind::Ordinary, 0, 0, 0, 0));
    }

    #[test]
    fn initiatives_need_ten_or_one_percent() {
        let mut r = VoteRules::charter();
        assert_eq!(initiative_threshold(&r, 50), 10);
        assert_eq!(initiative_threshold(&r, 1_000), 10);
        assert_eq!(initiative_threshold(&r, 1_001), 11);
        assert_eq!(initiative_threshold(&r, 2_001), 21);
        r.initiative_share = Decimal::permille(35);
        assert_eq!(initiative_threshold(&r, 400), 14);
        assert_eq!(initiative_threshold(&r, 401), 15);
    }

    #[test]
    fn a_verdict_needs_whole_seats() {
        let mut r = JuryRules::charter();
        assert_eq!(r.needed(25), 15);
        assert_eq!([1, 2, 3, 4, 5].map(|n| r.needed(n)), [1, 2, 2, 3, 3]);
        r.share = Decimal::from_ratio(2u32, 3u32);
        assert_eq!(r.needed(9), 6);
        assert_eq!(r.problem(), None);
        r.share = Decimal::percent(91);
        assert!(r.problem().is_some());
        assert!(JuryRules { seats: 8, ..JuryRules::charter() }.problem().is_some());
        assert!(JuryRules { days: 22, ..JuryRules::charter() }.problem().is_some());
    }

    #[test]
    fn rehearsal_only_on_testnets() {
        assert_eq!(day_secs(false, "neutron-1"), Ok(DAY));
        assert_eq!(day_secs(true, "pion-1"), Ok(REHEARSAL_DAY));
        assert!(day_secs(true, "neutron-1").is_err());
        assert_eq!(day_secs(true, "dukat-workshop-1"), Ok(REHEARSAL_DAY));
        assert!(day_secs(true, "dukat-1").is_err());
    }

    #[test]
    fn founding_dates() {
        // 2027-04-25 and 2030-04-25 at midnight UTC
        assert_eq!(FOUNDING_START % DAY, 0);
        assert_eq!((HANDOVER - FOUNDING_START) / DAY, 1096);
        assert_eq!((FOUNDING_START - SEED_START) / DAY, 121);
    }
}

#[cfg(test)]
mod vector {
    /// The same vector as test/dao-deploy.test.js: scripts/dao-deploy.mjs predicts addresses as wasmd does.
    #[test]
    fn instantiate2_address_vector() {
        let checksum = [0x11u8; 32];
        let creator = cosmwasm_std::CanonicalAddr::from(vec![7u8; 20]);
        let a = cosmwasm_std::instantiate2_address(&checksum, &creator, b"dao-timelock-v1").unwrap();
        assert_eq!(cosmwasm_std::HexBinary::from(a.as_slice()).to_hex(), "5b4d7cddd31c5ef8580e8ba93fb7d9a561b1a17125b9d13be06f03d2d2f76d13");
    }
}
