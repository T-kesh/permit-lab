# Stellar dependency compatibility

Studio bundles the Latin variable fonts [Geist and Geist Mono](https://github.com/vercel/geist-font) from Fontsource 5.3.1. The build ships their SIL Open Font License 1.1 notices as `geist-LICENSE.txt` and `geist-mono-LICENSE.txt`. Both typefaces load locally from the same origin.

Research snapshot from 2026-12-24 UTC. The table distinguishes locally available tools, registry compatibility and upstream deployments. Only a signed execution with recorded dependencies establishes application compatibility. See [capability checks and executable pins](stellar-capabilities.md) for the Testnet observations.

## Environment and candidate versions

| Component | Version | Evidence and intended use |
| --- | --- | --- |
| Windows Node.js, npm, pnpm | 24.22.1, 11.19.1, 12.21.0 | Local version probes. Meets the JS SDK and kit runtime floors. |
| Ubuntu 24.04 under WSL | Rust and Cargo 1.100.0, target `wasm32v1-none`, Stellar CLI 30.0.1 | Local environment inventory from the orchestrator. Use WSL for Rust tasks. No dependency on Windows-native Rust for the JS feasibility path. |
| [Stellar JS SDK](https://registry.npmjs.org/@stellar%2fstellar-sdk/17.5.0) | 17.5.0 | Apache-2.0, Node ≥22.12.0. Candidate for XDR, RPC, transaction construction and local signing. |
| [Smart Account Kit](https://registry.npmjs.org/smart-account-kit/0.11.1) | 0.11.1 | Apache-2.0, Node ≥22.12.0, pnpm ≥10, Stellar SDK ^17.4.0. Optional headless signing helpers. Browser passkeys and public deployer credentials are unnecessary for this fixture. |
| [Kit bindings](https://registry.npmjs.org/smart-account-kit-bindings/0.6.0) | 0.6.0 | MIT, SDK peer ^17.4.0. Required by this kit version. Pin a single SDK resolution to avoid mixed XDR classes. |
| [OpenZeppelin Stellar Contracts](https://github.com/OpenZeppelin/stellar-contracts/blob/v0.8.0/Cargo.toml) | 0.8.0 | MIT. The source workspace targets Soroban SDK 28.0.0. Use the matching account, policy and digest scheme. |
| [Soroban SDK](https://index.crates.io/so/ro/soroban-sdk) | 28.0.0 or 30.1.0 | Both declare Rust ≥1.91.0. The first fits a native [stellar-accounts 0.8.0](https://index.crates.io/st/el/stellar-accounts) dependency, which requires ^28.0.0. The second is a candidate for a protocol 30 host loading compiled WASM. |
| [Stellar CLI](https://index.crates.io/st/el/stellar-cli) | 30.0.1 | Declares Rust ≥1.93.0. Optional for fetching, inspecting and rebuilding contracts. No CLI needed to deploy an instance from an available Testnet code hash through JS. |

Sources above are package metadata, local probes and pinned source inspected on the snapshot date. Confidence is high for declared requirements. No SDK interoperation, exact binary reproduction or release qualification follows from version numbers alone.

## Version boundaries

The kit's [October build and deployment record](https://github.com/stellar/smart-account-kit/blob/main/docs/deployments-stellar-accounts-0.8-2026-10-25.md) identifies OpenZeppelin commit `ddc327eb92d63709436da3a8455f641c2d5476c5`, Rust 1.91.1, Soroban SDK 28.0.0, Stellar CLI 28.1.0 and JS SDK 16.3.0 for the upstream rehearsal. The CLI version and compiler used there describe the publisher's build environment. They do not guarantee that the same compiler can build the CLI itself. Compiler, optimizer and lockfile changes can alter WASM hashes. The evidence available here checks deployed bytes against that record. It does not prove a byte-identical source rebuild.

The running Testnet returned protocol 30. Keep the protocol used to compile guest WASM separate from the host protocol used to execute it. Crossing Rust SDK major versions with native contract types is unsafe for compatibility. For host parity, a local runner can instead load the hash-verified WASM with the protocol 30 test host and call its exported ABI. Use [Stellar's test-host guidance](https://developers.stellar.org/docs/build/guides/testing/test-environment) and retain a locked Rust dependency graph. Treat host compatibility as pending until the positive and negative controls both execute.

The [kit API](https://github.com/stellar/smart-account-kit#readme) exposes `Ed25519Signer`, `KNOWN_AUTH_DIGEST_SCHEMES` and `signAuthEntryWithSigners` for headless use. Match the actual executable hash before selecting a digest scheme. Recheck the credential variant when moving from [raw RPC to the JS SDK](https://developers.stellar.org/docs/data/apis/rpc/api-reference/methods/simulateTransaction). Confirm that the implementation handles the actual account signature format, admin setup and policy denial. Unknown digest schemes, changed public contract hashes or unavailable artifacts block this fixture.

The deployment manifest and upstream kit documentation are high-confidence sources for their own recorded workflows. Compatibility of the newer JS candidate with this project's exact signing path requires a separate run. Record the chosen versions, actual executable hashes, network, protocol, results and limitations with that run. Preserve third-party copyright notices and licenses when redistributing components. Verify transitive dependencies after the project lockfile is generated.
