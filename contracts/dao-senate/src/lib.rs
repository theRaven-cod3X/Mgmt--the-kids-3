//! The Senate (the Charter, Parts III, VI, VII and XII; public/governance.js): 27 seats, one for each field.
//!
//! - **It decides nothing.** It proposes (dao-assembly asks here who sits), gives opinions with reasons, suggests other
//!   wordings, answers petitions and publishes papers. In the founding term the Founder does all of this in its place.
//! - **Elections.** Nominations open 120 days before a term ends and close 60 days before. Any member stands for one
//!   seat with the endorsement of ten others. The vote takes 21 days, a runoff seven. One paper approves any number of
//!   candidates for each seat. More than half of the ballots for a seat, and ahead of everyone, wins; otherwise the
//!   first two meet in the runoff. The new Senate sits down the day the old term ends.
//! - **Secret ballots.** A member hands in a seal: the fingerprint of the paper and a secret. When the vote is over,
//!   each opens their own within seven days. A ballot nobody opens does not count, and until then nobody knows more
//!   than how many there are.
//! - **Ties** are broken by a round of the public beacon that comes after the ballots are open (dao-jury checks it).
//! - **An empty seat** with more than 180 days left gets an election of its own, and a censured Senate a new one, both
//!   inside 60 days. The term does not shift. A seat for which nobody stood stays empty.
//! - **The pause.** Two thirds of those who sit (the Founder in the founding term) stop the game's writes for 7 days at
//!   most, and not again for 30 days. Longer pauses are the Assembly's. A pause covers no vote and nobody's leaving.
//! - **One office.** Nobody who runs a validator sits down here, and the chain licenses no senator.

use cosmwasm_std::{
    to_json_binary, Addr, Binary, Deps, DepsMut, Empty, Env, MessageInfo, Order, Response, StdError, StdResult, Storage, WasmMsg,
};
use cw_storage_plus::{Bound, Item, Map};
use dao_common::life::*;
use dao_common::msg::senate::*;
use dao_common::msg::{assembly, chain, jury, members};
use dao_common::{checksum_ok, day_secs, Lot, HANDOVER, FOUNDING_START, PAUSE_DAYS, PAUSE_REST_DAYS, REHEARSAL_DAY};
use serde::{de::DeserializeOwned, Deserialize, Serialize};

const CONTRACT: &str = "crates.io:dao-senate";

/// Elections of a whole term have the term's number. The others count on from here.
const EXTRA: u32 = 1000;
/// The beacon's round for a tie comes this long after the last ballot could be opened (as in dao-jury).
const AHEAD: u64 = 600;
const REHEARSAL_AHEAD: u64 = 30;
/// Senators' calls for a pause count together for this long.
const CALL_DAYS: u64 = 7;

#[derive(Serialize, Deserialize, Clone)]
struct Config {
    members: Addr,
    assembly: Addr,
    timelock: Addr,
    jury: Addr,
    founder: Addr,
    terms: Terms,
    rules: SenateRules,
    #[serde(default)]
    teller: Option<Addr>,
}

#[derive(Serialize, Deserialize, Clone)]
struct Election {
    occasion: Occasion,
    term: u32,
    seats: Vec<u8>,
    opens: u64,
    closes: u64,
    votes_end: u64,
    opened_by: u64,
    runoff_ends: u64,
    runoff_opened_by: u64,
    takes_seat: u64,
    endorsements: u64,
    term_limit: u32,
}

#[derive(Serialize, Deserialize, Clone)]
struct Candidate {
    number: u32,
    seat: u8,
    name: String,
    statement: String,
    link: Option<String>,
    endorsements: u64,
    needed: u64,
    stood_down: bool,
    approvals: u64,
    runoff_votes: u64,
}
impl Candidate {
    fn on_paper(&self) -> bool {
        self.endorsements >= self.needed && !self.stood_down
    }
}

#[derive(Serialize, Deserialize, Clone)]
struct Pause {
    until: u64,
    reason: String,
    ratified: bool,
    next_from: u64,
}

/// Senators who ask for the same thing.
#[derive(Serialize, Deserialize, Clone, Default)]
struct Call {
    lift: bool,
    at: u64,
    reason: String,
    seats: Vec<u8>,
}

const CONFIG: Item<Config> = Item::new("config");
/// (term, seat) → who holds it, or held it last.
const SEATED: Map<(u32, u8), Holder> = Map::new("seated");
/// (term, member) → the seat they hold.
const OFFICE: Map<(u32, &Addr), u8> = Map::new("office");
/// Who sat in a term, also those who left early.
const HELD: Map<(u32, &Addr), ()> = Map::new("held");
const ELECTIONS: Map<u32, Election> = Map::new("elections");
const NEXT_EXTRA: Item<u32> = Item::new("next_extra");
const CANDIDATES: Map<(u32, &Addr), Candidate> = Map::new("candidates");
/// (election, number) → the candidate.
const NUMBERS: Map<(u32, u32), Addr> = Map::new("numbers");
const HOW_MANY: Map<u32, u32> = Map::new("how_many");
const ENDORSED: Map<(u32, &Addr, &Addr), ()> = Map::new("endorsed");
/// (election, stage, voter)
const SEALS: Map<(u32, u8, &Addr), String> = Map::new("seals");
const OPENED: Map<(u32, u8, &Addr), ()> = Map::new("opened");
/// (election, stage, number) → a ballot that a proof opened. Nobody can tell whose it is.
const HIDDEN: Map<(u32, u8, &str), ()> = Map::new("hidden");
/// How many seals one question returns at most.
const SEALS_AT_ONCE: u32 = 500;
const NOT_OPENING: &str = "Ballots are opened in the seven days after a vote has closed.";
/// (election, stage) → ballots sealed and opened
const BALLOTS: Map<(u32, u8), (u64, u64)> = Map::new("ballots");
/// (election, stage, seat) → opened ballots that name the seat
const NAMED: Map<(u32, u8, u8), u64> = Map::new("named");
const SEEDS: Map<(u32, u8), Binary> = Map::new("seeds");
/// (election, seat) → the winner's number, 0 for an empty seat
const RESULTS: Map<(u32, u8), u32> = Map::new("results");

const POSITIONS: Map<(u64, &Addr), PositionResponse> = Map::new("positions");
const SUGGESTIONS: Map<(u64, &Addr), SuggestionResponse> = Map::new("suggestions");
const PETITIONS: Map<u64, PetitionResponse> = Map::new("petitions");
const NEXT_PETITION: Item<u64> = Item::new("next_petition");
const PETITION_OF: Map<&Addr, u64> = Map::new("petition_of");
const PAPERS: Map<u64, PaperResponse> = Map::new("papers");
const NEXT_PAPER: Item<u64> = Item::new("next_paper");
const PAUSE: Item<Pause> = Item::new("pause");
const CALL: Item<Call> = Item::new("call");

fn refused(why: impl Into<String>) -> StdError {
    StdError::generic_err(why)
}
fn check(problem: Option<String>) -> StdResult<()> {
    problem.map_or(Ok(()), |why| Err(refused(why)))
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn instantiate(deps: DepsMut, env: Env, _info: MessageInfo, msg: InstantiateMsg) -> StdResult<Response> {
    cw2::set_contract_version(deps.storage, CONTRACT, env!("CARGO_PKG_VERSION"))?;
    let rules = msg.rules.unwrap_or_else(SenateRules::charter);
    check(rules.problem())?;
    let day = day_secs(msg.rehearsal, &env.block.chain_id).map_err(refused)?;
    let now = env.block.time.seconds();
    let (started, founding_until) = match (&msg.carried, msg.founding_until) {
        (Some(c), _) if msg.rehearsal => (c.started, c.founding_until),
        (None, Some(t)) if msg.rehearsal => (now, t),
        (_, Some(t)) if t != HANDOVER => return Err(refused("The founding term ends on 25 April 2030, as the Charter says.")),
        (Some(c), _) if !msg.rehearsal => (c.started.min(now), HANDOVER),
        _ if msg.rehearsal => (now, HANDOVER),
        _ => (FOUNDING_START.min(now), HANDOVER),
    };
    if founding_until <= started {
        return Err(refused("The founding term ends after it began."));
    }
    let addr = |a: &str| deps.api.addr_validate(a);
    CONFIG.save(
        deps.storage,
        &Config {
            members: addr(&msg.members)?,
            assembly: addr(&msg.assembly)?,
            timelock: addr(&msg.timelock)?,
            jury: addr(&msg.jury)?,
            founder: addr(&msg.founder)?,
            terms: Terms { started, founding_until, day_secs: day },
            rules,
            teller: msg.teller.as_deref().map(addr).transpose()?,
        },
    )?;
    NEXT_EXTRA.save(deps.storage, &(EXTRA + 1))?;
    NEXT_PETITION.save(deps.storage, &1)?;
    NEXT_PAPER.save(deps.storage, &1)?;
    PAUSE.save(deps.storage, &Pause { until: 0, reason: String::new(), ratified: false, next_from: 0 })?;
    CALL.save(deps.storage, &Call::default())?;
    for s in msg.carried.map(|c| c.seats).unwrap_or_default() {
        let who = deps.api.addr_validate(&s.holder.addr)?;
        if !seat_ok(s.seat) || SEATED.has(deps.storage, (s.term, s.seat)) || (s.holder.left.is_none() && OFFICE.has(deps.storage, (s.term, &who))) {
            return Err(refused("Seats move once each."));
        }
        if s.holder.left.is_none() {
            OFFICE.save(deps.storage, (s.term, &who), &s.seat)?;
        }
        HELD.save(deps.storage, (s.term, &who), &())?;
        SEATED.save(deps.storage, (s.term, s.seat), &s.holder)?;
    }
    Ok(Response::new().add_attribute("action", "instantiate"))
}

fn ask<T: DeserializeOwned>(deps: Deps, whom: &Addr, question: &impl Serialize) -> StdResult<T> {
    deps.querier.query_wasm_smart(whom, question)
}
fn is_member(deps: Deps, cfg: &Config, who: &Addr) -> StdResult<bool> {
    let m: Option<members::MemberInfo> = ask(deps, &cfg.members, &members::QueryMsg::MemberInfo { addr: who.to_string() })?;
    Ok(m.is_some())
}
fn may_vote(deps: Deps, cfg: &Config, who: &Addr, at: u64) -> StdResult<bool> {
    ask(deps, &cfg.members, &members::QueryMsg::MayVote { addr: who.to_string(), at })
}
/// Tells the member list that this member took part, so they are awake.
fn active(cfg: &Config, who: &Addr) -> StdResult<WasmMsg> {
    let msg = to_json_binary(&members::ExecuteMsg::Active { addr: who.to_string() })?;
    Ok(WasmMsg::Execute { contract_addr: cfg.members.to_string(), msg, funds: vec![] })
}

fn seat_of(store: &dyn Storage, cfg: &Config, now: u64, who: &Addr) -> StdResult<Option<u8>> {
    OFFICE.may_load(store, (cfg.terms.at(now), who))
}

/// Who speaks for the Senate: a senator, or the Founder in the founding term. None is the Founder's place.
fn steers(store: &dyn Storage, cfg: &Config, now: u64, who: &Addr) -> StdResult<Option<u8>> {
    if now < cfg.terms.founding_until {
        if *who != cfg.founder {
            return Err(refused("In the founding term the Founder does this in the Senate's place."));
        }
        return Ok(None);
    }
    seat_of(store, cfg, now, who)?.map(Some).ok_or_else(|| refused("Only a senator does this."))
}

fn seated(store: &dyn Storage, term: u32) -> StdResult<Vec<(u8, Holder)>> {
    let mut all = vec![];
    for row in SEATED.prefix(term).range(store, None, None, Order::Ascending) {
        let (seat, h) = row?;
        if h.left.is_none() {
            all.push((seat, h));
        }
    }
    Ok(all)
}

// ---------- Elections ----------

/// The election that seats the Senate of a term. It is written down when the first member stands, so that a vote on
/// the rules cannot move an election that has begun.
fn of_term(cfg: &Config, term: u32) -> Election {
    let (start, day, r) = (cfg.terms.of(term).0, cfg.terms.day_secs, &cfg.rules);
    let closes = start.saturating_sub(r.nominations_close_days * day);
    let votes_end = closes + r.voting_days * day;
    let opened_by = votes_end + OPENING_DAYS * day;
    let runoff_ends = opened_by + r.runoff_days * day;
    Election {
        occasion: Occasion::Term,
        term,
        seats: (1..=SEATS.len() as u8).collect(),
        opens: start.saturating_sub(r.nominations_open_days * day),
        closes,
        votes_end,
        opened_by,
        runoff_ends,
        runoff_opened_by: runoff_ends + OPENING_DAYS * day,
        takes_seat: start,
        endorsements: r.endorsements,
        term_limit: r.term_limit,
    }
}

/// An election outside the rhythm, for the rest of the term.
fn extra(store: &mut dyn Storage, cfg: &Config, now: u64, occasion: Occasion, seats: Vec<u8>) -> StdResult<u32> {
    let day = cfg.terms.day_secs;
    let closes = now + QUICK_NOMINATION_DAYS * day;
    let votes_end = closes + QUICK_VOTING_DAYS * day;
    let opened_by = votes_end + OPENING_DAYS * day;
    let runoff_ends = opened_by + QUICK_RUNOFF_DAYS * day;
    let id = NEXT_EXTRA.load(store)?;
    NEXT_EXTRA.save(store, &(id + 1))?;
    let e = Election {
        occasion,
        term: cfg.terms.at(now),
        seats,
        opens: now,
        closes,
        votes_end,
        opened_by,
        runoff_ends,
        runoff_opened_by: runoff_ends + OPENING_DAYS * day,
        takes_seat: 0,
        endorsements: cfg.rules.endorsements,
        term_limit: cfg.rules.term_limit,
    };
    ELECTIONS.save(store, id, &e)?;
    Ok(id)
}

fn election(store: &dyn Storage, cfg: &Config, id: u32) -> StdResult<Election> {
    match ELECTIONS.may_load(store, id)? {
        Some(e) => Ok(e),
        None if (1..EXTRA).contains(&id) => Ok(of_term(cfg, id)),
        None => Err(refused("There is no such election.")),
    }
}

fn candidates(store: &dyn Storage, id: u32) -> StdResult<Vec<(Addr, Candidate)>> {
    let mut all: Vec<(Addr, Candidate)> = CANDIDATES.prefix(id).range(store, None, None, Order::Ascending).collect::<StdResult<_>>()?;
    all.sort_by_key(|(_, c)| c.number);
    Ok(all)
}

/// How a seat's first vote ended, once its ballots are open (countSeat in governance.js).
enum First {
    Empty,
    Won(u32),
    Runoff([u32; 2]),
    Tie,
}

fn lot(seed: &Binary, seat: u8, among: usize) -> Vec<usize> {
    let mut s = seed.to_vec();
    s.push(seat);
    Lot::new(&s, among as u64).map(|n| n as usize - 1).collect()
}

fn first(standing: &[&Candidate], ballots: u64, seat: u8, seed: Option<&Binary>) -> First {
    if standing.is_empty() || ballots == 0 {
        return First::Empty;
    }
    let mut order: Vec<&Candidate> = standing.to_vec();
    order.sort_by(|a, b| b.approvals.cmp(&a.approvals).then(a.number.cmp(&b.number)));
    let most = order[0].approvals * 2 > ballots;
    if order.len() == 1 {
        return if most { First::Won(order[0].number) } else { First::Empty };
    }
    if most && order[0].approvals > order[1].approvals {
        return First::Won(order[0].number);
    }
    // Who comes second, or who the first two are, may be a tie.
    let edge = order[1].approvals;
    if order.get(2).is_some_and(|c| c.approvals == edge) {
        let Some(seed) = seed else { return First::Tie };
        let sure: Vec<u32> = order.iter().filter(|c| c.approvals > edge).map(|c| c.number).collect();
        let tied: Vec<u32> = order.iter().filter(|c| c.approvals == edge).map(|c| c.number).collect();
        let drawn = lot(seed, seat, tied.len()).into_iter().map(|i| tied[i]);
        let two: Vec<u32> = sure.into_iter().chain(drawn).take(2).collect();
        return First::Runoff([two[0], two[1]]);
    }
    First::Runoff([order[0].number, order[1].number])
}

/// Everything about one seat of an election at a moment.
fn seat_result(store: &dyn Storage, id: u32, e: &Election, all: &[(Addr, Candidate)], seat: u8, now: u64) -> StdResult<SeatResult> {
    let standing: Vec<&Candidate> = all.iter().map(|(_, c)| c).filter(|c| c.seat == seat && c.on_paper()).collect();
    let ballots = NAMED.may_load(store, (id, 1, seat))?.unwrap_or(0);
    let runoff_ballots = NAMED.may_load(store, (id, 2, seat))?.unwrap_or(0);
    let mut r = SeatResult { seat, ballots, runoff_ballots, runoff: vec![], outcome: Outcome::Open };
    if now < e.opened_by {
        return Ok(r);
    }
    match first(&standing, ballots, seat, SEEDS.may_load(store, (id, 1))?.as_ref()) {
        First::Empty => r.outcome = Outcome::Empty,
        First::Won(number) => r.outcome = Outcome::Won { number },
        First::Tie => r.outcome = Outcome::Tie { stage: 1 },
        First::Runoff(two) => {
            r.runoff = two.to_vec();
            if now >= e.runoff_opened_by {
                let votes = |n: u32| standing.iter().find(|c| c.number == n).map_or(0, |c| c.runoff_votes);
                let (a, b) = (votes(two[0]), votes(two[1]));
                r.outcome = if a != b {
                    Outcome::Won { number: if a > b { two[0] } else { two[1] } }
                } else {
                    match SEEDS.may_load(store, (id, 2))? {
                        Some(seed) => Outcome::Won { number: two[lot(&seed, seat, 2)[0]] },
                        None => Outcome::Tie { stage: 2 },
                    }
                };
            }
        }
    }
    Ok(r)
}

fn results(store: &dyn Storage, id: u32, e: &Election, all: &[(Addr, Candidate)], now: u64) -> StdResult<Vec<SeatResult>> {
    e.seats.iter().map(|s| seat_result(store, id, e, all, *s, now)).collect()
}

fn stage(e: &Election, results: &[SeatResult], counted: bool, now: u64) -> Stage {
    let runoff = || results.iter().any(|r| !r.runoff.is_empty() || matches!(r.outcome, Outcome::Tie { stage: 1 }));
    match now {
        t if t < e.opens => Stage::Soon,
        t if t < e.closes => Stage::Nominations,
        t if t < e.votes_end => Stage::Voting { stage: 1 },
        t if t < e.opened_by => Stage::Opening { stage: 1 },
        t if t < e.runoff_ends && runoff() => Stage::Voting { stage: 2 },
        t if t < e.runoff_opened_by && runoff() => Stage::Opening { stage: 2 },
        _ if counted => Stage::Counted,
        _ => Stage::Ready,
    }
}

/// "3=1,4;14=" → seat 3 approves candidates 1 and 4, seat 14 nobody.
fn paper(text: &str) -> StdResult<Vec<(u8, Vec<u32>)>> {
    let bad = || refused("This is not a ballot paper.");
    if text.len() > 8_000 {
        return Err(bad());
    }
    let mut all: Vec<(u8, Vec<u32>)> = vec![];
    for part in text.split(';').filter(|p| !p.is_empty()) {
        let (seat, names) = part.split_once('=').ok_or_else(bad)?;
        let seat: u8 = seat.parse().map_err(|_| bad())?;
        let mut names: Vec<u32> = names.split(',').filter(|n| !n.is_empty()).map(|n| n.parse().map_err(|_| bad())).collect::<StdResult<_>>()?;
        names.sort();
        names.dedup();
        if all.iter().any(|(s, _)| *s == seat) {
            return Err(bad());
        }
        all.push((seat, names));
    }
    if all.is_empty() {
        return Err(bad());
    }
    Ok(all)
}

fn round_for(deps: Deps, cfg: &Config, e: &Election, stage: u8) -> StdResult<jury::RoundResponse> {
    let after = if stage == 1 { e.opened_by } else { e.runoff_opened_by };
    let ahead = if cfg.terms.day_secs == REHEARSAL_DAY { REHEARSAL_AHEAD } else { AHEAD };
    ask(deps, &cfg.jury, &jury::QueryMsg::RoundFrom { at: after + ahead })
}

/// Empties a seat of the current term, and calls an election if the Charter gives it one.
fn empty(store: &mut dyn Storage, cfg: &Config, now: u64, seat: u8) -> StdResult<Option<u32>> {
    let term = cfg.terms.at(now);
    let mut h = SEATED.may_load(store, (term, seat))?.filter(|h| h.left.is_none()).ok_or_else(|| refused("This seat is empty."))?;
    h.left = Some(now);
    OFFICE.remove(store, (term, &Addr::unchecked(&h.addr)));
    SEATED.save(store, (term, seat), &h)?;
    if cfg.terms.of(term).1.saturating_sub(now) > cfg.rules.by_election_days * cfg.terms.day_secs {
        return extra(store, cfg, now, Occasion::EmptySeat, vec![seat]).map(Some);
    }
    Ok(None)
}

fn in_deliberation(deps: Deps, cfg: &Config, id: u64) -> StdResult<assembly::ProposalResponse> {
    let p: assembly::ProposalResponse = ask(deps, &cfg.assembly, &assembly::QueryMsg::Proposal { id })?;
    if p.status != assembly::Status::Deliberation {
        return Err(refused("The Senate speaks on a proposal before its vote opens."));
    }
    Ok(p)
}

fn seats_needed(cfg: &Config, sitting: usize, lift: bool) -> u32 {
    if lift {
        return sitting as u32 / 2 + 1;
    }
    let share = cosmwasm_std::Decimal::from_ratio(sitting as u128, 1u128) * cfg.rules.pause_share;
    // two thirds of 27 is 18, not 17.999…: thirds have no exact decimal, so a hair is taken off before rounding up
    let hair = cosmwasm_std::Decimal::raw(100);
    (if share > hair { share - hair } else { share }).to_uint_ceil().u128().max(1) as u32
}

/// Counts one opened ballot.
fn tally(store: &mut dyn Storage, id: u32, s: u8, ballot: &str, all: &[(Addr, Candidate)], results: &[SeatResult]) -> StdResult<()> {
    for (seat, names) in paper(ballot)? {
        // A seat that is not up, and a runoff vote for both or neither, count for nothing.
        let Some(r) = results.iter().find(|r| r.seat == seat) else { continue };
        if s == 2 && (names.len() != 1 || !r.runoff.contains(&names[0])) {
            continue;
        }
        let n = NAMED.may_load(store, (id, s, seat))?.unwrap_or(0);
        NAMED.save(store, (id, s, seat), &(n + 1))?;
        for (who, c) in all.iter().filter(|(_, c)| c.seat == seat && c.on_paper() && names.contains(&c.number)) {
            let mut c = c.clone();
            if s == 1 {
                c.approvals += 1;
            } else {
                c.runoff_votes += 1;
            }
            CANDIDATES.save(store, (id, who), &c)?;
        }
    }
    BALLOTS.update(store, (id, s), |b| -> StdResult<_> { b.map(|(all, n)| (all, n + 1)).ok_or_else(|| refused("no ballots")) })?;
    Ok(())
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn execute(deps: DepsMut, env: Env, info: MessageInfo, msg: ExecuteMsg) -> StdResult<Response> {
    let mut cfg = CONFIG.load(deps.storage)?;
    let now = env.block.time.seconds();
    let founding = now < cfg.terms.founding_until;
    let day = cfg.terms.day_secs;
    let me = info.sender.clone();
    let only_timelock = || -> StdResult<()> {
        if info.sender != cfg.timelock {
            return Err(refused("Only the timelock, carrying out an adopted proposal, may do this."));
        }
        Ok(())
    };
    let done = |what: &str| Response::new().add_attribute("action", what);
    match msg {
        ExecuteMsg::Stand { election: id, seat, name, statement, link } => {
            let e = election(deps.storage, &cfg, id)?;
            if now < e.opens || now >= e.closes {
                return Err(refused("Nominations are not open now."));
            }
            if !e.seats.contains(&seat) {
                return Err(refused("This seat is not up for election."));
            }
            check(text_problem("A name", &name, 60).or_else(|| text_problem("What a candidate says", &statement, 2000)).or_else(|| link_problem(&link)))?;
            if !is_member(deps.as_ref(), &cfg, &me)? {
                return Err(refused("Only members stand for a seat."));
            }
            if e.term == 0 {
                return Err(refused("The Founder steers in the founding term, and there is no Senate yet."));
            }
            if e.occasion != Occasion::Term && OFFICE.has(deps.storage, (e.term, &me)) {
                return Err(refused("One person, one seat."));
            }
            let mut before = 0;
            while before < e.term_limit && e.term > before + 1 && HELD.has(deps.storage, (e.term - before - 1, &me)) {
                before += 1;
            }
            if before >= e.term_limit {
                return Err(refused(format!("Nobody serves more than {} terms in a row.", e.term_limit)));
            }
            // A small rehearsal does not have ten others.
            let mut needed = e.endorsements;
            if day == REHEARSAL_DAY {
                let all: u64 = ask(deps.as_ref(), &cfg.members, &members::QueryMsg::Electorate { at: now })?;
                needed = needed.min(all.saturating_sub(1));
            }
            let old = CANDIDATES.may_load(deps.storage, (id, &me))?;
            let number = match &old {
                Some(c) if !c.stood_down => return Err(refused("One person, one seat. Stand down first to stand for another.")),
                Some(c) => c.number,
                None => {
                    let n = HOW_MANY.may_load(deps.storage, id)?.unwrap_or(0) + 1;
                    HOW_MANY.save(deps.storage, id, &n)?;
                    n
                }
            };
            // Whoever backed them for another seat did not back this.
            let backers: Vec<Addr> = ENDORSED.prefix((id, &me)).keys(deps.storage, None, None, Order::Ascending).collect::<StdResult<_>>()?;
            for b in backers {
                ENDORSED.remove(deps.storage, (id, &me, &b));
            }
            let c = Candidate { number, seat, name, statement, link, endorsements: 0, needed, stood_down: false, approvals: 0, runoff_votes: 0 };
            ELECTIONS.save(deps.storage, id, &e)?;
            NUMBERS.save(deps.storage, (id, number), &me)?;
            CANDIDATES.save(deps.storage, (id, &me), &c)?;
            Ok(done("stand").add_message(active(&cfg, &me)?).add_attribute("number", number.to_string()))
        }
        ExecuteMsg::StandDown { election: id } => {
            let e = election(deps.storage, &cfg, id)?;
            let mut c = CANDIDATES.may_load(deps.storage, (id, &me))?.ok_or_else(|| refused("You do not stand in this election."))?;
            if now >= e.closes {
                return Err(refused("The papers are out. Whoever wins may still resign."));
            }
            c.stood_down = true;
            CANDIDATES.save(deps.storage, (id, &me), &c)?;
            Ok(done("stand_down"))
        }
        ExecuteMsg::Endorse { election: id, candidate } => {
            let e = election(deps.storage, &cfg, id)?;
            let who = deps.api.addr_validate(&candidate)?;
            if now < e.opens || now >= e.closes {
                return Err(refused("Nominations are not open now."));
            }
            if who == me {
                return Err(refused("Others endorse a candidate."));
            }
            if !may_vote(deps.as_ref(), &cfg, &me, now)? {
                return Err(refused("Only a member whose vote counts may endorse."));
            }
            let mut c = CANDIDATES.may_load(deps.storage, (id, &who))?.filter(|c| !c.stood_down).ok_or_else(|| refused("This member does not stand."))?;
            if ENDORSED.has(deps.storage, (id, &who, &me)) {
                return Err(refused("One endorsement for each candidate."));
            }
            ENDORSED.save(deps.storage, (id, &who, &me), &())?;
            c.endorsements += 1;
            CANDIDATES.save(deps.storage, (id, &who), &c)?;
            Ok(done("endorse").add_message(active(&cfg, &me)?))
        }
        ExecuteMsg::Seal { election: id, hash } => {
            let e = election(deps.storage, &cfg, id)?;
            let results = results(deps.storage, id, &e, &candidates(deps.storage, id)?, now)?;
            let Stage::Voting { stage: s } = stage(&e, &results, false, now) else {
                return Err(refused("No vote is open in this election now."));
            };
            if !checksum_ok(&hash) {
                return Err(refused("A seal is a SHA-256 fingerprint."));
            }
            if !may_vote(deps.as_ref(), &cfg, &me, if s == 1 { e.closes } else { e.opened_by })? {
                return Err(refused("Your vote counts in votes that open after you have been a member long enough."));
            }
            if !SEALS.has(deps.storage, (id, s, &me)) {
                let (sealed, opened) = BALLOTS.may_load(deps.storage, (id, s))?.unwrap_or_default();
                if cfg.teller.is_some() && sealed >= MOST_HIDDEN {
                    return Err(refused(FULL));
                }
                BALLOTS.save(deps.storage, (id, s), &(sealed + 1, opened))?;
            }
            SEALS.save(deps.storage, (id, s, &me), &hash)?;
            Ok(done("seal").add_message(active(&cfg, &me)?))
        }
        ExecuteMsg::Open { election: id, ballot, salt } => {
            let e = election(deps.storage, &cfg, id)?;
            let all = candidates(deps.storage, id)?;
            let results = results(deps.storage, id, &e, &all, now)?;
            let Stage::Opening { stage: s } = stage(&e, &results, false, now) else {
                return Err(refused(NOT_OPENING));
            };
            if cfg.teller.is_some() {
                return Err(refused(HIDDEN_ONLY));
            }
            let sealed = SEALS.may_load(deps.storage, (id, s, &me))?.ok_or_else(|| refused("You have no sealed ballot here."))?;
            if OPENED.has(deps.storage, (id, s, &me)) {
                return Err(refused("Your ballot is open already."));
            }
            if !salt_ok(&salt) || seal("election", id.into(), s, me.as_str(), &ballot, &salt) != sealed {
                return Err(refused("This does not open your sealed ballot."));
            }
            tally(deps.storage, id, s, &ballot, &all, &results)?;
            OPENED.save(deps.storage, (id, s, &me), &())?;
            Ok(done("open"))
        }
        ExecuteMsg::OpenHidden { election: id, stage: s, once, ballot } => {
            if Some(&me) != cfg.teller.as_ref() {
                return Err(refused("Only the chain's teller opens ballots without a name."));
            }
            let e = election(deps.storage, &cfg, id)?;
            let all = candidates(deps.storage, id)?;
            let results = results(deps.storage, id, &e, &all, now)?;
            if stage(&e, &results, false, now) != (Stage::Opening { stage: s }) {
                return Err(refused(NOT_OPENING));
            }
            let (sealed, opened) = BALLOTS.may_load(deps.storage, (id, s))?.unwrap_or_default();
            if HIDDEN.has(deps.storage, (id, s, &once)) || opened >= sealed {
                return Err(refused("This ballot is open already."));
            }
            tally(deps.storage, id, s, &ballot, &all, &results)?;
            HIDDEN.save(deps.storage, (id, s, &once), &())?;
            Ok(done("open"))
        }
        ExecuteMsg::Draw { election: id, stage: s, signature } => {
            let e = election(deps.storage, &cfg, id)?;
            let results = results(deps.storage, id, &e, &candidates(deps.storage, id)?, now)?;
            if !results.iter().any(|r| r.outcome == Outcome::Tie { stage: s }) {
                return Err(refused("There is no tie to break."));
            }
            let round = round_for(deps.as_ref(), &cfg, &e, s)?.round;
            let random: Binary = ask(deps.as_ref(), &cfg.jury, &jury::QueryMsg::Randomness { round, signature })?;
            let mut seed = b"senate".to_vec();
            seed.extend(id.to_be_bytes());
            seed.push(s);
            seed.extend(random.as_slice());
            SEEDS.save(deps.storage, (id, s), &seed.into())?;
            Ok(done("draw"))
        }
        ExecuteMsg::Count { election: id } => {
            let e = election(deps.storage, &cfg, id)?;
            let all = candidates(deps.storage, id)?;
            let mut new = 0u32;
            for r in results(deps.storage, id, &e, &all, now)? {
                if RESULTS.has(deps.storage, (id, r.seat)) {
                    continue;
                }
                let number = match r.outcome {
                    Outcome::Empty => 0,
                    Outcome::Won { number } => {
                        let who = NUMBERS.load(deps.storage, (id, number))?;
                        // One office: whoever keeps the chain sits down once they have stopped.
                        if chain::ask::<bool>(deps.as_ref(), &env, &chain::Question::Keeps(who.to_string()))?.unwrap_or(false) {
                            continue;
                        }
                        if now < cfg.terms.of(e.term).1 && !OFFICE.has(deps.storage, (e.term, &who)) && is_member(deps.as_ref(), &cfg, &who)? {
                            let name = all.iter().find(|(a, _)| *a == who).map(|(_, c)| c.name.clone()).unwrap_or_default();
                            SEATED.save(deps.storage, (e.term, r.seat), &Holder { addr: who.to_string(), name, from: e.takes_seat.max(cfg.terms.of(e.term).0).max(if e.takes_seat == 0 { now } else { 0 }), left: None })?;
                            OFFICE.save(deps.storage, (e.term, &who), &r.seat)?;
                            HELD.save(deps.storage, (e.term, &who), &())?;
                        }
                        number
                    }
                    _ => continue,
                };
                RESULTS.save(deps.storage, (id, r.seat), &number)?;
                new += 1;
            }
            if new == 0 {
                return Err(refused("There is nothing new to count."));
            }
            ELECTIONS.save(deps.storage, id, &e)?;
            Ok(done("count").add_attribute("seats", new.to_string()))
        }

        ExecuteMsg::Position { proposal, stance, reasons } => {
            let seat = steers(deps.storage, &cfg, now, &me)?;
            in_deliberation(deps.as_ref(), &cfg, proposal)?;
            check(text_problem("The reasons", &reasons, 2000))?;
            if stance == Stance::Amended && !SUGGESTIONS.has(deps.storage, (proposal, &me)) {
                return Err(refused("Suggest the other wording first."));
            }
            POSITIONS.save(deps.storage, (proposal, &me), &PositionResponse { by: me.to_string(), seat, stance, reasons, at: now })?;
            Ok(done("position"))
        }
        ExecuteMsg::Suggest { proposal, title, summary, link, reasons } => {
            let seat = steers(deps.storage, &cfg, now, &me)?;
            in_deliberation(deps.as_ref(), &cfg, proposal)?;
            check(
                text_problem("A title", &title, 140)
                    .or_else(|| (summary.chars().count() > 2000).then(|| "A summary has at most 2,000 letters.".into()))
                    .or_else(|| link_problem(&link))
                    .or_else(|| text_problem("The reasons", &reasons, 2000)),
            )?;
            if POSITIONS.may_load(deps.storage, (proposal, &me))?.is_some_and(|p| p.stance == Stance::Interest) {
                return Err(refused("You declared an interest, so you stay out of this one."));
            }
            SUGGESTIONS.save(deps.storage, (proposal, &me), &SuggestionResponse { by: me.to_string(), seat, title, summary, link, reasons, taken: false })?;
            Ok(done("suggest"))
        }
        ExecuteMsg::Accept { proposal, by } => {
            let who = deps.api.addr_validate(&by)?;
            let mut s = SUGGESTIONS.may_load(deps.storage, (proposal, &who))?.ok_or_else(|| refused("There is no such suggestion."))?;
            s.taken = true;
            SUGGESTIONS.save(deps.storage, (proposal, &who), &s)?;
            // the Assembly refuses anyone but the proposer, and any time but the deliberation
            let msg = assembly::ExecuteMsg::Amend { id: proposal, by: me.to_string(), title: s.title, summary: s.summary, link: s.link };
            Ok(done("accept").add_message(WasmMsg::Execute { contract_addr: cfg.assembly.to_string(), msg: to_json_binary(&msg)?, funds: vec![] }))
        }
        ExecuteMsg::Petition { text, link } => {
            check(text_problem("A petition", &text, 2000).or_else(|| link_problem(&link)))?;
            if !is_member(deps.as_ref(), &cfg, &me)? {
                return Err(refused("Only members petition the Senate."));
            }
            if PETITION_OF.has(deps.storage, &me) {
                return Err(refused("Your last petition waits for its answer. One at a time."));
            }
            let id = NEXT_PETITION.load(deps.storage)?;
            NEXT_PETITION.save(deps.storage, &(id + 1))?;
            PETITION_OF.save(deps.storage, &me, &id)?;
            PETITIONS.save(deps.storage, id, &PetitionResponse { id, by: me.to_string(), text, link, at: now, due: now + cfg.rules.petition_days * day, answer: None })?;
            Ok(done("petition").add_attribute("id", id.to_string()))
        }
        ExecuteMsg::Answer { petition, text } => {
            let seat = steers(deps.storage, &cfg, now, &me)?;
            check(text_problem("An answer", &text, 2000))?;
            let mut p = PETITIONS.may_load(deps.storage, petition)?.ok_or_else(|| refused("There is no such petition."))?;
            if p.answer.is_some() {
                return Err(refused("This petition has its answer."));
            }
            p.answer = Some(AnswerResponse { by: me.to_string(), seat, text, at: now });
            PETITION_OF.remove(deps.storage, &Addr::unchecked(&p.by));
            PETITIONS.save(deps.storage, petition, &p)?;
            Ok(done("answer"))
        }
        ExecuteMsg::Publish { paper, text, link } => {
            let seat = steers(deps.storage, &cfg, now, &me)?;
            check(text_problem("A paper", &text, 4000).or_else(|| link_problem(&link)))?;
            let id = NEXT_PAPER.load(deps.storage)?;
            NEXT_PAPER.save(deps.storage, &(id + 1))?;
            PAPERS.save(deps.storage, id, &PaperResponse { id, paper, term: cfg.terms.at(now), by: me.to_string(), seat, text, link, at: now })?;
            Ok(done("publish"))
        }

        ExecuteMsg::Pause { reason } => {
            check(text_problem("The reason", &reason, 500))?;
            let seat = steers(deps.storage, &cfg, now, &me)?;
            let p = PAUSE.load(deps.storage)?;
            if now < p.until {
                return Err(refused("The game's writes are paused already."));
            }
            if now < p.next_from {
                return Err(refused("The Senate has paused not long ago. A longer pause is the Assembly's."));
            }
            if !called(deps.storage, &cfg, now, seat, false, &reason)? {
                return Ok(done("call_pause"));
            }
            let until = now + PAUSE_DAYS * day;
            PAUSE.save(deps.storage, &Pause { until, reason, ratified: false, next_from: until + PAUSE_REST_DAYS * day })?;
            Ok(done("pause").add_attribute("until", until.to_string()))
        }
        ExecuteMsg::Lift {} => {
            let seat = steers(deps.storage, &cfg, now, &me)?;
            let mut p = PAUSE.load(deps.storage)?;
            if now >= p.until {
                return Err(refused("Nothing is paused."));
            }
            if !called(deps.storage, &cfg, now, seat, true, "")? {
                return Ok(done("call_lift"));
            }
            p.until = now;
            PAUSE.save(deps.storage, &p)?;
            Ok(done("lift"))
        }
        ExecuteMsg::Resign {} => {
            if founding {
                return Err(refused("There is no Senate yet."));
            }
            let seat = seat_of(deps.storage, &cfg, now, &me)?.ok_or_else(|| refused("You do not sit in the Senate."))?;
            empty(deps.storage, &cfg, now, seat)?;
            Ok(done("resign").add_attribute("seat", seat.to_string()))
        }
        ExecuteMsg::Release { seat } => {
            let h = SEATED.may_load(deps.storage, (cfg.terms.at(now), seat))?.filter(|h| h.left.is_none()).ok_or_else(|| refused("This seat is empty."))?;
            if is_member(deps.as_ref(), &cfg, &Addr::unchecked(&h.addr))? {
                return Err(refused("This senator is a member."));
            }
            empty(deps.storage, &cfg, now, seat)?;
            Ok(done("release").add_attribute("seat", seat.to_string()))
        }

        ExecuteMsg::UpdateRules { rules } => {
            only_timelock()?;
            check(rules.problem())?;
            cfg.rules = rules;
            CONFIG.save(deps.storage, &cfg)?;
            Ok(done("update_rules"))
        }
        ExecuteMsg::Recall { seat, senator } => {
            only_timelock()?;
            let h = SEATED.may_load(deps.storage, (cfg.terms.at(now), seat))?;
            if !h.is_some_and(|h| h.left.is_none() && h.addr == senator) {
                return Err(refused("This member does not hold that seat."));
            }
            empty(deps.storage, &cfg, now, seat)?;
            Ok(done("recall").add_attribute("seat", seat.to_string()))
        }
        ExecuteMsg::Censure {} => {
            only_timelock()?;
            let term = cfg.terms.at(now);
            let sitting = seated(deps.storage, term)?;
            if sitting.is_empty() {
                return Err(refused("Nobody sits in the Senate."));
            }
            for (seat, mut h) in sitting {
                h.left = Some(now);
                OFFICE.remove(deps.storage, (term, &Addr::unchecked(&h.addr)));
                SEATED.save(deps.storage, (term, seat), &h)?;
            }
            let id = extra(deps.storage, &cfg, now, Occasion::Censure, (1..=SEATS.len() as u8).collect())?;
            Ok(done("censure").add_attribute("election", id.to_string()))
        }
        ExecuteMsg::Ratify { days } => {
            only_timelock()?;
            if days > cfg.rules.ratified_pause_days {
                return Err(refused(format!("At most {} days at a time.", cfg.rules.ratified_pause_days)));
            }
            let mut p = PAUSE.load(deps.storage)?;
            p.until = now + days * day;
            p.ratified = days > 0;
            PAUSE.save(deps.storage, &p)?;
            CALL.save(deps.storage, &Call::default())?;
            Ok(done("ratify").add_attribute("until", p.until.to_string()))
        }
    }
}

/// Adds a senator's voice to the call for a pause or its end. True once enough of them agree. The Founder is enough in
/// the founding term.
fn called(store: &mut dyn Storage, cfg: &Config, now: u64, seat: Option<u8>, lift: bool, reason: &str) -> StdResult<bool> {
    let Some(seat) = seat else { return Ok(true) };
    let mut c = CALL.load(store)?;
    if c.lift != lift || now >= c.at + CALL_DAYS * cfg.terms.day_secs || c.seats.is_empty() {
        c = Call { lift, at: now, reason: reason.into(), seats: vec![] };
    }
    if c.seats.contains(&seat) {
        return Err(refused("You have said so already."));
    }
    c.seats.push(seat);
    let sitting: Vec<u8> = seated(store, cfg.terms.at(now))?.into_iter().map(|(s, _)| s).collect();
    c.seats.retain(|s| sitting.contains(s));
    let enough = c.seats.len() as u32 >= seats_needed(cfg, sitting.len(), lift);
    CALL.save(store, &if enough { Call::default() } else { c })?;
    Ok(enough)
}

fn view(deps: Deps, cfg: &Config, id: u32, now: u64) -> StdResult<ElectionResponse> {
    let e = election(deps.storage, cfg, id)?;
    let all = candidates(deps.storage, id)?;
    let results = results(deps.storage, id, &e, &all, now)?;
    let counted = e.seats.iter().all(|s| RESULTS.has(deps.storage, (id, *s)));
    let mut lots = vec![];
    for s in [1, 2] {
        let drawn = SEEDS.has(deps.storage, (id, s));
        if drawn || results.iter().any(|r| r.outcome == Outcome::Tie { stage: s }) {
            let r = round_for(deps, cfg, &e, s)?;
            lots.push(LotResponse { stage: s, round: r.round, round_at: r.at, drawn });
        }
    }
    let [a, b] = [1, 2].map(|s| BALLOTS.may_load(deps.storage, (id, s)));
    let (a, b) = (a?.unwrap_or_default(), b?.unwrap_or_default());
    Ok(ElectionResponse {
        id,
        occasion: e.occasion,
        term: e.term,
        stage: stage(&e, &results, counted, now),
        candidates: all
            .into_iter()
            .map(|(addr, c)| CandidateResponse {
                number: c.number,
                addr: addr.into(),
                seat: c.seat,
                name: c.name,
                statement: c.statement,
                link: c.link,
                endorsements: c.endorsements,
                needed: c.needed,
                stood_down: c.stood_down,
                approvals: c.approvals,
                runoff_votes: c.runoff_votes,
            })
            .collect(),
        results,
        seats: e.seats,
        opens: e.opens,
        closes: e.closes,
        votes_end: e.votes_end,
        opened_by: e.opened_by,
        runoff_ends: e.runoff_ends,
        runoff_opened_by: e.runoff_opened_by,
        takes_seat: e.takes_seat,
        sealed: [a.0, b.0],
        opened: [a.1, b.1],
        lots,
    })
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn migrate(deps: DepsMut, _env: Env, _msg: Empty) -> StdResult<Response> {
    dao_common::migrate(deps.storage, CONTRACT, env!("CARGO_PKG_VERSION"))
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn query(deps: Deps, env: Env, msg: QueryMsg) -> StdResult<Binary> {
    let cfg = CONFIG.load(deps.storage)?;
    let now = env.block.time.seconds();
    let term = cfg.terms.at(now);
    let founding = now < cfg.terms.founding_until;
    match msg {
        QueryMsg::Config {} => {
            let (from, to) = cfg.terms.of(term);
            to_json_binary(&ConfigResponse {
                founder: cfg.founder.into(),
                founding,
                term,
                term_starts: from,
                term_ends: to,
                seated: seated(deps.storage, term)?.len() as u32,
                terms: cfg.terms,
                rules: cfg.rules,
                teller: cfg.teller.map(String::from),
            })
        }
        QueryMsg::Seats { term: which } => {
            let term = which.unwrap_or(term);
            let all = (1..=SEATS.len() as u8)
                .map(|seat| Ok(SeatResponse { seat, holder: SEATED.may_load(deps.storage, (term, seat))? }))
                .collect::<StdResult<Vec<_>>>()?;
            to_json_binary(&all)
        }
        QueryMsg::Office { addr } => {
            let who = deps.api.addr_validate(&addr)?;
            let seat = OFFICE.may_load(deps.storage, (term, &who))?;
            to_json_binary(&OfficeResponse {
                seat,
                next: OFFICE.may_load(deps.storage, (term + 1, &who))?,
                steers: if founding { who == cfg.founder } else { seat.is_some() },
            })
        }
        QueryMsg::Served { addr, term: which } => {
            let (from, to) = cfg.terms.of(which);
            let who = deps.api.addr_validate(&addr)?;
            let whole = match OFFICE.may_load(deps.storage, (which, &who))? {
                Some(seat) if now >= to => SEATED.load(deps.storage, (which, seat))?.from <= from,
                _ => false,
            };
            to_json_binary(&whole)
        }
        QueryMsg::Elections { limit } => {
            let limit = limit.unwrap_or(6).min(20) as usize;
            let mut ids: Vec<u32> = ELECTIONS.keys(deps.storage, None, None, Order::Ascending).collect::<StdResult<_>>()?;
            // the next Senate's election shows before anyone stands in it
            if term + 1 < EXTRA && !ids.contains(&(term + 1)) {
                ids.push(term + 1);
            }
            let mut all = ids.into_iter().map(|id| Ok((election(deps.storage, &cfg, id)?.opens, id))).collect::<StdResult<Vec<_>>>()?;
            all.sort();
            to_json_binary(&all.into_iter().rev().take(limit).map(|(_, id)| view(deps, &cfg, id, now)).collect::<StdResult<Vec<_>>>()?)
        }
        QueryMsg::Election { id } => to_json_binary(&view(deps, &cfg, id, now)?),
        QueryMsg::Ballot { election: id, voter } => {
            let who = deps.api.addr_validate(&voter)?;
            let e = election(deps.storage, &cfg, id)?;
            let opens = if now < e.opened_by { e.closes } else { e.opened_by };
            to_json_binary(&BallotResponse {
                may: may_vote(deps, &cfg, &who, opens.min(now))?,
                seals: [SEALS.may_load(deps.storage, (id, 1, &who))?, SEALS.may_load(deps.storage, (id, 2, &who))?],
                opened: [1, 2].map(|s| OPENED.has(deps.storage, (id, s, &who))),
            })
        }
        QueryMsg::ClosedSeals { election: id, stage: s, start_after, limit } => {
            let e = election(deps.storage, &cfg, id)?;
            let results = results(deps.storage, id, &e, &candidates(deps.storage, id)?, now)?;
            if stage(&e, &results, false, now) != (Stage::Opening { stage: s }) {
                return Err(refused(NOT_OPENING));
            }
            let after = start_after.map(|a| deps.api.addr_validate(&a)).transpose()?;
            let seals: Vec<(Addr, String)> = SEALS
                .prefix((id, s))
                .range(deps.storage, after.as_ref().map(Bound::exclusive), None, Order::Ascending)
                .take(limit.unwrap_or(SEALS_AT_ONCE).min(SEALS_AT_ONCE) as usize)
                .collect::<StdResult<_>>()?;
            to_json_binary(&seals)
        }
        QueryMsg::Opened { election, stage, once } => to_json_binary(&HIDDEN.has(deps.storage, (election, stage, &once))),
        QueryMsg::Endorsed { election, candidate, member } => {
            let (c, m) = (deps.api.addr_validate(&candidate)?, deps.api.addr_validate(&member)?);
            to_json_binary(&ENDORSED.has(deps.storage, (election, &c, &m)))
        }
        QueryMsg::Opinion { proposal } => {
            let positions: Vec<PositionResponse> =
                POSITIONS.prefix(proposal).range(deps.storage, None, None, Order::Ascending).map(|p| p.map(|(_, p)| p)).collect::<StdResult<_>>()?;
            let suggestions =
                SUGGESTIONS.prefix(proposal).range(deps.storage, None, None, Order::Ascending).map(|p| p.map(|(_, p)| p)).collect::<StdResult<_>>()?;
            let count = |s: Stance| positions.iter().filter(|p| p.stance == s).count();
            let sides = [Stance::For, Stance::Against, Stance::Amended];
            let all: usize = sides.iter().map(|s| count(*s)).sum();
            let opinion = sides.into_iter().find(|s| count(*s) * 2 > all);
            to_json_binary(&OpinionResponse { opinion, positions, suggestions })
        }
        QueryMsg::Petitions { before, limit } => {
            let all: Vec<PetitionResponse> = PETITIONS
                .range(deps.storage, None, before.map(Bound::exclusive), Order::Descending)
                .take(limit.unwrap_or(10).min(30) as usize)
                .map(|p| p.map(|(_, p)| p))
                .collect::<StdResult<_>>()?;
            to_json_binary(&all)
        }
        QueryMsg::Papers { before, limit } => {
            let all: Vec<PaperResponse> = PAPERS
                .range(deps.storage, None, before.map(Bound::exclusive), Order::Descending)
                .take(limit.unwrap_or(10).min(30) as usize)
                .map(|p| p.map(|(_, p)| p))
                .collect::<StdResult<_>>()?;
            to_json_binary(&all)
        }
        QueryMsg::Pause {} => {
            let p = PAUSE.load(deps.storage)?;
            let c = CALL.load(deps.storage)?;
            let paused = now < p.until;
            let live = c.lift == paused && now < c.at + CALL_DAYS * cfg.terms.day_secs;
            let sitting = seated(deps.storage, term)?.len();
            to_json_binary(&PauseResponse {
                paused,
                until: p.until,
                reason: p.reason,
                ratified: p.ratified,
                next_from: p.next_from,
                asked: if live { c.seats } else { vec![] },
                asked_reason: if live { c.reason } else { String::new() },
                needed: if founding { 1 } else { seats_needed(&cfg, sitting, paused) },
            })
        }
        QueryMsg::Carry {} => {
            let seats = SEATED
                .range(deps.storage, None, None, Order::Ascending)
                .map(|r| r.map(|((term, seat), holder)| CarriedSeat { term, seat, holder }))
                .collect::<StdResult<_>>()?;
            to_json_binary(&Carried { started: cfg.terms.started, founding_until: cfg.terms.founding_until, seats })
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn c(number: u32, approvals: u64) -> Candidate {
        Candidate { number, seat: 3, name: String::new(), statement: String::new(), link: None, endorsements: 0, needed: 0, stood_down: false, approvals, runoff_votes: 0 }
    }
    fn count(all: &[Candidate], ballots: u64, seed: Option<&Binary>) -> String {
        match first(&all.iter().collect::<Vec<_>>(), ballots, 3, seed) {
            First::Empty => "empty".into(),
            First::Won(n) => format!("won {n}"),
            First::Runoff([a, b]) => format!("runoff {a} {b}"),
            First::Tie => "tie".into(),
        }
    }

    #[test]
    fn a_seat_is_counted_like_the_model() {
        assert_eq!(count(&[], 5, None), "empty");
        assert_eq!(count(&[c(1, 3)], 5, None), "won 1");
        assert_eq!(count(&[c(1, 2)], 4, None), "empty", "half is not more than half");
        assert_eq!(count(&[c(1, 3), c(2, 4)], 5, None), "won 2");
        assert_eq!(count(&[c(1, 4), c(2, 4)], 5, None), "runoff 1 2", "ahead of everyone");
        assert_eq!(count(&[c(1, 1), c(2, 2), c(3, 0)], 5, None), "runoff 2 1");
        assert_eq!(count(&[c(1, 2), c(2, 1), c(3, 1)], 5, None), "tie");
        let seeds: Vec<String> = (0..20u8).map(|n| count(&[c(1, 2), c(2, 1), c(3, 1)], 5, Some(&vec![n].into()))).collect();
        assert!(seeds.iter().all(|r| r == "runoff 1 2" || r == "runoff 1 3"));
        assert!(seeds.contains(&"runoff 1 2".into()) && seeds.contains(&"runoff 1 3".into()));
    }

    #[test]
    fn papers_are_read_strictly() {
        assert_eq!(paper("3=4,1,4;14=").unwrap(), [(3, vec![1, 4]), (14, vec![])]);
        for bad in ["", "3", "3=a", "3=1;3=2", "x=1", "300=1"] {
            assert!(paper(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn two_thirds_of_the_seated() {
        let cfg = Config {
            members: Addr::unchecked("a"),
            assembly: Addr::unchecked("a"),
            timelock: Addr::unchecked("a"),
            jury: Addr::unchecked("a"),
            founder: Addr::unchecked("a"),
            terms: Terms { started: 0, founding_until: 1, day_secs: 60 },
            rules: SenateRules::charter(),
            teller: None,
        };
        assert_eq!([27, 26, 3, 2, 1].map(|n| seats_needed(&cfg, n, false)), [18, 18, 2, 2, 1]);
        assert_eq!([27, 3, 1].map(|n| seats_needed(&cfg, n, true)), [14, 2, 1]);
    }
}
