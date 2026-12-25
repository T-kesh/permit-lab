import assert from "node:assert/strict";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import type { Request } from "../shared/index.ts";
import { experiment, localAdapter, repositoryRunner, testnetAdapter } from "./index.ts";

test("source and tsc builds resolve the runner relative to the trusted module", () => {
  const checkout = new URL("./fixture%20checkout/", import.meta.url);
  const expected = join(
    fileURLToPath(checkout),
    "runners/soroban-local/target/debug",
    process.platform === "win32" ? "permitlab-local.exe" : "permitlab-local",
  );
  for (const module of [
    "packages/stellar-adapter/index.ts",
    "dist/packages/stellar-adapter/index.js",
  ]) {
    assert.equal(repositoryRunner(new URL(module, checkout).href), expected);
  }
});

test("installed CLI, SDK and unknown layouts require an explicit trusted runner", () => {
  for (const module of ["apps/cli/index.mjs", "packages/sdk/index.mjs", "bundle.js"]) {
    const url = new URL(`./node_modules/@permitlab/cli/${module}`, import.meta.url);
    assert.throws(() => repositoryRunner(url.href), /--runner/);
  }
});

const transfer: Request = { id: "one", actor: "spender", action: "transfer", amount: "20000000" };
test("recorded run preserves individual execution methods", async () => {
  const run = await experiment(
    "scripts/deploy-testnet/experiment-CBOFPA4IUMLQ32G63HEX2TVOCHUTYFLWYETZ53FKJ7AOFB6T5KRAWV65.json",
  );
  const [paid, denied] = run.steps;
  assert.equal(paid?.mode, "confirmed-testnet");
  assert.equal(paid?.hash, "a0da2efc8f0dec02390fb06fa2641a647d4c6ccef1a059de1591bf65fd7f269c");
  assert.equal(denied?.mode, "enforced-simulation");
  assert.equal(denied?.hash, undefined);
  assert.equal(denied?.code, 3221);
  assert.deepEqual(denied?.before, paid?.after);
  assert.equal(denied?.after.spent, "20000000");
});
test("Testnet requires explicit trusted execution", async () => {
  await assert.rejects(testnetAdapter(false).execute([transfer]), /opt-in/);
  await assert.rejects(testnetAdapter(true).execute([transfer]), /Unsupported|opt-in/);
});
test("invalid requests stop before any process starts", async () => {
  assert.throws(() => localAdapter("50000000", "other.exe"), /absolute/);
  assert.throws(() => localAdapter("0"), /cap/);
  for (const request of [
    { ...transfer, amount: "3.0" },
    { ...transfer, action: "admin" as const },
    { ...transfer, actor: "admin" as const },
  ]) {
    await assert.rejects(localAdapter("50000000").execute([request]), /spender/);
  }
});
