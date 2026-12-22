//! The Assembly (the Charter, Parts II and IV; public/governance.js): every member, one vote each.
//!
//! - **Who proposes.** In the founding term the Founder proposes and his proposal goes straight to deliberation. Any
//!   member whose vote counts may start an initiative from the first day; it becomes a proposal once
//!   max(10, 1% of all members) members endorse it.
//! - **Deliberation, then the vote.** 21 days for the opinion (no veto: the vote opens anyway), then 14 days of
//!   voting. A change to the Charter is voted twice, the second vote at least 30 days after the first, two thirds
//!   each time.
//! - **Counting.** One ballot per member per round; abstaining counts for the quorum (10%, or 20% for the Charter and
//!   recalls), not for the majority (more than half; two thirds for the Charter and recalls). The electorate is the
//!   members whose vote counted when the round opened (dao-members `electorate`).
//! - **Carrying out.** An adopted proposal with actions goes to the timelock: in the founding term the Founder hands it
//!   over (he carries out what the Assembly decided), after the handover anyone may. The timelock waits and checks.
//! - **Review by lot.** Once for each proposal, before its vote opens or while its decision waits, dao-jury may hold it.
//!   True stops it. Contested sends it to the Charter's two votes, and an ordinary vote it had already no longer counts.
//!   False lets it go on, later by no more than the review took.

use cosmwasm_std::{
    to_json_binary, Addr, Binary, Deps, DepsMut, Env, MessageInfo, Order, Response, StdError, StdResult,
    WasmMsg,
};
use cw_storage_plus::{Bound, Item, Map};
use dao_common::msg::assembly::*;
use dao_common::msg::{members, timelock};
use dao_common::{day_secs, initiative_threshold, passed, Action, Kind, Verdict, VoteRules, HANDOVER};
use serde::{Deserialize, Serialize};

const CONTRACT: &str = "crates.io:dao-assembly";

#[derive(Serialize, Deserialize, Clone)]
struct Config {
    members: Addr,
    timelock: Addr,
    founder: Addr,
    jury: Option<Addr>,
    founding_until: u64,
    rules: VoteRules,
    day_secs: u64,
}

#[derive(Serialize, Deserialize, Clone)]
struct Proposal {
    kind: Kind,
    title: String,
    summary: String,
    link: Option<String>,
    actions: Vec<Action>,
    proposer: Addr,
    created: u64,
    endorsements: u64,
    endorsements_needed: u64,
    submitted: Option<u64>,
    rounds: Vec<Round>,
    queued: bool,
    review: Option<Review>,
    rounds_void: u8,
}

const CONFIG: Item<Config> = Item::new("config");
const PROPOSALS: Map<u64, Proposal> = Map::new("proposals");
const NEXT: Item<u64> = Item::new("next");
const ENDORSED: Map<(u64, &Addr), ()> = Map::new("endorsed");
const BALLOTS: Map<(u64, u8, &Addr), Choice> = Map::new("ballots");

fn refused(why: impl Into<String>) -> StdError {
    StdError::generic_err(why)
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn instantiate(deps: DepsMut, env: Env, _info: MessageInfo, msg: InstantiateMsg) -> StdResult<Response> {
    cw2::set_contract_version(deps.storage, CONTRACT, env!("CARGO_PKG_VERSION"))?;
    let rules = msg.rules.unwrap_or_else(VoteRules::charter);
    if let Some(why) = rules.problem() {
        return Err(refused(why));
    }
    let founding_until = match msg.founding_until {
        Some(t) if msg.rehearsal => t,
        Some(t) if t != HANDOVER => return Err(refused("The founding term ends on 25 April 2030, as the Charter says.")),
        _ => HANDOVER,
    };
    CONFIG.save(
        deps.storage,
        &Config {
            members: deps.api.addr_validate(&msg.members)?,
            timelock: deps.api.addr_validate(&msg.timelock)?,
            founder: deps.api.addr_validate(&msg.founder)?,
            jury: msg.jury.map(|j| deps.api.addr_validate(&j)).transpose()?,
            founding_until,
            rules,
            day_secs: day_secs(msg.rehearsal, &env.block.chain_id).map_err(refused)?,
        },
    )?;
    NEXT.save(deps.storage, &1)?;
    Ok(Response::new().add_attribute("action", "instantiate"))
}

fn electorate(deps: Deps, cfg: &Config, at: u64) -> StdResult<u64> {
    deps.querier.query_wasm_smart(&cfg.members, &members::QueryMsg::Electorate { at })
}
fn may_vote(deps: Deps, cfg: &Config, who: &Addr, at: u64) -> StdResult<bool> {
    deps.querier.query_wasm_smart(&cfg.members, &members::QueryMsg::MayVote { addr: who.to_string(), at })
}

/// Lays out the rounds once deliberation begins.
fn schedule(cfg: &Config, kind: Kind, submitted: u64) -> Vec<Round> {
    rounds(cfg, kind, submitted + cfg.rules.opinion_days * cfg.day_secs)
}

/// One round, or the Charter's two, the first of them opening then.
fn rounds(cfg: &Config, kind: Kind, opens: u64) -> Vec<Round> {
    let d = cfg.day_secs;
    let round = |opens: u64| Round { opens, closes: opens + cfg.rules.voting_days * d, electorate: None, yes: 0, no: 0, abstain: 0 };
    let first = round(opens);
    if kind == Kind::Charter {
        let second = round(first.closes + cfg.rules.charter_gap_days * d);
        vec![first, second]
    } else {
        vec![first]
    }
}

fn round_passed(deps: Deps, cfg: &Config, kind: Kind, r: &Round) -> StdResult<bool> {
    let n = match r.electorate {
        Some(n) => n,
        None => electorate(deps, cfg, r.opens)?,
    };
    Ok(passed(&cfg.rules, kind, r.yes, r.no, r.abstain, n))
}

fn status(deps: Deps, cfg: &Config, p: &Proposal, now: u64) -> StdResult<Status> {
    match &p.review {
        Some(Review { verdict: None, .. }) => return Ok(Status::Review),
        Some(Review { verdict: Some(Verdict::True), .. }) => return Ok(Status::Stopped),
        _ => {}
    }
    if p.queued {
        return Ok(Status::Queued);
    }
    if p.submitted.is_none() {
        return Ok(Status::Initiative);
    }
    let first = p.rounds_void as usize;
    for (i, r) in p.rounds.iter().enumerate().skip(first) {
        if now < r.opens {
            return Ok(if i == first { Status::Deliberation } else { Status::Gap });
        }
        if now < r.closes {
            return Ok(Status::Voting { round: i as u8 + 1 });
        }
        if !round_passed(deps, cfg, p.kind, r)? {
            return Ok(Status::Rejected);
        }
    }
    Ok(Status::Passed)
}

/// May a jury be called now? Before a vote opens, and while a decision waits to be carried out. Not while ballots are
/// open, and not against a recall that has passed, because that takes effect at once.
fn reviewable(deps: Deps, cfg: &Config, id: u64, p: &Proposal, now: u64) -> StdResult<()> {
    if p.review.is_some() {
        return Err(refused("One review for each proposal. Its jury looks at the whole of Part I."));
    }
    let open = match status(deps, cfg, p, now)? {
        Status::Deliberation | Status::Gap => true,
        Status::Passed | Status::Queued if p.kind == Kind::Recall => false,
        Status::Queued => deps.querier.query_wasm_smart(&cfg.timelock, &timelock::QueryMsg::Waiting { proposal_id: id })?,
        Status::Passed if !p.actions.is_empty() => true,
        Status::Passed => {
            // Nothing to carry out, so the wait is only the Charter's days after the count.
            let t: timelock::ConfigResponse = deps.querier.query_wasm_smart(&cfg.timelock, &timelock::QueryMsg::Config {})?;
            let days = if p.kind == Kind::Charter { t.rules.delay_charter_days } else { t.rules.delay_ordinary_days };
            p.rounds.last().is_some_and(|r| now < r.closes + days * cfg.day_secs)
        }
        _ => false,
    };
    if !open {
        return Err(refused("A review is called before a vote opens, or while its decision waits to be carried out."));
    }
    Ok(())
}

/// What a verdict does (reviewOutcome() in governance.js).
fn settle(cfg: &Config, p: &mut Proposal, verdict: Verdict, now: u64) -> StdResult<()> {
    let Some(review) = p.review.as_mut().filter(|r| r.verdict.is_none()) else {
        return Err(refused("No jury reviews this proposal."));
    };
    review.verdict = Some(verdict);
    let asked = review.asked;
    // The first round that had not opened when the review was called. None: the voting was over.
    let ahead = p.rounds.iter().position(|r| r.opens > asked);
    match (verdict, ahead) {
        (Verdict::True, _) => {}
        (Verdict::Contested, _) if p.kind == Kind::Ordinary => {
            p.kind = Kind::Charter;
            match ahead {
                Some(i) => p.rounds = rounds(cfg, Kind::Charter, p.rounds[i].opens.max(now)),
                None => {
                    p.rounds_void = p.rounds.len() as u8;
                    p.rounds.extend(rounds(cfg, Kind::Charter, now));
                    p.queued = false;
                }
            }
        }
        (_, Some(i)) => {
            let late = now.saturating_sub(p.rounds[i].opens);
            for r in &mut p.rounds[i..] {
                r.opens += late;
                r.closes += late;
            }
        }
        (_, None) => {}
    }
    Ok(())
}

fn text_ok(title: &str, summary: &str, link: &Option<String>) -> Result<(), String> {
    if title.trim().is_empty() || title.chars().count() > 140 {
        return Err("A title has 1 to 140 characters.".into());
    }
    if summary.chars().count() > 2000 {
        return Err("A summary has at most 2,000 characters; link to the full text.".into());
    }
    if let Some(l) = link {
        if l.len() > 300 || !(l.starts_with("https://") || l.starts_with("ipfs://")) {
            return Err("A link is https:// or ipfs://, at most 300 characters.".into());
        }
    }
    Ok(())
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn execute(deps: DepsMut, env: Env, info: MessageInfo, msg: ExecuteMsg) -> StdResult<Response> {
    let mut cfg = CONFIG.load(deps.storage)?;
    let now = env.block.time.seconds();
    let founding = now < cfg.founding_until;
    match msg {
        ExecuteMsg::Propose { kind, title, summary, link, actions } => {
            text_ok(&title, &summary, &link).map_err(refused)?;
            if !actions.is_empty() {
                let why: Option<String> = deps
                    .querier
                    .query_wasm_smart(&cfg.timelock, &timelock::QueryMsg::CheckActions { kind, actions: actions.clone() })?;
                if let Some(why) = why {
                    return Err(refused(why));
                }
            }
            let by_founder = founding && info.sender == cfg.founder;
            if !by_founder && !may_vote(deps.as_ref(), &cfg, &info.sender, now)? {
                return Err(refused("Only a member whose vote counts may start an initiative."));
            }
            let id = NEXT.load(deps.storage)?;
            NEXT.save(deps.storage, &(id + 1))?;
            // Part II uses the entire membership for signatures. A new member
            // counts here even while waiting to endorse or vote.
            let needed = if by_founder {
                0
            } else {
                let count: members::TotalWeightResponse = deps.querier.query_wasm_smart(
                    &cfg.members,
                    &members::QueryMsg::TotalWeight { at_height: None },
                )?;
                initiative_threshold(&cfg.rules, count.weight)
            };
            let mut p = Proposal {
                kind,
                title,
                summary,
                link,
                actions,
                proposer: info.sender.clone(),
                created: now,
                endorsements: 0,
                endorsements_needed: needed,
                submitted: None,
                rounds: vec![],
                queued: false,
                review: None,
                rounds_void: 0,
            };
            if by_founder {
                p.submitted = Some(now);
                p.rounds = schedule(&cfg, kind, now);
            } else {
                ENDORSED.save(deps.storage, (id, &info.sender), &())?;
                p.endorsements = 1;
                if p.endorsements >= needed {
                    p.submitted = Some(now);
                    p.rounds = schedule(&cfg, kind, now);
                }
            }
            PROPOSALS.save(deps.storage, id, &p)?;
            Ok(Response::new().add_attribute("action", "propose").add_attribute("id", id.to_string()))
        }
        ExecuteMsg::Endorse { id } => {
            let mut p = PROPOSALS.load(deps.storage, id)?;
            if p.submitted.is_some() {
                return Err(refused("Already a proposal: it needs no more endorsements."));
            }
            if !may_vote(deps.as_ref(), &cfg, &info.sender, now)? {
                return Err(refused("Only a member whose vote counts may endorse."));
            }
            if ENDORSED.has(deps.storage, (id, &info.sender)) {
                return Err(refused("One endorsement per member."));
            }
            ENDORSED.save(deps.storage, (id, &info.sender), &())?;
            p.endorsements += 1;
            if p.endorsements >= p.endorsements_needed {
                p.submitted = Some(now);
                p.rounds = schedule(&cfg, p.kind, now);
            }
            PROPOSALS.save(deps.storage, id, &p)?;
            Ok(Response::new().add_attribute("action", "endorse").add_attribute("id", id.to_string()))
        }
        ExecuteMsg::Vote { id, choice } => {
            let mut p = PROPOSALS.load(deps.storage, id)?;
            let Status::Voting { round } = status(deps.as_ref(), &cfg, &p, now)? else {
                return Err(refused("This proposal is not open for voting now."));
            };
            let i = (round - 1) as usize;
            let opens = p.rounds[i].opens;
            if !may_vote(deps.as_ref(), &cfg, &info.sender, opens)? {
                return Err(refused("Your vote counts in votes that open after you have been a member long enough."));
            }
            if BALLOTS.has(deps.storage, (id, round, &info.sender)) {
                return Err(refused("One ballot per member, and it is final."));
            }
            BALLOTS.save(deps.storage, (id, round, &info.sender), &choice)?;
            if p.rounds[i].electorate.is_none() {
                p.rounds[i].electorate = Some(electorate(deps.as_ref(), &cfg, opens)?);
            }
            let r = &mut p.rounds[i];
            match choice {
                Choice::Yes => r.yes += 1,
                Choice::No => r.no += 1,
                Choice::Abstain => r.abstain += 1,
            }
            PROPOSALS.save(deps.storage, id, &p)?;
            Ok(Response::new().add_attribute("action", "vote").add_attribute("id", id.to_string()).add_attribute("round", round.to_string()))
        }
        ExecuteMsg::Queue { id } => {
            let mut p = PROPOSALS.load(deps.storage, id)?;
            if status(deps.as_ref(), &cfg, &p, now)? != Status::Passed {
                return Err(refused("Only an adopted proposal is carried out."));
            }
            if p.actions.is_empty() {
                return Err(refused("This decision has nothing for the timelock to do."));
            }
            if founding && info.sender != cfg.founder {
                return Err(refused("In the founding term the Founder carries out what the Assembly decided."));
            }
            let counted_at = p.rounds.last().map(|r| r.closes).unwrap_or(now);
            p.queued = true;
            PROPOSALS.save(deps.storage, id, &p)?;
            let call = WasmMsg::Execute {
                contract_addr: cfg.timelock.to_string(),
                msg: to_json_binary(&timelock::ExecuteMsg::Queue { proposal_id: id, kind: p.kind, counted_at, actions: p.actions })?,
                funds: vec![],
            };
            Ok(Response::new().add_message(call).add_attribute("action", "queue").add_attribute("id", id.to_string()))
        }
        ExecuteMsg::Hold { id, case } => {
            only_jury(&cfg, &info.sender)?;
            let mut p = PROPOSALS.load(deps.storage, id)?;
            reviewable(deps.as_ref(), &cfg, id, &p, now)?;
            p.review = Some(Review { case, asked: now, verdict: None });
            PROPOSALS.save(deps.storage, id, &p)?;
            Ok(Response::new().add_attribute("action", "hold").add_attribute("id", id.to_string()))
        }
        ExecuteMsg::Settle { id, verdict } => {
            only_jury(&cfg, &info.sender)?;
            let mut p = PROPOSALS.load(deps.storage, id)?;
            settle(&cfg, &mut p, verdict, now)?;
            PROPOSALS.save(deps.storage, id, &p)?;
            Ok(Response::new().add_attribute("action", "settle").add_attribute("id", id.to_string()))
        }
        ExecuteMsg::UpdateRules { rules } => {
            if info.sender != cfg.timelock {
                return Err(refused("Only the timelock, carrying out an adopted proposal, changes the rules."));
            }
            if let Some(why) = rules.problem() {
                return Err(refused(why));
            }
            cfg.rules = rules;
            CONFIG.save(deps.storage, &cfg)?;
            Ok(Response::new().add_attribute("action", "update_rules"))
        }
    }
}

fn only_jury(cfg: &Config, sender: &Addr) -> StdResult<()> {
    if cfg.jury.as_ref() != Some(sender) {
        return Err(refused("Only the juries' contract may do this."));
    }
    Ok(())
}

fn view(deps: Deps, cfg: &Config, id: u64, p: Proposal, now: u64) -> StdResult<ProposalResponse> {
    let status = status(deps, cfg, &p, now)?;
    Ok(ProposalResponse {
        id,
        kind: p.kind,
        title: p.title,
        summary: p.summary,
        link: p.link,
        actions: p.actions,
        proposer: p.proposer.to_string(),
        created: p.created,
        endorsements: p.endorsements,
        endorsements_needed: p.endorsements_needed,
        submitted: p.submitted,
        rounds: p.rounds,
        status,
        queued: p.queued,
        review: p.review,
        rounds_void: p.rounds_void,
    })
}

#[cfg_attr(not(feature = "library"), cosmwasm_std::entry_point)]
pub fn query(deps: Deps, env: Env, msg: QueryMsg) -> StdResult<Binary> {
    let cfg = CONFIG.load(deps.storage)?;
    let now = env.block.time.seconds();
    match msg {
        QueryMsg::Config {} => to_json_binary(&ConfigResponse {
            members: cfg.members.to_string(),
            timelock: cfg.timelock.to_string(),
            founder: cfg.founder.to_string(),
            founding_until: cfg.founding_until,
            founding: now < cfg.founding_until,
            rules: cfg.rules.clone(),
            day_secs: cfg.day_secs,
            jury: cfg.jury.map(|j| j.to_string()),
        }),
        QueryMsg::Proposal { id } => to_json_binary(&view(deps, &cfg, id, PROPOSALS.load(deps.storage, id)?, now)?),
        QueryMsg::Proposals { start_after, limit } => {
            let items: Vec<(u64, Proposal)> = PROPOSALS
                .range(deps.storage, start_after.map(Bound::exclusive), None, Order::Ascending)
                .take(limit.unwrap_or(20).min(50) as usize)
                .collect::<StdResult<_>>()?;
            let list = items.into_iter().map(|(id, p)| view(deps, &cfg, id, p, now)).collect::<StdResult<Vec<_>>>()?;
            to_json_binary(&list)
        }
        QueryMsg::MayCarryOut { id } => {
            let p = PROPOSALS.load(deps.storage, id)?;
            to_json_binary(&(status(deps, &cfg, &p, now)? == Status::Queued))
        }
        QueryMsg::Ballot { id, round, voter } => {
            let v = deps.api.addr_validate(&voter)?;
            to_json_binary(&BALLOTS.may_load(deps.storage, (id, round, &v))?)
        }
    }
}
