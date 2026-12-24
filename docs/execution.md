# How PermitEngine judges a payment

A plan is an ordered list of requests, each with an ID, actor, action and integer amount. The engine keeps the expected decisions private from the adapter. A run always starts in a fresh fixture. The wallet has 100000000 base units, the receiver has 50000000 and the policy records zero spending.

The [specification](spec.md) defines expectations. The [adapter](stellar-adapter.md) returns observations. In a sequence, the next pre-state must equal the preceding post-state. The payer covers transaction fees separately. The local and Testnet networks have different identities.

| Verdict | Required observation |
| --- | --- |
| PASS | The payment decision matches the specific expectation and all relevant balance and spending changes match. |
| FAIL | The decision contradicts the expectation, a state invariant breaks, or an allowed payment exceeds the intended cap. |
| INCONCLUSIVE | Identity, ledger, sequence, state, transaction provenance or policy error attribution is insufficient. |
| ERROR | The adapter threw during setup, transport or execution. |
| UNSUPPORTED | Execution is disabled or the case falls outside the reviewed fixture. No steps execute in an unsupported sequence. |

All steps are required. A failed invariant or missing evidence blocks interpretation of later dependent steps. An approved transfer must debit the wallet, credit the receiver and increase cumulative spending by exactly the amount. A rejection needs a policy-specific diagnostic and no changes in these three quantities. An unrelated exception cannot pass. The engine consumes the attribution provided by a trusted adapter. An arbitrary imported run can make false claims even when internally consistent.

## Current scenario coverage

Supported direct payments by the restricted signer include the two-step cumulative boundary in the recorded Testnet experiment. The only reviewed Testnet payment pair is 2 XLM followed by 3.0000001 XLM. Rules are observed separately through inspection. The administrator's signed installation is a setup control.

The local runner targets multiple consecutive transfers, exact remaining allowance, cumulative overflow, and invariant checks under a controlled cap. See the [development status](status.md) for verification state. The sequence stays within a single 17280-ledger window.

Other tokens, arbitrary operations, revoked or incorrect signers, expiration, privilege changes, window rollover, expired authorizations and replay are outside this release's behavioral coverage. Their absence must remain visible when planning or reporting. Account inspection alone cannot establish any of these outcomes.

## Seeded local boundary cases

The generator accepts an unsigned 32-bit seed and an eligible local specification with a cap between 3 and 50000000 stroops. It replaces the step list with four transfers and records the seed separately in the report. The first payment is at least two stroops and less than the cap. Then attempt one unit over the remainder, pay the exact remainder, and attempt one more unit. Expected decisions in order are allow, deny, allow and deny. The developer's declared cap supplies the expected boundary. The runner receives an independent cap.

The first amount is 2 + (((1664525 * seed + 1013904223) modulo 2^32) modulo (cap - 2)). All other amounts follow from the first. Even a misconfigured policy allowing every payment cannot exhaust the initial balance early. These are bounded examples. No shrinking or exhaustive coverage is claimed.
