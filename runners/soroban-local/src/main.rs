mod authorization;

use authorization::Actor;
use serde::Deserialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use soroban_sdk::{
    contracttype, map,
    testutils::{Address as _, EnvTestConfig, Ledger},
    token, vec, xdr, Address, Env, Error, IntoVal, Map, Symbol, Val, Vec,
};
use std::io::{self, Read};

const PINS: &str = include_str!("../../../contracts/test-fixtures/artifacts.json");
const ACCOUNT: &[u8] = include_bytes!("../../../contracts/test-fixtures/account.wasm");
const VERIFIER: &[u8] = include_bytes!("../../../contracts/test-fixtures/verifier.wasm");
const POLICY: &[u8] = include_bytes!("../../../contracts/test-fixtures/policy.wasm");
const PERIOD: u32 = 17_280;
const START: u32 = 50_000;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Request {
    limit: String,
    amounts: std::vec::Vec<String>,
}

fn amount(text: &str) -> Result<i128, String> {
    let units = text
        .parse::<i128>()
        .map_err(|_| "expected a positive i128 amount")?;
    if units < 1 || units.to_string() != text {
        return Err("amounts must use canonical positive integers".into());
    }
    Ok(units)
}

#[contracttype]
enum Context {
    CallContract(Address),
}

#[contracttype]
struct Params {
    period_ledgers: u32,
    spending_limit: i128,
}

struct Fixture {
    env: Env,
    account: Address,
    recipient: Address,
    token: Address,
    policy: Address,
    spender: Actor,
    identity: Value,
}

impl Fixture {
    fn new(limit: i128) -> Self {
        let pins: Value = serde_json::from_str(PINS).unwrap();
        for (name, wasm) in [
            ("account", ACCOUNT),
            ("policy", POLICY),
            ("verifier", VERIFIER),
        ] {
            assert_eq!(
                format!("{:x}", Sha256::digest(wasm)),
                pins[name],
                "unexpected {name} WASM"
            );
        }
        let env = Env::new_with_config(EnvTestConfig {
            capture_snapshot_at_drop: false,
        });
        env.ledger()
            .set_network_id(Sha256::digest(b"PermitLab isolated local host v1").into());
        env.ledger().set_sequence_number(START);
        let protocol = env.ledger().get().protocol_version;
        assert_eq!(protocol, 30);
        let verifier = env.register(VERIFIER, ());
        let policy = env.register(POLICY, ());
        let admin = Actor::new(&env, &verifier, 0);
        let spender = Actor::new(&env, &verifier, 1);
        let defaults = vec![&env, admin.signer.clone()];
        let account = env.register(ACCOUNT, (defaults, Map::<Address, Val>::new(&env)));
        let recipient = Address::generate(&env);
        let token = env
            .register_stellar_asset_contract_v2(account.clone())
            .address();
        let identity = json!({
            "account": account.to_string().to_string(),
            "recipient": recipient.to_string().to_string(),
            "policy": policy.to_string().to_string(),
            "token": token.to_string().to_string(),
            "verifier": verifier.to_string().to_string(),
            "admin": admin.public_key(), "spender": spender.public_key(),
            "protocol": protocol, "hashes": pins
        });
        // The account itself controls the disposable local asset. Fund both
        // balances using signed Default-rule authorizations before testing.
        for (nonce, receiver, value) in
            [(1, &account, 100_000_000i128), (2, &recipient, 50_000_000)]
        {
            let args = (receiver.clone(), value).into_val(&env);
            env.set_auths(&[admin.sign(&env, &account, &token, "mint", &args, nonce)]);
            env.invoke_contract::<()>(&token, &Symbol::new(&env, "mint"), args);
        }
        let params = Params {
            period_ledgers: PERIOD,
            spending_limit: limit,
        };
        let policies = map![&env, (policy.clone(), params)];
        let args: Vec<Val> = (
            Context::CallContract(token.clone()),
            soroban_sdk::String::from_str(&env, "Payments"),
            None::<u32>,
            vec![&env, spender.signer.clone()],
            policies,
        )
            .into_val(&env);
        env.set_auths(&[admin.sign(&env, &account, &account, "add_context_rule", &args, 3)]);
        let rule = env.invoke_contract::<Map<Symbol, Val>>(
            &account,
            &Symbol::new(&env, "add_context_rule"),
            args,
        );
        let id: u32 = rule.get(Symbol::new(&env, "id")).unwrap().into_val(&env);
        assert_eq!(id, 1);
        Self {
            env,
            account,
            recipient,
            token,
            policy,
            spender,
            identity,
        }
    }

    fn state(&self) -> Value {
        let env = &self.env;
        let token = token::TokenClient::new(env, &self.token);
        let data = env.invoke_contract::<Map<Symbol, Val>>(
            &self.policy,
            &Symbol::new(env, "get_spending_limit_data"),
            (1u32, self.account.clone()).into_val(env),
        );
        let spent: i128 = data
            .get(Symbol::new(env, "cached_total_spent"))
            .unwrap()
            .into_val(env);
        json!({
            "wallet": token.balance(&self.account).to_string(),
            "recipient": token.balance(&self.recipient).to_string(),
            "spent": spent.to_string()
        })
    }

    fn violations(&self) -> usize {
        let xdr::ScAddress::Contract(id) = (&self.policy).into() else {
            unreachable!()
        };
        self.env
            .host()
            .get_diagnostic_events()
            .unwrap()
            .0
            .iter()
            .filter(|entry| {
                let event = &entry.event;
                let xdr::ContractEventBody::V0(body) = &event.body;
                event.contract_id.as_ref() == Some(&id)
                    && body.topics.as_slice()
                        == [
                            xdr::ScVal::Symbol("error".try_into().unwrap()),
                            xdr::ScVal::Error(xdr::ScError::Contract(3221)),
                        ]
            })
            .count()
    }

    fn transfer(&self, step: u32, units: i128) -> Result<Value, String> {
        let env = &self.env;
        env.ledger().set_sequence_number(START + step);
        let before = self.state();
        if units > before["wallet"].as_str().unwrap().parse::<i128>().unwrap() {
            return Err(format!("step {step} exceeds the local wallet balance"));
        }
        let args = (self.account.clone(), self.recipient.clone(), units).into_val(env);
        let signed = self.spender.sign(
            env,
            &self.account,
            &self.token,
            "transfer",
            &args,
            3 + i64::from(step),
        );
        env.set_auths(&[signed]);
        let previous = self.violations();
        let result =
            env.try_invoke_contract::<(), Error>(&self.token, &Symbol::new(env, "transfer"), args);
        let (observed, code) = match result {
            Ok(Ok(())) => ("allow", None),
            Err(_) if self.violations() > previous => ("deny", Some(3221u32)),
            _ => {
                return Err(format!(
                    "step {step} returned an unattributed failure: {result:?}"
                ))
            }
        };
        Ok(json!({
            "amount": units.to_string(), "observed": observed, "code": code,
            "before": before, "after": self.state(), "ledger": env.ledger().sequence()
        }))
    }
}

fn run(input: &[u8]) -> Result<Value, String> {
    if input.len() > 8192 {
        return Err("request exceeds 8192 bytes".into());
    }
    let request: Request = serde_json::from_slice(input).map_err(|e| e.to_string())?;
    if !(1..=64).contains(&request.amounts.len()) {
        return Err("expected between 1 and 64 transfers".into());
    }
    let amounts = request
        .amounts
        .iter()
        .map(|a| amount(a))
        .collect::<Result<std::vec::Vec<_>, _>>()?;
    let fixture = Fixture::new(amount(&request.limit)?);
    let mut steps = std::vec::Vec::new();
    for (index, units) in amounts.into_iter().enumerate() {
        steps.push(fixture.transfer(index as u32 + 1, units)?);
    }
    Ok(json!({"identity":fixture.identity, "steps":steps}))
}

fn main() -> Result<(), String> {
    let mut input = std::vec::Vec::new();
    io::stdin()
        .take(8193)
        .read_to_end(&mut input)
        .map_err(|e| e.to_string())?;
    println!("{}", run(&input)?);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cumulative_denial_rolls_back_and_preserves_exact_allowance() {
        let output =
            run(br#"{"limit":"50000000","amounts":["20000000","30000001","30000000","1"]}"#)
                .unwrap();
        let steps = &output["steps"];
        assert_eq!(steps[0]["observed"], "allow");
        assert_eq!(
            steps[0]["after"],
            json!({"wallet":"80000000","recipient":"70000000","spent":"20000000"})
        );
        assert_eq!(steps[1]["code"], 3221);
        assert_eq!(steps[1]["after"], steps[0]["after"]);
        assert_eq!(
            steps[2]["after"],
            json!({"wallet":"50000000","recipient":"100000000","spent":"50000000"})
        );
        assert_eq!(steps[3]["observed"], "deny");
        assert_eq!(steps[3]["after"], steps[2]["after"]);
    }

    #[test]
    fn higher_fixture_limit_changes_actual_behavior() {
        let output = run(br#"{"limit":"60000000","amounts":["20000000","30000001"]}"#).unwrap();
        assert_eq!(output["steps"][1]["observed"], "allow");
        assert_eq!(output["steps"][1]["after"]["spent"], "50000001");
    }

    #[test]
    fn unrelated_errors_are_never_evidence_of_a_denial() {
        let mut fixture = Fixture::new(1);
        assert_eq!(fixture.transfer(1, 2).unwrap()["code"], 3221);
        fixture.spender.rule = 0;
        assert!(fixture.transfer(2, 2).unwrap_err().contains("unattributed"));
        assert!(fixture
            .transfer(3, 100_000_001)
            .unwrap_err()
            .contains("balance"));
    }

    #[test]
    fn malformed_inputs_are_rejected_before_setup() {
        for input in [
            r#"{"limit":"1","amounts":[]}"#,
            r#"{"limit":"1","amounts":["01"]}"#,
            r#"{"limit":"1","amounts":["170141183460469231731687303715884105728"]}"#,
            r#"{"limit":"1","amounts":["1"],"network":"mainnet"}"#,
            r#"{"limit":"1","amounts":[1]}"#,
        ] {
            assert!(run(input.as_bytes()).is_err());
        }
    }
}
