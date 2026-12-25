# Judging evidence matrix

[Official Rules §5](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/rules) and [Details](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail) checked 24 December 2026. Working product breaks ties. Judges must be able to reproduce claims. These are evidence targets. No scores are self-awarded.

| Criterion | Points | What a judge should verify | Evidence |
| --- | ---: | --- | --- |
| Working product | 30 | Reproduce the signed payment, the simulated policy denial and the controlled local change. | [Setup](../../README.md#how-to-run), [Testnet record](../architecture/authorization-proof.md), [Studio walkthrough](../studio.md), [CLI](../cli-packaging.md) |
| Innovation | 25 | Compare developer-defined expectations with observed authorization and state across two limits. | [Independent specification](../../examples/payment-account/permit.yaml), [regression](screens/regression.png), [correction](screens/resolved.png), [evidence limits](../evidence.md) |
| Market fit | 25 | Assess the release decision for a wallet developer and compare existing tools. | [Competitors](../research/competitors.md), [customer discovery and commercial plan](../research/market-validation.md). No customer interviews or payment commitments claimed. |
| Code quality | 20 | Rebuild from lockfiles and inspect negative tests, error attribution and credential handling. | [Checks](validation.md), [CI](../ci.md), [security review](security-review.md), [scope](../execution.md) |

At each milestone link the tested commit, actual artifact and reproduction command. Mark inaccessible or expired evidence explicitly. Recheck the [entry checklist](../research/hackathon-rules.md) before release.
