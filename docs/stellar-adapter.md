# Stellar execution adapter

The TypeScript bridge in packages/stellar-adapter is for developers running PermitLab locally. It starts only a trusted local runner or the fixed Testnet experiment. A developer can invoke a different runner explicitly. Never take executable paths from a report or a specification.

## Read-only inspection

`inspectAccount(account)` in packages/stellar-adapter/inspect.ts accepts a checksummed contract address. It verifies the Testnet passphrase, protocol 30 and pinned executables before reading rules 0 and 1. Any additional rules remain outside coverage. A read of the recorded wallet found the admin and restricted signer, a limit of 50000000 units and a cached 20000000-unit payment at ledger 6424476. The history query returned at ledger 6424702. These separate reads are not an atomic snapshot. Expired spending can remain cached until the next payment.

The inspector reports INVALID for malformed input, UNSUPPORTED for a different executable or incompatible rule and RPC for transport or consistency errors. Callers must never use a positive inspection as a behavioral result.

## Isolated local sequence

The local adapter accepts a positive fixture cap in stroops and the absolute path to a trusted PermitLab binary. The source and TypeScript build resolve runners/soroban-local/target/debug/permitlab-local relative to this checkout, with an .exe suffix on Windows. Installed bundles require an explicit trusted absolute --runner path. On Windows a path beginning with `wsl:/` runs the Linux executable in Ubuntu-24.04 with WSL. This is an optional development bridge. The binary and fixture are described in the [runner guide](../runners/soroban-local/README.md).

A sequence consists of one to 64 direct transfers by the restricted signer. The subprocess receives only the cap and ordered amount strings on standard input. The parent bounds runtime and output size. It validates the identity, artifact pins, protocol, length and amount order of the response before exposing it. The host has its own ledger and asset. Its observations are local even when its executable bytes came from Testnet.

## Testnet execution and recordings

The live adapter permits only the reviewed two-payment sequence on a fresh account. The operator must explicitly opt in outside CI. The subprocess sends five transactions and stores a public JSON file in the working directory. It then checks those references through the public Testnet RPC. On any failure, review the submission hashes before proceeding. Never use a secret from a real wallet.

The `experiment` reader validates the public experiment file against the exact application-specific format. This format contains only the confirmed payment and the signed simulated denial, plus setup and state details. It cannot represent an arbitrary run. Set the second argument to true to recheck confirmed references online. An import must remain labeled historical. File checks cannot establish the truth of the claimed simulation.

Review the [captured observations](architecture/authorization-proof.md), [threat model](security/threat-model.md) and [mode boundaries](architecture/0003-execution-modes.md) before interpreting results.

## Live bridge check

A third fresh wallet, `CDJB4LIMERRAAEM65NT7WFBYHSR7AT7ZKOKEBVHUEDLXUCII6IT7GLLD`, was tested through the TypeScript adapter with the YAML example on 24 December. Payment `d9aa9038d9e73bd6be1292e51f4da129fdfd50f94a9b27e47278ed8c8285be4f` confirmed at ledger 6424716. The signed second call, simulated against that ledger, returned policy code 3221. Both observed balances and cumulative usage stayed constant. The separate recorded example is the second run.
