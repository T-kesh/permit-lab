import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { generate } from "../../packages/engine/generate.ts";
import { evaluate, plan } from "../../packages/engine/index.ts";
import { compare } from "../../packages/reporting/index.ts";
import { digest, parseSpec } from "../../packages/spec/index.ts";
import { localAdapter } from "../../packages/stellar-adapter/index.ts";

const source = readFileSync(
  new URL("../../examples/payment-account/permit.yaml", import.meta.url),
  "utf8",
);
const spec = parseSpec(source);
const runner = process.argv[2];

async function run(limit: string, seed: number | null = null) {
  const input = seed === null ? spec : generate(spec, seed);
  const { requests, unsupported } = plan(input, "local");
  assert.equal(unsupported, null);
  const observed = await localAdapter(limit, runner).execute(requests);
  const results = evaluate(input, observed, "local");
  console.log(
    limit,
    seed,
    results.map((r) => [r.id, r.verdict, r.observation?.code]),
  );
  return {
    spec: input,
    specHash: await digest(input),
    seed,
    fixtureLimit: limit,
    environment: "local" as const,
    origin: "local" as const,
    run: observed,
    results,
  };
}

const raised = await run("60000000");
const corrected = await run("50000000");
assert.equal(raised.specHash, corrected.specHash);
assert.deepEqual(
  raised.results.map((r) => r.verdict),
  ["PASS", "FAIL"],
);
assert.equal(raised.run.steps[1]?.after.spent, "50000001");
assert.deepEqual(
  corrected.results.map((r) => r.verdict),
  ["PASS", "PASS"],
);
assert.equal(corrected.run.steps[1]?.code, 3221);
assert.deepEqual(corrected.run.steps[1]?.after, corrected.run.steps[0]?.after);

const boundary = await run("50000000", 42);
assert.deepEqual(
  boundary.results.map((r) => r.verdict),
  ["PASS", "PASS", "PASS", "PASS"],
);
assert.equal(boundary.run.steps[3]?.after.spent, "50000000");

const regression = compare(corrected, raised);
const resolved = compare(raised, corrected);
console.log({ regression, resolved });
assert.equal(regression.exitCode, 2);
assert.ok(regression.changes.some((c) => c.id === "over-by-one" && c.kind === "regression"));
assert.equal(resolved.exitCode, 0);
assert.ok(resolved.changes.some((c) => c.id === "over-by-one" && c.kind === "resolved"));
