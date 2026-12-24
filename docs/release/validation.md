# Validation log

24 December 2026, UTC. Codex-assisted work on the supplied repository. The implementation and the independent checks use the same underlying Stellar and OpenZeppelin dependencies. These are engineering checks, not an external audit.

| Gate | What ran | Outcome and recovery |
| --- | --- | --- |
| Readiness | Local Git, tool versions, Ubuntu inventory and public registry, competition and RPC reads | Sandbox network and WSL access initially failed. Scoped access confirmed an empty origin, existing Ubuntu 24.04 tooling and protocol 30. GitHub REST metadata was rate-limited during some research. Reviewed publisher source and public registry metadata instead. |
| Testnet | Direct proof twice, independent getTransaction readback, then TypeScript bridge on another wallet | Confirmed successful payment and separately simulated signed rejection. See the [experiment](../architecture/authorization-proof.md) and [bridge record](../stellar-adapter.md). Four review findings were fixed before the repeated run. |
| Isolated install | npm ci with lifecycle scripts disabled in a separate directory, 10 observation tests, read-only preflight | Passed. An early SDK import during the initial download failed. Waiting for installation resolved it. The separate reference checker later passed 15 tests and five live transaction lookups. |
| Workspace | Lockfile installation, strict checking, build, Node tests and Biome | Downloads timed out or reset and recovered on retry. Use pnpm.cmd in Windows PowerShell if the execution policy blocks the script shim. Biome on Windows expects literal paths or directories. An unexpanded wildcard failed and the engine directory check passed. |
| PermitSpec | 42 tests and example SHA-256 comparison | Equivalent YAML and JSON normalize to d1a1331e4158a0389968067f6a49d9b236f907cffe7fe7e36261be632037a4a1. |
| Adapter | Three bridge tests, five inspector tests, live pinned instance read and browser bundle | A malformed amount initially reached BigInt prematurely. The adapter now compares bounded integer strings. Inspector SDK typing errors for protocol and restore status were corrected. Tests and readback passed. |
| Engine | 44 tests including an imported Testnet run, plus three generator tests | Passed after strengthening identity and window checks. Unit-only local vectors have no authority as execution evidence. |
| Local host | cargo build, cargo fmt and four Rust tests, direct Windows to WSL execution | Signed local controls passed. The first TypeScript integration attempt failed because the build path in the temporary filesystem disappeared between WSL sessions. A rebuilt binary in the workspace target directory passed Windows-to-WSL integration, both directions of the cap comparison, and all four generated cases at seed 42. |

## Reproduction scope

The [status table](../status.md) tracks later integration and release gates. Hosted CI records apply only to the specific revisions shown. Personal eligibility, registration and any additional submission-form guidance remain with the owner. No customer validation, sponsorship, prizes or organizer endorsements have been established.
