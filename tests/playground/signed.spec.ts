import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";
import { verifyReport } from "../../packages/evidence/index.ts";
import { parseSpec } from "../../packages/spec/index.ts";

async function signed(page: Page, button: string) {
  const response = page.waitForResponse((r) => r.url().endsWith("/api/playground"));
  await page.locator(button).click();
  const res = await response;
  expect(res.status()).toBe(200);
  expect(res.headers()["cache-control"]).toBe("no-store");
  const report = await verifyReport(await res.text());
  expect(report.origin).toBe("local");
  expect(report.spec.execution.testnet).toBe(false);
  await expect(page.locator("#trial-result .stamp")).toHaveText(
    report.results.every((r) => r.verdict === "PASS") ? "PASS" : "FAIL",
  );
  return report;
}

test("signed UI captures a real extra stroop, saves artifacts, fixes only the cap and compares reports", async ({
  page,
}) => {
  await page.goto("/#playground");
  const bad = await signed(page, "#trial-run");
  expect(bad.run.steps[1].after.spent).toBe("50000001");
  expect(bad.results[1].verdict).toBe("FAIL");
  const zipEvent = page.waitForEvent("download");
  await page.click("#trial-export");
  const zip = await zipEvent;
  expect(zip.suggestedFilename()).toContain(bad.hash.slice(0, 10));
  const path = await zip.path();
  const windows = process.platform === "win32";
  const extract = (name: string) =>
    execFileSync(windows ? "tar" : "unzip", [windows ? "-xOf" : "-p", path, name], {
      encoding: "utf8",
      windowsHide: true,
    });
  expect(parseSpec(extract("permit.yaml"))).toEqual(bad.spec);
  expect(await verifyReport(extract("evidence.json"))).toEqual(bad);
  expect(extract(".github/workflows/permitlab.yml")).toContain('FIXTURE_LIMIT: "60000000"');
  const imageEvent = page.waitForEvent("download");
  await page.click("#trial-receipt");
  const png = await imageEvent;
  expect(png.suggestedFilename()).toBe(`permitlab-receipt-${bad.hash.slice(0, 8)}.png`);
  const data = await readFile(await png.path());
  expect(data.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  expect(data.readUInt32BE(16)).toBe(1520);
  const fixed = await signed(page, "#trial-fix");
  expect(fixed.specHash).toEqual(bad.specHash);
  expect(fixed.fixtureLimit).toEqual(fixed.spec.limit);
  expect(fixed.run.steps[1].code).toEqual(3221);
  expect(fixed.run.steps[1].before).toEqual(fixed.run.steps[1].after);
  await page.click("#trial-compare");
  await expect(page.locator("#comparison")).toContainText("Exit 0");
  await page.click("#swap");
  await expect(page.locator("#comparison")).toContainText("Exit 2");
});

test("mobile discovery detects a wallet that blocks an intended payment and handles equal caps", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/#playground");
  await page.fill("#trial-budget", "4.2500001");
  await page.fill("#trial-cap", "4.25");
  const report = await signed(page, "#trial-find");
  expect(report.results.map((r) => r.verdict)).toEqual(["PASS", "PASS", "FAIL"]);
  expect(report.results[2].expected).toBe("allow");
  expect(report.run.steps[2].code).toBe(3221);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  const fixed = await signed(page, "#trial-fix");
  expect(fixed.results.every((r) => r.verdict === "PASS")).toBe(true);
  const equal = await signed(page, "#trial-find");
  expect(equal.run.steps[2].observed).toBe("deny");
  expect(equal.results[2].verdict).toBe("PASS");
  await page.click("#trial-open");
  await expect(page.locator(".stats")).toContainText("3 of 3 passed");
  await expect(page.locator("#selected option:checked")).toContainText("Playground");
});

test("another valid signed report cannot replace the current trial", async ({ page }) => {
  await page.goto("/#playground");
  const prior = await signed(page, "#trial-run");
  await page.fill("#trial-cap", "5");
  await expect(page.locator("#trial-export")).toHaveCount(0);
  await page.route("**/api/playground", (route) =>
    route.fulfill({
      json: prior,
      headers: { "X-PermitLab-Run": route.request().headers()["x-permitlab-run"] },
    }),
  );
  await page.click("#trial-run");
  await expect(page.locator("#trial-message")).toContainText("did not verify");
  await expect(page.locator("#trial-export, #trial-receipt, .stamp")).toHaveCount(0);
});
