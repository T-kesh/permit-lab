# Verify a PermitLab report

The [evidence module](../packages/evidence/index.ts) creates and verifies version 1 JSON reports. Use `createReport(input)` after execution and `verifyReport(text)` before displaying or comparing a file. Both return a promise for a validated report. Verification runs offline using Web Crypto in Node or a secure browser context.

## What the checks mean

| Check | Scope |
| --- | --- |
| Schema and consistency | Reject unknown fields, inconsistent provenance, unsupported executable identities, missing observations and invalid references. Recompute the ordered scenario results. A valid report may still contain FAIL or INCONCLUSIVE outcomes. |
| Artifact integrity | Compare SHA-256 over the normalized specification and over the report body. Anyone can regenerate both hashes. To establish authorship or detect wholesale replacement, compare against a trusted independent source. |
| Local reproduction | Run the same software revision, spec, seed and fixture limit on the local Soroban host. Compare the actual decisions and balance changes. Local fixture identities must match. Testnet runs have fresh keys and addresses. |
| Network references | Keep the [original Testnet capture](architecture/authorization-proof.md). Its separate read-only checker retrieves transaction envelopes and verifies the deployment, signatures and payment. Expired RPC history can prevent verification. The enforced denial was never submitted. Reproducing it requires another signed experiment. |

## Format

| Fields | Meaning |
| --- | --- |
| `format`, `tool`, `commit`, `capturedAt` | `permitlab/1`, `0.1.0`, a lowercase 40-character Git revision and a UTC ISO timestamp. The revision and time are supplied metadata. |
| `origin`, `environment` | Local execution uses `local` for both. A Testnet run uses `testnet` and an imported Testnet experiment uses `recording` with the same Testnet environment. The origin label cannot establish freshness. |
| `spec`, `specHash`, `seed`, `fixtureLimit` | Normalized PermitSpec, its digest, optional local uint32 seed or null and the configured cap. All amounts are decimal integer strings in stroops. The declared limit remains independent of the fixture. Seeded steps must reproduce in order. |
| `run.identity`, `run.steps` | Account, contract and actor identifiers, protocol, pinned executable hashes and one observation per step. Each observation includes amount, decision, error code or null, before and after state, ledger and execution mode. Only confirmed payments carry a transaction hash. |
| `results`, `hash` | Scenario IDs, expectations, verdicts, explanations and applicable observations. The digest covers all fields except the root `hash` itself. |

Use UTF-8 JSON up to 256 KiB. Export with `JSON.stringify(report, null, 2)` or [canonical JSON](../packages/spec/index.ts). PermitLab sorts object keys by UTF-16 code unit, preserves array order, omits insignificant whitespace and hashes the UTF-8 bytes. Digests use lowercase hex. The reader allows indentation and reordered fields but requires standard JavaScript JSON token spellings. Duplicate keys and exponent notation are rejected. Keep private keys, signed requests and credentials out of every artifact.
