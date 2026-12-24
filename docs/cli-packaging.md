# PermitLab CLI and TypeScript SDK

Test permissions before trusting them.

Use Node.js 24.12 or later within version 24. Install the local package in a Node project with npm. The example below assumes you copied the tarball into the project directory.

```sh
npm install --offline --ignore-scripts ./permitlab-cli-0.1.0.tgz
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
npm exec --offline -- permitlab diff node_modules/@permitlab/cli/examples/regression-demo/raised.json node_modules/@permitlab/cli/examples/regression-demo/corrected.json --json
```

Offline verification checks internal consistency and the report digest. It cannot authenticate the producer or independently establish a simulated result. The included local comparison uses recorded runs with different fixture caps.

## TypeScript SDK

Import from the package root in an ESM project. This example reads the specification created above.

```ts
import { readFileSync } from "node:fs";
import { parseSpec, plan, type Spec } from "@permitlab/cli";

const spec: Spec = parseSpec(readFileSync("permit.yaml", "utf8"));
console.log(plan(spec, "local"));
```

Local execution needs a separately built trusted Soroban runner. Supply its absolute path using `--runner`. The JS package contains no platform-specific executable. Live writes require explicit Testnet opt-in outside CI. Use `npm uninstall @permitlab/cli` to remove the package. Files you created remain in your working directory.

## Build from the repository

From a checkout with dependencies installed, run `node scripts/package-cli.mjs`. This builds the CLI, SDK declarations and Testnet helpers. It checks a fresh offline install, a recorded run, digest verification, regression comparison and an SDK consumer before copying the tarball to `dist/permitlab-cli-0.1.0.tgz`. The package embeds the current Git revision. Build release artifacts from a clean checkout of the intended commit.

The package is private and distributed locally. No registry publication is required. See `LICENSE` for PermitLab's MIT terms and `THIRD_PARTY_NOTICES.txt` in the package for bundled dependency notices.
