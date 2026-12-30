# Signed payment Playground

Use Playground to answer a narrow question. Does the wallet enforce the budget I intended for this signer, including after several payments?

## Start a session

[Open the hosted Playground](https://permitlab.vercel.app/#playground) and [try a payment sequence](#what-to-try) without installing anything. To replay the two saved reports in a terminal, use `npx permitlab demo` with [Node 24.12 or later in the 24 series](cli-packaging.md).

## Run the Playground locally

Use a Git checkout of this branch, Node 24.12 or later in the 24 series and pnpm 12.21.0. From the repository root run the following commands. On Windows use `pnpm.cmd` if PowerShell blocks the script shim.

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm playground
```

Open [127.0.0.1:4174/#playground](http://127.0.0.1:4174/#playground). Keep the terminal open. Press Ctrl+C to stop. Restart after changing code. A local development session with uncommitted edits records the base commit and prints a warning at startup.

The launcher checks the [v0.1.0 Linux x64 release](https://github.com/T-kesh/permit-lab/releases/tag/v0.1.0) archive and the executable inside it against separate pinned SHA-256 digests. It uses `tar` and a local copy of the archive in `dist/runner-release/` if present. Otherwise startup downloads the archive. The signed tests require no network connection once the server is running. On Windows, install the Ubuntu-24.04 WSL distribution. The downloaded build targets Ubuntu 24.04 x86-64. For a different platform, follow the [source build guide](../runners/soroban-local/README.md) and set `PERMITLAB_RUNNER` to the absolute path of a trusted native executable before starting the local server. A Windows CLI can also use a `wsl:/...` path. The hosted build always uses the pinned binary.

## What to try

| Budget | Wallet limit | Action | Result |
| --- | --- | --- | --- |
| 5 | 6 | Run my payments with 2 and 3.0000001 | The wallet allows both. The second exceeds the declared budget by one stroop. |
| 5 | 6 | Find a failing payment with the default list | Two payments of 2.5 exhaust the intended budget. The last stroop is unexpectedly allowed. |
| 5 | 6 | Try another case | The wallet approves 5.0000001 XLM in one payment. The very first decision breaks the rule. |
| 5 | 5 | Fix the limit and rerun the same list | The last payment is denied with code 3221. No balance or spending counter changes on that step. |
| 4.2500001 | 4.25 | Find a failing payment | The wallet blocks the final stroop even though the budget allows it. |
| 5 | 6 | Run a single payment of 1 | A pass covers that one payment. Try the boundary check to reveal the different limits. |

The editor uses exact integer stroops. The expected budget and actual cap must each be positive and below 10 XLM. Enter one to eight positive payments with at most seven decimal places. All attempts together must fit the fixture's initial 10 XLM balance. The independent expectation model spends only on expected approvals.

**Run my payments** tests the list you entered. **Find a failing payment** keeps both limits and runs a different sequence. If your payments fit both limits and there is room for another payment, the finder first adds just enough to cross the lower limit by one stroop. If your list already exposes the mismatch, it tries a different way to reach it. Equivalent amounts such as 2.50 and 2.5 count as the same payment.

**Try another case** runs one new sequence per click. The case number, strategy and amounts appear above the receipt. The available cases depend on the limits and the 10 XLM balance. For example, with limits of 2 and 3 XLM, one case tries a payment both rules should block, then checks whether the next request can still exceed the budget. Matching limits should pass every case. These checks cover a single spending window.

**Restart search** returns to the first case after the last one. **Run these payments** repeats the current case. **Restore my payments** returns the original amounts without running a test or undoing a limit change. Editing the payment list yourself or choosing **Reset** clears the saved list.

**Fix limit** changes only the disposable test account. Check the before and after reports, then correct the policy in your own implementation if appropriate. No personal wallet or deployed policy is changed.

## What executes

The browser sends only the budget, cap and list of amounts in the JSON body to the same site's `POST /api/playground`. A unique request header binds the response to the current click. The service rebuilds the spec, starts one local runner process and sends only the actual cap and ordered amounts to its standard input. The fixture signs operations for the OpenZeppelin 0.8.0 smart account on a protocol 30 Soroban host. Each invocation starts with a fresh balance and rules. The test identities are deterministic and public. They must never be used for funds.

The service evaluates the observations and returns a PermitLab report. The browser recomputes the digest and verdicts and checks the specification and fixture cap. Unexpected data, a timeout or an unavailable host cannot create a passing result. The browser keeps up to 20 fresh reports in the tab. Reloading clears them. The application has no report database. Hosting providers may retain request metadata. Enter only nonsecret test amounts.

The local test asset uses XLM units. The specification references Stellar Testnet, with Testnet execution explicitly disabled. The public contract Inspector remains read-only. Playground cannot run arbitrary WASM, sign custom transaction payloads or test a named user's live wallet.

## Keep the result

- **Save receipt** generates a PNG locally. It includes amounts, decisions, verdict and a short report identifier. Account addresses and signer details are omitted. Review amounts before sharing.
- **Export regression ZIP** saves the full fixture evidence, a matching `permit.yaml`, instructions and `.github/workflows/permitlab.yml`. Review the hidden workflow before copying files. Run the test against the original cap, then change only `FIXTURE_LIMIT` in stroops. A known failure should exit 2 and its correction should exit 0.
- **Open test run** exposes recorded state changes and full evidence. A checksum establishes consistency. Independent reproduction still matters because a report cannot attest to its own author.

The workflow exercises the fixed fixture and runs manually or on pull requests touching its three inputs. Anyone who can change the workflow or baseline can change what gets checked. Review those files independently. Connect your own deployed policy through an appropriate adapter before treating the result as a release criterion for that wallet.

## Deploy from GitHub to Vercel

Connect the GitHub repository to the existing project. Select the repository root (`./`), the **Other** framework preset and Node 24.x. Clear any dashboard overrides for the build command, install command and output directory. The root [vercel.json](../vercel.json) pins the install and builds Studio together with the signed function. Vercel detects [Build Output API](https://vercel.com/docs/build-output-api/primitives) output automatically. Publishing only `dist/studio` leaves the editor and recordings available but returns 404 on signed runs.

1. Keep the preview protected. Before public use, review project usage limits and configure a [firewall limit](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting) on POST requests to `/api/playground`. A starting point is 10 requests per client IP per minute. Review pricing before enabling any paid features.
2. The PermitLab production build pins `https://permitlab.vercel.app` in the server function. It checks the [Vercel production target and project metadata](https://vercel.com/docs/environment-variables/system-environment-variables) during the build. The build log should say `Playground pinned to the PermitLab production domain.` Changing the runtime variable cannot override this pin. To change the public domain, review the [origin configuration](../apps/playground/origin.ts) and rebuild.
3. Previews and other installations require `PERMITLAB_PLAYGROUND_ORIGIN` in **Settings → Environment Variables**. Scope the preview value to the review branch and use its stable HTTPS branch URL without a path. Open that same URL in the browser. [Variable changes](https://vercel.com/docs/environment-variables) apply on the next deployment.
4. Push the branch. In the preview build log, check for `Packaged handler verified` and confirm that the deployment lists `/api/playground` as a function. If you needed the first deployment to get the branch URL, set the Preview value and redeploy that branch.
5. Open `/#playground`. With the sample limits, check **Find a failing payment**, **Try another case**, **Fix limit to 5 XLM & rerun**, then **Compare before and after**. Expect two different failures followed by a pass and exit 0. Confirm the ZIP opens. After owner approval and production deployment, repeat in a signed-out browser on the production domain.

| Response from `/api/playground` | What to check |
| --- | --- |
| Vercel 404 | Confirm the deployment includes the function. Check the root directory, branch and build log. |
| 503 with `site_unconfigured` | Check the build target and project metadata or configure the preview origin. |
| 503 with `site_mismatch` | The request host does not match the configured origin. Open the approved URL directly. |
| 503 with `runner_unavailable` on POST | The site check passed. Check the isolated runner and evidence verification. |
| 405 with `Allow: POST` on a browser GET | The route is present and accepts POST. Run the Playground to verify signed execution. |
| 200 on POST | Confirm that Studio verifies the report and displays the expected verdict. |

## Prebuilt preview from Linux

1. Use a clean Linux x64 checkout and a fresh output directory. Run `pnpm build:playground` to produce `.vercel/output`, then `node scripts/check-playground.mjs`. The check exercises the bundled handler and binary over loopback. It also verifies the disabled state. Keep the executable mode when transferring the artifact. The runtime must support the Linux x64 binary, glibc 2.34 or newer and libgcc.
2. Apply the same origin and usage controls as for a Git deployment. The origin check cannot authenticate clients. Regional counters and per-worker limits do not set a global budget.
3. From a project linked to the intended preview, use the [Vercel CLI prebuilt deployment](https://vercel.com/docs/cli/deploy) command `vercel deploy --prebuilt` after owner approval. Rebuild from a clean checkout when the source revision changes. Repeat the browser checks above.

The endpoint accepts compact JSON up to 1 KiB with a three-second body deadline. A worker admits at most two concurrent runs and 30 starts in a rolling minute. The native child receives no application environment secrets and has a 32 KiB output limit. Its time limit is six seconds on Linux or fourteen seconds for the local WSL launcher. The deployed function has a twelve-second deadline. Each runner is a subprocess with a fresh Soroban host. It shares the operating system with the service. Only the reviewed fixtures run. The application never downloads executable code at request time.

## Verification

Run `pnpm check`, `pnpm test:browser` and `pnpm test:playground`. The signed browser suite starts a dedicated service on port 4175. It needs the runner prerequisites above, Playwright Chromium or an installed supported Chrome/Edge browser, and the system ZIP reader (`unzip` on Linux or `tar` on Windows). It checks report binding, downloads, comparison direction and both excessive and insufficient spending permissions.
