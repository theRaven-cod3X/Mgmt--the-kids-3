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
//! - **Review by lot.** Any member may claim that a proposal would break a promise of the Charter, once before its vote
//!   and once in the wait after it. Everything stops until a jury (dao-jury) answers. True ends the proposal. False
//!   lets it go on. Contested makes an ordinary proposal a change to the Charter, voted twice; an ordinary vote that
//!   is already over is set aside.
//! - **Carrying out.** An adopted proposal with actions goes to the timelock: in the founding term the Founder hands it
//!   over (he carries out what the Assembly decided), and 14 days after the count any member whose vote counts may, so
//!   a lost key stops no decision. After the handover anyone may. The timelock waits and checks.

use cosmwasm_std::{
    to_json_binary, Addr, Binary, Deps, DepsMut, Env, MessageInfo, Order, Response, StdError, StdResult,
    WasmMsg,
};
use cw_storage_plus::{Bound, Item, Map};
use dao_common::msg::assembly::*;
use dao_common::msg::{members, timelock};
use dao_common::{day_secs, initiative_threshold, passed, Action, Kind, TimelockRules, Verdict, VoteRules, HANDOVER};
use serde::{Deserialize, Serialize};

const CONTRACT: &str = "crates.io:dao-assembly";
/// Days the Founder has to hand an adopted decision to the timelock in the founding term. After them any member may:
/// waiting is no veto (the Charter, Part I).
const FOUNDER_DAYS: u64 = 14;

#[derive(Serialize, Deserialize, Clone)]
struct Config {
    members: Addr,
    timelock: Addr,
    jury: Option<Addr>,
    founder: Addr,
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
    /// Rounds of a vote that a review set aside. Ballots are numbered on from them.
    set_aside: Vec<Round>,
    review: Review,
}

#[derive(Serialize, Deserialize, Clone, Default)]
struct Review {
    pending: bool,
    stopped: bool,
    before_vote: bool,
    after_vote: bool,
}

impl Proposal {
    fn ballot(&self, round: u8) -> u8 {
        self.set_aside.len() as u8 + round
    }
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
            jury: msg.jury.map(|j| deps.api.addr_validate(&j)).transpose()?,
            founder: deps.api.addr_validate(&msg.founder)?,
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
    rounds_from(cfg, kind, submitted + cfg.rules.opinion_days * cfg.day_secs)
}

fn rounds_from(cfg: &Config, kind: Kind, opens: u64) -> Vec<Round> {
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
    if p.review.stopped {
        return Ok(Status::Stopped);
    }
    if p.review.pending {
        return Ok(Status::Review);
    }
    if p.queued {
        return Ok(Status::Queued);
    }
    if p.submitted.is_none() {
        return Ok(Status::Initiative);
    }
    for (i, r) in p.rounds.iter().enumerate() {
        if now < r.opens {
            return Ok(if i == 0 { Status::Deliberation } else { Status::Gap });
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
                set_aside: vec![],
                review: Review::default(),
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
            let ballot = p.ballot(round);
            if BALLOTS.has(deps.storage, (id, ballot, &info.sender)) {
                return Err(refused("One ballot per member, and it is final."));
            }
            BALLOTS.save(deps.storage, (id, ballot, &info.sender), &choice)?;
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
            let counted_at = last_close(&p);
            if founding && info.sender != cfg.founder {
                if now < counted_at + FOUNDER_DAYS * cfg.day_secs {
                    return Err(refused("In the founding term the Founder carries out what the Assembly decided. Any member may, 14 days after the vote."));
                }
                if !may_vote(deps.as_ref(), &cfg, &info.sender, now)? {
                    return Err(refused("Only a member whose vote counts may do this in the Founder's place."));
                }
            }
            p.queued = true;
            PROPOSALS.save(deps.storage, id, &p)?;
            let call = to_timelock(&cfg, timelock::ExecuteMsg::Queue { proposal_id: id, kind: p.kind, counted_at, actions: p.actions })?;
            Ok(Response::new().add_message(call).add_attribute("action", "queue").add_attribute("id", id.to_string()))
        }
        ExecuteMsg::Hold { id } => {
            if Some(&info.sender) != cfg.jury.as_ref() {
                return Err(refused("Only the juries review a proposal."));
            }
            let mut p = PROPOSALS.load(deps.storage, id)?;
            let mut msgs = vec![];
            let once = match status(deps.as_ref(), &cfg, &p, now)? {
                Status::Deliberation => &mut p.review.before_vote,
                Status::Passed | Status::Queued if p.kind == Kind::Recall => return Err(refused("A recall takes effect at once.")),
                Status::Queued => {
                    msgs.push(to_timelock(&cfg, timelock::ExecuteMsg::Hold { proposal_id: id })?);
                    &mut p.review.after_vote
                }
                // Not handed over yet, so its wait has not begun. A decision with nothing to carry out has the same wait.
                Status::Passed if !p.actions.is_empty() || now < last_close(&p) + wait_days(p.kind) * cfg.day_secs => &mut p.review.after_vote,
                _ => return Err(refused("A review is called before the vote opens, or in the wait after it.")),
            };
            if std::mem::replace(once, true) {
                return Err(refused("A jury has already looked at this proposal here."));
            }
            p.review.pending = true;
            PROPOSALS.save(deps.storage, id, &p)?;
            Ok(Response::new().add_messages(msgs).add_attribute("action", "hold").add_attribute("id", id.to_string()))
        }
        ExecuteMsg::Reviewed { id, verdict } => {
            if Some(&info.sender) != cfg.jury.as_ref() {
                return Err(refused("Only the juries review a proposal."));
            }
            let mut p = PROPOSALS.load(deps.storage, id)?;
            if !p.review.pending {
                return Err(refused("No jury is looking at this proposal."));
            }
            p.review.pending = false;
            let voted = p.review.after_vote;
            let again = verdict == Some(Verdict::Contested) && p.kind == Kind::Ordinary;
            p.review.stopped = verdict == Some(Verdict::True);
            let go_on = !again && !p.review.stopped;
            let mut msgs = vec![];
            if p.queued {
                msgs.push(to_timelock(&cfg, timelock::ExecuteMsg::Settle { proposal_id: id, go_on })?);
                p.queued = go_on;
            }
            if again {
                p.kind = Kind::Charter;
            }
            if again && voted {
                let old = std::mem::take(&mut p.rounds);
                p.set_aside.extend(old);
                p.rounds = schedule(&cfg, p.kind, now);
                p.review.before_vote = true; // this question has had its jury
            } else if !voted {
                // the vote opens when it was going to, but never before the verdict
                p.rounds = rounds_from(&cfg, p.kind, p.rounds[0].opens.max(now));
            }
            PROPOSALS.save(deps.storage, id, &p)?;
            Ok(Response::new().add_messages(msgs).add_attribute("action", "reviewed").add_attribute("id", id.to_string()))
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

fn to_timelock(cfg: &Config, msg: timelock::ExecuteMsg) -> StdResult<WasmMsg> {
    Ok(WasmMsg::Execute { contract_addr: cfg.timelock.to_string(), msg: to_json_binary(&msg)?, funds: vec![] })
}

fn last_close(p: &Proposal) -> u64 {
    p.rounds.last().map_or(0, |r| r.closes)
}

/// The Charter's wait after a count, for decisions the timelock never sees.
fn wait_days(kind: Kind) -> u64 {
    let rules = TimelockRules::charter();
    match kind {
        Kind::Charter => rules.delay_charter_days,
        _ => rules.delay_ordinary_days,
    }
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
        set_aside: p.set_aside,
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
        QueryMsg::Ballot { id, round, voter } => {
            let v = deps.api.addr_validate(&voter)?;
            let ballot = PROPOSALS.load(deps.storage, id)?.ballot(round);
            to_json_binary(&BALLOTS.may_load(deps.storage, (id, ballot, &v))?)
        }
    }
}
