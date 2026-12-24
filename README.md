# PermitLab

**Test permissions before trusting them.**

PermitLab helps Stellar wallet developers test what a restricted signer can do. Declare the intended behavior, inspect a compatible account, run signed payments on an isolated fixture and check the results before releasing a change.

A 5 XLM spending limit leaves 3 XLM after a payment of 2. What happens if the next payment is **3.0000001 XLM**? The included regression demonstrates a controlled misconfiguration. A fixture with a 6 XLM limit allowed the second payment. The corrected 5 XLM fixture rejected it with spending-policy error 3221. The same [PermitSpec](examples/payment-account/permit.yaml) drives both runs.

## How to run

Use Node 24.22.1, npm 11.19.1 and pnpm 12.21.0. From a clone of this branch, install the workspace and the separately locked Testnet proof.

```sh
pnpm install --frozen-lockfile --ignore-scripts
npm ci --prefix scripts/deploy-testnet --ignore-scripts --no-audit --no-fund
```

### One-command recorded demo

```sh
node apps/cli/index.ts diff examples/regression-demo/raised.json examples/regression-demo/corrected.json
```

This checks two existing evidence files offline, including their checksums and verdicts. Expect a resolved failure for `over-by-one`. Reverse the arguments to see the regression and exit code 2. [Inspect the recorded Testnet report](examples/regression-demo/testnet.json) separately. Local and Testnet observations cannot substitute for one another.

See the [installable CLI and SDK guide](docs/cli-packaging.md) for a standalone tarball and offline installation. Build from source with `pnpm package:cli`.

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
```

[Shared types and package boundaries](docs/architecture/0002-workspace.md) separate the execution environment from the assertions. [The Stellar adapter](docs/stellar-adapter.md) targets OpenZeppelin 0.8.0 with external Ed25519 signers and a single spending window. The [threat model](docs/security/threat-model.md) covers RPC trust, permissions, imports and CI. Tests cannot rule out all authorization defects. This software has not undergone a professional audit.

## Development

Run `pnpm check` for lint, strict type checks, unit and integration tests, build and offline proof checks. The signed Rust gate is separate. See [validation notes](docs/release/validation.md), [development status](docs/status.md), [competition compliance](docs/research/hackathon-rules.md) and [market validation](docs/research/market-validation.md).

Codex agents assisted with research, implementation, testing and independent review. The project is under the [MIT license](LICENSE). See [dependency versions and licenses](docs/research/dependency-compatibility.md) and [contract sources](contracts/test-fixtures/README.md).

Studio and release automation are still in development. No npm publication or public hosting is implied.
