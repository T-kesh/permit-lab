# PermitLab local Soroban runner

The runner accepts one transfer sequence on standard input and prints one JSON observation on standard output. Each invocation creates a fresh protocol 30 Soroban test host. Setup, rule installation and token transfers use signed authorization entries. The runner receives no expectations and makes no pass/fail decision.

## Use the prebuilt runner

The Linux x64 archive targets Ubuntu 24.04 on x86-64, including the `Ubuntu-24.04` WSL distribution. It contains the offline runner and its three embedded contract fixtures. The [CLI](../../docs/cli-packaging.md) installs separately. A packaged runner needs neither Rust nor a Testnet connection. Other operating systems and processor architectures require a compatible source build.

Download `permitlab-local-0.1.0-linux-x64.tar.gz` and its `.sha256` file together from [v0.1.0](https://github.com/T-kesh/permit-lab/releases/tag/v0.1.0). Check the source of the files before executing the runner. A checksum can detect file changes. It cannot authenticate the publisher. If the archive is unavailable, use the source instructions below.

From the download directory in Ubuntu, verify and extract the archive. Use a new directory for a new version.

```sh
sha256sum -c permitlab-local-0.1.0-linux-x64.tar.gz.sha256 &&
  tar -xzf permitlab-local-0.1.0-linux-x64.tar.gz &&
  (cd permitlab-local-0.1.0-linux-x64 && sha256sum -c SHA256SUMS)
```

Continue only if all the checks passed. Set the absolute path in the same shell.

```sh
runner="$PWD/permitlab-local-0.1.0-linux-x64/permitlab-local"
```

For the Ubuntu CLI, run the next commands from your Node project with the CLI installed. Windows CLI users can skip to the PowerShell example.

```sh
npm exec --offline -- permitlab init permit.yaml
npm exec --offline -- permitlab test permit.yaml --runner "$runner"
```

If `permit.yaml` already exists, skip initialization or choose a new name. The included example should pass both steps. The controlled failure below intentionally exits 2 because the second payment exceeds the 5 XLM budget and a 6 XLM wallet limit allows it.

```sh
npm exec --offline -- permitlab test permit.yaml --runner "$runner" --fixture-limit 60000000
```

For a Windows CLI, extract the archive **inside Ubuntu** as above and print the runner's Linux path with `printf '%s\n' "$runner"`. In PowerShell prepend `wsl:` to the absolute Linux path. The CLI selects the distribution named `Ubuntu-24.04`. Keep the binary on an executable filesystem. From the repository root, for example, replace the example path in this command with your own.

```powershell
node apps/cli/index.ts test examples/payment-account/permit.yaml --runner "wsl:/home/dev/permitlab-local-0.1.0-linux-x64/permitlab-local"
```

## Build from source

Use Node 24 for [fixture retrieval](../../contracts/test-fixtures/README.md) and a Rust compiler with Cargo. The development environment uses Rust 1.100.0 under Ubuntu 24.04 in WSL. Run these commands in a POSIX shell from the repository root.

```sh
node contracts/test-fixtures/fetch.mjs
cargo build --locked --manifest-path runners/soroban-local/Cargo.toml -j 3
cargo test --locked --manifest-path runners/soroban-local/Cargo.toml -j 3
```

The retrieval script makes a read-only request to the public Stellar Testnet RPC when a local artifact is missing or invalid. The binary embeds its fixtures. Once built, it runs offline without any CLI credentials, wallet, RPC or Docker dependency. Cargo places the binary in `runners/soroban-local/target/debug` unless `CARGO_TARGET_DIR` overrides the target directory.

## Build a distribution archive

Use a clean Ubuntu 24.04 x64 environment with Rust 1.100.0 and its standard library notices, Cargo, Python 3.11 or newer, and the three pinned fixture files. From the repository root, run the following after fetching the fixtures.

```sh
CARGO_BUILD_JOBS=3 python3 scripts/package-runner.py
```

Pass `--offline` when the locked Cargo dependencies are already cached. The helper builds and tests the release profile with optimization level 1, strips symbols, remaps local source paths, and writes the archive and SHA-256 sidecar to `dist/runner-release`. The archive records tool versions, fixture and source hashes, a file checksum list, and the executable's Unix permissions. To exercise the actual extracted binary from a source checkout, run `pnpm test:local "$runner"` on Ubuntu. This also checks the deliberate failure, the fix and the generated boundary sequence.

## Run

```sh
printf '%s\n' '{"limit":"50000000","amounts":["20000000","30000001"]}' |
  cargo run --quiet --locked --manifest-path runners/soroban-local/Cargo.toml
```

All inputs are canonical positive decimal strings representing integer base units. The maximum request is 8,192 bytes and one to 64 transfers. Only `limit` and `amounts` are accepted. No endpoint, contract address or signing key can be supplied.

The fixture deploys the pinned OpenZeppelin smart account, Ed25519 verifier and spending policy to an isolated host. It registers a local Stellar Asset Contract with the account as administrator. The account's Default rule authorizes minting 100,000,000 units to itself and 50,000,000 units to a separate recipient. The administrator then adds a payment rule selecting this token, the restricted key and a rolling window of 17,280 ledgers. All tested transfers select rule 1. The signer commits to the exact invocation via AddressV2 and the v0.8.0 account digest. The local keys are public, deterministic test data. Never fund them or use them on any network.

The result contains public `identity` metadata and ordered `steps`. Each step records the host ledger, amount, observed decision, error code and before/after wallet balance, recipient balance and cumulative spend. A denial requires a fresh diagnostic with contract error 3221 from this fixture's policy. Insufficient balance, malformed data, setup failures and unattributed errors cause a nonzero exit. The caller should discard any incomplete output.

The local asset has seven decimal places and is distinct from the Testnet native asset. Local addresses and ledger sequences are deterministic fixture values. The runner covers direct transfers within a single window. It does not test network fees, transaction inclusion, account sequences, expiry or rollover. Match local reports only to runs with the same execution mode and compatible fixture conditions.

## Direct dependency licenses

The [lockfile](Cargo.lock) records exact versions and registry checksums. The direct crates declare these licenses in their manifests.

| Crate | Version | License |
| --- | --- | --- |
| [soroban-sdk](https://crates.io/crates/soroban-sdk/30.1.0) | 30.1.0 | Apache-2.0 |
| [ed25519-dalek](https://crates.io/crates/ed25519-dalek/2.2.0) | 2.2.0 | BSD-3-Clause |
| [sha2](https://crates.io/crates/sha2/0.10.9) | 0.10.9 | MIT or Apache-2.0 |
| [serde](https://crates.io/crates/serde/1.0.230) | 1.0.230 | MIT or Apache-2.0 |
| [serde_json](https://crates.io/crates/serde_json/1.0.157) | 1.0.157 | MIT or Apache-2.0 |

The archive includes PermitLab's MIT license, the [OpenZeppelin license and fixture provenance](../../contracts/test-fixtures/README.md) in `FIXTURES.md`, Cargo dependency notices in `THIRD_PARTY_NOTICES.txt` and the compiler distribution's standard library notices under `rust/`. Keep these notices with the binary.
