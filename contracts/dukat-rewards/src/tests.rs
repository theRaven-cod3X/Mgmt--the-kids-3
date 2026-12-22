use super::*;
use cosmwasm_std::testing::{mock_dependencies, mock_env, mock_info, MockApi, MockQuerier, MockStorage};
use cosmwasm_std::{coins, CosmosMsg, OwnedDeps, Timestamp};

const DENOM: &str = "factory/token/udukat";
const DUKT: u128 = 1_000_000;
const YEAR: u64 = 365 * 86_400;
type Deps_ = OwnedDeps<MockStorage, MockApi, MockQuerier>;

fn setup(budget: u128) -> (Deps_, Env) {
    let mut deps = mock_dependencies();
    let env = mock_env();
    let msg = InstantiateMsg { timelock: "timelock".into(), denom: DENOM.into(), members: None, apr: None, yearly_budget: Uint128::new(budget), rehearsal: false };
    instantiate(deps.as_mut(), env.clone(), mock_info("founder", &[]), msg).unwrap();
    (deps, env)
}
fn run(deps: &mut Deps_, env: &Env, who: &str, funds: u128, msg: ExecuteMsg) -> StdResult<Response> {
    let f = if funds == 0 { vec![] } else { coins(funds, DENOM) };
    execute(deps.as_mut(), env.clone(), mock_info(who, &f), msg)
}
fn later(env: &Env, secs: u64) -> Env {
    let mut e = env.clone();
    e.block.time = Timestamp::from_seconds(env.block.time.seconds() + secs);
    e
}
fn paid(res: &Response) -> u128 {
    res.messages
        .iter()
        .map(|m| match &m.msg {
            CosmosMsg::Bank(BankMsg::Send { amount, .. }) => amount[0].amount.u128(),
            _ => 0,
        })
        .sum()
}
fn state(deps: &Deps_, env: &Env) -> StateResponse {
    cosmwasm_std::from_json(query(deps.as_ref(), env.clone(), QueryMsg::State {}).unwrap()).unwrap()
}
fn operator(deps: &mut Deps_, env: &Env, name: &str, bond: u128) {
    run(deps, env, "timelock", 0, ExecuteMsg::GrantLicence { operator: name.into() }).unwrap();
    run(deps, env, name, bond, ExecuteMsg::Bond { operator: name.into() }).unwrap();
}

#[test]
fn five_percent_a_year_from_the_reserve() {
    let (mut deps, env) = setup(1_000_000 * DUKT);
    run(&mut deps, &env, "timelock", 100_000 * DUKT, ExecuteMsg::Fund { pool: Pool::Reserve }).unwrap();
    operator(&mut deps, &env, "val1", 10_000 * DUKT);
    let res = run(&mut deps, &later(&env, YEAR), "val1", 0, ExecuteMsg::Claim { operator: "val1".into() }).unwrap();
    assert_eq!(paid(&res), 500 * DUKT);
    let s = state(&deps, &later(&env, YEAR));
    assert_eq!(s.reserve.u128(), 99_500 * DUKT);
    assert_eq!(s.yearly_need.u128(), 500 * DUKT);
    assert_eq!(s.runway_years, Some(199));
}

#[test]
fn an_operator_bonds_its_own_thousand_first_and_keeps_at_most_ten_percent() {
    let (mut deps, env) = setup(1_000_000 * DUKT);
    run(&mut deps, &env, "anyone", 100_000 * DUKT, ExecuteMsg::Fund { pool: Pool::Reserve }).unwrap();
    run(&mut deps, &env, "timelock", 0, ExecuteMsg::GrantLicence { operator: "val1".into() }).unwrap();
    assert!(run(&mut deps, &env, "member", 5_000 * DUKT, ExecuteMsg::Bond { operator: "val1".into() }).is_err(), "no self-bond yet");
    assert!(run(&mut deps, &env, "val1", 999 * DUKT, ExecuteMsg::Bond { operator: "val1".into() }).is_err(), "under 1,000");
    run(&mut deps, &env, "val1", 1_000 * DUKT, ExecuteMsg::Bond { operator: "val1".into() }).unwrap();
    run(&mut deps, &env, "member", 10_000 * DUKT, ExecuteMsg::Bond { operator: "val1".into() }).unwrap();
    assert!(run(&mut deps, &env, "val1", 0, ExecuteMsg::SetCommission { rate: Decimal::percent(11) }).is_err());
    let e = later(&env, YEAR);
    let res = run(&mut deps, &e, "member", 0, ExecuteMsg::Claim { operator: "val1".into() }).unwrap();
    assert_eq!(paid(&res), 450 * DUKT, "500 earned, 10% to the operator");
    let res = run(&mut deps, &e, "val1", 0, ExecuteMsg::Claim { operator: "val1".into() }).unwrap();
    assert_eq!(paid(&res), 50 * DUKT + 50 * DUKT, "its own 5% plus the commission");
}

#[test]
fn what_the_reserve_or_budget_cannot_pay_stays_owed() {
    let (mut deps, env) = setup(200 * DUKT);
    run(&mut deps, &env, "timelock", 100 * DUKT, ExecuteMsg::Fund { pool: Pool::Reserve }).unwrap();
    operator(&mut deps, &env, "val1", 10_000 * DUKT);
    let e = later(&env, YEAR - 1);
    assert_eq!(paid(&run(&mut deps, &e, "val1", 0, ExecuteMsg::Claim { operator: "val1".into() }).unwrap()), 100 * DUKT, "the reserve runs dry");
    assert!(run(&mut deps, &e, "val1", 0, ExecuteMsg::Claim { operator: "val1".into() }).is_err());
    run(&mut deps, &e, "timelock", 10_000 * DUKT, ExecuteMsg::Fund { pool: Pool::Reserve }).unwrap();
    assert_eq!(paid(&run(&mut deps, &e, "val1", 0, ExecuteMsg::Claim { operator: "val1".into() }).unwrap()), 100 * DUKT, "the yearly budget of 200");
    let next = later(&env, YEAR + 10);
    let res = run(&mut deps, &next, "val1", 0, ExecuteMsg::Claim { operator: "val1".into() }).unwrap();
    assert_eq!(paid(&res), 200 * DUKT, "a new year, a new budget: the 300 still owed, up to 200");
}

#[test]
fn equal_weight_from_four_operators() {
    let (mut deps, env) = setup(0);
    for v in ["val1", "val2", "val3", "val4"] {
        operator(&mut deps, &env, v, 1_000 * DUKT);
    }
    assert_eq!(state(&deps, &env).active_operators, 4);
    // 1,500 of 4,500 is a third: refused. 1,400 of 4,400 is fine.
    assert!(run(&mut deps, &env, "member", 500 * DUKT, ExecuteMsg::Bond { operator: "val1".into() }).is_err());
    run(&mut deps, &env, "member", 400 * DUKT, ExecuteMsg::Bond { operator: "val1".into() }).unwrap();
}

#[test]
fn a_lie_costs_five_percent_and_the_licence_for_good() {
    let (mut deps, env) = setup(1_000_000 * DUKT);
    run(&mut deps, &env, "timelock", 1_000 * DUKT, ExecuteMsg::Fund { pool: Pool::Reserve }).unwrap();
    operator(&mut deps, &env, "val1", 2_000 * DUKT);
    run(&mut deps, &env, "member", 10_000 * DUKT, ExecuteMsg::Bond { operator: "val1".into() }).unwrap();
    run(&mut deps, &env, "member", 0, ExecuteMsg::Unbond { operator: "val1".into(), amount: Uint128::new(2_000 * DUKT) }).unwrap();
    assert!(run(&mut deps, &env, "timelock", 0, ExecuteMsg::Slash { operator: "val1".into(), fraction: Decimal::percent(6), revoke: true }).is_err());
    assert!(run(&mut deps, &env, "val1", 0, ExecuteMsg::Slash { operator: "val1".into(), fraction: Decimal::percent(5), revoke: true }).is_err());
    let day10 = later(&env, 10 * 86_400);
    run(&mut deps, &day10, "timelock", 0, ExecuteMsg::Slash { operator: "val1".into(), fraction: Decimal::percent(5), revoke: true }).unwrap();
    let bond_at = |deps: &Deps_, e: &Env| -> BondResponse {
        cosmwasm_std::from_json(query(deps.as_ref(), e.clone(), QueryMsg::Bond { operator: "val1".into(), delegator: "member".into() }).unwrap()).unwrap()
    };
    let before = bond_at(&deps, &day10);
    assert_eq!(before.tokens.u128(), 7_600 * DUKT);
    // ten days on 8,000 at 5% a year, before the slash
    assert_eq!(before.pending.u128(), Uint128::new(8_000 * DUKT).mul_floor(Decimal::from_ratio(5u128 * 10, 100u128 * 365)).u128());
    // (2,000 + 8,000 bonded + 2,000 still unbonding) × 5% back to the reserve.
    assert_eq!(state(&deps, &day10).reserve.u128(), 1_000 * DUKT + 600 * DUKT);
    let w = later(&env, YEAR);
    assert_eq!(paid(&run(&mut deps, &w, "member", 0, ExecuteMsg::Withdraw {}).unwrap()), 1_900 * DUKT);
    assert_eq!(bond_at(&deps, &w).pending, before.pending, "a revoked operator earns nothing more");
    assert!(run(&mut deps, &w, "timelock", 0, ExecuteMsg::GrantLicence { operator: "val1".into() }).is_err(), "gone for good");
}

#[test]
fn jail_stops_the_rewards_until_the_operator_comes_back() {
    let (mut deps, env) = setup(1_000_000 * DUKT);
    run(&mut deps, &env, "timelock", 10_000 * DUKT, ExecuteMsg::Fund { pool: Pool::Reserve }).unwrap();
    operator(&mut deps, &env, "val1", 10_000 * DUKT);
    run(&mut deps, &env, "timelock", 0, ExecuteMsg::Jail { operator: "val1".into(), days: 73 }).unwrap();
    let out = later(&env, 73 * 86_400);
    assert!(run(&mut deps, &later(&env, 86_400), "val1", 0, ExecuteMsg::Unjail {}).is_err());
    run(&mut deps, &out, "val1", 0, ExecuteMsg::Unjail {}).unwrap();
    let res = run(&mut deps, &later(&env, YEAR), "val1", 0, ExecuteMsg::Claim { operator: "val1".into() }).unwrap();
    assert_eq!(paid(&res), 400 * DUKT, "292 of 365 days");
}

#[test]
fn training_work_is_paid_only_when_independent_trainers_agree() {
    let (mut deps, env) = setup(0);
    let spec = "a".repeat(64);
    let good = "b".repeat(64);
    let task = |reward: u128| ExecuteMsg::PostTask { id: "lesson-1".into(), reward: Uint128::new(reward), spec_hash: spec.clone(), auditor: "auditor".into(), trainers_needed: 2 };
    assert!(run(&mut deps, &env, "timelock", 0, task(90 * DUKT)).is_err(), "the pool is empty");
    run(&mut deps, &env, "timelock", 100 * DUKT, ExecuteMsg::Fund { pool: Pool::Contributors }).unwrap();
    assert!(run(&mut deps, &env, "someone", 0, task(90 * DUKT)).is_err(), "only the timelock posts");
    run(&mut deps, &env, "timelock", 0, task(90 * DUKT)).unwrap();
    assert!(run(&mut deps, &env, "timelock", 0, ExecuteMsg::PostTask { id: "lesson-2".into(), reward: Uint128::new(20 * DUKT), spec_hash: spec.clone(), auditor: "auditor".into(), trainers_needed: 2 }).is_err(), "90 + 20 > 100");
    assert!(run(&mut deps, &env, "auditor", 0, ExecuteMsg::SubmitWork { id: "lesson-1".into(), result_hash: good.clone() }).is_err());
    for t in ["t1", "t2", "t3"] {
        run(&mut deps, &env, t, 0, ExecuteMsg::SubmitWork { id: "lesson-1".into(), result_hash: if t == "t3" { "c".repeat(64) } else { good.clone() } }).unwrap();
    }
    assert!(run(&mut deps, &env, "t1", 0, ExecuteMsg::SubmitWork { id: "lesson-1".into(), result_hash: good.clone() }).is_err(), "once each");
    assert!(run(&mut deps, &env, "auditor", 0, ExecuteMsg::AcceptTask { id: "lesson-1".into(), result_hash: "c".repeat(64) }).is_err(), "one trainer alone");
    assert!(run(&mut deps, &env, "t1", 0, ExecuteMsg::AcceptTask { id: "lesson-1".into(), result_hash: good.clone() }).is_err());
    let res = run(&mut deps, &env, "auditor", 0, ExecuteMsg::AcceptTask { id: "lesson-1".into(), result_hash: good.clone() }).unwrap();
    assert_eq!(res.messages.len(), 2);
    assert_eq!(paid(&res), 90 * DUKT);
    let s = state(&deps, &env);
    assert_eq!((s.contributors.u128(), s.promised.u128()), (10 * DUKT, 0));
    assert!(run(&mut deps, &env, "auditor", 0, ExecuteMsg::AcceptTask { id: "lesson-1".into(), result_hash: good }).is_err());
}

#[test]
fn only_the_timelock_steers_and_never_above_five_percent() {
    let (mut deps, env) = setup(0);
    assert!(run(&mut deps, &env, "val1", 0, ExecuteMsg::GrantLicence { operator: "val1".into() }).is_err());
    assert!(run(&mut deps, &env, "timelock", 0, ExecuteMsg::SetApr { apr: Decimal::percent(6) }).is_err());
    assert!(run(&mut deps, &env, "member", 0, ExecuteMsg::SetApr { apr: Decimal::percent(1) }).is_err());
    run(&mut deps, &env, "timelock", 0, ExecuteMsg::SetApr { apr: Decimal::percent(4) }).unwrap();
    assert!(run(&mut deps, &env, "timelock", 5, ExecuteMsg::SetYearlyBudget { amount: Uint128::new(1) }).is_err(), "no stray coins");
    assert!(run(&mut deps, &env, "timelock", 0, ExecuteMsg::Fund { pool: Pool::Reserve }).is_err(), "funding needs coins");
    let bad = InstantiateMsg { timelock: "timelock".into(), denom: DENOM.into(), members: None, apr: Some(Decimal::percent(7)), yearly_budget: Uint128::zero(), rehearsal: false };
    assert!(instantiate(mock_dependencies().as_mut(), env.clone(), mock_info("f", &[]), bad).is_err());
    let mut mainnet = env;
    mainnet.block.chain_id = "neutron-1".into();
    let rehearsal = InstantiateMsg { timelock: "timelock".into(), denom: DENOM.into(), members: None, apr: None, yearly_budget: Uint128::zero(), rehearsal: true };
    assert!(instantiate(mock_dependencies().as_mut(), mainnet, mock_info("f", &[]), rehearsal).is_err());
}
