# ADR 3 · Observation boundaries

24 December 2026. Keep a single fixture family in scope. The following contract guides implementation. See the [status page](../status.md) for verified features.

| Input | What the adapter may do | How to describe the result |
| --- | --- | --- |
| Contract address | Read executable, rule and policy data through Testnet RPC | Inspection only. Never use it as an execution target |
| Local fixture | Start a trusted local runner with a fixed cap and an ordered list of integer amounts | Signed local execution, with a fresh host per run |
| Testnet fixture | Start the fixed two-payment experiment only with explicit write authorization | One confirmed transfer and one enforced simulation when the experiment succeeds |
| Recorded experiment | Load bounded public observations and check references as available | Historical import, preserving the original method of each observation |

A fixture cap is an execution parameter. It must never default to a value read from the expectation file. The reference cap is 50000000 units. A controlled misconfiguration sets 60000000 units. Keep the original scenarios and expectation digest fixed across both runs.

A named account disables all execution. For an isolated fixture, execution restrictions in the spec can narrow what an operator permits. They cannot authorize a write. The runner executable is a trusted installation path selected by the operator. Never execute a path embedded in a spec or report. Bound file sizes, process runtime and subprocess output. No shell evaluation.

Only the supported payment role and direct transfer action under a 17280-ledger rule with no rule expiration can use these adapters. The Testnet experiment may exercise only the exact ordered pair 20000000 and 30000001. The local host accepts up to 64 positive amounts in one window. Preserve all unsupported coverage as a blocking result.

## Interpreting observations

A successful transfer requires wallet debit, recipient credit and spending increase to match its amount. An enforced policy denial requires error 3221 from the pinned policy and unchanged state. Require continuity across the sequence. Check sufficient balance independently. Invalid actor, stale credential, infrastructure failure and unattributed host error cannot establish policy behavior.

Compare only runs with the same normalized specification, scenario order, executable pins, protocol, execution environment and starting conditions. Report changed fixture configuration and coverage explicitly. Keep scenario names and ordering stable across repeated runs. The network reference checker must be callable without the execution adapter or signing keys.
