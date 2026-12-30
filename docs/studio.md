# Studio operator guide

For **fresh signed tests**, open the [hosted Playground](https://permitlab.vercel.app/#playground). Set an expected budget and a wallet limit, then enter payments or choose **Find a failing payment**. The server runs those amounts on an isolated test account. You do not need a wallet or credentials.

For a local session, run `pnpm playground` and open [the local Playground](http://127.0.0.1:4174/#playground). [The Playground guide](playground.md) covers the Linux runner, receipts, exports, test scope and deployment. The static preview below supports replay and local command generation.

After [installation](../README.md#how-to-run), run `pnpm studio` in the project root. Open [127.0.0.1:4173](http://127.0.0.1:4173/) in a current browser. Keep the terminal open. Ctrl+C stops the preview. On Windows, use `pnpm.cmd` if script execution is restricted. The server builds once at startup. Restart it after source changes.

## From an expectation to a release decision

The homepage offers a guided replay and a recorded report. If you have a wallet address, use **Inspector** for a read-only lookup of a compatible Testnet contract. To exercise a spending rule, use **PermitSpec** to define the expected behavior on an isolated test account. Studio cannot sign for your wallet or run arbitrary contract code.

For a guided replay, open [Example](https://permitlab.vercel.app/#demo) and choose **Start walkthrough**. Follow the recorded Testnet denial, the unexpected approval in the local account and the corrected local decision. **Compare the limits** shows both local reports together. Choose **Swap runs** to put the correction on the right. No step sends a payment.

The [landing page](https://permitlab.vercel.app/) uses a payment bot as an example of a restricted signer. The [walkthrough](https://permitlab.vercel.app/#workflow) connects a spending rule to the signed tests and release checks. Choose a payment in **Testnet replay** to see its recorded outcome. The receipt compares the expected decision to the wallet’s actual decision. The 2 XLM payment was confirmed on Testnet. The wallet denied the 3.0000001 XLM request in an enforced simulation. That denial was expected, so the receipt shows **PASS**. The barcode and printed ID identify the first eight hexadecimal characters of the report hash. Use the full report for verification. The receipt appears immediately if your device requests reduced motion.

Choose **Try 6 XLM limit** to replay the over-budget payment from a local account with a higher limit. The local account approves the request. The receipt shows **FAIL** because the signer spent 5.0000001 XLM against the original 5 XLM rule. **Restore 5 XLM limit** shows the local correction. Select **Testnet** below to return to the network recording.

In the [example](https://permitlab.vercel.app/#demo), switch between **Testnet**, **Raised · 6 XLM** and **Fixed · 5 XLM**. Each setting loads a recorded report. The example excerpt stays fixed while the observed payment decisions change. **Inspect this run** and **Open recorded run** open the report selected in the replay. Selecting a different example never signs or broadcasts a payment. On phones the results appear above the YAML excerpt.

1. **PermitSpec** opens the payment example. Under **Check this draft in Studio**, switch the test account limit to 6 XLM. Studio checks your draft against the saved payment decisions and balance changes. You can change the expected decisions and budget, then choose **Validate spec**. The original reports stay unchanged. A different payment sequence, configuration or unrecorded account limit requires a fresh run. See [supported fields](spec.md) and [execution limits](execution.md).
2. **Test run** lists four real captures. The filter appears when a run has more than one verdict and lists only those present. Select **Raised cap**, filter for FAIL and expand the payment. The signer spent one stroop more than intended. Switch to **Corrected cap** and compare the recorded changes in balance and policy usage. To use a fresh result, follow [signed local execution](../README.md#signed-local-execution) and import the output JSON. An imported report is historical even when just created.
3. **Compare** opens the local regression when entered from the homepage. From **Test run** or **Evidence**, it uses the selected report as the candidate. Check the suggested baseline before interpreting the result. Use **Import baseline** to add a reference report without changing the candidate or leaving Compare. The digest prefixes identify imported reports. The comparison updates as soon as either selection changes. **Swap runs** reverses the direction. Selecting the same report twice, including a renamed copy, produces a warning. See the [comparison rules](ci.md) for how execution modes, scenarios and starting state affect compatibility.
4. **Evidence** shows the offline check performed when Studio loads or imports each report. Expand **Contract addresses, hashes and revision** to inspect the build and contract details. A passing check means the format, hashes and recalculated verdicts agree. A valid report can still describe a failed test. Use the [reference checker](../README.md#testnet) for confirmed Testnet transactions. The simulation has no transaction link.
5. **Inspector** begins with a dated snapshot. Inspecting sends the public contract ID to the Stellar Testnet RPC and reads the account implementation, two context rules and the spending data. Check the rolling window as well as the cap. Cached spending can include older entries. Treat the reads as separate observations.

The [Guide](https://permitlab.vercel.app/#guide) lets you choose a wallet task or replay the example with `npx permitlab demo`. Expand **Quickstart from source** for both comparison directions. The [npm CLI](https://www.npmjs.com/package/permitlab) needs Node 24.12 or later in the 24 series. After download, the replay works offline without a runner. To install the CLI and SDK in your project, use `npm install --save-exact permitlab@0.1.1`.

For fresh signed payments with the CLI, validate the draft and select the actual test account limit in **PermitSpec**. Download `permit.yaml`, then choose **Source checkout** for the repository root or **Installed npm package** for a project with the [CLI package](cli-packaging.md). Set up the [local runner](../runners/soroban-local/README.md). The generated command uses the limit in stroops. Replace the sample runner path with the absolute path to your trusted binary. On Windows follow the WSL instructions in the runner guide. Use a new output filename for each run.

**Import test result** on the editor checks the report against the validated specification and the chosen account limit. If either has changed, return to the matching draft or open the report independently in **Test run**. Passing these checks establishes internal consistency. It cannot establish who signed a payment.

## Privacy and hosting

Only use public addresses, nonsecret specifications and redacted evidence. Files stay in memory in the tab. A reload discards unsaved edits and imports. Up to 20 additional reports can be loaded per page session. The limits are 64 KiB per specification and 256 KiB per report. Replay and inspection require no wallet or server credentials. The hosted Playground sends the budget, wallet limit and payment amounts to its isolated runner. Explorer links disclose the transaction ID to the external site.

For a replay-only deployment, build with `pnpm build:studio` from a clean checkout. For the signed service, use the [Playground deployment instructions](playground.md). The output in `dist/studio/` is static and uses relative assets and hash navigation. Serve only that directory over HTTPS after owner approval. Include linked license notices. Avoid serving the repository, environment files, private reports, other build outputs or stale bundles. Match the [preview server's headers](../scripts/studio.mjs), including the restrictive content security policy, no-referrer policy and MIME sniffing protection. Allow only the fixed Testnet endpoint for external fetches. Do not add RPC proxies, analytics or signing endpoints. Check deployment headers, relative asset paths, inspector reads and imports on the actual public origin before sharing a URL.

## Browser checks and recovery

Run `pnpm test:browser` from the workspace. The suite uses installed Chrome or Edge on Windows, and Playwright Chromium otherwise. For a Linux runner with browser libraries, install the browser with `pnpm exec playwright install chromium --only-shell`. The tests open their own preview if needed. Stop stale previews before evaluating a changed build.

| Symptom | What to check |
| --- | --- |
| Examples fail to load | Use loopback or HTTPS for Web Crypto. Check script MIME types and CSP. Rebuild all assets from the same revision. |
| Preview refuses a request | Use the numeric loopback host and port above. The preview checks Host and rejects unlisted paths. |
| Invalid report or failed checksum | Use a fresh CLI export. Keep the original file unchanged. Confirm the size and format. An experiment capture requires the CLI recording import first. |
| RPC unavailable or protocol changed | Inspect a known compatible account or show the dated recording. A transport failure cannot establish denial. Use the CLI reference check while history remains available. |
| Missing local runner | Build the [Rust fixture](../runners/soroban-local/README.md). An installed package requires an explicit trusted absolute runner path. Never select a binary from an untrusted report. |
| A diff refuses comparison | Match inputs and execution mode first. Compare the two local cap examples, keeping the Testnet recording separate. |
