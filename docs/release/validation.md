# Validation log

## Public npm package and Studio guide on 30 December 2026

The [npm registry](https://registry.npmjs.org/permitlab/0.1.1) served `permitlab@0.1.1` as `latest` from [319120f](https://github.com/T-kesh/permit-lab/commit/319120fd3d5f5c7a6785cbc9677cc1fae1685063). The published archive matched the tested tarball by SHA-512 integrity and SHA-256 (`a9248714bfa128afa8d8ac6736176da8f73edeff9cfd327b44cab63f8c5714dd`). See the [source build checks](https://github.com/T-kesh/permit-lab/actions/runs/52724938838).

On Windows, a fresh npm cache and empty user configuration reproduced both recorded outcomes with `npx --yes permitlab demo`. A pinned project install passed version, diagnostics, spec initialization and planning. A fresh Ubuntu 24.04 x64 install under WSL verified the package integrity, SDK and demo. With the checksum-verified Linux runner, the 6 XLM limit failed the signed test with exit 2. Restoring 5 XLM passed, the evidence verified and the comparison returned 0.

The guide update passed 188 workspace tests, 25 proof tests, 44 local browser tests and five local signed browser tests. These checks cover the npm commands in the guide and the runner path in PermitSpec. They do not establish which guide is deployed.

## Vercel Playground on 30 December 2026

After [PR #3](https://github.com/T-kesh/permit-lab/pull/3) merged at [f984439](https://github.com/T-kesh/permit-lab/commit/f9844391cc46c874acc918a90001b54ff8a34694), the [hosted Playground](https://permitlab.vercel.app/#playground) ran signed tests without a login. These runs use an isolated Soroban host. They do not send a Testnet transaction.

## Playground review on 30 December 2026

On the feature branch, 182 workspace tests, 25 proof checks, 42 Studio browser tests and three browser tests with fresh signed execution passed locally. The signed suite checks a one-stroop overspend, a wallet that blocks an intended payment, a correction with the original rule and rejection of an unrelated valid report. The downloaded ZIP and PNG opened successfully.

At `f192987`, a Windows Chrome session exercised the service with the released x64 binary in Ubuntu 24.04 under WSL. The browser sent no third-party requests during the run. The Linux Node 24.22.1 test ran the packaged function locally, including the disabled state and a 4.25 XLM budget. The shell step extracted from the generated workflow ran under Ubuntu with verified public downloads. It returned 2 with the 6 XLM account and 0 after restoring 5 XLM. This check did not install the exported workflow in a third-party repository.

The [operator guide](../playground.md) covers deployment checks. This earlier feature branch review used only local execution. The existing GitHub release was unchanged.

## Published version 0.1.0 on 29 December 2026

The [release](https://github.com/T-kesh/permit-lab/releases/tag/v0.1.0) points to [c14855c](https://github.com/T-kesh/permit-lab/tree/c14855c59b03a411919d0ed61defe22f1af3b4a2). Both [hosted jobs](https://github.com/T-kesh/permit-lab/actions/runs/52630282172) passed. All four files downloaded anonymously with matching SHA-256 digests. The [checksum manifest](https://github.com/T-kesh/permit-lab/releases/download/v0.1.0/SHA256SUMS.txt) lists the CLI archive, runner archive and runner checksum file.

With an empty directory and fresh npm cache, the [one-command demo](../cli-packaging.md#run-the-demo) reproduced regression exit 2 and correction exit 0. Doctor identified the release commit. A clean installation with the extracted WSL binary produced fresh signed controls at both the default 5 XLM and custom 4.25 XLM budgets. From an anonymous checkout of the tag, the packaged CLI verified the Testnet report and confirmed transaction references. The historical simulation and reported snapshots remain independently unverified.

The [integration site](https://permitlab.jovialbaton3.chatgpt.site/) served version 7 over HTTPS. Signed-out Chrome verified the walkthrough on a 320 × 568 screen, changed the account limit in the editor, checked both replay outcomes, switched command templates, imported and verified a report, and read the live policy at ledger 6512173. The checked scripts, styles, font, mark and artwork matched the build. The host added one Cloudflare challenge script to the HTML. No payments were submitted.

## CLI and Studio distribution checks on 29 December 2026

Lint, strict types, build, 171 workspace tests and 25 proof checks passed. Chrome passed all 39 tests, including the mobile walkthrough, seven widths, fixture selection and both command templates. Changing the expected decision in Studio still produced a failure when the recorded payment exceeded the intended limit. A new payment amount produced no replay verdict. The stored report stayed unchanged.

The [runner archive](../../runners/soroban-local/README.md) was built with locked dependencies on x86-64 Ubuntu 24.04.5 in WSL. Four release-profile Rust tests passed. After extraction the checksums and executable permissions passed, and the Windows CLI used the extracted runner through WSL. Signed tests covered both account limits, policy code 3221 and the seed 42 boundary sequence. The CLI reported regression and correction with comparison exits 2 and 0. No native Windows or macOS runner was tested.

The packaged CLI and TypeScript SDK passed a clean offline installation. A fresh npm cache and loopback download reproduced the demo and fetched diagnostics. The npm publish dry run inspected the staged package. A dry run does not put a package on the registry.

## Release verification through 29 December 2026

The [GitHub Actions workflow](https://github.com/T-kesh/permit-lab/actions/runs/52345759050) passed both jobs at [7e46c00](https://github.com/T-kesh/permit-lab/tree/7e46c00421cd8276dff54041216625b25ac78af0). A fresh anonymous clone installed both locked dependency sets, replayed the correction with exit 0 and rebuilt all 18 Studio assets byte for byte. A network request failed during the reference check. The retry matched the confirmed transactions. The offline package installation, strict SDK consumer, and extracted CLI comparisons passed with exit codes 2, 0 and 3 for regression, correction and a repeated file.

[Public Studio](https://permitlab.jovialbaton3.chatgpt.site/) version 6 served that build. The publish call timed out and the saved version’s deployment status subsequently confirmed success. A signed-out Chrome session exercised the receipt, walkthrough, report selection, duplicate warning, comparison reversal and mobile import. The Inspector read the live policy at ledger 6491189. The reviewed script, stylesheet, font and image bytes matched the local build. The hosting provider injected its challenge script into the returned HTML.

## 28 December 2026

The release pass ran lint, strict type checks, build, 166 workspace tests and 25 proof checks. All passed with no skipped tests. A fresh signed run through the WSL Soroban host observed the 6 XLM regression (exit 2), the corrected 5 XLM limit (exit 0, policy error 3221) and all four seed 42 boundary cases. The CLI also rejected both a repeated report and a reformatted copy with exit 3.

Four new browser cases first reproduced the wrong selection or missing duplicate warning. The first expanded run passed 31 of 32 tests. Switching a recording replaced the link inside the example panel and lost the click handler. Selecting the report during navigation fixed that path. The repeat passed all 32 tests, including the guided example, verification labels, draft handoff, duplicate reports, incompatible baselines and seven viewport widths. A separate Chrome check covered receipt layout from 320 to 1920 pixels at 26 widths, with normal and reduced motion.

The read-only Testnet reference check matched all five confirmed transactions. It cannot independently confirm the historical simulation, snapshot or producer. No new Testnet transactions were submitted during this pass.

## Original validation on 24 December 2026

Codex-assisted work on the supplied repository. The implementation and the independent checks use the same underlying Stellar and OpenZeppelin dependencies. These are engineering checks, not an external audit.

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

## Release verification on 25 December

| Check | Result |
| --- | --- |
| CLI, evidence and comparison | Four recorded reports, comparison in both directions, report import, a separate transaction checker and the [SDK package smoke test](../../scripts/package-cli.mjs) passed. Checksums cover content and cannot establish who produced it. |
| Security follow-up | [Review findings](security-review.md) led to explicit trusted binary selection for installed packages and a module-relative path for checkouts. The packaged CLI refused implicit selection with exit 1. The explicit WSL path passed the signed controls. |
| Clean installation | Cloned public GitHub revision `99450d6` with credential helpers disabled. Installed both lockfiles with lifecycle hooks disabled. `pnpm check` passed Biome, strict TypeScript, 165 workspace tests, 25 proof checks and builds. No skips. The README recorded diff returned 0. Packaged CLI and SDK installed in a new offline project and passed a strict consumer build. |
| Browser | Initial strict type check needed Node types for the Playwright files. First Chrome suite stopped at 10 passes, 4 failures and 4 unexecuted cases. Clarified the guide copy and scoped duplicate labels to the navigation landmark. All 18 passed on repeat. Reviewed actual screenshots at 320, 375, 390, 428, 768, 1024 and 1440 px. Fixed a broken word at tablet width and the narrow verdict layout. All 18 passed again. |
| Live browser inspection | The local preview sent only unsigned reads to the fixed Stellar endpoint. Chrome showed OpenZeppelin 0.8.0, two signers, the 5 XLM limit, 17280-ledger period and 2 XLM cached spend at policy ledger 6433012. The automated outage and unsupported-protocol cases control the network response and carry no execution claims. |
| Accessibility | Checked keyboard access and focus for quickstart, mobile reflow, reduced-motion screenshots, missing images and [color calculations](../design/studio.md). No screen-reader certification, physical device matrix, 400% desktop zoom session or exhaustive WCAG evaluation. |
| Hosted workflow | [Signed controls](https://github.com/T-kesh/permit-lab/actions/runs/51673442428) passed. A transient GitHub REST 403 was resolved by reading the public Actions page and later checking the API again. See [candidate jobs](https://github.com/T-kesh/permit-lab/actions/runs/51758443455) for the browser and offline checks. |

## Studio revision on 25 December

The redesigned example keeps the specification fixed and switches between three real recordings. The workspace and proof suites passed again with 165 and 25 tests. The browser suite grew to 20 passing tests. The two additions follow the selected recording to its report and verify that editing a draft cannot change the fixed example. The seven viewport widths passed reflow and navigation checks. In Chrome the updated Inspector read the Testnet policy at ledger 6435990, including the 5 XLM limit and 17280-ledger period. The Studio build includes two local font files and license notices.

## Public Studio on 25 December

The [signed CI and browser jobs](https://github.com/T-kesh/permit-lab/actions/runs/51789061903) passed for the deployed UI revision `49a55d2`. [PermitLab Studio](https://permitlab.jovialbaton3.chatgpt.site/) serves a fixed set of 17 files. Staging checks compared every file byte for byte and rejected writes and unlisted paths. Packaging initially rejected the archive location and Git detected a different owner of the staging folder. The corrected workflow stored its archive outside that checkout and scoped Git's trust to that verified staging directory for one process.

An anonymous browser received HTTP 200 over HTTPS with the restrictive content security policy and no-referrer header. Its script, stylesheet, primary font and mark matched the reviewed local files. The initial smoke check selected both payment balances. Scoping it to the expanded second payment fixed the assertion. The full repeat verified the raised cap, comparison exits 2 and 0, mobile import, report verification, and live Testnet policy read at ledger 6436084. No new transactions were submitted.

## Reproduction scope

The [status table](../status.md) tracks later integration and release gates. Hosted CI records apply only to the specific revisions shown. Personal eligibility, registration and any additional submission-form guidance remain with the owner. No customer validation, sponsorship, prizes or organizer endorsements have been established.
