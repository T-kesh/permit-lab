# ADR 1 · Prove the authorization path before building the product

24 December 2026. Accepted for the isolated experiment. The public release depends on a successful experiment and owner eligibility confirmation.

## Scope and sequence

A wallet developer wants an automated signer to spend at most 5 test XLM in a window. Can a second payment take the total past that limit? The intended limit and expected outcomes come from the developer. Inspecting today's rule is useful context, but must never set the answer.

1. Check the Testnet passphrase, protocol, WASM and deployed verifier and policy against the [Stellar deployment record](https://github.com/stellar/smart-account-kit/blob/378d53d309494d26ae47520f7768430f6a7bf499/docs/deployments-stellar-accounts-0.8-2026-10-25.md). Use the existing verified code to deploy a fresh OZ v0.8.0 account. Never adopt an upstream rehearsal as a PermitLab run.
2. Create ephemeral Ed25519 keys in memory. Keep a Friendbot-funded fee payer separate from the Default administrator and the spending signer. Fund the account with Testnet native SAC units and restrict the spending signer to the SAC with a spending policy. Use a separate receiving address for balance invariants.
3. Record the required invocation. Check its exact signer, function, arguments and child calls before signing. Enforce the signed authorization, submit the permitted payment once and confirm the transaction. Compare balances and usage. Attempt a correctly signed payment above the remainder but within balance. Require the policy-specific error and unchanged state. Retain only public observations. Never submit on the basis of recording alone.
4. Preserve the ledger and execution mode per step. A signed simulation can demonstrate policy enforcement but cannot establish a failed on-chain transaction. Stop on missing attribution, unexpected identity, expiry, funding, restore requirements or uncertain submission. Reconcile by hash before any new action.
5. After feasibility, reproduce on a Soroban host with real account authentication. Run the same expectations on a deliberately too-high cap and the intended cap. Keep the differing cap visible in the comparison.

## Proposed workspace and ownership

The repository starts empty. Create each package when its phase begins. One integrator controls Git, lockfiles and cross-package changes. Independent agents share a branch with exclusive file ownership because this repository had no base commit for worktrees.

| Workstream | Owner and boundary |
| --- | --- |
| A | Rules agent owns compliance and judging. Market agent owns competitors, validation and naming. Stellar agent owns capability and compatibility notes. |
| B | Integrator owns scripts/deploy-testnet and packages/stellar-adapter. Stellar agent takes contracts/test-fixtures and runners/soroban-local on assignment after research. |
| C | Integrator owns packages/shared, spec, engine, reporting, apps/cli and examples. |
| D | Separate reviewer after the experiment owns packages/evidence, tests/security and docs/security on assignment. |
| E | Studio agent after CLI and CI owns apps/web and docs/design. No signing or secrets in Studio. |
| F | QA agent on assignment owns tests/integration, tests/e2e, workflows and release review. Owner alone submits. |

## Planned version 1 boundaries

- PermitSpec is strict YAML or JSON with version, network, account implementation and reference, roles, token and decimal places, capabilities, limits, expiry, execution restrictions and ordered named cases. Reject duplicate keys, unbounded input and ambiguous amounts. Normalize exact decimal strings to signed i128 range using bigint. Serialize amounts as strings.
- Shared types define Plan, Step, Observation, Report and ExecutionAdapter. The engine calls inspect(target), then execute(step) in order against one isolated fixture per sequence. A step carries id, actor, action, amount and independent expectation. The adapter gets only execution inputs. Observation carries mode, ledger, invocation identity, decision or error, diagnostic source, state deltas and optional confirmed reference. No adapter returns a test verdict.
- Engine checks evidence first. UNSUPPORTED signals an unknown implementation or case. ERROR means a setup or infrastructure failure. INCONCLUSIVE means attribution or data is missing. FAIL means a demonstrated mismatch or broken invariant. PASS requires matching behavior and state. A denial with changed balances fails. Missing required coverage blocks release.
- Evidence v1 binds tool and commit, normalized specification digest, seed, scenario order, environment, fixture, executable identities, observations and verdicts with canonical SHA-256. A checksum allows integrity checks only. Verify network references separately, and report unavailable history. Compare compatible runs only, with coverage changes visible.
- CLI and Studio consume the same schemas and comparison code. Node-only signing stays in the Testnet adapter. Default CI uses a local Soroban host. No secrets on pull requests. CLI exit 0 means success, 1 configuration or execution error, 2 demonstrated regression or mismatch, 3 incomplete coverage.

Changes to these boundaries require a recorded decision, notification to owners and downstream tests. No user keys, Mainnet writes, third-party wallet tests, paid services or public signing backend.
