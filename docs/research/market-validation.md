# Market validation and commercial roadmap

Research reviewed 24 December 2026. Adoption hypotheses updated 28 December 2026.

## The first user and the decision

Consider a wallet engineer reviewing a change to a payment bot’s spending policy. The product owner expects a 5 XLM budget per window. A 2 XLM payment succeeds with either a 5 or 6 XLM limit. The engineer needs a repeatable way to show whether the bot can spend the extra XLM before approving the change.

The [walkthrough](../../README.md#60-second-walkthrough) isolates this decision. The developer commits the [expected outcomes](../../examples/payment-account/permit.yaml) separately from the deployed configuration. After the 2 XLM payment, the next request is one stroop over the remaining budget. The reviewer can see which limit admitted it, check the resulting balances and repeat the comparison from two reports without a signing key.

### Where it fits in an existing workflow

| Existing practice | What a reviewer can add with PermitLab |
| --- | --- |
| Use a wallet SDK or a rule tool such as Policywright to define or inspect the spending policy. | Keep the intended decisions in version control. A mistakenly raised limit leaves the expected denial intact. |
| Use Soroban Rust tests, snapshots or a fuzzer to exercise the contract. | Run a named sequence of signed requests against a supported account and share the expected outcomes, observed policy decisions and spending changes in one report. |
| Maintain a custom integration test and review its logs in a pull request. | Run the [CLI comparison](../ci.md) against a baseline in GitHub Actions, then review the same evidence in Studio. A failure blocks the check and a missing result stays visible. |

The strongest alternative is a team's existing Rust suite plus a signed integration script. If it already gives a second reviewer the same evidence quickly, adopting another tool may add little. The pilot should test that directly. This release covers one OpenZeppelin account implementation, direct payments from a restricted signer and one spending window. Teams requiring other account types or operations would need additional adapter work.

## What the research supports

The [source register](market-sources.md) documents the following signals.

- Agent Card and SpendGuard illustrate payments with limits at different layers [M06–M07]. They demonstrate use cases. Neither team has been approached as a prospect.
- Smart Account Kit documents typed spending policies and changes to signing compatibility [M03]. The x402 issue describes a reported event-interpretation problem [M16]. Both inform a question about where a rejection occurred. They do not measure how often developers face that question.
- Soroban snapshots and Soroban-Fuzzer already support repeatable checks [M09, M13]. Policywright documents rule synthesis and reconciliation [M12]. A team with strong existing tests may find an additional tool redundant.

No interviews, customers, willingness-to-pay observations or adoption data have been recorded. The [alternatives review](competitors.md) defines the benchmark.

| Prospect | Decision to observe | Evidence that would weaken the hypothesis |
| --- | --- | --- |
| Smart account developers and wallet providers | Approve a signer, rule or policy change | Existing integration tests already explain denials and state changes quickly |
| Automated payment and fintech engineers | Distinguish a proxy decision, signer error and contract limit | Their permissions exist exclusively at the API layer |
| Developer infrastructure and protocol engineers | Update a compatible account adapter or SDK | No recurring compatibility work or no supported account model |
| Security and release reviewers | Recheck a permission change from a PR artifact | Reviewers require source-level assurance or a different trust model |

## Validation plan

1. After owner approval, recruit six practitioners across at least three independent teams. Include two wallet engineers, two payment engineers and two reviewers. Record role and toolchain with consent. Never request keys, production data or private repositories.
2. Ask for the last actual permission change. Who reviewed it? How did they test successive transfers? What convinced them a rejection came from the expected policy? What evidence survived the release? Capture the current workflow before showing PermitLab.
3. Compare the team's usual workflow against PermitLab on the same public fixtures. Alternate which tool participants see first. Include a loose limit, a corrected limit and an infrastructure error. Have a second reviewer interpret a saved report without the original operator.
4. Measure setup time, time to a correct decision, mistaken approvals, inconclusive cases correctly recognized, repeats needed and help requested. Record withdrawals and unsuccessful installs. Log tool versions, scenario identifiers, anonymous participant IDs and reasons for failures. Never collect signing material.
5. Proposed decision thresholds for the first six sessions are four unaided correct classifications within 15 minutes, zero mistaken approvals of an outage and two independent teams willing to run a second review on their own fixtures. These targets guide product decisions. Pause release claims on any false approval. If participants see little advantage over snapshots, test a smaller CI reporter before investing in hosting.

### Outreach draft for owner review

> We’re studying how Stellar teams review changes to spending limits and delegated signers. Could you walk us through a recent permission change in a 20-minute call? We can use a public test account, and we won’t ask for credentials or private code. We’re especially interested in how you distinguish a policy rejection from a failed transaction.

No outreach has been sent.

## Proposed commercial path

| Stage | Product and architecture | Decision before investing |
| --- | --- | --- |
| Hackathon | The MIT-licensed release includes versioned specifications and reports, one account implementation, isolated Testnet fixtures, CLI, Studio and CI. | Demonstrate a genuine decision change and have a reviewer reproduce it from a clean installation. |
| First pilots | Keep local execution and verification open source. Test paid integration support for an additional account adapter. | Obtain repeated usage and ask a budget holder what they would fund, how they buy and what approval is needed. |
| Team service | Explore opt-in storage of redacted reports, history, release policies and webhooks. Retain signing locally. Consume the same versioned artifacts through an ingestion API. | Validate a recurring review burden, data retention constraints and a paid pilot before building hosted infrastructure. |
| Broader operations | Consider dedicated support, organization controls, reporting and separately authorized monitoring. Each new adapter needs conformance fixtures and explicit version support. | Require evidence of renewal demand, sustainable support costs and independent security review. |

Timing depends on verified functionality and customer discovery. The [Stellar Community Fund review](community-fund.md) covers a possible future funding route. No funding, affiliation or sponsorship is assumed.
