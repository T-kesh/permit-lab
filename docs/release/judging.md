# Judging evidence matrix

[Official Rules §5](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/rules) and [Details](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail) checked 24 December 2026. Working product breaks ties. Judges must be able to reproduce claims. These are evidence targets. No scores are self-awarded.

| Criterion | Points | What a judge should verify | Evidence |
| --- | ---: | --- | --- |
| Working product | 30 | Find a failing payment in the Playground, restore the 5 XLM limit and compare both runs. In the separate Testnet recording, distinguish the confirmed payment from the simulated policy denial. | [Signed Playground](https://permitlab.vercel.app/#playground), [npm demo](https://www.npmjs.com/package/permitlab), [60-second walkthrough](../../README.md#60-second-walkthrough), [run signed tests locally](../../README.md#signed-local-execution), [Testnet record](../architecture/authorization-proof.md), [CLI](../cli-packaging.md) |
| Innovation | 25 | Keep the declared 5 XLM budget fixed. Verify that only the 6 XLM wallet admits a payment one stroop above the remaining allowance. Inspect the resulting change in spending. | [Independent specification](../../examples/payment-account/permit.yaml), [regression](screens/regression.png), [correction](screens/resolved.png), [evidence limits](../evidence.md) |
| Market fit | 25 | Decide whether a wallet engineer reviewing a delegated signer could use a saved report to catch an unexpected approval before merging a change. | [Existing alternatives](../research/competitors.md), [review workflow and pilot plan](../research/market-validation.md). Customer demand remains untested. |
| Code quality | 20 | Rebuild from lockfiles. Check how the engine distinguishes a policy denial from a transport failure and how CI handles missing coverage. | [Setup](../../README.md#how-to-run), [checks](validation.md), [CI](../ci.md), [security review](security-review.md), [execution rules](../execution.md) |

The [rehearsal commands](submission.md#rehearsal) compare both directions offline. A regression returns 2 and the correction returns 0. A report checksum cannot authenticate its producer. [Live reference checks](../../README.md#testnet) depend on RPC history and cover confirmed transactions only.
