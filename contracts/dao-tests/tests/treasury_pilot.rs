//! Run with cargo test --locked -p dao-tests --test treasury_pilot. No Wasm target is published.
mod treasury_v2;
use cosmwasm_std::{testing::mock_env, Decimal, Env, Timestamp, Uint128};
use dao_common::{default_inflation, genesis_pools, inflation_ok, DAY, FOUNDING_START, GENESIS_SUPPLY, HANDOVER};
use treasury_v2::*;

const COUNT: u64 = HANDOVER + 14 * DAY;
const QUEUED: u64 = COUNT + DAY;
const READY: u64 = QUEUED + 7 * DAY;

fn env(at: u64) -> Env {
    let mut mocked = mock_env();
    mocked.block.time = Timestamp::from_seconds(at);
    mocked
}

fn ballot(at: u64) -> Ballot {
    Ballot { at, yes: 26, no: 13, abstain: 1, members: 200 }
}

fn motion(id: u32) -> Vote {
    Vote { id, first: None, final_vote: ballot(COUNT), queued: QUEUED }
}

fn seats(decision: u32, at: u64) -> [Seat; 3] {
    [1, 2, 5].map(|seat| Seat { decision, seat, roster: 1, at, delivery_for: None })
}

fn author() -> Award {
    Award { member: 0, amount: 101, senator: false, adult_with_wallet: true, public_work: true,
        reviewer: Some(3), reviewed_at: Some(HANDOVER) }
}

#[test]
fn economics_match_the_genesis_and_inflation_stays_bounded() {
    assert_eq!(genesis_pools().map(|(_, a)| a.u128()), [PROJECT, TEAM]);
    assert_eq!(PROJECT, 9_333_333_600_000);
    assert_eq!(TEAM, 2_333_333_400_000);
    assert_eq!(PROJECT + TEAM, GENESIS_SUPPLY);
    // None in the founding term: the treasury pays the validators (docs/REWARDS-PROPOSAL.md, option A).
    assert_eq!(default_inflation(), Decimal::zero());
    assert!(inflation_ok(Decimal::percent(5)));
    assert!(!inflation_ok(Decimal::permille(51)));
    let mut supply = Uint128::new(GENESIS_SUPPLY);
    for _ in 0..3 {
        supply += supply.mul_floor(Decimal::percent(2));
    }
    assert_eq!(supply.u128(), 12_380_760_353_736);
    assert_eq!(PROJECT / 20 / 27 / 4, 4_320_987_777);
    assert_eq!(PROJECT / 20 % 27, 3);
}

#[test]
fn daily_schedule_handles_a_late_genesis_and_february_29() {
    for (genesis, end) in [
        (FOUNDING_START, HANDOVER),
        (1_835_395_200, 1_930_089_600), // 2028-02-29 to 2031-03-01
        (1_861_920_000, 1_956_528_000), // 2029-01-01 to 2032-01-01
        (1_938_427_200, 2_033_121_600), // 2031-06-05 noon, after the handover
    ] {
        let vote = ballot(genesis - 3 * DAY);
        let roster = [(0, 21, true), (7, TEAM - 21, true)];
        let pilot = Schedule::approved(genesis, vote, &roster).unwrap();
        assert_eq!(pilot.end, end);
        assert_eq!(pilot.vested(7, genesis + DAY - 1), Ok(0));
        assert_eq!(pilot.vested(7, genesis + DAY), Ok((TEAM - 21) / u128::from((end - genesis) / DAY)));
        assert!(pilot.vested(7, end - 1).unwrap() < TEAM - 21);
        assert_eq!(pilot.vested(7, end), Ok(TEAM - 21));
        assert_eq!(pilot.vested(0, end), Ok(21));
        assert!(pilot.vested(8, end).is_err());
        assert!(Schedule::approved(genesis, ballot(genesis), &roster).is_err());
        assert!(Schedule::approved(genesis, Ballot { yes: 13, ..vote }, &roster).is_err());
        assert!(Schedule::approved(genesis, vote, &[(1, TEAM - 1, true)]).is_err());
        assert!(Schedule::approved(genesis, vote, &[(1, TEAM, false)]).is_err());
        assert!(Schedule::approved(genesis, vote, &[(1, 21, true), (1, TEAM - 21, true)]).is_err());
    }
}

#[test]
fn an_author_milestone_requires_review_handover_vote_and_public_delivery() {
    let book = Treasury::open(&env(HANDOVER), PROJECT).unwrap();
    let confirmations = seats(1, QUEUED);
    let grants = [author()];
    let action = Action::Programme { field: 0, awards: &grants };
    for bad in [
        Award { reviewer: None, ..author() }, Award { reviewer: Some(0), ..author() },
        Award { reviewed_at: Some(HANDOVER - 1), ..author() }, Award { reviewed_at: Some(HANDOVER + 1), ..author() },
        Award { public_work: false, ..author() }, Award { senator: true, ..author() },
        Award { adult_with_wallet: false, ..author() }, Award { amount: PROJECT / 20 / 27 / 4 + 1, ..author() },
    ] {
        assert!(book.rehearse(&env(READY), motion(1), Action::Programme { field: 0, awards: &[bad] }, &confirmations).is_err());
    }
    let early = Vote { final_vote: ballot(COUNT - 1), ..motion(1) };
    assert!(book.rehearse(&env(READY), early, action, &confirmations).is_err());
    assert!(book.rehearse(&env(READY - 1), motion(1), action, &confirmations).is_err());
    assert!(book.rehearse(&env(READY), motion(1), action, &confirmations[..2]).is_err());
    assert_eq!(book.committed, 0);
    let award = book.rehearse(&env(READY), motion(1), action, &confirmations).unwrap();
    assert_eq!((award.paid, award.reserved, award.committed), (50, 51, 101));
    assert!(award.rehearse(&env(READY), motion(1), action, &confirmations).is_err());
    let posted = Finding::Published { reviewer: 3 };
    let later = env(READY + DAY);
    let fresh = seats(1, READY + DAY).map(|s| Seat { delivery_for: Some(0), ..s });
    assert!(award.complete(&later, 1, 0, posted, &seats(1, READY + DAY)).is_err());
    assert!(award.complete(&later, 1, 0, posted, &confirmations).is_err());
    assert!(award.complete(&later, 1, 0, Finding::Published { reviewer: 0 }, &fresh).is_err());
    let paid = award.complete(&later, 1, 0, posted, &fresh).unwrap();
    assert_eq!((paid.paid, paid.reserved, paid.committed), (101, 0, 101));
    let refused = award.complete(&later, 1, 0, Finding::Struck, &[]).unwrap();
    assert_eq!(refused.paid, 50);
    for closed in [paid, refused] {
        assert!(closed.complete(&later, 1, 0, posted, &fresh).is_err());
    }
}

#[test]
fn cumulative_annual_and_field_limits_include_the_unpaid_balance() {
    let book = Treasury::open(&env(HANDOVER), PROJECT).unwrap();
    let list = [1, 2, 3, 4].map(|member| Award { member, amount: PROJECT / 20 / 27 / 4, ..author() });
    let group = Action::Programme { field: 0, awards: &list };
    let duplicate = [list[0], list[0]];
    assert!(book.rehearse(&env(READY), motion(1), Action::Programme { field: 0, awards: &duplicate }, &seats(1, QUEUED)).is_err());
    let state = book.rehearse(&env(READY), motion(1), group, &seats(1, QUEUED)).unwrap();
    assert!(state.rehearse(&env(READY), motion(2), group, &seats(2, QUEUED)).is_err());
    let big = Vote { first: Some(ballot(COUNT - 44 * DAY)), ..motion(2) };
    let later = env(READY + 7 * DAY);
    let rest = PROJECT / 5 - state.committed;
    assert!(state.rehearse(&later, big, Action::Spend(rest + 1), &seats(2, QUEUED)).is_err());
    let full = state.rehearse(&later, big, Action::Spend(rest), &seats(2, QUEUED)).unwrap();
    assert_eq!(full.committed, PROJECT / 5);
    assert!(full.paid < full.committed);
}

#[test]
fn control_and_large_spends_require_two_votes_and_three_current_seats() {
    let state = Treasury::open(&env(HANDOVER), PROJECT).unwrap();
    let support = seats(1, QUEUED);
    let cap = PROJECT / 20;
    assert!(state.rehearse(&env(READY), motion(1), Action::Spend(cap), &support).is_ok());
    let twice = Vote { first: Some(ballot(COUNT - 44 * DAY)), ..motion(1) };
    let at = QUEUED + 14 * DAY;
    for action in [Action::Control, Action::Spend(cap + 1)] {
        assert!(state.rehearse(&env(at), motion(1), action, &support).is_err());
        let early = Vote { first: Some(ballot(COUNT - 44 * DAY + 1)), ..motion(1) };
        assert!(state.rehearse(&env(at), early, action, &support).is_err());
        assert!(state.rehearse(&env(at - 1), twice, action, &support).is_err());
        for bad in [support[0], Seat { seat: 6, ..support[2] }, Seat { roster: 2, ..support[2] },
            Seat { decision: 3, ..support[2] }, Seat { at: COUNT, ..support[2] }] {
            assert!(state.rehearse(&env(at), twice, action, &[support[0], support[1], bad]).is_err());
        }
        let done = state.rehearse(&env(at), twice, action, &support).unwrap();
        if matches!(action, Action::Control) {
            assert_eq!(done.roster, 2);
            assert!(done.rehearse(&env(at), motion(2), Action::Spend(1), &seats(2, at)).is_err());
        }
    }
}
