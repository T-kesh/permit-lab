import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { generate } from "../packages/engine/generate.ts";
import { plan } from "../packages/engine/index.ts";
import { createReport, verifyReport } from "../packages/evidence/index.ts";
import { compare } from "../packages/reporting/index.ts";
import { parseSpec } from "../packages/spec/index.ts";
import { experiment, localAdapter } from "../packages/stellar-adapter/index.ts";

const commit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const spec = parseSpec(await readFile("examples/payment-account/permit.yaml", "utf8"));
const destination = resolve("examples/regression-demo");
await mkdir(destination, { recursive: true });
const runner = process.argv[2];
async function save(name: string, input: Parameters<typeof createReport>[0]) {
  const report = await createReport(input);
  const text = `${JSON.stringify(report, null, 2)}\n`;
  const verified = await verifyReport(text);
  await writeFile(resolve(destination, `${name}.json`), text);
  console.log(
    name,
    verified.hash,
    verified.results.map((result) => result.verdict),
  );
  return verified;
}
async function local(name: string, fixtureLimit: string, seed: number | null) {
  const selected = seed === null ? spec : generate(spec, seed);
  const run = await localAdapter(fixtureLimit, runner).execute(plan(selected, "local").requests);
  return save(name, {
    spec: selected,
    run,
    origin: "local",
    capturedAt: new Date().toISOString(),
    commit,
    seed,
    fixtureLimit,
  });
}
const faulty = await local("raised", "60000000", null);
const corrected = await local("corrected", "50000000", null);
assert.equal(compare(corrected, faulty).exitCode, 2);
assert.equal(compare(faulty, corrected).exitCode, 0);
const boundary = await local("seed-42", "50000000", 42);
assert.ok(boundary.results.every((result) => result.verdict === "PASS"));
const path =
  "scripts/deploy-testnet/experiment-CBOFPA4IUMLQ32G63HEX2TVOCHUTYFLWYETZ53FKJ7AOFB6T5KRAWV65.json";
const capture = await save("testnet", {
  spec,
  run: await experiment(path),
  commit,
  origin: "recording",
  capturedAt: JSON.parse(await readFile(path, "utf8")).capturedAt,
  seed: null,
  fixtureLimit: "50000000",
});
assert.ok(capture.results.every((result) => result.verdict === "PASS"));
