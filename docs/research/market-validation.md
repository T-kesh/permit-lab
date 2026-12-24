# Market validation and commercial roadmap

2026-12-24 · Phase 0 · Research and hypotheses only

## Who might adopt this first?

Start with engineers maintaining a Stellar wallet or automated payment account that has a restricted signer. A concrete decision comes up when a new rule, policy build or SDK changes how that signer can spend. Can the reviewer reproduce the allowed payment, identify why the next one was denied, and compare the same scenario across releases?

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
3. After the feasibility gate and CLI installation checks pass, compare the team's usual workflow against PermitLab on the same public fixtures. Alternate which tool participants see first. Include a loose limit, a corrected limit and an infrastructure error. Have a second reviewer interpret a saved report without the original operator.
4. Measure setup time, time to a correct decision, mistaken approvals, inconclusive cases correctly recognized, repeats needed and help requested. Record withdrawals and unsuccessful installs. Log tool versions, scenario identifiers, anonymous participant IDs and reasons for failures. Never collect signing material.
5. Proposed decision thresholds for the first six sessions are four unaided correct classifications within 15 minutes, zero mistaken approvals of an outage and two independent teams willing to run a second review on their own fixtures. These are targets for deciding what to build next, not estimates of market size. Pause release claims on any false approval. If participants see little advantage over snapshots, test a smaller CI reporter before investing in hosting.

### Outreach draft for owner review

> We’re studying how Stellar teams review changes to spending limits and delegated signers. Could you walk us through a recent permission change in a 20-minute call? We can use a public test account, and we won’t ask for credentials or private code. We’re especially interested in how you distinguish a policy rejection from a failed transaction.

No outreach has been sent.

## Proposed commercial path

| Stage | Product and architecture | Decision before investing |
| --- | --- | --- |
| Hackathon | Target a local, inspectable core with versioned specifications and reports, one account implementation, isolated Testnet fixtures, CLI, Studio and CI. | Demonstrate a genuine decision change and have a reviewer reproduce it from a clean installation. |
| First pilots | Keep local execution and independent verification open source under an owner-approved license. Test paid integration support for an additional account adapter. | Obtain repeated usage and ask a budget holder what they would fund, how they buy and what approval is needed. |
| Team service | Explore opt-in storage of redacted reports, history, release policies and webhooks. Retain signing locally. Consume the same versioned artifacts through an ingestion API. | Validate a recurring review burden, data retention constraints and a paid pilot before building hosted infrastructure. |
| Broader operations | Consider dedicated support, organization controls, reporting and separately authorized monitoring. Each new adapter needs conformance fixtures and explicit version support. | Require evidence of renewal demand, sustainable support costs and independent security review. |

Timing depends on verified functionality and customer discovery. Funding research, including any Stellar Community Fund opportunity, follows the core technical gates. No funding, affiliation or sponsorship is assumed.
