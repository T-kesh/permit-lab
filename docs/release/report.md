# PermitLab 0.1.0 release report

This report covers the original GitHub release. For current instructions, see [Studio on Vercel](https://permitlab.vercel.app/), the [signed Playground](https://permitlab.vercel.app/#playground) and the [npm CLI guide](../cli-packaging.md).

Updated 29 December 2026. The [Studio](https://permitlab.jovialbaton3.chatgpt.site/) walkthrough connects a confirmed Testnet payment and a simulated denial to two controlled local runs. [Try the example](../../README.md#60-second-walkthrough) or inspect the [release checks](validation.md).

Opening a recording carries its selection into the report. Compare uses the selected run as the candidate and checks baseline compatibility. Studio and the CLI both reject a comparison of the same report, including renamed copies. The CLI returns exit code 3 for this case.

**Distribution.** Studio is read-only. The [CLI guide](../cli-packaging.md) covers the [GitHub release](https://github.com/T-kesh/permit-lab/releases/tag/v0.1.0), the offline demo and building from source. Installation from the tarball uses npm and works without a registry package. The owner handles [submission](submission.md#owner-checklist).

## What the experiment established

The [same specification](../../examples/payment-account/permit.yaml) expects a payment of 2 XLM to succeed and a subsequent payment of 3.0000001 XLM to fail under a 5 XLM limit. Each local run starts with a fresh fixture and uses a test asset with seven decimals. The change to 6 XLM is a deliberate configuration error in our fixture. It establishes the ability to catch a regression, without implying a flaw in OpenZeppelin or another wallet.

| Run | Observation | Interpretation |
| --- | --- | --- |
| [Raised local cap](../../examples/regression-demo/raised.json) | Both payments allowed. Spending reaches 5.0000001. | The second assertion fails. The forward comparison exits 2. |
| [Corrected local cap](../../examples/regression-demo/corrected.json) | Second payment denied with policy code 3221. Wallet, recipient and spending unchanged on that step. | Both checks pass. Reversing the comparison exits 0 and reports the resolution. |
| [Seed 42](../../examples/regression-demo/seed-42.json) | Below the cap, over the remainder, exact remainder and exhausted allowance. | The signed local sequence returned allow, deny, allow, deny. |
| [Testnet recording](../../examples/regression-demo/testnet.json) | [Payment](https://stellar.expert/explorer/testnet/tx/a0da2efc8f0dec02390fb06fa2641a647d4c6ccef1a059de1591bf65fd7f269c) confirmed at 6424476. A signed enforced simulation at 6424477 rejected the second request. | All five confirmed setup and payment references matched the independent checker on 25 December. The denial has no transaction hash. Network history cannot confirm its simulation or every snapshot. |

[Reproduce the demo](submission.md#rehearsal) · [Trace the authorization path](../architecture/authorization-proof.md) · [Interpret report fields](../evidence.md)

## Original distribution from 25 December

These results and hashes identify [revision 99450d6](https://github.com/T-kesh/permit-lab/actions/runs/51758443455). For the revised Studio and CLI use the [current validation log](validation.md) and the checksums bundled with the GitHub release.

A fresh public clone passed 165 workspace tests and 25 isolated proof tests with no skips. The signed host passed four Rust tests and the stateful integration sequence. All 18 Playwright tests passed, including navigation and reflow at seven viewport widths from 320 to 1440 px. A separate live Chrome read returned the correct spending period and cap. See the [validation log](validation.md) and [security review](security-review.md).

The following private distribution files were built locally. They are excluded from Git. Rebuild the [CLI](../cli-packaging.md) or [Studio](../studio.md) from source as needed. File digests identify this particular distribution. New timestamps and package metadata can change them.

| Local file under dist | SHA-256 |
| --- | --- |
| `permitlab-cli-0.1.0.tgz` | `0cf18946fb21390cfaf421acf3eda1c598bcd6f71d95a7c759e8791bb1afc506` |
| `permitlab-studio.zip` | `dcc46a4ae45c6e2920f6574838bf5c6e2eba234d5cb68be670b5cde21e9a01fc` |
| `permitlab-evidence.zip` | `c6f14d33f062cffd4a6e064592ab7fd41a1f9f764c49dfffa04a19cf148306c0` |

The installed CLI created three fresh local reports and re-imported the original Testnet experiment. The ZIP includes these four reports, the public experiment and the independent specification. The committed examples retain their original capture metadata. The extracted ZIPs matched their source files. Chrome imported all four new reports, matched digest prefixes, reproduced both comparison directions and rejected comparison across environments. No external request occurred during these offline checks. Keyboard skip, expanded results at 320 CSS pixels with device scale factor 4 and minimum 24 px form, disclosure and navigation controls passed.

## Limits and next decisions

- Execution covers one pinned OpenZeppelin 0.8.0 payment fixture, one spending signer and a single 17280-ledger period. Direct local transfers support customizable sequences. Testnet writes accept only the reviewed two-payment sequence on a fresh fixture. Named accounts are read-only. The broader proposed scenario catalog, including expiry, replay and signer rotation, remains outside this release.
- Imported reports cannot authenticate their producer. RPC history can expire. Separate ledger reads are not atomic. The review does not replace an independent professional audit. Hosted checks ran on pushes. The pull-request-specific path has not been exercised with a live PR.
- The demo serves only the Studio build. The package uses a working name and MIT license. Check [name and scope ownership](../research/market-sources.md) and third-party terms before registry publication.
- Review the [entry checklist](submission.md#owner-checklist) before submitting. [Market validation](../research/market-validation.md) and [funding research](../research/community-fund.md) describe future work. No customers, awards or grants are claimed.
