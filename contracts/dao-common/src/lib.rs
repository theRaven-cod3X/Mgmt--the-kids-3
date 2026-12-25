//! What the DAO's contracts share: the Charter's numbers and the bounds no vote can move, the timelock's actions, and
//! the messages each contract answers, so one contract can call another without depending on its code.
//!
//! The numbers here are the same as the model in `public/economy.js`, `public/governance.js` and `public/timelock.js`
//! (the specification); `dao-tests` checks the contracts against them. Docs: docs/NEUTRON.md, docs/CHARTER.md.

use cosmwasm_schema::cw_serde;
use cosmwasm_std::{Binary, Coin, Decimal, Response, StdError, StdResult, Storage, Uint128};
use sha2::{Digest, Sha256};

use life::{CivicRules, Grant, SenateRules};

pub mod guard;
pub mod life;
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

/// New members' votes start after this many days (maturityDays, bounds 0 to 90).
pub const MATURITY_DAYS: u64 = 30;
pub fn maturity_ok(days: u64) -> bool {
    days <= 90
}
/// A member who has neither voted nor played for this many days is asleep, and no quorum counts them (sleepDays).
pub const SLEEP_DAYS: u64 = 365;
/// An emergency pause ends by itself after 7 days (pauseDays).
pub const PAUSE_DAYS: u64 = 7;
/// After a pause has ended, nobody but the Assembly pauses again for this long (pauseRestDays).
pub const PAUSE_REST_DAYS: u64 = 30;
/// The server may ask to end a membership it made itself. The member has this long to say no (noticeDays).
pub const NOTICE_DAYS: u64 = 7;
/// Memberships the server may ask to end in a day: 1% of the members, and at least one.
pub fn notices_a_day(members: u64) -> u32 {
    (members / 100).clamp(1, u32::MAX.into()) as u32
}
/// An ordinary vote adds this many members at a time, or as many as the registrar may add in a day if that is more.
pub const JOIN_TOGETHER: usize = 50;

/// An urgent repair of the DAO's own code, once a jury agreed that it cannot wait: one vote that opens at once and
/// lasts this long, with the Charter's quorum and two thirds, and then the wait of an ordinary decision.
pub const URGENT_VOTING_DAYS: u64 = 7;

// ---------- juries (public/governance.js; the Charter, Parts II, IV and VIII) ----------

#[cw_serde]
#[derive(Copy, Eq)]
pub enum Verdict {
    True,
    False,
    /// Neither side has the share it needs. An honest answer, not a failure.
    Contested,
}

#[cw_serde]
pub struct JuryRules {
    /// Members on a jury (jurySize).
    pub seats: u32,
    /// Days a jury has, from the draw (juryDays).
    pub days: u64,
    /// The share of the whole jury that must agree (verdictShare). Whoever says nothing agrees with nobody.
    pub share: Decimal,
    /// What a juror who answered is paid for a case, in udukat (the Charter, Part IX: "pay for jury duty"). The
    /// Charter names no amount, so it is nothing until the Assembly votes one. Rules from before there was pay have none.
    #[serde(default)]
    pub pay: Uint128,
}
/// The most a vote can pay a juror for one case: 10 dukáty, as much as the dearest NFT fee the Charter allows.
pub const MAX_JURY_PAY: u128 = 10_000_000;
impl JuryRules {
    pub fn charter() -> Self {
        JuryRules { seats: 25, days: 7, share: Decimal::percent(60), pay: Uint128::zero() }
    }
    pub fn problem(&self) -> Option<String> {
        let checks: [(bool, &str); 4] = [
            (self.pay.u128() <= MAX_JURY_PAY, "a juror is paid at most 10 dukáty for a case"),
            ((MIN_JURY..=501).contains(&self.seats), "a jury has 9 to 501 seats"),
            ((3..=21).contains(&self.days), "a jury has 3 to 21 days"),
            (self.share >= Decimal::percent(55) && self.share <= Decimal::percent(90), "a verdict needs between 55% and 90% of the jury"),
        ];
        checks.iter().find(|(ok, _)| !ok).map(|(_, why)| why.to_string())
    }
}
/// The smallest jury. While the DAO has fewer members than a jury has seats, everyone who can sit does, if they
/// are this many. A workshop may practise with a single juror.
pub const MIN_JURY: u32 = 9;

/// The last days of a jury's time are for opening the sealed answers: 3 of 7 (juryOpeningDays).
pub fn jury_opening_days(days: u64) -> u64 {
    (days * 3 / 7).max(1)
}
/// Was a jury heard? Only if more than half of its seats answered. Silence is no verdict (juryHeard).
pub fn jury_heard(seats: u32, answered: u32) -> bool {
    answered * 2 > seats
}

/// How many of a jury must give the same answer (juryThreshold): 15 of 25.
pub fn jury_threshold(seats: u32, share: Decimal) -> u32 {
    (Decimal::from_ratio(seats, 1u32) * share).to_uint_ceil().u128() as u32
}

pub const FIRST_KINDS: [&str; 3] = ["Pattern", "Myth", "Epoch"];
pub fn kinds_problem(kinds: &[String]) -> Option<String> {
    let ok = |k: &String| !k.is_empty() && k.trim() == k && k.chars().count() <= 40 && !k.chars().any(char::is_control);
    if kinds.is_empty() || kinds.len() > 50 || !kinds.iter().all(ok) {
        return Some("A world has 1 to 50 kinds of facts, each with a name of up to 40 letters.".into());
    }
    let names: std::collections::BTreeSet<String> = kinds.iter().map(|k| k.to_lowercase()).collect();
    (names.len() != kinds.len()).then(|| "Two kinds of facts have the same name.".into())
}

/// A lot over the places 1 to `among`: the same seed always gives the same order, so anyone can redo it. It is a
/// Fisher-Yates shuffle. For the i-th place (from 0) it swaps in place i + r mod (among - i), where r is the first
/// 16 bytes of SHA-256(seed, i as 8 bytes), big-endian.
pub struct Lot {
    seed: Vec<u8>,
    among: u64,
    next: u64,
    moved: std::collections::BTreeMap<u64, u64>,
}
impl Lot {
    pub fn new(seed: &[u8], among: u64) -> Self {
        Lot { seed: seed.to_vec(), among, next: 0, moved: Default::default() }
    }
}
impl Iterator for Lot {
    type Item = u64;
    fn next(&mut self) -> Option<u64> {
        let i = self.next;
        if i >= self.among {
            return None;
        }
        self.next += 1;
        let hash = Sha256::new().chain_update(&self.seed).chain_update(i.to_be_bytes()).finalize();
        let r = u128::from_be_bytes(hash[..16].try_into().unwrap());
        let j = i + (r % u128::from(self.among - i)) as u64;
        let here = self.moved.remove(&i).unwrap_or(i);
        let drawn = if j == i { here } else { self.moved.insert(j, here).unwrap_or(j) };
        Some(drawn + 1)
    }
}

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
    /// Add members. No weight: every member weighs one. `remove` stays empty: a vote ends nobody's membership. Only the
    /// member, a jury (a membership held twice) or an unanswered notice of the server does.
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
    /// The whole chain goes on with a new version of its program (by its SHA-256), with everything on it. The chain stops
    /// a day after this is carried out, and each validator then starts the new one.
    Upgrade { name: String, program: String },

    // Only where the DAO has juries (dao-jury).
    /// How many sit on a jury, for how long, and how many of them must agree.
    SetJuryRules { rules: JuryRules },
    /// The kinds of facts a world can carry: the whole list, in place of the one before.
    SetFactKinds { kinds: Vec<String> },
    /// An appeal: the Assembly's own verdict on a fact. It goes on top, and the jury's stays in the record.
    SetVerdict { world: String, kind: String, value: String, verdict: Verdict },

    // Only where the DAO has a Senate (dao-senate).
    SetSenateRules { rules: SenateRules },
    /// Only by a recall: two thirds, in a secret ballot, and at once. It names the senator, so nobody else is hit.
    RecallSenator { seat: u8, senator: String },
    /// The same for the whole Senate. A new one is elected within 60 days.
    Censure {},
    /// An emergency pause of the game's writes for so many days from now, at most 30 at a time. 0 lifts one.
    RatifyPause { days: u64 },

    // Only where the DAO has a common life (dao-civic).
    SetCivicRules { rules: CivicRules },
    /// One field's grants. Half of each is paid at once and half when the work is published. Counts as a spend.
    Programme { seat: u8, grants: Vec<Grant> },
    /// The bridge, for a translation taken into the game: the one honour that no record of the chain can show.
    GiveHonour { to: String, fact: String },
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
            Action::Spend { .. } | Action::FundPool { .. } | Action::StakeTreasury { .. } | Action::Programme { .. } => true,
            Action::Execute { funds, .. } => !funds.is_empty(),
            _ => false,
        }
    }
    /// Does it need the contract of the juries?
    pub fn needs_juries(&self) -> bool {
        matches!(self, Action::SetJuryRules { .. } | Action::SetFactKinds { .. } | Action::SetVerdict { .. })
    }
    pub fn needs_senate(&self) -> bool {
        // ending a pause needs none: where there is no Senate, the pause is the member list's own
        matches!(self, Action::SetSenateRules { .. } | Action::RecallSenator { .. } | Action::Censure {} | Action::RatifyPause { days: 1.. })
    }
    /// New code for the DAO's contracts or for the chain itself.
    pub fn is_code(&self) -> bool {
        matches!(self, Action::ApproveCode { .. } | Action::Migrate { .. } | Action::Upgrade { .. })
    }
    pub fn needs_civic(&self) -> bool {
        matches!(self, Action::SetCivicRules { .. } | Action::Programme { .. } | Action::GiveHonour { .. })
    }
    /// The three things a recall may do. None of them changes a contract or a setting.
    pub fn is_recall(&self) -> bool {
        matches!(self, Action::RevokeLicence { .. } | Action::RecallSenator { .. } | Action::Censure {})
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
                | Action::Upgrade { .. }
        )
    }
}

/// A version of the chain's program is named with 1 to 30 lowercase letters, digits and dashes.
pub fn version_ok(name: &str) -> bool {
    (1..=30).contains(&name.len()) && name.bytes().all(|b| b.is_ascii_digit() || b.is_ascii_lowercase() || b == b'-')
}

/// What each of the DAO's contracts does when its code changes: it goes on with what it has stored, and never takes the
/// place of another contract.
pub fn migrate(storage: &mut dyn Storage, contract: &str, version: &str) -> StdResult<Response> {
    let before = cw2::get_contract_version(storage)?;
    if before.contract != contract {
        return Err(StdError::generic_err(format!("This was {}, not {contract}.", before.contract)));
    }
    cw2::set_contract_version(storage, contract, version)?;
    Ok(Response::new().add_attribute("action", "migrate"))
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
    fn a_verdict_needs_its_share_of_the_whole_jury() {
        let r = JuryRules::charter();
        assert_eq!(r.problem(), None);
        assert_eq!([25, 9, 10, 1].map(|n| jury_threshold(n, r.share)), [15, 6, 6, 1]);
        assert!(JuryRules { seats: 8, ..r.clone() }.problem().is_some());
        assert!(JuryRules { share: Decimal::percent(50), ..r.clone() }.problem().is_some());
        assert!(JuryRules { pay: Uint128::new(MAX_JURY_PAY), ..r.clone() }.problem().is_none());
        assert!(JuryRules { pay: Uint128::new(MAX_JURY_PAY + 1), ..r }.problem().is_some());
        let old: JuryRules = cosmwasm_std::from_json(br#"{"seats":25,"days":7,"share":"0.6"}"#).unwrap();
        assert_eq!(old, JuryRules::charter(), "rules written before there was pay still read, with none");
        let kinds = |names: &[&str]| kinds_problem(&names.iter().map(|k| k.to_string()).collect::<Vec<_>>());
        assert_eq!(kinds(&FIRST_KINDS), None);
        assert!(kinds(&[]).is_some() && kinds(&["Myth", "myth"]).is_some() && kinds(&[" Myth"]).is_some());
    }

    #[test]
    fn a_lot_is_fair_and_can_be_redone() {
        let all: Vec<u64> = Lot::new(b"seed", 200).collect();
        assert_eq!(all, Lot::new(b"seed", 200).collect::<Vec<_>>());
        assert_ne!(all, Lot::new(b"tree", 200).collect::<Vec<_>>());
        let mut sorted = all.clone();
        sorted.sort();
        assert_eq!(sorted, (1..=200).collect::<Vec<_>>(), "everyone once");
        // every place comes first about equally often
        let mut first = [0u32; 5];
        for s in 0..5_000u32 {
            first[Lot::new(&s.to_be_bytes(), 5).next().unwrap() as usize - 1] += 1;
        }
        assert!(first.iter().all(|n| (850..1150).contains(n)), "{first:?}");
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
