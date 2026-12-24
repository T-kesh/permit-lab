# Local contract artifacts

From the repository root, run `node contracts/test-fixtures/fetch.mjs` with Node 24. This reads the contract code entries at the SHA-256 hashes in [artifacts.json](artifacts.json) from Stellar Testnet. The script skips valid cached files and stops if the expected bytes cannot be retrieved. The three WASM files are excluded from Git. The Rust runner embeds the files at compile time and verifies them again before registration.

| File | Upstream source | Deployment provenance |
| --- | --- | --- |
| account.wasm | [OpenZeppelin multisig account v0.8.0](https://github.com/OpenZeppelin/stellar-contracts/tree/v0.8.0/examples/multisig-smart-account/account) | [October manifest](https://github.com/stellar/smart-account-kit/blob/378d53d309494d26ae47520f7768430f6a7bf499/docs/deployments-stellar-accounts-0.8-2026-10-25.md) |
| policy.wasm | [OpenZeppelin spending policy v0.8.0](https://github.com/OpenZeppelin/stellar-contracts/tree/v0.8.0/examples/multisig-smart-account/spending-limit-policy) | [October manifest](https://github.com/stellar/smart-account-kit/blob/378d53d309494d26ae47520f7768430f6a7bf499/docs/deployments-stellar-accounts-0.8-2026-10-25.md) |
| verifier.wasm | [OpenZeppelin commit 1e513890](https://github.com/OpenZeppelin/stellar-contracts/tree/1e513890ecf79833c9d6e7ef38a9358001c0b111/examples/multisig-smart-account) | [July manifest](https://github.com/stellar/smart-account-kit/blob/main/docs/deployments-protocol-27-2026-07-09.md) |

The local token comes from the Soroban SDK's built-in Stellar Asset Contract. The account, verifier and policy execute as locally registered instances. A Testnet reset can affect new downloads. Preserve known-good artifacts for offline builds. Do not substitute an unrecognized binary.

## OpenZeppelin license

Retain the following [upstream notice](https://github.com/OpenZeppelin/stellar-contracts/blob/v0.8.0/LICENSE) when distributing the WASM files or a binary embedding them.

MIT License

Copyright (c) 2024 OpenZeppelin

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
