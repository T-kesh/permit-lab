# Observing an OpenZeppelin smart account

Phase 0 research, 2026-12-24 UTC. The supported candidate is the [OpenZeppelin multisig smart account example at v0.8.0](https://github.com/OpenZeppelin/stellar-contracts/blob/v0.8.0/examples/multisig-smart-account/account/src/contract.rs) with an Ed25519 external verifier and a spending limit on the Testnet native asset contract. Other wallets can have different signature formats and policy semantics. A C-address alone establishes neither.

## What was verified

Read-only calls to [SDF Testnet RPC](https://soroban-testnet.stellar.org) returned network passphrase `Test SDF Network ; September 2015` and protocol 30. At ledger 6,424,316, a single `getLedgerEntries` response contained all three contract code entries and both shared instances below. SHA-256 over the WASM bytes matched the listed hashes. The instance entries referenced the corresponding hashes. These observations establish artifact availability at that ledger. They do not establish PermitLab execution or future availability.

| Role | Testnet instance | Bytes | Executable SHA-256 |
| --- | --- | ---: | --- |
| Account template | Deploy a fresh instance | 48,273 | `c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1` |
| Spending policy | `CC3CEYQAP6NPNFIYSWL5MVZRCPJZGWX4XO7WDEJOUVGO2FZX5OONYPA5` | 16,506 | `9bc17db0a804d6c82231a268c43bac1413650ea92cac0022e0d0a3b66ddc8189` |
| Ed25519 verifier | `CAAVTMCBXEIBPR64EAASKFXERVPYFZA2JYP5A3BG6PESWEFUJX5IHKN4` | 1,848 | `60e8798db610bdaf3370d39ebda56ee1dc2c15ce1c3a9e28b528bfa24a06b477` |

The [Stellar Smart Account Kit deployment record](https://github.com/stellar/smart-account-kit/blob/main/docs/deployments-stellar-accounts-0.8-2026-10-25.md) documents these public components. Its sample wallets and transactions belong to the upstream team. Never use them as PermitLab evidence. The verifier is the existing deployment retained by the kit, with a different hash from the v0.8.0 rebuild. Check actual hashes before signing. A reset, archival or unexpected upgrade invalidates the corresponding assumption.

## Test fixture and inspection contract

1. Generate fresh Testnet-only keys in memory for fees, administration and spending. Fund the fee payer using Friendbot. Deploy a unique instance with a fresh salt and constructor arguments `[External(verifier, adminPublicKeyBytes)]` and an empty policy map. Check that rule 0 is the administrator's Default rule. Keep the fee payer separate from both sides of the transfer so fees cannot obscure balance checks.
2. As administrator, call `add_context_rule(context_type, name, valid_until, signers, policies)`. Use `CallContract(nativeTokenContract)`, a short name, `None`, one `External(verifier, spenderPublicKeyBytes)` and a map keyed by spending policy address. Its value is the struct `{period_ledgers: u32, spending_limit: i128}`. Both parameters must be positive. The native token uses 10,000,000 stroops per test XLM. Enforce amount bounds before encoding. Use exact integers throughout.
3. Read the returned rule ID. Inspect `get_context_rule(id: u32)` for scope, expiry, signer keys and policies. Verify that actual configuration matches the intended test setup. Treat PermitSpec separately as the independent expectation. On a new two-rule fixture expect IDs 0 and 1. A general inspector cannot infer all IDs from `get_context_rules_count()` because IDs grow independently of the count and removal can leave gaps.
4. Read `get_spending_limit_data(context_rule_id: u32, smart_account: Address)` on the policy. It returns `spending_limit: i128`, `period_ledgers: u32`, `cached_total_spent: i128` and `spending_history: Vec<{amount: i128, ledger_sequence: u32}>`. State is keyed per account and rule. Record pre/post state with ledger numbers and both token balances from `balance(address)`. Query by simulation to avoid sending state reads.
5. For a positive transfer the policy evicts history at or before `currentLedger - period_ledgers` and then evaluates the sum. A read alone can return an older cached total. Exactly reaching the limit is allowed if other constraints pass. Positive transfers over the limit raise contract error 3221. Error 3224 signals history capacity (815 entries). Zero amount skips spending updates. Changing the cap with `set_spending_limit(spending_limit, context_rule, smart_account)` preserves history. Compare clean, equivalent starting states when varying the cap.

These interface claims have high confidence from the pinned [account trait](https://github.com/OpenZeppelin/stellar-contracts/blob/v0.8.0/packages/accounts/src/smart_account/mod.rs), [account implementation](https://github.com/OpenZeppelin/stellar-contracts/blob/v0.8.0/packages/accounts/src/smart_account/storage.rs), [policy entry points](https://github.com/OpenZeppelin/stellar-contracts/blob/v0.8.0/examples/multisig-smart-account/spending-limit-policy/src/contract.rs) and [spending policy implementation](https://github.com/OpenZeppelin/stellar-contracts/blob/v0.8.0/packages/accounts/src/policies/spending_limit.rs), reviewed on the date above. For context see [OpenZeppelin policies](https://docs.openzeppelin.com/stellar-contracts/accounts/policies).

## What each execution mode establishes

| Stage | Observation | Boundary |
| --- | --- | --- |
| Planning | Expected actor, action, amount and outcome | No execution |
| Recording | The token requested an authorization tree | Skips enforcement of account authorization |
| Enforced RPC simulation | A signed invocation ran through authorization against a ledger view | No transaction applied or state committed |
| Local host | A signed invocation ran in a controlled Soroban environment | State belongs to that environment |
| Confirmed Testnet | The submitted envelope has a terminal result and ledger | Interpret the operation, diagnostics and state separately |

Use a direct `transfer(account, recipient, amount)` on the selected token. In recording mode validate the requested account and exact invocation, including subcalls, against the intended operation. Reject unexpected entries. The [RPC method](https://developers.stellar.org/docs/data/apis/rpc/api-reference/methods/simulateTransaction) supports explicit `record` and `enforce`. Raw RPC and JS SDK defaults for `useUpgradedAuth` differ. Preserve the actual credential variant in signing. An AddressV2 host preimage and the account's own signed preimage are separate layers.

Use the rule ID for each context in order. In v0.8.0 the external signer signs the digest of the XDR-encoded account address, host signature payload and rule IDs in an `AuthDigestPreimage`. The signature field holds an `AuthPayload` with `context_rule_ids` and a map from signer to signature bytes. Signing only the fee envelope does not authorize the wallet. Re-simulate with signed entries using enforcement to capture the policy footprint.

For a positive control, confirm a funded transfer and verify its amount against both balances and policy history. For the negative control, keep the same signer and rule and exceed the remaining allowance while retaining ample token balance. Require a policy-specific diagnostic from the pinned policy, including the exact error code and corresponding invocation. A generic authorization error cannot isolate a cap violation. Require unchanged balances and policy state. A simulation denial is evidence about the simulation only. For submitted failures, verify the terminal failed result and causal diagnostics independently. Missing diagnostics or conflicting snapshots leave the cause unresolved.

After [submission](https://developers.stellar.org/docs/data/apis/rpc/api-reference/methods/sendTransaction), reconcile by the actual signed transaction hash using [getTransaction](https://developers.stellar.org/docs/data/apis/rpc/api-reference/methods/getTransaction). Pending, duplicate and unknown responses do not prove inclusion. On timeout stop writes, preserve the hash, inspect sequence and state, and report uncertainty. History is bounded. An unavailable transaction cannot be independently confirmed from that RPC. Exclude reusable signatures and secrets from all logs, snapshots and reports.

For local execution, [Soroban test utilities](https://docs.rs/soroban-sdk/latest/soroban_sdk/struct.Env.html) support registration of real WASM and `set_auths` with signed entries. `mock_all_auths` bypasses the account check. `try_invoke_contract_check_auth` can isolate a signature check but does not exercise a full token transfer. The [test environment](https://developers.stellar.org/docs/build/guides/testing/test-environment) allows controlled ledger changes for window and expiry tests. See [diagnostic interpretation](https://developers.stellar.org/docs/learn/fundamentals/contract-development/errors-and-debugging/errors) for the limits of host error reporting. Confidence is high for these API distinctions and conditional for any specific run until demonstrated.
