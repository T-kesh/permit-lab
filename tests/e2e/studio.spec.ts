import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { expect, type Page, test } from "@playwright/test";

const fixture = (name: string) => resolve("examples/regression-demo", name);
const action = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const link = (page: Page, name: string) => page.getByRole("link", { name, exact: true });
const account = "CBOFPA4IUMLQ32G63HEX2TVOCHUTYFLWYETZ53FKJ7AOFB6T5KRAWV65";

async function download(page: Page, label: string) {
  const pending = page.waitForEvent("download");
  await action(page, label).click();
  const file = await pending;
  return readFile(await file.path(), "utf8");
}

test("the landing page opens the recorded Testnet payment and its simulated denial", async ({
  page,
}) => {
  await page.goto("/");
  await link(page, "Open recorded run").click();
  await expect(page).toHaveURL(/#run$/);
  const main = page.getByRole("main");
  await expect(main).toContainText(/recorded|recording/i);
  await expect(main).toContainText(/confirmed/i);
  await expect(main).toContainText(/simulation/i);
  await expect(main).toContainText("3.0000001");
});

test("the landing page explains the recorded example and links to the comparison", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".pitch")).toContainText("Stellar wallet developers");
  await expect(page.locator(".pitch")).toContainText("spending limits");
  await expect(page.getByText("Stellar smart accounts", { exact: true })).toHaveCount(0);
  await link(page, "How it works").click();
  await expect(page.locator("#how")).toBeFocused();
  await expect(page.locator("#workflow")).toContainText("without connecting a wallet");
  await link(page, "Compare two runs").click();
  await expect(page.locator("#comparison")).toContainText("Exit 2");
});

test("the receipt shows the test outcome for each recorded payment", async ({ page }) => {
  await page.goto("/");
  const slip = page.locator("#receipt");
  const report = JSON.parse(await readFile(fixture("testnet.json"), "utf8"));
  await expect(slip.locator(".report-id")).toContainText(report.hash.slice(0, 8));
  await expect(slip.locator(".slip-meta")).toContainText("Stellar Testnet");
  await expect(slip.locator("dd")).toHaveText([
    "5 XLM",
    "5 XLM",
    "2 XLM",
    "3.0000001 XLM",
    "deny",
    "deny",
  ]);
  await expect(slip.locator(".stamp")).toHaveText("PASS");
  await expect(slip).toContainText("Enforced simulation");
  await action(page, "2 XLM").click();
  await expect(slip.locator("dd")).toHaveText([
    "5 XLM",
    "5 XLM",
    "0 XLM",
    "2 XLM",
    "allow",
    "allow",
  ]);
  await expect(slip).toContainText("Confirmed on Testnet");
  await expect(action(page, "2 XLM")).toHaveAttribute("aria-pressed", "true");
  await action(page, "3.0000001 XLM").click();
  await expect(page.locator("#decision")).toContainText("Denied · Enforced simulation");
  await expect(action(page, "2 XLM")).toHaveAttribute("aria-pressed", "false");
});

test("an unexpected approval fails the receipt and opens the matching report", async ({ page }) => {
  await page.goto("/");
  const slip = page.locator("#receipt");
  const result = page.locator("#decision");
  await expect(result).toContainText("Only 3 XLM left");
  await action(page, "Try 6 XLM limit").click();
  await expect(slip.locator("dd")).toHaveText([
    "5 XLM",
    "6 XLM",
    "2 XLM",
    "3.0000001 XLM",
    "deny",
    "allow",
  ]);
  await expect(slip.locator(".stamp")).toHaveText("FAIL");
  await expect(slip.locator(".slip-mode")).toContainText("5.0000001 XLM");
  await expect(result).toContainText("Allowed · Local Soroban");
  await expect(result).toContainText("Test failed");
  await expect(result).toContainText("5.0000001 XLM");
  await expect(page.locator(".count")).toHaveText("1 of 2 passed");
  await action(page, "Restore 5 XLM limit").click();
  await expect(result).toContainText("Denied · Local Soroban");
  await expect(slip.locator(".stamp")).toHaveText("PASS");
  await expect(page.locator(".count")).toHaveText("2 of 2 passed");
  await page.getByRole("button", { name: /Raised/ }).click();
  await expect(slip.locator(".stamp")).toHaveText("FAIL");
  await link(page, "Open recorded run").click();
  await expect(page.locator("#selected option:checked")).toHaveText("Raised cap");
});

test("the test receipt prints once per change and honors reduced motion", async ({ page }) => {
  await page.goto("/");
  const slip = page.locator("#receipt");
  const active = () =>
    slip.evaluate(
      (el) => el.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length,
    );
  expect(await active()).toBe(0);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await slip.evaluate((el) =>
    el.addEventListener("animationstart", (e) =>
      el.setAttribute("data-printed", (e as AnimationEvent).animationName),
    ),
  );
  await action(page, "Try 6 XLM limit").click();
  await expect(slip).toHaveAttribute("data-printed", "stamp");
  await expect.poll(active).toBe(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await action(page, "Restore 5 XLM limit").click();
  expect(await active()).toBe(0);
});

test("quickstart is reachable by keyboard with a visible focus indicator", async ({ page }) => {
  await page.goto("/");
  const guide = link(page, "Read quickstart");
  await expect(guide).toBeVisible();
  for (let i = 0; i < 15 && !(await guide.evaluate((el) => el === document.activeElement)); i++) {
    await page.keyboard.press("Tab");
  }
  await expect(guide).toBeFocused();
  expect(
    await guide.evaluate((el) => {
      const style = getComputedStyle(el);
      return parseFloat(style.outlineWidth) > 0 && style.outlineStyle !== "none";
    }),
  ).toBe(true);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#guide$/);
  await expect(page.getByRole("main")).toContainText(/permitlab/i);
});

test("import and validate the actual YAML specification, then download the draft", async ({
  page,
}) => {
  await page.goto("/#spec");
  const yaml = resolve("examples/payment-account/permit.yaml");
  await page.locator("#spec-file").setInputFiles(yaml);
  const editor = page.locator("#spec-editor");
  await expect(editor).toHaveValue(/over-by-one/);
  await action(page, "Validate spec").click();
  await expect(page.getByRole("main")).toContainText("over-by-one");
  expect((await download(page, "Download spec")).trim()).toBe((await editor.inputValue()).trim());
});

test("an invalid version gives feedback and preserves the rejected edit", async ({ page }) => {
  await page.goto("/#spec");
  const editor = page.locator("#spec-editor");
  const invalid = (await readFile("examples/payment-account/permit.yaml", "utf8")).replace(
    "version: 1",
    "version: 999",
  );
  await editor.fill(invalid);
  await action(page, "Validate spec").click();
  await expect(page.getByRole("main")).toContainText(
    /version.*invalid|invalid.*version|expected 1/i,
  );
  await expect(editor).toHaveValue(invalid.replaceAll("\r\n", "\n"));
});

test("inspector rejects an invalid account before any public request", async ({ page }) => {
  let attempts = 0;
  await page.route("https://**", (route) => {
    attempts++;
    return route.abort();
  });
  await page.goto("/#inspect");
  await page.locator("#account").fill("invalid");
  await action(page, "Inspect account").click();
  await expect(page.getByRole("main")).toContainText(/enter a stellar contract|invalid.*address/i);
  expect(attempts).toBe(0);
});

test("an unavailable Testnet produces an inspection error", async ({ page }) => {
  const requests: string[] = [];
  await page.route("https://**", (route) => {
    requests.push(route.request().url());
    return route.abort("failed");
  });
  await page.goto("/#inspect");
  await page.locator("#account").fill(account);
  await action(page, "Inspect account").click();
  await expect(page.getByRole("main")).toContainText(
    /could not read|couldn.t reach|unable to reach/i,
  );
  expect(requests.length).toBeGreaterThan(0);
  expect(
    requests.every((url) => new URL(url).origin === "https://soroban-testnet.stellar.org"),
  ).toBe(true);
});

test("an unsupported protocol stops inspection before contract reads", async ({ page }) => {
  const methods: string[] = [];
  await page.route("https://soroban-testnet.stellar.org/**", (route) => {
    const request = route.request().postDataJSON();
    methods.push(request.method);
    return route.fulfill({
      headers: { "Access-Control-Allow-Origin": "*" },
      json: {
        jsonrpc: "2.0",
        id: request.id,
        result: { passphrase: "Test SDF Network ; September 2015", protocolVersion: 31 },
      },
    });
  });
  await page.goto("/#inspect");
  await page.locator("#account").fill(account);
  await action(page, "Inspect account").click();
  await expect(page.getByRole("main")).toContainText(
    /requires Stellar Testnet protocol 30|unsupported protocol/i,
  );
  expect(methods).toEqual(["getNetwork"]);
});

test("imported raised-cap results filter by actual verdict", async ({ page }) => {
  await page.goto("/#run");
  await expect(page.locator("#filter")).toHaveCount(0);
  await page.locator("#report-file").setInputFiles(fixture("raised.json"));
  await expect(page.getByRole("main")).toContainText(/local/i);
  const select = page.locator("#filter");
  await expect(select.locator("option")).toHaveText(["All results", "PASS", "FAIL"]);
  await select.selectOption("FAIL");
  const main = page.getByRole("main");
  await expect(main).toContainText("over-by-one");
  await expect(main).not.toContainText("pay-2");
  await select.selectOption("PASS");
  await expect(main).toContainText("pay-2");
  await expect(main).not.toContainText("over-by-one");
});

test("changing either report refreshes the comparison and preserves keyboard focus", async ({
  page,
}) => {
  await page.goto("/#compare");
  await expect(page.locator("#compare")).toHaveCount(0);
  await page.selectOption("#candidate", "1");
  await expect(page.locator("#candidate")).toBeFocused();
  await expect(page.locator("#feedback")).toContainText("same report");
  await expect(page.locator("#swap")).toHaveCount(0);
  await page.selectOption("#candidate", "2");
  await expect(page.locator("#comparison")).toContainText("Exit 2");
  await expect(page.locator("#swap")).toBeVisible();
  await page.selectOption("#baseline", "0");
  await expect(page.locator("#baseline")).toBeFocused();
  await expect(page.locator("#comparison")).toContainText("Incompatible runs");
});

test("reversing the comparison changes a regression to a resolution", async ({ page }) => {
  await page.goto("/#compare");
  const main = page.getByRole("main");
  await expect(main).toContainText("over-by-one");
  await expect(main).toContainText(/new.failure|regression/i);
  await action(page, "Swap runs").click();
  await expect(main).toContainText(/resolved|resolution/i);
  await expect(main).toContainText("over-by-one");
});

test("verify and export the seeded report without changing its contents", async ({ page }) => {
  await page.goto("/#evidence");
  await page.locator("#report-file").setInputFiles(fixture("seed-42.json"));
  const report = JSON.parse(await readFile(fixture("seed-42.json"), "utf8"));
  await expect(page.getByRole("main")).toContainText(report.hash.slice(0, 8));
  await expect(page.locator("#file-check")).toContainText("verified offline");
  await expect(page.locator(".source-line")).toContainText("Imported report");
  await expect(page.locator(".report-info")).toContainText(report.capturedAt);
  expect(JSON.parse(await download(page, "Download report"))).toEqual(report);
});

test("tampering with an imported report prevents verification", async ({ page }) => {
  await page.goto("/#evidence");
  const report = JSON.parse(await readFile(fixture("corrected.json"), "utf8"));
  report.hash = "0".repeat(64);
  await page.locator("#report-file").setInputFiles({
    name: "modified.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(report)),
  });
  await expect(page.getByRole("main")).toContainText(/checksum mismatch/i);
});

test("switching the preview changes the recorded decisions and opens the matching report", async ({
  page,
}) => {
  await page.goto("/");
  const demo = page.locator("#demo");
  await expect(demo).toContainText("Confirmed on Testnet");
  await demo.getByRole("button", { name: /Raised/ }).click();
  await expect(demo).toContainText("1 of 2 passed");
  await expect(demo.locator(".decision")).toHaveText(["Allowed", "Allowed"]);
  await expect(demo).toContainText("Recorded locally");
  await demo.getByRole("button", { name: /Fixed/ }).click();
  await expect(demo).toContainText("2 of 2 passed");
  await expect(demo.locator(".decision")).toHaveText(["Allowed", "Denied"]);
  await demo.getByRole("button", { name: /Raised/ }).click();
  await demo.getByRole("link", { name: /Inspect this run/ }).click();
  await expect(page.locator("#selected option:checked")).toHaveText("Raised cap");
  const row = page.locator('[data-scenario="over-by-one"]');
  await expect(row.locator(".expected")).toContainText("deny");
  await expect(row.locator(".observed")).toContainText("allow");
  await expect(row.locator(".verdict")).toContainText("FAIL");
  await row.locator("summary").click();
  await expect(row.locator(".balance")).toContainText("5.0000001");
});

test("a changed draft stays separate from the example and requires new validation", async ({
  page,
}) => {
  await page.goto("/#spec");
  const editor = page.locator("#spec-editor");
  await expect(page.locator("#preview")).toContainText("5 XLM limit");
  await editor.fill((await editor.inputValue()).replace('limit: "5"', 'limit: "6"'));
  await expect(page.locator("#preview")).not.toContainText("5 XLM limit");
  await action(page, "Validate spec").click();
  await expect(page.locator("#preview")).toContainText("6 XLM limit");
  await link(page, "PermitLab").click();
  await expect(page.locator(".excerpt")).toContainText('limit: "5"');
  await page.locator(".codebox a").click();
  await expect(editor).toHaveValue(/limit: "6"/);
});

test("Open Studio follows the visible receipt and clears an old filter", async ({ page }) => {
  await page.goto("/#run");
  await page.selectOption("#selected", "2");
  await page.selectOption("#filter", "PASS");
  await link(page, "PermitLab").click();
  await action(page, "Try 6 XLM limit").click();
  await link(page, "Open Studio").click();
  await expect(page.locator("#selected")).toHaveValue("2");
  await expect(page.locator("#filter")).toHaveValue("all");
  await expect(page.locator(".stats")).toContainText("1 of 2 passed");
});

test("Compare runs carries the selected recording even without a matching baseline", async ({
  page,
}) => {
  await page.goto("/#run");
  await page.selectOption("#selected", "3");
  await link(page, "Compare runs").click();
  await expect(page.locator("#candidate")).toHaveValue("3");
  await expect(page.locator("#comparison")).toContainText("No matching baseline loaded");
  await expect(page.locator("#swap")).toHaveCount(0);
  await expect(page.locator("#comparison")).not.toContainText("Exit");
  await page.selectOption("#baseline", "0");
  await expect(page.locator("#comparison")).toContainText("Incompatible runs");
  await expect(page.locator("#comparison")).not.toContainText("No changes detected");
});

test("a missing baseline is suggested when switching to an example with a match", async ({
  page,
}) => {
  await page.goto("/#run");
  await link(page, "Compare runs").click();
  await expect(page.locator("#baseline")).toHaveValue("-1");
  await page.selectOption("#candidate", "2");
  await expect(page.locator("#baseline")).toHaveValue("1");
  await expect(page.locator("#comparison")).toContainText("Exit 2");
});

test("importing a baseline keeps the candidate and Test run selection intact", async ({ page }) => {
  await page.goto("/#run");
  await page.selectOption("#selected", "2");
  await link(page, "Compare runs").click();
  const upload = page.getByLabel("Import baseline");
  await upload.setInputFiles(fixture("corrected.json"));
  await expect(page.locator("#baseline")).toHaveValue("4");
  await expect(page.locator("#candidate")).toHaveValue("2");
  await expect(page.locator("#comparison")).toContainText("Exit 2");
  await upload.setInputFiles({
    name: "broken.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await expect(page.locator("#feedback")).toContainText("Report rejected");
  await expect(page.locator("#baseline")).toHaveValue("4");
  await expect(page.locator("#candidate")).toHaveValue("2");
  await expect(page.locator("#comparison")).toContainText("Exit 2");
  await link(page, "Test run").click();
  await expect(page.locator("#selected")).toHaveValue("2");
});

test("a new imported candidate replaces the previous comparison", async ({ page }) => {
  await page.goto("/#run");
  await page.locator("#report-file").setInputFiles(fixture("corrected.json"));
  await expect(page.locator("#selected")).toHaveValue("4");
  await link(page, "Compare runs").click();
  await expect(page.locator("#candidate")).toHaveValue("4");
  await expect(page.locator("#baseline")).toHaveValue("2");
  await expect(page.locator("#comparison")).toContainText("Exit 0");
  await expect(page.locator("#comparison")).toContainText("resolved");
});

test("a report and its reimport cannot be presented as independent checks", async ({ page }) => {
  await page.goto("/#evidence");
  await page.locator("#report-file").setInputFiles(fixture("corrected.json"));
  await expect(page.locator("#selected")).toHaveValue("4");
  await link(page, "Compare").click();
  await expect(page.locator("#candidate")).toHaveValue("4");
  for (const id of ["1", "4"]) {
    await page.selectOption("#baseline", id);
    await expect(page.locator("#comparison")).toContainText("same report");
    await expect(page.locator("#comparison")).not.toContainText(/Exit 0|checks passed/);
  }
});

test("the guided example connects the denial, failure, correction and comparison", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/#demo");
  await action(page, "Start walkthrough").click();
  await expect(page.locator("#step-note")).toContainText("Testnet");
  await action(page, "Raise the limit").click();
  await expect(page.locator(".excess-value")).toHaveText("5.0000001 XLM");
  await expect(page.locator(".stamp")).toHaveText("FAIL");
  await action(page, "Restore the limit").click();
  await expect(page.locator(".stamp")).toHaveText("PASS");
  await expect(page.locator(".count")).toHaveText("2 of 2 passed");
  await expect(link(page, "Compare the limits")).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await link(page, "Compare the limits").click();
  await expect(page.locator("#comparison")).toContainText("Exit 2");
  await action(page, "Swap runs").click();
  await expect(page.locator("#comparison")).toContainText("Exit 0");
});

test("changing the recording leaves the walkthrough and updates the run link", async ({ page }) => {
  await page.goto("/#demo");
  await action(page, "Start walkthrough").click();
  await action(page, "Exit").click();
  await expect(action(page, "Start walkthrough")).toBeFocused();
  await action(page, "Start walkthrough").click();
  await page.locator('[data-run="2"]').click();
  await expect(action(page, "Start walkthrough")).toBeVisible();
  await link(page, "Check the payment results").click();
  await expect(page.locator("#selected")).toHaveValue("2");
  await page.locator('[data-scenario="over-by-one"] summary').click();
  await expect(page.locator(".overspend")).toContainText("0.0000001 XLM");
});

test("invalid amounts get practical guidance and the local guide uses the exported filename", async ({
  page,
}) => {
  await page.goto("/#spec");
  const editor = page.locator("#spec-editor");
  await editor.fill((await editor.inputValue()).replace('limit: "5"', "limit: 5"));
  await action(page, "Validate spec").click();
  await expect(page.locator("#feedback")).toContainText("quoted positive XLM amount");
  await link(page, "local testing guide").click();
  await page.getByText("Quickstart from source", { exact: true }).click();
  await expect(page.getByRole("main")).toContainText("test permit.yaml --out run.json");
  await page.getByText("Payment test glossary", { exact: true }).click();
  await expect(page.locator(".terms dd").first()).toBeVisible();
});

test("offline checks keep Testnet confirmation separate from local report integrity", async ({
  page,
}) => {
  await page.goto("/#evidence");
  await expect(page.locator("#verify")).toHaveCount(0);
  await expect(page.locator("#file-check")).toContainText("verified offline");
  await expect(page.locator(".tx")).toBeVisible();
  const hashes = page.locator(".report-info details dl");
  await expect(hashes).toBeHidden();
  await page.getByText("Contract addresses, hashes and revision", { exact: true }).click();
  await expect(hashes).toBeVisible();
  await expect(hashes).toContainText("Policy WASM");
  await expect(page.locator(".verification")).toContainText("Not checked");
  await page.selectOption("#selected", "1");
  await expect(page.locator("#file-check")).toContainText("verified offline");
  await expect(page.locator(".verification")).toContainText("no network transaction");
  await expect(page.locator(".tx")).toHaveCount(0);
});

test("mobile visitors can start the guided replay immediately", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  const start = action(page, "Walk me through it");
  await expect(start).toBeInViewport({ ratio: 1 });
  await start.click();
  await expect(action(page, "Raise the limit")).toBeFocused();
  await expect(page.locator("#step-note")).toContainText("denied");
  await action(page, "Raise the limit").click();
  await action(page, "Restore the limit").click();
  await expect(page.locator("#step-note")).toContainText("test rule unchanged");
});
test("the wallet guide distinguishes inspection and execution and orders both CLI comparisons", async ({
  page,
}) => {
  await page.goto("/");
  await link(page, "Test my wallet").click();
  await expect(page.locator(".guide-paths")).toContainText("read-only");
  await expect(page.locator(".guide-paths")).toContainText("isolated test account");
  await expect(link(page, "CLI from npm")).toHaveAttribute(
    "href",
    "https://www.npmjs.com/package/permitlab",
  );
  await expect(page.locator(".snippet pre:visible")).toHaveText([
    "npx permitlab demo",
    "npm install --save-exact permitlab@0.1.1",
  ]);
  await page.locator(".setup summary").click();
  const commands = await page.locator(".snippet pre:visible").allTextContents();
  expect(commands[0]).toBe("npx permitlab demo");
  expect(commands).toContain("npm install --save-exact permitlab@0.1.1");
  expect(commands.filter((c) => c.includes(" diff "))).toEqual([
    "node apps/cli/index.ts diff examples/regression-demo/corrected.json examples/regression-demo/raised.json",
    "node apps/cli/index.ts diff examples/regression-demo/raised.json examples/regression-demo/corrected.json",
  ]);
  await page.locator('.guide-paths a[href="#inspect"]').click();
  await expect(page.locator("article")).toContainText("never signs a transaction");
});
test("the payment verdict explains both the expected denial and policy fix", async ({ page }) => {
  await page.goto("/#run");
  await expect(page.locator(".run-advice")).toContainText(
    "balances and spending total stayed unchanged",
  );
  await page.selectOption("#selected", "2");
  await expect(page.locator(".repair")).toContainText("Restore its limit to 5 XLM");
  await link(page, "Compare runs").click();
  await expect(page.locator(".repair")).toContainText("would hide the failure");
  await action(page, "Swap runs").click();
  await expect(page.locator(".repair")).toHaveCount(0);
});
test("an edited draft leaves the test cap independent and disables stale handoff commands", async ({
  page,
}) => {
  await page.goto("/#spec");
  const editor = page.locator("#spec-editor");
  const original = await editor.inputValue();
  const panel = page.locator("#draft-run");
  await expect(panel).toBeVisible();
  await editor.fill(original.replace('limit: "5"', 'limit: "4.75"'));
  await expect(panel).toBeHidden();
  await action(page, "Validate spec").click();
  await expect(page.locator("#cap-note")).toContainText("4.75 XLM limit");
  await expect(page.locator("#fixture-cap")).toHaveValue("50000000");
  await page.selectOption("#fixture-cap", "47500000");
  await expect(panel.locator("pre")).toHaveText(
    "node apps/cli/index.ts test permit.yaml --fixture-limit 47500000 --out run-47500000.json",
  );
  await editor.fill(original.replace("local: true", "local: false"));
  await action(page, "Validate spec").click();
  await expect(page.locator("#preview")).toContainText("disables");
  await expect(panel).toBeHidden();
});
test("Studio evaluates edited rules against matching observations without replacing saved results", async ({
  page,
}) => {
  await page.goto("/#spec");
  const replay = page.locator("#draft-replay");
  const editor = page.locator("#spec-editor");
  const original = await editor.inputValue();
  await expect(replay).toContainText("2 of 2 passed");
  await page.selectOption("#fixture-cap", "60000000");
  await expect(replay).toContainText("1 of 2 passed");
  await expect(replay).toContainText("Expected deny · Recorded allow");
  await editor.fill(original.replace("expected: deny", "expected: allow"));
  await expect(replay).toBeHidden();
  await action(page, "Validate spec").click();
  await expect(replay).toContainText("Expected allow · Recorded deny");
  await page.selectOption("#fixture-cap", "60000000");
  await expect(replay).toContainText("exceeded the declared cumulative limit");
  await editor.fill(original.replace('amount: "2"', 'amount: "1"'));
  await action(page, "Validate spec").click();
  await expect(replay).toContainText("No matching recording");
  await expect(replay.locator(".verdict")).toHaveCount(0);
  await page.goto("/#run");
  await page.selectOption("#selected", "1");
  await expect(page.locator(".stats")).toContainText("2 of 2 passed");
});

test("the draft accepts only a matching local report and opens the imported payment results", async ({
  page,
}) => {
  await page.goto("/#spec");
  await page.selectOption("#fixture-cap", "60000000");
  const upload = page.locator("#report-file");
  await upload.setInputFiles(fixture("corrected.json"));
  await expect(page.locator("#draft-note")).toContainText("does not match");
  await upload.setInputFiles(fixture("raised.json"));
  await expect(page.locator("#selected")).toHaveValue("4");
  await expect(page.locator(".stats")).toContainText("1 of 2 passed");
});

test("the packaged CLI template requires an explicit trusted runner and preserves the test limit", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 730 });
  await page.goto("/#spec");
  const panel = page.locator("#draft-run");
  await expect(panel).toBeVisible();
  await expect(page.locator("#cli-mode")).toHaveValue("source");
  await page.selectOption("#fixture-cap", "60000000");
  await page.selectOption("#cli-mode", "package");
  await expect(panel.locator("pre")).toHaveText(
    "npm exec --offline -- permitlab test permit.yaml --runner /absolute/path/to/permitlab-local --fixture-limit 60000000 --out run-60000000.json",
  );
  await expect(page.locator("#package-setup")).toBeVisible();
  await expect(page.locator("#package-setup")).toContainText(
    "npm install --save-exact permitlab@0.1.1",
  );
  await expect(page.locator("#package-setup")).toContainText("wsl:/home/dev/");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.selectOption("#cli-mode", "source");
  await expect(panel.locator("pre")).toHaveText(
    "node apps/cli/index.ts test permit.yaml --fixture-limit 60000000 --out run-60000000.json",
  );
  await expect(page.locator("#package-setup")).toBeHidden();
  await link(page, "local testing guide").click();
  await expect(link(page, "v0.1.0 runner setup")).toHaveAttribute(
    "href",
    "https://github.com/T-kesh/permit-lab/tree/v0.1.0/runners/soroban-local",
  );
});

const views = [
  ["PermitSpec", "spec"],
  ["Inspector", "inspect"],
  ["Compare", "compare"],
  ["Evidence", "evidence"],
  ["Guide", "guide"],
  ["Test run", "run"],
] as const;

for (const width of [320, 375, 390, 428, 768, 1024, 1440]) {
  test(`navigation and reflow at ${width}px`, async ({ page }, info) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await page.setViewportSize({ width, height: width < 768 ? 844 : 960 });
    async function checkView(name: string) {
      await expect(page.getByRole("main")).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await page.evaluate(() => document.fonts.ready.then(() => true));
      const issues = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        missing: [...document.images]
          .filter((image) => !image.naturalWidth)
          .map((image) => image.src),
      }));
      expect.soft(issues.overflow, `${name} page overflow`).toBeLessThanOrEqual(1);
      expect.soft(issues.missing, `${name} broken images`).toEqual([]);
      if (width === 320 || width === 1440 || name === "home" || name === "run") {
        await page.screenshot({
          path: info.outputPath(`${name}.png`),
          fullPage: true,
          animations: "disabled",
        });
      }
    }
    await page.goto("/");
    await checkView("home");
    await action(page, "Try 6 XLM limit").click();
    const fits = await page.locator("#receipt").evaluate((el) => {
      const bounds = el.getBoundingClientRect();
      return [...el.querySelectorAll("dd, dt, .stamp, .slip-heading, .report-id")].every(
        (field) => {
          const box = field.getBoundingClientRect();
          return (
            box.left >= bounds.left - 2 &&
            box.right <= bounds.right + 2 &&
            box.bottom <= bounds.bottom + 5
          );
        },
      );
    });
    expect(fits).toBe(true);
    await page.getByRole("button", { name: "Testnet", exact: true }).click();
    await link(page, "Open recorded run").click();
    await expect(page.locator(".stats")).toBeVisible();
    await expect(page.locator("#filter")).toHaveCount(0);
    for (const [name, route] of views) {
      await page.getByRole("navigation").getByRole("link", { name, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`#${route}$`));
      await checkView(route);
    }
    expect(errors).toEqual([]);
  });
}
