# PermitLab CLI and TypeScript SDK

Check a spending rule against signed Stellar payment recordings. Use Node 24.12 or later within Node 24. The [browser walkthrough](https://permitlab.jovialbaton3.chatgpt.site/#demo) works without an installation.

## Run the demo

```sh
npx --yes https://github.com/T-kesh/permit-lab/releases/download/v0.1.0/permitlab-cli-0.1.0.tgz demo
```

After download, the demo verifies the bundled recordings offline. The original 5 XLM rule fails against a wallet configured for 6 XLM. Restoring the limit fixes the test. The first comparison returns 2 and the second returns 0. The demo succeeds only if it reproduces both outcomes. Use `demo --json` for structured output.

## Install from GitHub Releases

Download the CLI tarball and checksum file from [v0.1.0](https://github.com/T-kesh/permit-lab/releases/tag/v0.1.0). Check the SHA-256 digest against the release before installation. Run these commands in a Node project with the tarball in your current directory. In Windows PowerShell use `npm.cmd` for `npm` and `npx.cmd` for `npx`.

```sh
npm install --offline --ignore-scripts ./permitlab-cli-0.1.0.tgz
npm exec --offline -- permitlab demo
npm exec --offline -- permitlab doctor --json
npm exec --offline -- permitlab init permit.yaml
npm exec --offline -- permitlab validate permit.yaml --json
npm exec --offline -- permitlab plan permit.yaml --json
```

## Replay the captured experiment offline

The first payment was confirmed on Testnet. The second was rejected in enforced simulation. Replay evaluates these saved observations without signing, submitting or querying the network. Choose new output names each time.

```sh
npm exec --offline -- permitlab test permit.yaml --recording node_modules/@permitlab/cli/scripts/deploy-testnet/experiment-CBOFPA4IUMLQ32G63HEX2TVOCHUTYFLWYETZ53FKJ7AOFB6T5KRAWV65.json --out report.json
npm exec --offline -- permitlab verify report.json --json
npm exec --offline -- permitlab diff node_modules/@permitlab/cli/examples/regression-demo/corrected.json node_modules/@permitlab/cli/examples/regression-demo/raised.json --json
npm exec --offline -- permitlab diff node_modules/@permitlab/cli/examples/regression-demo/raised.json node_modules/@permitlab/cli/examples/regression-demo/corrected.json --json
```

Offline verification checks internal consistency and the report digest. It cannot authenticate the producer or independently establish a simulated result. The included local comparison uses recorded runs with different fixture caps. Comparing a report with itself or a copy returns exit code 3. Supply two distinct runs with the same specification and execution environment.

The first diff intentionally exits 2. The second exits 0. Run each separately, especially in shells configured to stop on errors.

## Test a different budget

Use `permitlab doctor` to check the runtime and local setup. To check the location of a trusted runner without executing it, pass `doctor --runner /absolute/path/to/permitlab-local`. See [runner setup and Windows instructions](https://github.com/T-kesh/permit-lab/tree/v0.1.0/runners/soroban-local).

In the [Studio editor](https://permitlab.jovialbaton3.chatgpt.site/#spec), try an intended budget of 4.25 XLM. Set the first payment to 1.25 and keep the second at 3.0000001 with an expected denial. Download `permit.yaml`. The test account's actual cap defaults to 5 XLM. Run each command separately and substitute the path to your trusted runner.

```sh
npm exec --offline -- permitlab test permit.yaml --runner /absolute/path/to/permitlab-local --out before.json
npm exec --offline -- permitlab test permit.yaml --runner /absolute/path/to/permitlab-local --fixture-limit 42500000 --out after.json
npm exec --offline -- permitlab diff before.json after.json
```

The first test should exit 2. The second sets the test account limit to 42,500,000 stroops (4.25 XLM). The wallet correctly denies the extra stroop. Import both reports into Studio to inspect the change. These are tests on an isolated fixture. Named Testnet accounts support inspection only.

## TypeScript SDK

Import from the package root in an ESM project. This example reads the specification created above.

```ts
import { readFileSync } from "node:fs";
import { parseSpec, plan, type Spec } from "@permitlab/cli";

const spec: Spec = parseSpec(readFileSync("permit.yaml", "utf8"));
console.log(plan(spec, "local"));
```

Fresh local execution needs a trusted Soroban runner. Download the Ubuntu 24.04 x64 build or compile from source, then supply its absolute path using `--runner`. The JS package contains no platform-specific executable. Live writes require explicit Testnet opt-in outside CI. Use `npm uninstall @permitlab/cli` to remove the package. Files you created remain in your working directory.

### Public API

| Exports | Purpose |
| --- | --- |
| `parseSpec`, `validateNormalized`, `Spec` | Read YAML or JSON, or validate the internal integer-unit representation. |
| `canonical`, `digest` | Serialize normalized data and compute its SHA-256 digest. |
| `generate`, `plan` | Generate seeded payment cases and determine supported requests before execution. |
| `inspectAccount` | Inspect the two supported Testnet rules using read-only RPC. |
| `localAdapter`, `testnetAdapter`, `ExecutionAdapter` | Configure the trusted local binary or an isolated Testnet run. Executing with a write-enabled Testnet adapter creates a new account and submits transactions. |
| `experiment`, `readExperiment` | Load the original public experiment as a run, optionally retain its capture time and check network references. |
| `execute`, `evaluate`, `Run`, `Result`, `exitCode` | Execute through an adapter, evaluate observations against independent expectations and classify outcomes. |
| `createReport`, `verifyReport`, `Report` | Produce and validate versioned evidence. |
| `compare`, `Comparison` | Compare two verified runs. Reject incompatible evidence before interpreting behavior. |

## Build from the repository

From a checkout with dependencies installed, run `node scripts/package-cli.mjs`. This builds the CLI, SDK declarations and Testnet helpers. It checks a fresh offline install, a recorded run, digest verification, regression comparison and an SDK consumer before copying the tarball to `dist/permitlab-cli-0.1.0.tgz`. The package embeds the current Git revision. Build release artifacts from a clean checkout of the intended commit.

Only the built CLI archive is intended for distribution. The repository root stays private to npm. See `LICENSE` for PermitLab's MIT terms and `THIRD_PARTY_NOTICES.txt` in the package for bundled dependency notices.
