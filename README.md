# PermitLab

**Test permissions before trusting them.**

[Open PermitLab Studio](https://permitlab.vercel.app/) · [Run a signed test](https://permitlab.vercel.app/#playground) · [Compare the spending limits](https://permitlab.vercel.app/#compare) · [View the recorded Testnet run](https://permitlab.vercel.app/#run)

A payment bot has a **5 XLM budget**. It spends 2 XLM, then asks for **3.0000001 XLM**. Should a wallet update ship if it approves both payments?

PermitLab helps Stellar wallet developers catch unexpected approvals before release. Write the expected decisions in a [PermitSpec](examples/payment-account/permit.yaml) file. The CLI runs signed payments on an isolated smart account and checks the decisions, balances and cumulative spending. A failed check can block a release in GitHub Actions.

## Try it now

With Node 24.12 or later in the 24 series, run the [PermitLab CLI from npm](https://www.npmjs.com/package/permitlab) in an empty folder. If Windows PowerShell blocks scripts, use `npx.cmd permitlab demo`.

```sh
npx permitlab demo
```

The initial download needs a connection. The demo checks two bundled recordings offline. The raised limit causes an unexpected approval (comparison exit 2). Restoring the limit fixes it (exit 0). The demo exits 0 when it verifies both outcomes. You can run it without a wallet, Rust or Testnet funds.

For your own Node project, run `npm install --save-exact permitlab@0.1.1` and `npx permitlab init permit.yaml`. The [CLI and SDK guide](docs/cli-packaging.md) shows how to validate your rule and set up the separate runner for fresh local tests.

## Try the signed Playground

[Open the Playground](https://permitlab.vercel.app/#playground) to run fresh tests in the browser. No installation, wallet connection or funds required.

1. Keep the **Expected budget** at 5 XLM and **Wallet limit** at 6 XLM. Choose **Find a failing payment**. The test account spends 2.5 XLM twice, then approves one more stroop.
2. Choose **Fix limit to 5 XLM & rerun**. The same payment sequence now passes because the wallet blocks the last payment without changing balances.
3. **Compare before and after** opens both reports. Save a receipt or export a ZIP containing the rule, evidence and a reproducible GitHub Actions workflow.

To explore before fixing the limit, choose **Try another case**. The next test asks for 5.0000001 XLM in a single payment. Both examples expose the same spending error in different ways. **Restore my payments** brings back your original list.

Each test runs in an isolated Soroban host with test identities. You can also [edit the rule in PermitSpec](https://permitlab.vercel.app/#spec) and check it against recorded payments.

To run the Playground locally, complete [workspace setup](#how-to-run), run `pnpm playground` and open [the local Playground](http://127.0.0.1:4174/#playground). The launcher verifies a pinned Linux x64 runner, downloading it on first use. On Windows use `pnpm.cmd playground` with Ubuntu-24.04 under WSL. See [Playground setup and deployment](docs/playground.md) for other platforms and hosting limits.

## 60-second walkthrough

Open the [interactive example](https://permitlab.vercel.app/#demo) for a guided replay or explore the recordings yourself. A **PASS** means the wallet made the expected decision and the balances agree. Denying a prohibited payment passes the test.

1. On the [PermitLab homepage](https://permitlab.vercel.app/), select **Try 6 XLM limit**. The receipt shows **FAIL**. The local wallet allowed the bot to exceed the 5 XLM budget by one stroop, the smallest unit of XLM.
2. Select **Open recorded run** and expand `over-by-one`. Compare the expected denial with the actual approval. Spending increased from 2 to 5.0000001 XLM.
3. Select **Compare runs**. The change from 5 to 6 XLM introduced a failure (exit 2). Select **Swap runs** to review the correction (exit 0). Both runs used the same specification.

[Check the separate Testnet recording](https://permitlab.vercel.app/#run). The 2 XLM payment confirmed on the ledger. The account denied the next request in signed, enforced simulation with policy error 3221. That request was never submitted.

### Why test a second payment?

The first payment succeeds under both limits. A developer reviewing a successful transfer could miss the extra spending power. PermitLab keeps the intended budget independent of the wallet configuration and tests the first amount above the remaining allowance. A teammate can inspect the resulting report in Studio or recheck it with the CLI. See the [comparison with existing testing tools](docs/research/competitors.md) and [current coverage](docs/execution.md).

### Can I test my own wallet?

Use [Inspector](https://permitlab.vercel.app/#inspect) to read a compatible OpenZeppelin 0.8.0 smart account on Stellar Testnet. Supply only a public contract address. This checks the implementation, signer rules and observed spending data. It cannot exercise the live account.

Write expected actions and a budget in [PermitSpec](https://permitlab.vercel.app/#spec). The CLI tests them on an isolated account. Keep the intended limit independent of the actual configuration. If an approval violates your rule, correct the account configuration and rerun the same specification. A passing fixture test covers only that fixture and sequence. Arbitrary implementations and Mainnet execution are outside this release.

## How to run

Use Node 24.22.1, npm 11.19.1 and pnpm 12.21.0. From a clone of this branch, install the workspace and the separately locked Testnet proof.

```sh
pnpm install --frozen-lockfile --ignore-scripts
npm ci --prefix scripts/deploy-testnet --ignore-scripts --no-audit --no-fund
```

### One-command recorded demo

```sh
node apps/cli/index.ts demo
```

Run each comparison separately. The first intentionally fails with exit 2. The second shows the correction and exits 0.

```sh
node apps/cli/index.ts diff examples/regression-demo/corrected.json examples/regression-demo/raised.json
node apps/cli/index.ts diff examples/regression-demo/raised.json examples/regression-demo/corrected.json
```

[Inspect the recorded Testnet report](examples/regression-demo/testnet.json) separately. Local and Testnet observations cannot substitute for one another.

See the [installable CLI and SDK guide](docs/cli-packaging.md) for npm installation, the standalone tarball and offline checks. Build from source with `pnpm package:cli`.

### Open Studio

Run `pnpm studio` and open [the local preview](http://127.0.0.1:4173/). **Open recorded run** follows the receipt you selected. **Inspector** can query a public Testnet account. Files stay in the tab and signing stays outside Studio.

[Studio guide and troubleshooting](docs/studio.md) · [Recorded regression](docs/release/screens/regression.png) · [Mobile view](docs/release/screens/mobile.png)

![Studio shows the raised limit corrected from 6 to 5 XLM and the failed payment test resolved](docs/release/screens/resolved.png)

### Developer workflow

```sh
node apps/cli/index.ts validate examples/payment-account/permit.yaml
node apps/cli/index.ts plan examples/payment-account/permit.yaml --seed 42
node apps/cli/index.ts verify examples/regression-demo/corrected.json
node apps/cli/index.ts report examples/regression-demo/testnet.json
```

Add `--json` for machine-readable output. The CLI can run independently of Studio. [PermitSpec](docs/spec.md) supports YAML and JSON. Amounts use quoted XLM strings in the spec and integer stroops in the engine. [Execution semantics](docs/execution.md) explain supported scenarios and limitations.

### Signed local execution

Follow the [Rust build instructions](runners/soroban-local/README.md) once. Fixture retrieval uses a read-only Testnet call to download three hash-pinned OpenZeppelin WASMs. The resulting Soroban host runs offline. Use a POSIX terminal in the repository root after building the binary at its default path.

```sh
pnpm test:local
node apps/cli/index.ts test examples/payment-account/permit.yaml --out run.json
node apps/cli/index.ts test examples/payment-account/permit.yaml --fixture-limit 60000000
```

The last command intentionally fails the second assertion. Output filenames must be new. For Windows with Ubuntu-24.04, provide `--runner wsl:/mnt/c/your/path/permit-lab/runners/soroban-local/target/debug/permitlab-local` to the test command, replacing the example path. Pass that path as the positional argument to `pnpm.cmd test:local` in PowerShell.

To try your own sequence, open **PermitSpec** in Studio, edit the steps, choose **Validate spec** and download the draft to the repository root as `permit.yaml`. Run `node apps/cli/index.ts test permit.yaml --out review.json` with the runner built above. Open **Test run** → **Import report** and choose `review.json`. Editing a draft leaves earlier reports unchanged.

### Testnet

The [captured fixture](docs/architecture/authorization-proof.md) is `CBOFPA4IUMLQ32G63HEX2TVOCHUTYFLWYETZ53FKJ7AOFB6T5KRAWV65`. Its payment confirmed at ledger 6424476 in [transaction a0da2efc](https://stellar.expert/explorer/testnet/tx/a0da2efc8f0dec02390fb06fa2641a647d4c6ccef1a059de1591bf65fd7f269c). The next payment failed in **signed enforced simulation**. It has no transaction hash.

```sh
node apps/cli/index.ts inspect CBOFPA4IUMLQ32G63HEX2TVOCHUTYFLWYETZ53FKJ7AOFB6T5KRAWV65
node apps/cli/index.ts verify examples/regression-demo/testnet.json --references scripts/deploy-testnet/experiment-CBOFPA4IUMLQ32G63HEX2TVOCHUTYFLWYETZ53FKJ7AOFB6T5KRAWV65.json
```

The reference check retrieves all five confirmed transactions. History availability depends on RPC retention and network resets. The [verifier](docs/evidence.md) cannot authenticate the producer or independently confirm historical simulation and snapshot claims.

To repeat the experiment, use `node apps/cli/index.ts test examples/payment-account/permit.yaml --testnet --write-testnet`. This creates new disposable accounts with in-memory keys, uses free Friendbot funds and submits five Testnet transactions. No real wallet or credentials are needed. Never supply user secrets. Named accounts support inspection only. Live writes are disabled in CI.

## Architecture

```mermaid
flowchart LR
  Spec[PermitSpec] --> Plan[Ordered requests]
  Plan --> Local[Signed local Soroban]
  Plan --> Testnet[Isolated Testnet fixture]
  Local --> Engine[PermitEngine]
  Testnet --> Engine
  Spec --> Engine
  Engine --> Proof[Evidence and verification]
  Proof --> Diff[Release comparison]
  Proof --> Studio[Studio]
  Studio --> Playground[Playground trial]
  Playground --> Local
  Diff --> CI[GitHub Actions]
```

[Shared types and package boundaries](docs/architecture/0002-workspace.md) separate the execution environment from the assertions. [The Stellar adapter](docs/stellar-adapter.md) targets OpenZeppelin 0.8.0 with external Ed25519 signers and a single spending window. The [threat model](docs/security/threat-model.md) covers RPC trust, permissions, imports and CI. Tests cannot rule out all authorization defects. This software has not undergone a professional audit.

## Development

Run `pnpm check` for lint, strict type checks, unit and integration tests, build and offline proof checks. The signed Rust gate is separate. See [validation notes](docs/release/validation.md), [development status](docs/status.md), [competition compliance](docs/research/hackathon-rules.md) and [market validation](docs/research/market-validation.md).

The project owner set the scope and requirements and directed design review. OpenAI Codex agents researched the Stellar integration, wrote substantial portions of the implementation and documentation, ran tests and reviewed the results. The landing page uses OpenAI-generated artwork for the receipt printer. PermitLab uses the [MIT license](LICENSE). See [dependency versions and licenses](docs/research/dependency-compatibility.md) and [contract sources](contracts/test-fixtures/README.md).

Run `pnpm test:browser` for the Playwright suite. [GitHub Actions](docs/ci.md) runs the browser job and a separate signed local release check. A new behavioral failure exits 2. Missing or incompatible coverage also blocks the release. The checks target direct payments by the restricted signer within one spending window. Other account implementations, arbitrary calls, expiration, key rotation and replay are outside the supported scope.

[Release report](docs/release/report.md) · [Security review](docs/release/security-review.md) · [Full Orbit demo and checklist](docs/release/submission.md)

The [Studio guide](https://permitlab.vercel.app/#guide) covers the [npm CLI](https://www.npmjs.com/package/permitlab), signed testing and the source workflow. The [v0.1.0 GitHub release](https://github.com/T-kesh/permit-lab/releases/tag/v0.1.0) provides the pinned Linux x64 runner and earlier CLI archive.
