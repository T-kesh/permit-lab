# PermitLab threat model

24 December 2026 · Phase 1 design review · [Scope and decisions](../architecture/0001-execution.md)

The first experiment asks whether a newly deployed Testnet smart account enforces a cumulative spending limit. The main risks are signing a different operation and reporting a denial for the wrong reason. Protect the temporary keys, exact transaction intent, fixture isolation, independent developer expectations and integrity of every release decision.

## Review status

| Evidence | What it establishes | Remaining work |
| --- | --- | --- |
| [Read-only inspection](../research/stellar-capabilities.md) | The engineering team recorded Testnet protocol and executable identities at ledger 6,424,316. | Recheck on each run. This observation can become stale. |
| [Identity module](../../scripts/deploy-testnet/identity.mjs), source inspected | Fixed Testnet endpoint and native asset derivation. Functions check passphrase, protocol 30, digest scheme, code hashes and shared instance executables. | Test failure paths and confirm callers enforce these checks before signing and submission, including fresh account verification. |
| [Ignore rules](../../.gitignore), source inspected | Common environment, key, log and scratch paths are excluded. | Inspect staged files, logs, error paths, packages and exported evidence for sensitive data. Other paths can still leak. |

The controls below are requirements. This review has not tested the signer, run a transaction or certified a release. Add findings, fixes and retest references after integration. See [milestone status](../status.md) for current delivery progress.

## Signing and execution boundary

Only a trusted local process may create and use disposable credentials. Treat the specification, network responses, diagnostic events, imported artifacts and pull request code as untrusted. Read access to a contract grants no authority to exercise it. A signed simulation sends authorization material to the RPC provider. Assume a provider can observe or reuse still-valid entries. Limit the exposure to a fresh, narrowly funded Testnet fixture.

| Threat | Required control | Acceptance check |
| --- | --- | --- |
| Credentials leak through errors, logs or evidence | Generate separate fee payer, administrator and spender keys in memory. Use a distinct receiver. Exclude private keys, raw signed envelopes, reusable signatures, seed phrases and API credentials. Export a whitelist of public fields. | Force setup, RPC and signing failures. Inspect logs and artifacts for sensitive inputs and raw request bodies. |
| Unauthorized execution or wrong network | Require explicit Testnet write opt-in. Bind every signature to the Testnet network and intended role. Verify network before signing and sending. Restrict writes to this run's fixture and intended protocol contracts. | Wrong passphrase, unapproved wallet or missing opt-in stops before writes. Importing a report or inspecting a wallet never initiates a write. |
| Unexpected code or policy | Pin the account, verifier, policy, supported credential scheme and Testnet token. Check actual instances, constructor values, signers, rule ID, token context and spending window. Keep observed configuration separate from expectations. | Unsupported code or context stops the run. A supported, deliberately different limit stays visible in regression evidence. |
| Altered invocation or replay | Compare recorded entries and assembled operation against local intent. Check credential variant, address, contract, function, exact arguments, rule IDs, child calls and entry count. Use fresh nonces, short ledger expiry, bounded fees and time bounds. | Reject extra calls, substituted recipients, stale authorizations and unexpected signers before submission. Never retry a recorded authorization under changed intent. |
| RPC outage or uncertain inclusion | Bound read retries and timeouts. Compute and retain the transaction hash locally before sending. On uncertainty stop writes, look up that hash, then reconcile sequence, balances and policy history. | Timeout, duplicate acknowledgement, pending status or missing history cannot trigger blind resubmission or a policy verdict. |

[Stellar simulation modes](https://developers.stellar.org/docs/data/apis/rpc/api-reference/methods/simulateTransaction) distinguish authorization recording from enforcement. [Submission acknowledgement](https://developers.stellar.org/docs/data/apis/rpc/api-reference/methods/sendTransaction) and [ledger inclusion](https://developers.stellar.org/docs/data/apis/rpc/api-reference/methods/getTransaction) are separate observations. Preserve both when available.

## Preventing a false pass

1. Freeze the intended cap, ordering, amounts and outcomes independently of the inspected account. Use positive integer base units, sufficient funds, separate fees and a single active window. Isolate each sequence. Record ledger numbers for reads. Reject ambiguous snapshots near rollover or after another writer intervenes.
2. Require a confirmed transfer with the spending signer, exact opposite balance movements and a matching usage increase. Use the same signer and context for a second payment above the remaining allowance and within the available balance.
3. For this [pinned policy](../research/stellar-capabilities.md), require an attributable limit error (3221) during the intended invocation with signed authorization enforced. A matching number in arbitrary text is insufficient. Exclude wrong signatures, fees, sequence, expiry, resource failures and history capacity. Check both balances, rule and spending history. An enforced simulation cannot demonstrate rollback on chain. Unchanged ledger state after simulation alone proves no policy decision.
4. A demonstrated mismatch or violated invariant is FAIL. Unknown semantics are UNSUPPORTED. Infrastructure or setup failures are ERROR. Unclear cause, stale or missing evidence is INCONCLUSIVE. Only a matching decision and satisfied invariants earn PASS. Any missing required result blocks release.

## Product boundaries after feasibility

| Area | Required controls and rejection tests |
| --- | --- |
| PermitSpec and CLI | Bound input bytes, nesting, aliases, sequence length and generated cases. Reject duplicate keys, unsupported versions, ambiguous numeric syntax, precision loss and signed i128 overflow. Normalize decimal strings with exact integers. Never execute input as code, commands or arbitrary file paths. Follow [OWASP input validation guidance](https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html). |
| Engine and local runner | Keep verdict logic independent of the execution adapter. Exercise real contract authorization in the local host. Reject bypassed authentication as evidence. Compare identical plans, seeds, execution modes, implementation identities and equivalent starting conditions. Report missing cases, weakened evidence and changed configuration explicitly. |
| Evidence verifier | Strictly validate schema, network, provenance and scenario order. Recompute the canonical digest and verdicts. A rewritten report can carry a fresh checksum. Confirm referenced ledger operations independently, including identity, arguments and status. Distinguish expired RPC history from a confirmed failure. Reproduce local runs separately. |
| Studio and public demo | Render imported strings as text. Reject oversized reports and unsafe links. Never fetch endpoints supplied by reports. Keep signing, secret entry and faucet access out of Studio. Bound public read requests. Label imported reports, local execution and live observations distinctly. |
| Optional [Playground](../playground.md) | Accept only bounded decimal amounts, budget and cap. Start a new fixed fixture process with test identities for each run. Restrict serving origin and resources, enforce hosting quotas and keep provider secrets out of the runner. Treat downloads as untrusted evidence until reviewed. |
| Dependencies and CI | Pin reviewed dependencies, lockfiles and actions. Review install scripts and license changes. Give pull requests read-only access, no credentials and local tests only. Restrict live runs to trusted revisions with explicit opt-in. Test fork behavior and inspect uploaded artifacts and job summaries. See [GitHub Actions security guidance](https://docs.github.com/en/actions/reference/security/secure-use). |

## Residual risk and response

A single RPC provider can return incomplete or misleading data. Testnet history can expire and shared deployments can change. A compromised host or dependency can expose transient keys. If credentials may have leaked, retire the fixture immediately, halt publication, inspect affected artifacts and start fresh. Preserve only sanitized observations. If evidence conflicts, suspend the verdict and reconcile against independently retrieved data. Passing scenarios cover the tested implementation, inputs and ledger conditions only.
