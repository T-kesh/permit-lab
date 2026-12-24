# PermitLab local Soroban runner

The runner accepts one transfer sequence on standard input and prints one JSON observation on standard output. Each invocation creates a fresh protocol 30 Soroban test host. Setup, rule installation and token transfers use signed authorization entries. The runner receives no expectations and makes no pass/fail decision.

## Build

Use Node 24 for [fixture retrieval](../../contracts/test-fixtures/README.md) and a Rust compiler with Cargo. The development environment uses Rust 1.100.0 under Ubuntu 24.04 in WSL. Run these commands in a POSIX shell from the repository root.

```sh
node contracts/test-fixtures/fetch.mjs
cargo build --locked --manifest-path runners/soroban-local/Cargo.toml -j 3
cargo test --locked --manifest-path runners/soroban-local/Cargo.toml -j 3
```

The retrieval script makes a read-only request to the public Stellar Testnet RPC when a local artifact is missing or invalid. The binary embeds its fixtures. Once built, it runs offline without any CLI credentials, wallet, RPC or Docker dependency. Cargo places the binary in `runners/soroban-local/target/debug` unless `CARGO_TARGET_DIR` overrides the target directory.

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

Before redistributing compiled binaries, include the [OpenZeppelin license](../../contracts/test-fixtures/README.md) and applicable notices for the complete dependency graph.
