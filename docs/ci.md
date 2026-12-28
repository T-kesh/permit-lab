# Permission checks in CI

The [Quality workflow](../.github/workflows/quality.yml) runs on pull requests and pushes to `main`, `feat/**` and `chore/**`. Its release check compares a new local payment run with a recorded, corrected baseline. The separate control check deliberately raises the spending cap and requires the CLI to catch the mismatch.

## What runs

The browser job installs Playwright Chromium and runs the [Studio suite](../tests/e2e/studio.spec.ts) against a local preview. No real network transactions occur. Negative tests isolate RPC failures and protocol drift. The signed local job runs separately.

1. Checkout retains the candidate and its immediate parents without persisting credentials. The baseline step records the source commit and file SHA-256 before running project code.
2. A locked installation and `pnpm check` exercise TypeScript, command integration, evidence verification, build and proof tests.
3. A read-only fixture fetch retrieves the three pinned contract binaries when missing. Cargo builds and tests the locked Rust runner. The [stateful sequence test](../tests/integration/sequence.ts) exercises the signed local host, including generated boundary cases.
4. The CLI verifies the baseline, validates the payment specification and executes the local candidate at the default limit of 50,000,000 stroops. Its report must verify and compare successfully.
5. The control raises the cap to 60,000,000 stroops on a fresh local fixture. After spending 2 XLM, the same signer can now pay 3.0000001 XLM. Both the test and the forward diff must exit 2. The reverse diff must exit 0 and identify `over-by-one` as resolved. Both reports must reference the candidate revision, local execution, expected cap and original specification digest.

Only the deliberate control handles exit 2 as expected. The normal release step fails on **any nonzero exit**. Exit 1 indicates a configuration or execution error, 2 a behavioral mismatch, and 3 incomplete, unsupported or incompatible coverage. Failed setup and unavailable fixtures cannot establish a policy denial.

## Baseline provenance

Compare two distinct reports. Studio flags identical report digests and the CLI returns exit code 3 for a repeated report, even if the filename or JSON formatting changed. Two runs can have identical outcomes and still be valid comparison inputs. Different digests alone cannot establish independent execution or authorship.

| Trigger | Candidate | Source of `examples/regression-demo/corrected.json` |
| --- | --- | --- |
| Pull request | GitHub's merge commit | Exact `pull_request.base.sha`, checked against the merge commit's first parent |
| Push | Pushed commit | The same commit, providing a consistency check within that revision |

The workflow extracts the baseline directly from the Git object and checks the file hash again immediately before the release comparison. A PR edit to the checked-out sample cannot silently replace the base file. The file's own report hash covers its canonical contents. Its embedded commit records the original capture and can predate the commit containing the file. The [checkout action](https://github.com/actions/checkout) and [pull-request event documentation](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#pull_request) describe the history and merge-ref behavior.

A missing base file stops the job. Establish the first baseline in a separately reviewed foundation revision. For a deliberate policy or scenario change, have a reviewer reproduce the new baseline, inspect the changed expectations and evidence, and approve the migration separately. A run with incompatible inputs stays blocked. Never accept an uploaded PR artifact as the next baseline automatically.

## Reproduce a failing check

With the [local runner built](../runners/soroban-local/README.md), run the following command from the repository root. It deliberately exits 2. Running it as an ordinary CI step stops the job.

```sh
node apps/cli/index.ts test examples/payment-account/permit.yaml --fixture-limit 60000000
```

For a comparison without the Rust build, use the saved [corrected](../examples/regression-demo/corrected.json) and [raised](../examples/regression-demo/raised.json) reports after installing the JavaScript dependencies. The first command should exit 2. Run the second separately to see the correction and exit 0.

```sh
node apps/cli/index.ts --json diff examples/regression-demo/corrected.json examples/regression-demo/raised.json
node apps/cli/index.ts --json diff examples/regression-demo/raised.json examples/regression-demo/corrected.json
```

## Reviewing a run

Compare only verified [reports](evidence.md). A changed specification, order, seed, environment, local identity, missing state, unsupported outcome or loss of equivalent evidence prevents a clean comparison. Fixture cap changes are visible. The comparator lists added and removed scenarios, reduced evidence and incomplete verdicts before interpreting compatible behavioral changes. A remaining failure still exits 2 even if it already failed in the baseline.

Open the GitHub Actions job summary for the candidate and baseline revisions, baseline file digest, release status and control status. The workflow requests seven days of retention for the public evidence artifact. It includes the baseline, validation result, candidate, release diff, raised report and both control diffs when available. A failed or skipped check can leave files missing or incomplete. Verify report JSON before interpreting a diff.

The job uses read-only repository permissions and passes no signing credentials to project code. Test execution stays in a local Soroban host. Package installation and the public fixture download require network access on a clean runner. No Testnet signing job or manual write dispatch is configured. The CLI refuses Testnet writes in CI. Use the [operator-controlled Testnet procedure](architecture/authorization-proof.md) on a trusted local machine for new network evidence.

Treat all PR code, workflow edits and generated reports as untrusted. A contributor who can modify the runner or workflow could misrepresent a result. Inspect changes to the checks and dependency locks, require review on protected branches and reproduce important findings independently. A passing check covers the exercised scenarios only.
