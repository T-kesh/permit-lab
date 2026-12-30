# PermitLab · Full Orbit submission kit

Owner review draft, 30 December 2026. DoraHacks extended submissions to **1 January 2027 at 17:00 UTC (18:00 WAT)**. Check the [official countdown](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail) before entering. Only the owner submits.

## Suggested form fields

| Field | Suggested entry |
| --- | --- |
| Name | PermitLab |
| One-line description | Catch Stellar wallet updates that let a payment bot overspend. |
| Short description | PermitLab helps Stellar wallet developers test spending limits with signed payments, review unexpected approvals in Studio and block regressions in GitHub Actions. |
| Demo | [Open Studio](https://permitlab.vercel.app/) |
| Signed tests | [Open Playground](https://permitlab.vercel.app/#playground) |
| CLI | [permitlab on npm](https://www.npmjs.com/package/permitlab) · `npx permitlab demo` |
| Source | [T-kesh/permit-lab](https://github.com/T-kesh/permit-lab) |
| Network | Stellar Testnet |
| Contract | `CBOFPA4IUMLQ32G63HEX2TVOCHUTYFLWYETZ53FKJ7AOFB6T5KRAWV65` |
| License | MIT |

## Project description

A wallet developer reviews a change to a payment bot’s spending limit. The first payment works. Can the bot now spend more than its owner intended?

PermitLab lets the developer write the expected decisions in YAML or JSON, then run signed payments on an isolated Stellar smart account. The CLI checks each decision, the wallet and recipient balances, and the amount spent so far. A teammate can review the same report in Studio. GitHub Actions can stop a release when a required check fails.

Try the 6 XLM limit in Studio. The bot has a 5 XLM budget and has spent 2 XLM. It asks for 3.0000001 XLM. Our deliberately misconfigured local wallet approves the request, one stroop over budget. Restoring the 5 XLM limit blocks it. The expected rule stays the same across both runs.

A separate Stellar Testnet recording shows a confirmed 2 XLM payment. The second request was denied in signed, enforced simulation with policy error 3221. It was never submitted and has no transaction hash.

Studio lets reviewers replay recordings or run fresh signed tests in the Playground without connecting a wallet. The Playground uses a new isolated Soroban account for each run. Reviewers can export the rule, reports and a GitHub Actions workflow. The CLI can recheck confirmed transaction references while network history is available. Current tests cover direct payments by one restricted signer on an OpenZeppelin 0.8.0 smart account within a single spending window.

**Development disclosure**

I am the solo entrant and directed the product scope, requirements and design review. OpenAI Codex agents researched the Stellar integration, wrote substantial portions of the implementation and documentation, ran tests and reviewed the results. I used OpenAI image generation for the receipt printer artwork on the landing page. The software has not undergone a professional security audit.

## Links for judges

- [60-second walkthrough](../../README.md#60-second-walkthrough) · [Interactive example](https://permitlab.vercel.app/#demo) · [Side-by-side comparison](https://permitlab.vercel.app/#compare)
- [Repository](https://github.com/T-kesh/permit-lab) · [Setup and architecture diagram](../../README.md) · [Example PermitSpec](../../examples/payment-account/permit.yaml) · [CLI on npm](https://www.npmjs.com/package/permitlab) · [Linux runner and earlier CLI](https://github.com/T-kesh/permit-lab/releases/tag/v0.1.0) · [Installation](../cli-packaging.md) · [Passing CI run](https://github.com/T-kesh/permit-lab/actions/runs/52630282172)
- [Testnet fixture and reproduction](../architecture/authorization-proof.md). Account `CBOFPA4IUMLQ32G63HEX2TVOCHUTYFLWYETZ53FKJ7AOFB6T5KRAWV65` uses the [pinned spending policy and verifier](../research/stellar-capabilities.md).
- [Deployment](https://stellar.expert/explorer/testnet/tx/99362dbfaf56641835f9a332a143417c53904c16f161428c71d4796758f067a1) · [Rule installation](https://stellar.expert/explorer/testnet/tx/29f36f72c5c09100d009dac5b18f3148ba1c8d43a2d6cf6a52dcbcdca78def14) · [2 XLM payment at ledger 6424476](https://stellar.expert/explorer/testnet/tx/a0da2efc8f0dec02390fb06fa2641a647d4c6ccef1a059de1591bf65fd7f269c)
- [Original experiment](../../scripts/deploy-testnet/experiment-CBOFPA4IUMLQ32G63HEX2TVOCHUTYFLWYETZ53FKJ7AOFB6T5KRAWV65.json) · [Testnet report](../../examples/regression-demo/testnet.json) · [Evidence checks](../evidence.md) · [CI and baseline provenance](../ci.md)

## Rehearsal

1. Open the [signed Playground](https://permitlab.vercel.app/#playground). Keep the expected budget at 5 XLM and the wallet limit at 6 XLM.
2. Choose **Find a failing payment**. The wallet lets the bot spend one stroop over budget. The payment succeeds and the test fails.
3. Choose **Fix limit to 5 XLM & rerun**, then **Compare before and after**. The same rule now passes because the wallet blocks the extra payment. Export the comparison for a teammate to reproduce.
4. For a replay without fresh signatures, open [PermitSpec](https://permitlab.vercel.app/#spec) and switch **Test account limit** from 5 to 6 XLM.

To replay the two bundled runs in a terminal, use Node 24.12 or later in the 24 series and an empty folder. In Windows PowerShell, use `npx.cmd` if scripts are blocked.

```sh
npx permitlab demo
```

The demo checks both saved outcomes offline after download. A verified replay exits 0 even though the raised limit deliberately fails the policy test. See the [Studio guide](https://permitlab.vercel.app/#guide) for the next steps.

### From source

Install both sets of dependencies using the [README](../../README.md#how-to-run). From the repository root, start Studio with `pnpm studio` and open [the local app](http://127.0.0.1:4173/). Use a second terminal for the commands below. Check [validation notes](validation.md) for the tested revisions and the [security notes](../security/threat-model.md) for trust assumptions.

Use the screenshots from [Studio](screens/studio.png), [the controlled failure](screens/regression.png), [the correction](screens/resolved.png), [the Testnet recording](screens/testnet.png) and [mobile](screens/mobile.png). Choose the clearest view at the final display size.

Run each line separately. The first comparison deliberately returns 2. The reverse returns 0. These commands evaluate **previously captured reports** without signing or contacting Testnet.

```sh
node apps/cli/index.ts validate examples/payment-account/permit.yaml
node apps/cli/index.ts diff examples/regression-demo/corrected.json examples/regression-demo/raised.json
node apps/cli/index.ts diff examples/regression-demo/raised.json examples/regression-demo/corrected.json
node apps/cli/index.ts verify examples/regression-demo/testnet.json
```

For fresh local execution, build the [signed Soroban runner](../../runners/soroban-local/README.md), then follow the [local execution instructions](../../README.md#signed-local-execution). Show the controlled failure at 60,000,000 stroops and the default corrected run at 50,000,000. Keep fresh output files distinct from the saved examples. Only use the explicit Testnet write procedure for a new disposable experiment.

## Two-minute demo rehearsal

Use the same sequence for a live walkthrough or for captions. Times are approximate. Announce when you switch from the local recordings to the separate Testnet capture.

| Time | Show | Explain |
| --- | --- | --- |
| 0–25 s | Start with the homepage receipt, then **Try 6 XLM limit**. | Both wallets allow 2 XLM. The next request exceeds the bot’s remaining 3 XLM allowance by one stroop. The local wallet with the higher limit approves it. |
| 25–38 s | Select **Open recorded run**, then **PermitSpec** and **Validate spec**. | The developer wrote the expected decisions independently. The budget stays at 5 XLM in both runs. |
| 38–50 s | Return to **Test run**. Filter by FAIL and expand `over-by-one`. | The budget violation shows up in actual spending. It rose from 2 to 5.0000001 XLM. |
| 50–71 s | Open **Compare runs**. Show the forward CLI diff and **Swap runs**. | Raising the wallet limit introduces a failure and returns exit 2. Restoring the limit resolves the failure and returns exit 0. |
| 71–85 s | Choose **Recorded Testnet** in **Test run**. Expand the second payment. | The first payment confirmed. The second failed in signed, enforced simulation with policy error 3221. Balances stayed unchanged. |
| 85–102 s | Open **Evidence** and show the automatic report check, the transaction link and CLI verification. | The tools check the report digest and recalculate verdicts. This cannot prove who produced the file. Only the confirmed payment has a transaction reference. |
| 102–114 s | Show the [Quality workflow](../../.github/workflows/quality.yml), recorded job results with their revision, and links to Studio and the source. | Developers can run the same review before merging a wallet change. CI compares signed local runs and checks that a deliberate overspend fails. |

**Suggested screenshots.** Capture the expanded failed case with both caps visible, the reversed comparison showing the resolution, and the Testnet payment alongside its simulation label. Include one mobile view with readable amounts. Keep the source labels and relevant ledger in frame. Crop private paths, unrelated tabs and account menus.

**Fallbacks.** If the RPC is down or history has expired, use the bundled recording with its capture date and disclose unavailable lookups. If Rust setup fails, use the saved comparisons and explain that they are replayed. If hosted CI is unavailable, show the workflow and local exit codes. If Studio is unavailable, use the CLI walkthrough and disclose the limitation. Never present a saved observation as a fresh run.

## Owner checklist

### Required by the published event rules

- [x] Register on DoraHacks and review the [eligibility checklist](../research/hackathon-rules.md), originality, licensing and asset permissions privately.
- [ ] Check the [official rules](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/rules) and countdown again before submitting. Resolve any changes to eligibility or submission terms.
- [x] Confirm anonymous access to [v0.1.0](https://github.com/T-kesh/permit-lab/releases/tag/v0.1.0). Its downloads, package installation, recorded comparison, signed local checks and Studio build passed.
- [ ] Include the working Testnet contract ID or transaction references and reproducible run instructions or a live link. The event makes a demo video optional.
- [ ] Submit the BUIDL on DoraHacks before close. Retain the receipt and commit reference. Only the owner submits.

### Open checks and additional project goals

- [x] Review the signed-in form and prepare the development disclosure covering Codex assistance and the receipt printer artwork.
- [ ] Review [validation](validation.md), [judging evidence](judging.md), [commercial roadmap](../research/market-validation.md) and [development status](../status.md). Repeat release checks on the submitted revision, including the browser walkthrough, accessibility, mobile screenshots, CLI packaging, security and CI artifacts.
- [x] Verify signed-out access to [Studio](https://permitlab.vercel.app/) and its isolated Playground on Vercel.
- [x] Verify the public `permitlab@0.1.1` archive and replay the demo from a clean npm cache.
- [ ] Open the public link in the submission preview. Check that the release and the linked source show the intended walkthrough.
- [ ] Review screenshots and any optional video before submitting. Confirm the preview contains the disclosure, public repository and accurate network labels.
