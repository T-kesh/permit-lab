# Development status

Updated 30 December 2026. The working product covers signed payments by a restricted signer in one spending window. See the [release checks](release/validation.md) for test scope and the [entry checklist](release/submission.md#owner-checklist) for outstanding owner actions.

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
| 9 - CLI and SDK | Verified | [GitHub Release](https://github.com/T-kesh/permit-lab/releases/tag/v0.1.0), [offline installation](cli-packaging.md), TypeScript SDK, fresh-cache demo and diagnostics. |
| 10 - CI | Verified | [Pull request checks](https://github.com/T-kesh/permit-lab/actions/runs/52656607955) and [signed push gate](https://github.com/T-kesh/permit-lab/actions/runs/51758079626) exercise release comparison and evidence upload. |
| 11 · Studio | Verified | [Browser workflow](studio.md), 44 browser tests including the walkthrough, in-browser draft checks, the CLI handoff, import and export, and reflow at seven widths. |
| 12 · Release | Verified on GitHub | [Release report](release/report.md), [review](release/security-review.md), [hosted checks](https://github.com/T-kesh/permit-lab/actions/runs/52630282172) and [submission kit](release/submission.md). Owner review of the entry and final submission remain. |
| npm registry | Verified | [permitlab@0.1.1](https://www.npmjs.com/package/permitlab/v/0.1.1) from [319120f](https://github.com/T-kesh/permit-lab/commit/319120fd3d5f5c7a6785cbc9677cc1fae1685063). The public archive matched the release checksum. Clean Windows and Linux installs passed. See [verification](release/validation.md). |
| Public Studio | Verified | [Studio on Vercel](https://permitlab.vercel.app/) supports anonymous access. The in-app guide changes require a separate production check after merge. |
| Hosted monitoring and billing | Deferred | Validate demand first |
| [Playground](playground.md) | Verified on Vercel | A signed-out browser ran [signed tests](https://permitlab.vercel.app/#playground) at [f984439](https://github.com/T-kesh/permit-lab/commit/f9844391cc46c874acc918a90001b54ff8a34694). The service uses an isolated account. |

## Remaining work and limitations

- Open the public demo and source from the signed-in submission preview. The [extended deadline](research/hackathon-rules.md#clock-and-ownership) is 1 January 2027 at 18:00 WAT. The owner reviews the entry and retains the DoraHacks receipt. Registration alone does not submit the BUIDL.
- Recheck [confirmed transactions](../README.md#testnet) while Testnet history is available. Report digests establish internal consistency. Simulation and historical state claims remain dependent on the recorded evidence.
- For the packaged demo use the [release instructions](cli-packaging.md). Fresh signed CLI tests need a separate runner. The hosted Playground provides its own. Broader account support is deferred.
- Keep customer research separate from implementation evidence. The [market validation plan](research/market-validation.md) has no confirmed customer interviews or purchase commitments.
