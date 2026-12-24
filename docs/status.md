# Development status

Started 24 December 2026 at 20:44 UTC, about 119 hours before the published deadline. Internal target 28 December. Reserve 29 December for recovery and owner submission.

| Phase | State | Evidence or next gate |
| --- | --- | --- |
| 0 · Readiness | Verified | [Rules](research/hackathon-rules.md), [competition](research/competitors.md), [market plan](research/market-validation.md), [Stellar](research/stellar-capabilities.md) and [compatibility](research/dependency-compatibility.md) reviewed. Owner eligibility and registration pending. |
| 1 · Authorization feasibility | Verified | [Two Testnet runs](architecture/authorization-proof.md), confirmed payment and signed policy-specific denial in enforced simulation. Local host work in progress. |
| 2 - Engineering foundation | Verified locally | Strict TS, lint, build, workspace and isolated proof tests. [Hosted quality run](https://github.com/T-kesh/permit-lab/actions/runs/51667802033) passed at 04881f6. |
| 3 - PermitSpec | Verified | [Format and examples](spec.md), 42 tests, equivalent YAML and JSON hashes |
| 4 - Adapter | Verified on Testnet | Live inspection and a third signed run through the adapter. Local host integration pending. |
| 5 - Engine | Verified | [Execution rules](execution.md), 44 tests including recorded evidence. Local end-to-end replay pending. |
| 6 - Generation | Verified | Boundary and replay tests passed. Full host replay pending. |
| 7-8 - Comparison and evidence | In progress | Reproduce the configuration mismatch and verify the reports. |
| 9–10 · CLI, SDK and CI | Not started | Install a packed artifact in a clean directory and demonstrate a failing gate |
| 11 · Studio | Not started | Read-only inspector and imported real evidence |
| 12 · Release | Not started | Independent review, clean replay and owner approvals |
| Hosted monitoring and billing | Deferred | Validate demand first |

## Critical path and risks

- 24–25 December. Prove real authorization and lock compatible versions. Testnet resets or archived code can invalidate deployment references. Preflight every run. A generic auth failure is insufficient.
- 25–26 December. Establish schemas and both execution paths. Keep a narrow scope if local Soroban builds are costly. Windows had about 15 GB available at inspection. Monitor the backing disk when building under Ubuntu.
- 26–27 December. Exercise the controlled mismatch, regression gate, report, CLI, CI and Studio in order. Reduce optional scenarios before compromising required evidence. Freeze features on 27 December if feasible.
- 28 December. Replay from a clean clone, review security, accessibility and public artifacts. Record real examples before ledger history expires. Allow time for the owner to submit.
- Eligibility, AI guidance and naming require separate review. No registration, package publication, website deployment, repository visibility change or submission by agents. Use the supplied Git origin for feature branches only.
