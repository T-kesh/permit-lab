import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { parseSpec } from "../../packages/spec/index.ts";

test("workspace labels describe the account or evidence without implying wallet access", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/#playground");
  await expect(page.locator("h1")).toHaveCount(1);
  const context = page.locator(".page-heading > .small");
  await expect(context).toHaveText("Isolated test account · No wallet needed");
  await expect(context).toBeInViewport();
  await page.goto("/#inspect");
  await expect(context).toHaveText("Stellar Testnet · Read-only");
  await expect(context).toBeInViewport();
  await page.goto("/#run");
  const source = page.locator(".source-line");
  await expect(source).toHaveText("Recorded example · Stellar Testnet");
  await page.selectOption("#selected", "2");
  const localSource = "Recorded example · Local Soroban (test asset in XLM units)";
  await expect(source).toHaveText(localSource);
  await page.goto("/#evidence");
  await expect(source).toHaveText(localSource);
});

test("the playground previews expected decisions without claiming a signed result", async ({
  page,
}) => {
  let requests = 0;
  await page.route("**/api/playground", (route) => {
    requests++;
    return route.abort();
  });
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/");
  await page.getByRole("link", { name: "Try playground" }).click();
  const slip = page.locator("#trial-result");
  await expect(slip).toContainText("Not run");
  await expect(slip.locator(".stamp")).toHaveCount(0);
  await expect(slip.locator("tbody tr td:nth-child(2)")).toHaveText(["allow", "deny"]);
  await page.locator("#trial-cap").fill("4");
  await expect(slip.locator("tbody tr td:nth-child(2)")).toHaveText(["allow", "deny"]);
  await page.locator("#trial-budget").fill("5.5");
  await expect(slip.locator("tbody tr td:nth-child(2)")).toHaveText(["allow", "allow"]);
  await page.locator("#trial-add").click();
  await page.locator("#trial-payment-3").fill("5");
  await page.locator("#trial-run").click();
  await expect(page.locator("#trial-message")).toContainText("10 XLM");
  await expect(page.locator("#trial-message")).toBeFocused();
  await expect(page.locator("#trial-message")).toBeInViewport();
  await expect(page.locator("#trial-local")).toBeHidden();
  await page.getByRole("button", { name: "Remove payment 3" }).click();
  await expect(slip).toContainText("Not run");
  await page.getByRole("navigation").getByText("Guide").click();
  await page.getByRole("link", { name: "Open playground" }).click();
  await expect(page.locator("#trial-budget")).toHaveValue("5.5");
  await expect(page.locator("#trial-cap")).toHaveValue("4");
  await page.locator("#trial-local summary").click();
  await expect(page.locator("#trial-cli")).toContainText("--fixture-limit 40000000");
  await page.locator("#trial-reset").click();
  await expect(page.locator("#trial-budget")).toHaveValue("5");
  await expect(page.locator("#trial-cap")).toHaveValue("6");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  expect(requests).toBe(0);
});

test("an unavailable runner provides the generated rule and command without a verdict", async ({
  page,
}) => {
  await page.route("**/api/playground", (route) => route.fulfill({ status: 405, body: "" }));
  await page.goto("/#playground");
  const request = page.waitForRequest("**/api/playground");
  await page.locator("#trial-find").click();
  expect((await request).postDataJSON()).toEqual({
    budget: "5",
    cap: "6",
    amounts: ["2.5", "2.5", "0.0000001"],
  });
  await expect(page.locator("#trial-fallback")).toBeVisible();
  await expect(page.locator("#trial-cli")).toContainText("--fixture-limit 60000000");
  await expect(page.locator("#trial-export, #trial-receipt, .stamp")).toHaveCount(0);
  const pending = page.waitForEvent("download");
  await page.locator("#trial-yaml").click();
  const file = await pending;
  const spec = parseSpec(await readFile(await file.path(), "utf8"));
  expect(spec.limit).toBe("50000000");
  expect(spec.steps.map((s) => s.expected)).toEqual(["allow", "allow", "deny"]);
  await page.locator("#trial-cap").fill("5");
  await expect(page.locator("#trial-fallback")).toBeHidden();
  await expect(page.locator("#trial-run")).toBeEnabled();
});

test("mobile discovery skips the current case, restarts explicitly and restores exact inputs", async ({
  page,
}) => {
  const posted: { budget: string; cap: string; amounts: string[] }[] = [];
  await page.route("**/api/playground", (route) => {
    posted.push(route.request().postDataJSON());
    return route.fulfill({ status: 405, body: "" });
  });
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/#playground");
  await page.fill("#trial-payment-1", "2.5000000");
  await page.fill("#trial-payment-2", "2.5");
  await page.click("#trial-add");
  await page.fill("#trial-payment-3", "0.0000001");
  const seen = new Set(["2.5,2.5,0.0000001"]);
  const next = page.locator("#trial-next");
  for (let index = 1; index <= 5; index++) {
    await page.locator(index === 1 ? "#trial-find" : "#trial-next").click();
    await expect(next).toBeEnabled();
    await expect(next).toBeInViewport();
    await expect(page.locator("#trial-position")).toHaveText(`Case ${index} of 5`);
    await expect(page.locator("#trial-result .stamp")).toHaveCount(0);
    expect(posted).toHaveLength(index);
    const current = posted[index - 1];
    expect(current).toMatchObject({ budget: "5", cap: "6" });
    const key = current.amounts.join(",");
    expect(seen.has(key)).toBe(false);
    seen.add(key);
    await expect(page.locator("#trial-sequence")).toHaveText(`${current.amounts.join(" → ")} XLM`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
  }
  expect(posted[0].amounts).toEqual(["5.0000001"]);
  await expect(next).toHaveText("Restart search");
  await next.click();
  await expect(next).toBeEnabled();
  expect(posted[5]).toEqual(posted[0]);
  await expect(next).toHaveText("Try another case");
  await page.fill("#trial-cap", "4");
  await expect(next).toBeHidden();
  await expect(page.locator("#trial-find")).toHaveText("Find a failing payment");
  await page.click("#trial-find");
  await expect(next).toBeEnabled();
  expect(posted[6]).toEqual({ budget: "5", cap: "4", amounts: ["2", "2", "0.0000001"] });
  await page.click("#trial-restore");
  await expect(page.locator("#trial-case")).toBeHidden();
  await expect(page.locator("#trial-payment-1")).toHaveValue("2.5000000");
  await expect(page.locator("#trial-payment-2")).toHaveValue("2.5");
  await expect(page.locator("#trial-payment-3")).toHaveValue("0.0000001");
  await expect(page.locator("#trial-cap")).toHaveValue("4");
  await expect(page.locator("#trial-run")).toHaveText("Run my payments");
  expect(posted).toHaveLength(7);
});

test("a busy runner can be retried and a rejected response cannot create a receipt", async ({
  page,
}) => {
  let attempts = 0;
  await page.route("**/api/playground", (route) => {
    attempts++;
    return route.fulfill(attempts === 1 ? { status: 429, body: "" } : { status: 200, json: {} });
  });
  await page.goto("/#playground");
  const run = page.locator("#trial-run");
  await run.click();
  await expect(page.locator("#trial-message")).toContainText("busy");
  await run.click();
  await expect(page.locator("#trial-message")).toContainText("did not verify");
  await expect(page.locator("#trial-export, #trial-receipt, #trial-fix, .stamp")).toHaveCount(0);
  await expect(run).toBeEnabled();
});
