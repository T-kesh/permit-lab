# Development status

Started 24 December 2026 at 20:44 UTC, about 119 hours before the published deadline. Internal target 28 December. Reserve 29 December for recovery and owner submission.

| Phase | State | Evidence or next gate |
| --- | --- | --- |
| 0 · Readiness | Verified | [Rules](research/hackathon-rules.md), [competition](research/competitors.md), [market plan](research/market-validation.md), [Stellar](research/stellar-capabilities.md) and [compatibility](research/dependency-compatibility.md) reviewed. Entrant checks are handled privately. |
| 1 · Authorization feasibility | Verified | [Two Testnet runs](architecture/authorization-proof.md), confirmed payment and signed policy-specific denial in enforced simulation. Signed local host verified. |
| 2 - Engineering foundation | Verified locally | Strict TS, lint, build, workspace and isolated proof tests. [Hosted quality run](https://github.com/T-kesh/permit-lab/actions/runs/51667802033) passed at 04881f6. |
| 3 - PermitSpec | Verified | [Format and examples](spec.md), 42 tests, equivalent YAML and JSON hashes |
| 4 - Adapter | Verified on Testnet | Live inspection and a third signed run through the adapter. Windows-to-WSL integration passed. |
| 5 - Engine | Verified | [Execution rules](execution.md), 44 tests including recorded evidence. Local regression verified. |
| 6 - Generation | Verified | Boundary and replay tests passed. Seed 42 verified on host. |
| 7 - Comparison | Verified | Same spec on raised and corrected caps produced a regression (2) and resolution (0). [Hosted tests](https://github.com/T-kesh/permit-lab/actions/runs/51671655969) passed for the engine. |
| 8 - Evidence | Verified | [Evidence](evidence.md) round trips, 26 tests, four real captures. Checksums cannot authenticate a producer. |
| 9 - CLI and SDK | Verified | [Offline tarball install](cli-packaging.md), strict TypeScript consumer and 18 CLI tests passed. Registry publication is outside this release. |
| 10 - CI | Verified | [Signed push gate](https://github.com/T-kesh/permit-lab/actions/runs/51758079626), raised and corrected caps and evidence upload. PR-only base selection has no live PR exercise. |
| 11 · Studio | Verified locally | [Browser workflow](studio.md), 20 tests at seven widths, four genuine reports and a live read of rules 0 and 1 at ledger 6435990. |
| 12 · Release | In progress | [Candidate report](release/report.md), [review](release/security-review.md), clean install, packaged CLI replay and [submission kit](release/submission.md). Owner review of the entry and final submission remain. |
| Public Studio | Verified | [Public demo](https://permitlab.jovialbaton3.chatgpt.site/) from [49a55d2](https://github.com/T-kesh/permit-lab/actions/runs/51789061903). Browser and signed local CI passed. |
| Hosted monitoring and billing | Deferred | Validate demand first |

## Critical path and risks

25 December update. The public Studio uses `49a55d2`. The earlier distribution remains available for CLI and evidence evaluation. Review the [owner checklist](release/submission.md#owner-checklist) and repeat the signed checks on any code change. At 09:00 UTC on 25 December, 107 hours remain until the published deadline. The original schedule follows.

- 24–25 December. Prove real authorization and lock compatible versions. Testnet resets or archived code can invalidate deployment references. Preflight every run. A generic auth failure is insufficient.
- 25–26 December. Establish schemas and both execution paths. Keep a narrow scope if local Soroban builds are costly. Windows had about 15 GB available at inspection. Monitor the backing disk when building under Ubuntu.
- 26–27 December. Exercise the controlled mismatch, regression gate, report, CLI, CI and Studio in order. Reduce optional scenarios before compromising required evidence. Freeze features on 27 December if feasible.
- 28 December. Replay from a clean clone, review security, accessibility and public artifacts. Record real examples before ledger history expires. Allow time for the owner to submit.
- The owner authorized the read-only Studio deployment. Entrant details stay private. Registry publication is deferred. Submission remains an owner action. Use the supplied Git origin for feature branches only.
