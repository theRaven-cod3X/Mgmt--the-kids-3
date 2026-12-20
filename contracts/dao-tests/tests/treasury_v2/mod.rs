//! Proposed v2 transaction rehearsal, compiled only by the dao-tests integration suite.
//! No entry points, persistent storage, messages, credentials, bank calls or changes to v1.
use cosmwasm_std::{Env, Uint128};
use dao_common::{passed, Kind, TimelockRules, VoteRules, DAY, GENESIS_SUPPLY, HANDOVER};
use std::collections::{BTreeMap, BTreeSet};

pub const TEAM: u128 = GENESIS_SUPPLY / 5;
pub const PROJECT: u128 = GENESIS_SUPPLY - TEAM;
const FIELDS: usize = 27;
type Check<T> = Result<T, &'static str>;

// UTC epoch seconds. A February 29 anniversary becomes March 1 in an ordinary year,
// matching governance.js. Preserve the exact time of day rather than rounding to midnight.
fn year_days(year: u64) -> u64 {
    if year % 4 == 0 && (year % 100 != 0 || year % 400 == 0) { 366 } else { 365 }
}

fn calendar(at: u64) -> Check<(u64, u64)> {
    let mut day = at / DAY;
    for year in 1970..=9999 {
        if day < year_days(year) {
            return Ok((year, day));
        }
        day -= year_days(year);
    }
    Err("outside calendar")
}

pub struct Schedule {
    pub start: u64,
    pub end: u64,
    amounts: BTreeMap<u32, u128>,
}

impl Schedule {
    pub fn approved(genesis: u64, ballot: Ballot, roster: &[(u32, u128, bool)]) -> Check<Self> {
        let (year, day) = calendar(genesis)?;
        if year > 9996 || !ballot.supports(Kind::Ordinary)
            || genesis.checked_sub(ballot.at).ok_or("future vote")? < TimelockRules::charter().delay_ordinary_days * DAY
        {
            return Err("unapproved roster");
        }
        // Include February 29 only when it lies inside the actual three-year period.
        let mut days = (year..year + 3).map(year_days).sum::<u64>();
        if day >= year_days(year) - 306 { // March 1 or later
            days = days + year_days(year + 3) - year_days(year);
        }
        let mut left = TEAM;
        let mut amounts = BTreeMap::new();
        for &(member, amount, adult_with_wallet) in roster {
            if !adult_with_wallet || amount == 0 || amounts.insert(member, amount).is_some() {
                return Err("ineligible or repeated member");
            }
            left = left.checked_sub(amount).ok_or("allocation too large")?;
        }
        if left != 0 {
            return Err("incomplete allocation");
        }
        Ok(Self { start: genesis, end: genesis + days * DAY, amounts })
    }

    pub fn vested(&self, member: u32, at: u64) -> Check<u128> {
        let amount = self.amounts.get(&member).ok_or("not on roster")?;
        let elapsed = at.min(self.end).saturating_sub(self.start) / DAY;
        Ok(amount * u128::from(elapsed) / u128::from((self.end - self.start) / DAY))
    }
    // No delegation or claims exist in the rehearsal.
}

#[derive(Clone, Copy)]
pub struct Ballot {
    pub at: u64,
    pub members: u64,
    pub yes: u64,
    pub no: u64,
    pub abstain: u64,
}

impl Ballot {
    fn supports(self, kind: Kind) -> bool {
        self.yes.checked_add(self.no).and_then(|n| n.checked_add(self.abstain))
            .is_some_and(|cast| cast <= self.members)
            && passed(&VoteRules::charter(), kind, self.yes, self.no, self.abstain, self.members)
    }
}

#[derive(Clone, Copy)]
pub struct Seat {
    pub decision: u32,
    pub delivery_for: Option<u32>,
    pub roster: u32,
    pub seat: u8,
    pub at: u64,
}

fn confirm(id: u32, delivery_for: Option<u32>, roster: u32, start: u64, now: u64, seats: &[Seat]) -> Check<()> {
    let valid: BTreeSet<_> = seats.iter().filter(|s| s.decision == id && s.delivery_for == delivery_for && s.roster == roster
        && (1..=5).contains(&s.seat) && (start..=now).contains(&s.at)).map(|s| s.seat).collect();
    if valid.len() < 3 { return Err("three confirmations required"); }
    Ok(())
}

#[derive(Clone, Copy)]
pub struct Vote {
    pub id: u32,
    pub first: Option<Ballot>,
    pub final_vote: Ballot,
    pub queued: u64,
}

// Member 0 represents the author. All IDs, seats, reviews and ballots are fictional.
#[derive(Clone, Copy)]
pub struct Award {
    pub member: u32,
    pub amount: u128,
    pub senator: bool,
    pub adult_with_wallet: bool,
    pub public_work: bool,
    pub reviewer: Option<u32>,
    pub reviewed_at: Option<u64>,
}

#[derive(Clone, Copy)]
pub enum Action<'a> {
    Spend(u128),
    Control,
    Programme { field: usize, awards: &'a [Award] },
}

#[derive(Clone, Copy)]
pub enum Finding {
    Published { reviewer: u32 },
    Struck,
}

#[derive(Clone)]
pub struct Treasury {
    opening: u128,
    year: u64,
    last: u64,
    decisions: BTreeSet<u32>,
    // Programme and member -> unpaid balance and earliest possible confirmation.
    pending: BTreeMap<(u32, u32), (u128, u64)>,
    pub roster: u32,
    roster_since: u64,
    pub fields: [u128; FIELDS],
    pub committed: u128,
    pub paid: u128,
    pub reserved: u128,
}

impl Treasury {
    pub fn open(env: &Env, opening: u128) -> Check<Self> {
        let last = env.block.time.seconds();
        Ok(Self {
            opening, year: calendar(last)?.0, last, decisions: BTreeSet::new(),
            pending: BTreeMap::new(), roster: 1, roster_since: 0, fields: [0; FIELDS],
            committed: 0, paid: 0, reserved: 0,
        })
    }

    fn clock(&self, env: &Env) -> Check<u64> {
        let now = env.block.time.seconds();
        if now < self.last || calendar(now)?.0 != self.year { return Err("outside accounting year"); }
        Ok(now)
    }

    // Only return a new snapshot when the entire motion passes. No side effects on failure.
    pub fn rehearse(&self, env: &Env, vote: Vote, action: Action, seats: &[Seat]) -> Check<Self> {
        let now = self.clock(env)?;
        let mut next = self.clone();
        if vote.id == 0 || !next.decisions.insert(vote.id) { return Err("reused decision"); }
        let rules = VoteRules::charter();
        let lock = TimelockRules::charter();
        let amount = match action {
            Action::Control => 0,
            Action::Spend(value) if value > 0 => value,
            Action::Spend(_) => return Err("empty spend"),
            Action::Programme { field, awards } => {
                if field >= FIELDS || awards.is_empty() { return Err("unknown or empty field"); }
                let limit = self.opening / 20 / FIELDS as u128;
                let start = vote.final_vote.at.checked_sub(rules.voting_days * DAY).ok_or("early vote")?;
                for award in awards {
                    if award.senator || !award.adult_with_wallet || !award.public_work
                        || award.amount == 0 || award.amount > limit / 4
                        || (award.member == 0 && (award.reviewer.unwrap_or(0) == 0
                            || !award.reviewed_at.is_some_and(|at| (HANDOVER..=start).contains(&at))))
                    {
                        return Err("ineligible award");
                    }
                    next.fields[field] += award.amount;
                    if next.fields[field] > limit { return Err("field limit"); }
                    let second = award.amount - award.amount / 2;
                    if next.pending.insert((vote.id, award.member), (second, now)).is_some() {
                        return Err("duplicate recipient");
                    }
                    next.paid += award.amount / 2;
                    next.reserved += second;
                }
                next.fields[field] - self.fields[field]
            }
        };
        let limit = Uint128::new(self.opening).mul_floor(lock.yearly_spend_share).u128();
        if amount > limit - self.committed { return Err("annual limit"); }
        let ordinary_max = Uint128::new(self.opening - self.committed).mul_floor(lock.big_spend_share).u128();
        let (kind, wait) = if amount > ordinary_max || matches!(action, Action::Control) {
            let first = vote.first.ok_or("two votes required")?;
            if !first.supports(Kind::Charter) || vote.final_vote.at.saturating_sub(first.at)
                < (rules.charter_gap_days + rules.voting_days) * DAY { return Err("second ballot"); }
            (Kind::Charter, lock.delay_charter_days)
        } else {
            (Kind::Ordinary, lock.delay_ordinary_days)
        };
        if !vote.final_vote.supports(kind) { return Err("Assembly decision"); }
        let start = vote.queued.max(vote.final_vote.at);
        let days = if amount > 0 { wait.max(lock.spend_delay_days) } else { wait };
        if now.saturating_sub(start) < days * DAY { return Err("timelock"); }
        confirm(vote.id, None, self.roster, start.max(self.roster_since), now, seats)?;
        next.last = now;
        next.committed += amount;
        match action {
            Action::Control => {
                next.roster = self.roster.checked_add(1).ok_or("roster number")?;
                next.roster_since = now;
            }
            Action::Spend(_) => next.paid += amount,
            Action::Programme { .. } => {}
        }
        Ok(next)
    }

    pub fn complete(&self, env: &Env, id: u32, member: u32, result: Finding, seats: &[Seat]) -> Check<Self> {
        let mut next = self.clone();
        next.last = self.clock(env)?;
        let (second, start) = next.pending.remove(&(id, member)).ok_or("no outstanding half")?;
        if let Finding::Published { reviewer } = result {
            if reviewer == member { return Err("self review"); }
            confirm(id, Some(member), self.roster, start.max(self.roster_since), next.last, seats)?;
            next.paid += second;
        }
        next.reserved -= second;
        Ok(next)
    }
}
