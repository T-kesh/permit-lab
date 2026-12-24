# A payment one stroop over the remaining allowance

On 24 December 2026 we deployed a fresh OpenZeppelin 0.8.0 smart account on Stellar Testnet. An administrator installed a payment rule for a separate Ed25519 signer. The rule targets the native test asset and permits 5 XLM over 17,280 ledgers. A third key pays the fees. A fourth receives payments.

[Public observations](../../scripts/deploy-testnet/experiment-CBOFPA4IUMLQ32G63HEX2TVOCHUTYFLWYETZ53FKJ7AOFB6T5KRAWV65.json) captured at 21:00:45 UTC. Amounts below are test XLM. The JSON uses decimal strings in stroops.

| Observation | Ledger | Wallet | Recipient | Used | Outcome |
| --- | ---: | ---: | ---: | ---: | --- |
| Setup | 6424474 | 10 | 5 | 0 | Both rules inspected |
| Pay 2 | 6424476 | 8 | 7 | 2 | Confirmed on Testnet |
| Attempt 3.0000001 | 6424477 | 8 | 7 | 2 | Signed, enforced simulation, policy error 3221 |

The second payment fits the available balance and exceeds the remaining allowance by one stroop. Both requests used AddressV2 credentials under rule 1, with the same signer, token and receiver. The first payment left an exact 2 XLM spending-history entry at the payment ledger. The second invocation ran through authorization with a fresh signature. The failed policy diagnostic identifies [SpendingLimitExceeded](https://github.com/OpenZeppelin/stellar-contracts/blob/v0.8.0/packages/accounts/src/policies/spending_limit.rs). The host's outer authorization error alone is ambiguous.

The denial was never submitted. It has no transaction hash. Enforced simulation executes authorization without committing state or establishing transaction inclusion, fee sufficiency or sequence validity. The policy-specific diagnosis, successful positive control and available wallet balance distinguish this result from transaction construction, funding or transport errors. Unchanged ledger state is a consistency check, not independent proof of the rejection.

## Public Testnet references

| Object | Identifier |
| --- | --- |
| Account | `CBOFPA4IUMLQ32G63HEX2TVOCHUTYFLWYETZ53FKJ7AOFB6T5KRAWV65` |
| [Deployment](https://stellar.expert/explorer/testnet/tx/99362dbfaf56641835f9a332a143417c53904c16f161428c71d4796758f067a1) | `99362dbfaf56641835f9a332a143417c53904c16f161428c71d4796758f067a1` |
| [Admin rule installation](https://stellar.expert/explorer/testnet/tx/29f36f72c5c09100d009dac5b18f3148ba1c8d43a2d6cf6a52dcbcdca78def14) | `29f36f72c5c09100d009dac5b18f3148ba1c8d43a2d6cf6a52dcbcdca78def14` |
| [Payment](https://stellar.expert/explorer/testnet/tx/a0da2efc8f0dec02390fb06fa2641a647d4c6ccef1a059de1591bf65fd7f269c) | `a0da2efc8f0dec02390fb06fa2641a647d4c6ccef1a059de1591bf65fd7f269c` |

## Reproduce

Use Node 24.22.1 and npm 11.19.1. SDK 17.5.0 and Smart Account Kit 0.11.1 worked together on protocol 30. [Executable hashes, dependency provenance and shared contracts](../research/stellar-capabilities.md) are pinned. The experiment has its own lockfile to preserve the tested combination during workspace development. From the repository root, run the following in a terminal.

```sh
cd scripts/deploy-testnet
npm ci --ignore-scripts --no-audit --no-fund
node --test observations.test.mjs
node proof.mjs --check
```

The check reads network identity and code. To create a **new disposable Testnet fixture**, stay in that directory and opt into five transactions plus free Friendbot funding.

```sh
node proof.mjs --write-testnet
```

There are no environment variables to set, external keys to provide or wallets to connect. The script rejects a truthy CI or GITHUB_ACTIONS environment marker on its write path. Each run creates fresh keys in process memory. They are discarded when the process exits. Only public observations are written to experiment-<account>.json. Fresh runs have different identities, ledgers and hashes. Treat the artifact as a record from the producer. It contains no reusable signatures or signed simulation payload. Reproduce the denial with a new fixture. Anyone can edit a plain JSON file.

## Troubleshooting and limits

- A network, protocol, executable or signer mismatch stops the proof. Check the [publisher's manifest](https://github.com/stellar/smart-account-kit/blob/378d53d309494d26ae47520f7768430f6a7bf499/docs/deployments-stellar-accounts-0.8-2026-10-25.md) and requalify a changed environment.
- On Friendbot rate limits or unavailable RPC, wait for recovery. Never supply a funded external account. This runner cannot resume a prior wallet.
- On uncertain submission use the printed hash with [getTransaction](https://developers.stellar.org/docs/data/apis/rpc/api-reference/methods/getTransaction). Resolve its status and check associated state before any further action. The runner polls without resending. Testnet resets and RPC retention can make old records unavailable.
- Missing or unrelated diagnostic data fails the experiment. An outage, stale balance, invalid credential or unexpected positive result cannot count as a successful policy check.
- The verifier and policy are shared public contracts. Their executable hashes and the newly deployed account are checked against the [reviewed deployment](../research/dependency-compatibility.md). This exercise trusts Testnet RPC for ledger state and diagnostic events. It demonstrates one spending rule, with a fixed sequence and one controlled fixture family.

## Review record

The first experiment used account `CACYXEL453UXUSBMS5VBPIWDE5HEULBXFQOSR35YPJI7JNT7LSHO4IPT`. Independent reads confirmed its deployment at 6424427 and payment `3f2d8d03a0c779fcc6d5025e005b9895e2ef696fdfcc6cb17f33053df01e26d6` at 6424432. A separate review identified four gaps. The repeated run above checks the locally predicted contract address, exact setup authorization and signer rules, failed diagnostic event provenance, and full policy history. The [threat model](../security/threat-model.md) tracks further work. This was an engineering review, not a security audit.
