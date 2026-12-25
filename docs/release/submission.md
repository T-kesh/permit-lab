# PermitLab · Full Orbit submission kit

Owner review draft, 25 December 2026. Target submission on 28 December. The [official countdown](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail) controls. The last successful rules check showed the 9 December revision and a **29 December 2026, 20:00 UTC (21:00 WAT)** deadline. Recheck on the event page before entering. The owner submits the entry.

## Suggested form fields

| Field | Suggested entry |
| --- | --- |
| Name | PermitLab |
| One-line description | Test what a Stellar smart account signer can spend and catch permission changes before release. |
| Demo | [Open Studio](https://permitlab.jovialbaton3.chatgpt.site/) |
| Source | [T-kesh/permit-lab](https://github.com/T-kesh/permit-lab) |
| Network | Stellar Testnet |
| Contract | `CBOFPA4IUMLQ32G63HEX2TVOCHUTYFLWYETZ53FKJ7AOFB6T5KRAWV65` |
| License | MIT |

## Project description

**PermitLab — Test permissions before trusting them.**

PermitLab helps Stellar wallet developers catch changes in what a delegated signer can spend. Write the intended policy in YAML or JSON, run signed payments on an isolated Soroban fixture and compare the observed decisions with your expectations. A required mismatch can stop a release in GitHub Actions.

The example gives an automated signer 5 XLM per spending window. After a 2 XLM payment, the signer tries to spend 3.0000001 XLM. A deliberately misconfigured local account allows it. With the cap corrected from 6 to 5 XLM, the same test catches the one-stroop excess and the account denies the payment. The developer keeps the same specification throughout.

The project also includes a deployed OpenZeppelin 0.8.0 smart account on Stellar Testnet. The first payment confirmed on the ledger. A signed, enforced simulation rejected the second with spending-policy error 3221. Studio and the CLI let developers examine the evidence, compare runs and recheck the reported verdicts. Signing stays local. Results cover the tested fixture and scenarios only.

**Development disclosure.** I am the solo entrant and directed the product scope, requirements and design review. OpenAI Codex agents researched the Stellar integration, wrote substantial portions of the implementation and documentation, ran tests and reviewed the results. I used OpenAI image generation for the report printer artwork on the landing page. The project uses the MIT license. The [security notes](../security/threat-model.md) explain the trust assumptions. No professional audit or customer adoption is claimed.

## Links for judges

- [Start with the recorded example](https://permitlab.jovialbaton3.chatgpt.site/#demo). Pick **Raised · 6 XLM**, then **Fixed · 5 XLM**. The same expectation fails under the raised cap and passes after correction. Open [Compare](https://permitlab.jovialbaton3.chatgpt.site/#compare) for both decisions side by side.

- [Repository](https://github.com/T-kesh/permit-lab) · [Setup and architecture diagram](../../README.md) · [Example PermitSpec](../../examples/payment-account/permit.yaml) · [Build and install the CLI](../cli-packaging.md)
- [Testnet fixture and reproduction](../architecture/authorization-proof.md). Account `CBOFPA4IUMLQ32G63HEX2TVOCHUTYFLWYETZ53FKJ7AOFB6T5KRAWV65` uses the [pinned spending policy and verifier](../research/stellar-capabilities.md).
- [Deployment](https://stellar.expert/explorer/testnet/tx/99362dbfaf56641835f9a332a143417c53904c16f161428c71d4796758f067a1) · [Rule installation](https://stellar.expert/explorer/testnet/tx/29f36f72c5c09100d009dac5b18f3148ba1c8d43a2d6cf6a52dcbcdca78def14) · [2 XLM payment at ledger 6424476](https://stellar.expert/explorer/testnet/tx/a0da2efc8f0dec02390fb06fa2641a647d4c6ccef1a059de1591bf65fd7f269c)
- [Original experiment](../../scripts/deploy-testnet/experiment-CBOFPA4IUMLQ32G63HEX2TVOCHUTYFLWYETZ53FKJ7AOFB6T5KRAWV65.json) · [Testnet report](../../examples/regression-demo/testnet.json) · [Evidence checks](../evidence.md) · [CI and baseline provenance](../ci.md)

## Rehearsal

Install both sets of dependencies using the [README](../../README.md#how-to-run). From the repository root, start Studio with `pnpm studio` and open [the local app](http://127.0.0.1:4173/). Use a second terminal for the commands below. The CLI and browser walkthroughs were exercised on 25 December. Check the [release report](report.md) for the exact revision.

Use the screenshots from [Studio](screens/studio.png), [the controlled failure](screens/regression.png), [the correction](screens/resolved.png), [the Testnet recording](screens/testnet.png) and [mobile](screens/mobile.png). These are captures of the report viewer.

Run each line separately. The first comparison deliberately returns 2. The reverse returns 0. These commands evaluate **previously captured reports** without signing or contacting Testnet.

```sh
node apps/cli/index.ts validate examples/payment-account/permit.yaml
node apps/cli/index.ts diff examples/regression-demo/corrected.json examples/regression-demo/raised.json
node apps/cli/index.ts diff examples/regression-demo/raised.json examples/regression-demo/corrected.json
node apps/cli/index.ts verify examples/regression-demo/testnet.json
```

For fresh local execution, build the [signed Soroban runner](../../runners/soroban-local/README.md), then follow the [local execution instructions](../../README.md#signed-local-execution). Show the controlled failure at 60,000,000 stroops and the default corrected run at 50,000,000. Keep fresh output files distinct from the saved examples. Only use the explicit Testnet write procedure for a new disposable experiment.

## Two-minute video script

| Time | Show | Say |
| --- | --- | --- |
| 0–15 s | Open **PermitSpec**, then **Validate spec**. Highlight the two amounts and expected outcomes. | “Our automated signer has a five-XLM allowance. It has already spent two. Can it spend three more, plus one stroop?” |
| 15–35 s | In **Test run**, choose **Raised cap**. Filter by FAIL and expand `over-by-one`. | “We deliberately raised the local spending limit to six XLM. The specification expected a denial. The account allowed the second payment. You can see the wallet balance change.” |
| 35–55 s | Show the forward CLI diff, then **Compare** with **Corrected cap** as baseline and **Raised cap** as candidate. Select **Swap runs**. | “The CLI returns two for this regression. We restored the cap to five and repeated the same signed sequence. Now the mismatch is resolved. The specification stayed the same.” |
| 55–85 s | Choose **Recorded Testnet** in **Test run**. Expand both cases. Show the payment reference in **Evidence**. | “Here is a separate Testnet capture. The first payment confirmed. The second failed in signed, enforced simulation with policy error 3221. We never submitted it, so it has no transaction hash.” |
| 85–105 s | Select **Verify evidence** and **Download report**. Show the CLI verification output. | “Both tools check the report digest and recalculate the verdicts. The checksum alone cannot prove who created the file. We can look up confirmed transactions separately while RPC history is available.” |
| 105–120 s | Show the [Quality workflow](../../.github/workflows/quality.yml) and a verified job summary for the exact revision if available. | “Our release check compares a signed local run against a baseline. A separate control raises the cap deliberately and checks that the regression blocks release. No wallet keys go into CI.” |

**Suggested screenshots.** Capture the expanded failed case with both caps visible, the reversed comparison showing the resolution, and the Testnet payment alongside its simulation label. Include one mobile view with readable amounts. Keep the source labels and relevant ledger in frame. Crop private paths, unrelated tabs and account menus.

**Fallbacks.** If the RPC is down or history has expired, use the bundled recording with its capture date and disclose unavailable lookups. If Rust setup fails, use the saved comparisons and explain that they are replayed. If hosted CI is unavailable, show the workflow and local exit codes. If Studio is unavailable, use the CLI walkthrough and disclose the limitation. Never present a saved observation as a fresh run.

## Owner checklist

### Required by the published event rules

- [ ] Check the [official rules](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/rules), countdown and [eligibility checklist](../research/hackathon-rules.md). Confirm every entrant meets §3 privately. Confirm original work during the eligible period and rights to dependencies and assets.
- [ ] Confirm public, signed-out access to the complete source and README at the intended revision. Check that the default branch or submission link opens the correct code. Verify the setup, one-command demo, nonsecret configuration and limitation disclosures from a fresh clone.
- [ ] Include the working Testnet contract ID or transaction references and reproducible run instructions or a live link. The event makes a demo video optional.
- [ ] Register and submit the BUIDL on DoraHacks before close. Retain the receipt and commit reference. Only the owner submits.

### Open checks and additional project goals

- [ ] Check the signed-in form for team size, AI assistance, attribution and any additional fields. The public event rules state no numerical team limit or specific AI disclosure rule. Resolve uncertainties directly with the organizers before entry.
- [ ] Review [validation](validation.md), [judging evidence](judging.md), [commercial roadmap](../research/market-validation.md) and [development status](../status.md). Repeat release checks on the submitted revision, including the browser walkthrough, accessibility, mobile screenshots, CLI packaging, security and CI artifacts.
- [x] Deploy the read-only Studio over HTTPS and verify signed-out access. Include the public link above in the form.
- [ ] Review screenshots and any optional video before submitting. Confirm the preview contains the disclosure, public repository and accurate network labels.
