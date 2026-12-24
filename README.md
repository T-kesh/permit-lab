# PermitLab

**Test permissions before trusting them.**

PermitLab is a developer tool in development for checking programmable Stellar accounts against independent authorization expectations. A spending rule can look correct while a sequence of payments behaves differently than its author intended.

The first experiment targets a project-owned OpenZeppelin smart account on Stellar Testnet. The goal is to distinguish a real spending-limit rejection from a bad signature, an unfunded account or a broken RPC connection.

See [development status](docs/status.md) and the [execution decision](docs/architecture/0001-execution.md). No release is available yet. Passing individual checks cannot establish universal security.
