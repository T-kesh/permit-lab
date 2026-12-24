# PermitLab

**Test permissions before trusting them.**

PermitLab is a developer tool in development for checking programmable Stellar accounts against independent authorization expectations. A spending rule can look correct while a sequence of payments behaves differently than its author intended.

## How to run

A restricted signer paid 2 test XLM. The next payment exceeded the remaining allowance by one stroop. A signed, enforced Testnet simulation rejected it with policy error 3221. [See the experiment, contract ID, transaction references and limitations](docs/architecture/authorization-proof.md).

With Node 24.22.1 and npm 11.19.1, the following commands install the isolated experiment, run offline tests and check the public Testnet deployment without signing.

```sh
cd scripts/deploy-testnet
npm ci --ignore-scripts --no-audit --no-fund
node --test observations.test.mjs verify-refs.test.mjs
node proof.mjs --check
```

Run `node proof.mjs --write-testnet` from that directory to repeat the experiment with free test funds and newly generated in-memory keys. This sends five Testnet transactions. No external keys, accounts or paid services are required.

To retrieve the recorded transactions independently, run this read-only check from the same directory. It checks the transaction signatures, deployment, rule, funding and payment against Testnet RPC. It cannot replay the historical simulation. Missing history exits with status 3.

```sh
node verify-refs.mjs experiment-CBOFPA4IUMLQ32G63HEX2TVOCHUTYFLWYETZ53FKJ7AOFB6T5KRAWV65.json
```

The [threat model](docs/security/threat-model.md) describes trust in RPC and limits of the experiment. Work on the general engine, CLI, regression testing, Studio and CI remains outstanding. Codex agents assisted with research, implementation, testing and review.

## Development

Use Node 24.22.1 and pnpm 12.21.0. Install the separate npm experiment as shown above. From the repository root, install the TypeScript workspace and run the offline checks.

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm check
```

The [MIT license](LICENSE) covers PermitLab code. Dependency licenses and the isolated proof's package manager are documented in the [workspace decision](docs/architecture/0002-workspace.md).

See [development status](docs/status.md) and the [execution decision](docs/architecture/0001-execution.md). No release is available yet. Passing individual checks cannot establish universal security.
