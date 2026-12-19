//! Replay Node's synthetic instantiate messages through the actual five contract entry points.
//! These checks cover smart-query serialization. No bank, operator, RPC or chain is involved.
use cosmwasm_std::{
    testing::{mock_dependencies, mock_env, mock_info},
    Addr, Timestamp,
};
use serde_json::Value;

fn replay(data: &str) -> Value {
    let mut fixture: Value = serde_json::from_str(data).unwrap();
    let mut env = mock_env();
    env.block.chain_id = fixture["chainId"].as_str().unwrap().to_string();
    let info = mock_info(fixture["founder"].as_str().unwrap(), &[]);
    let genesis = fixture["genesis"].as_u64().unwrap();
    let at = fixture["at"].as_u64().unwrap();
    let contracts = fixture["contracts"].as_array_mut().unwrap();
    assert_eq!(contracts.len(), 5);
    for contract in contracts {
        env.contract.address = Addr::unchecked(contract["address"].as_str().unwrap());
        env.block.time = Timestamp::from_seconds(genesis);
        let mut deps = mock_dependencies();
        macro_rules! read {
            ($module:ident) => {{
                let msg = serde_json::from_value(contract["init"].clone()).unwrap();
                $module::instantiate(deps.as_mut(), env.clone(), info.clone(), msg).unwrap();
                env.block.time = Timestamp::from_seconds(at);
                let reads = contract["reads"].as_array_mut().unwrap();
                assert!(!reads.is_empty());
                for pair in reads {
                    let query = serde_json::from_value(pair["query"].clone()).unwrap();
                    let raw = $module::query(deps.as_ref(), env.clone(), query).unwrap();
                    pair["answer"] = serde_json::from_slice::<Value>(raw.as_slice()).unwrap();
                }
            }};
        }
        match contract["name"].as_str().unwrap() {
            "dao_timelock" => read!(dao_timelock),
            "dao_members" => read!(dao_members),
            "dao_assembly" => read!(dao_assembly),
            "dukat_vesting" => read!(dukat_vesting),
            "dukat_token" => read!(dukat_token),
            _ => panic!("unknown contract"),
        }
    }
    fixture
}

#[test]
fn javascript_reader_uses_real_query_responses() {
    for data in [include_str!("../fixtures/regular.json"), include_str!("../fixtures/minute.json")] {
        assert_eq!(replay(data), serde_json::from_str::<Value>(data).unwrap());
    }
}
