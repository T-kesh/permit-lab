# PermitLab release security review

25 December 2026, WAT. Review based on `043719b`, the Studio working tree and the runner lookup correction below. The reviewer also implemented the local runner and packaging, so those portions are self-review. This is an engineering review with local checks. It does not certify deployment security.

## Findings and disposition

Integrator follow-up on 25 December. Revision `db64443` fixed the lookup. The rebuilt package at `99450d6` rejected local execution without a runner and passed the signed sequence with an explicit trusted path. Studio now discloses the RPC read and explorer link, differentiates the local asset and displays the policy period. A Chrome read from the Testnet fixture at ledger 6433012 showed 17280 ledgers. On the published version, anonymous Chrome access returned HTTP 200 with the restrictive content security policy and no-referrer header. The public Inspector completed read-only inspection at ledger 6436084.

| Priority | Finding | Action and verification |
| --- | --- | --- |
| High, fixed in source | The local adapter selected an executable below the caller's working directory. A trusted CLI could therefore launch code supplied by an unrelated checkout. | [Runner selection](../../packages/stellar-adapter/index.ts) now anchors source and compiled paths to the trusted module. Installed CLI and SDK bundles require an explicit trusted runner. The Windows bridge uses the system launcher by absolute path. [Tests](../../packages/stellar-adapter/index.test.ts) cover both build layouts, both bundles and an unknown layout. The Windows bridge passed the signed integration sequence. Rebuild the tarball before distribution. |
| Medium, presentation | At review time the live Inspector displayed a cap without its rolling period. It accepts accounts with different positive window lengths. The same cap can represent materially different permissions. | Show the period in ledgers beside the cap. Keep the notice that the reads are separate and cover only rules 0 and 1. Verify the displayed period against the RPC result. |
| Low, privacy and labeling | Opening reports and editing specs are local. Choosing Inspect sends a public contract address and the client's network request to Stellar Testnet RPC. Following an explorer link discloses the transaction being viewed to the explorer. | Make the RPC disclosure visible before inspection. Distinguish the local seven-decimal test asset from Testnet native XLM in local reports. |
| Release configuration | [The local Studio server](../../scripts/studio.mjs) sets a restrictive content security policy, disables framing and referrers, and serves an explicit file map. A static upload by itself does not set the same HTTP headers. | Configure equivalent headers on the actual host, verify HTTPS and test that only intended assets and RPC requests are permitted before public release. |

## Trust boundaries checked

- **Execution.** The [Testnet helper](../../scripts/deploy-testnet/proof.mjs) creates isolated keys, checks network identity and executable hashes, validates the signed invocation, and distinguishes a confirmed transfer from an enforced simulation. [Submission logic](../../scripts/deploy-testnet/transactions.mjs) logs the transaction hash and polls instead of automatically resending. On an uncertain result, check the transaction, sequence, balances and policy state before retrying. Signed entries are disclosed to the RPC provider during simulation. Never use this process with production credentials.
- **Evidence.** [Report verification](../../packages/evidence/index.ts) bounds input, validates normalized data, checks provenance, recomputes hashes and reruns verdict evaluation. The engine requires the reviewed Testnet decision and mode order, exact local step ledgers, sufficient balance and state continuity. The report validator rejects a claimed 3221 denial that fits the supplied cap. [Comparison](../../packages/reporting/index.ts) checks deterministic local identities. Offline hashes cannot establish who produced a report. Even a successful reference check cannot independently confirm an unsubmitted denial or reconstruct all snapshots.
- **Studio.** [The browser entry point](../../apps/web/main.ts) imports the shared parsers and verifier. It limits file sizes and in-memory report count, escapes interpolated text, and restricts interpolated scenario IDs, transaction hashes and account addresses through schema validation. The [inspector](../../packages/stellar-adapter/inspect.ts) uses a fixed endpoint and unsigned reads. No signing form, user-supplied RPC endpoint, report upload or persistent browser storage was observed in these paths.
- **CLI and CI.** The CLI requires explicit Testnet opt-in and rejects writes in CI. The workflow requests read-only repository access, disables persisted checkout credentials and runs local controls. A pull-request baseline comes from the base revision. Push checks use the candidate's own baseline. Review changes to the workflow, executable code, fixtures and baseline before trusting a result. A trusted runner remains a prerequisite because subprocesses inherit the operator's environment.

## Checks performed

The following local command passed **143 tests**, with zero failures or skips, including CLI dispatch, unsupported identities, RPC timeout handling, replay of saved evidence, policy attribution, report alterations and comparison.

```sh
node --test --test-isolation=none --test-reporter=spec tests/integration/cli.test.ts packages/stellar-adapter/*.test.ts packages/evidence/index.test.ts packages/engine/index.test.ts packages/reporting/index.test.ts scripts/deploy-testnet/*.test.mjs
```

TypeScript `tsc --noEmit`, Biome checks on both edited adapter files and `git diff --check` for those files passed. The real `tests/integration/sequence.ts` run used the locally built binary via WSL. The raised cap produced the expected mismatch. The corrected cap produced a policy denial with unchanged state. Seed 42 passed all four steps. The regression comparison exited 2 and the correction exited 0.

No network calls, live transactions, package installations, public deployment, hosted CI run or browser automation were performed in this review. Browser privacy findings are based on source inspection. Recheck the rebuilt package and deployed browser behavior separately. See the [threat model](../security/threat-model.md) for remaining operational risks.
