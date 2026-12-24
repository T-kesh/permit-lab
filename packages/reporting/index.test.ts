import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { StrKey } from "@stellar/stellar-sdk/base";
import { evaluate, pins } from "../engine/index.ts";
import type { Run } from "../shared/index.ts";
import { digest, parseSpec } from "../spec/index.ts";
import { experiment } from "../stellar-adapter/index.ts";
import { type Comparable, compare } from "./index.ts";

const spec = parseSpec(
  readFileSync(new URL("../../examples/payment-account/permit.json", import.meta.url), "utf8"),
);
const specHash = await digest(spec);
const recorded = await experiment(
  fileURLToPath(
    new URL(
      "../../scripts/deploy-testnet/experiment-CBOFPA4IUMLQ32G63HEX2TVOCHUTYFLWYETZ53FKJ7AOFB6T5KRAWV65.json",
      import.meta.url,
    ),
  ),
);
function report(run: Run, origin: Comparable["origin"], fixtureLimit = "50000000"): Comparable {
  const environment = origin === "local" ? "local" : "testnet";
  return structuredClone({
    spec,
    specHash,
    environment,
    origin,
    fixtureLimit,
    run,
    seed: null,
    results: evaluate(spec, run, environment),
  });
}

// Synthetic local vectors reuse the public example's amounts and balances.
// The real local host is tested separately. These inputs never leave this file.
function local(loose = false, offset = 0): Comparable {
  const address = (n: number) => StrKey.encodeContract(new Uint8Array(32).fill(n + offset));
  const run: Run = {
    identity: {
      account: address(1),
      policy: address(2),
      verifier: address(3),
      token: address(4),
      recipient: address(5),
      admin: "a1".repeat(32),
      spender: "b1".repeat(32),
      protocol: 30,
      hashes: { ...pins },
    },
    steps: recorded.steps.map(({ hash: _hash, ...step }, i) => ({
      ...step,
      mode: "local",
      ledger: 50001 + i,
    })),
  };
  const second = run.steps[1];
  assert.ok(second);
  if (loose) {
    second.observed = "allow";
    second.code = null;
    second.after = { wallet: "49999999", recipient: "100000001", spent: "50000001" };
  }
  return report(run, "local", loose ? "60000000" : "50000000");
}

test("fresh isolated fixture addresses do not create false changes", () => {
  assert.deepEqual(compare(local(), local(false, 10)), {
    compatible: true,
    warnings: [],
    changes: [],
    exitCode: 0,
  });
});

test("loosening the cap exposes an unexpected payment and blocks release", () => {
  const comparison = compare(local(), local(true));
  assert.equal(comparison.compatible, true);
  assert.equal(comparison.exitCode, 2);
  assert.deepEqual(
    comparison.changes.map((c) => [c.id, c.kind]),
    [
      ["fixture", "configuration"],
      ["over-by-one", "regression"],
      ["over-by-one", "behavior"],
    ],
  );
  assert.match(comparison.changes[0]?.detail ?? "", /50000000.*60000000/);
});

test("correcting the cap resolves the same scenario", () => {
  const comparison = compare(local(true), local());
  assert.equal(comparison.exitCode, 0);
  assert.deepEqual(
    comparison.changes.map((c) => c.kind),
    ["configuration", "resolved", "behavior"],
  );
});

test("a previously known failure still blocks release", () => {
  const result = compare(local(true), local(true));
  assert.equal(result.exitCode, 2);
  assert.deepEqual(result.changes, []);
});

test("an incompatible seed suppresses apparent resolutions", () => {
  const result = compare(local(true), { ...local(), seed: 0 });
  assert.equal(result.exitCode, 3);
  assert.ok(result.warnings.some((w) => w.includes("seeds")));
  assert.ok(!result.changes.some((c) => c.kind === "resolved"));
});

test("a retained digest cannot conceal changed scenario order", () => {
  const next = local();
  next.spec.steps.reverse();
  assert.equal(compare(local(), next).compatible, false);
});

test("different spec digests block comparison even when the visible steps match", () => {
  assert.equal(compare(local(), { ...local(), specHash: "11".repeat(32) }).exitCode, 3);
});

test("a changed token balance invalidates the starting conditions", () => {
  const next = local();
  const first = next.run.steps[0];
  assert.ok(first);
  first.before.wallet = "123";
  assert.ok(compare(local(), next).warnings.some((w) => w.includes("starting balances")));
});

test("protocol and executable pins are required even for identical unsupported builds", () => {
  const altered = local();
  altered.run.identity.hashes.policy = "aa".repeat(32);
  assert.equal(compare(altered, altered).exitCode, 3);
  const next = local();
  next.run.identity.protocol = 31;
  assert.equal(compare(local(), next).exitCode, 3);
});

test("removed scenarios remain visible despite incompatible coverage", () => {
  const next = local();
  next.spec.steps.pop();
  next.run.steps.pop();
  next.results.pop();
  const result = compare(local(), next);
  assert.equal(result.exitCode, 3);
  assert.ok(result.changes.some((c) => c.id === "over-by-one" && c.kind === "removed"));
});

test("missing evidence blocks comparison despite an optimistic verdict", () => {
  const next = local();
  next.run.steps.pop();
  const result = compare(local(), next);
  assert.equal(result.exitCode, 3);
  assert.ok(result.changes.some((c) => c.kind === "reduced-evidence"));
});

test("changing only a result label cannot establish a fix", () => {
  const next = local(true);
  const denial = next.results[1];
  assert.ok(denial);
  denial.verdict = "PASS";
  const result = compare(local(true), next);
  assert.equal(result.exitCode, 3);
  assert.ok(!result.changes.some((c) => c.kind === "resolved"));
});

for (const verdict of ["UNSUPPORTED", "INCONCLUSIVE", "ERROR"] as const) {
  test(`candidate ${verdict} stays visible and blocks release`, () => {
    const next = local();
    const last = next.results[1];
    assert.ok(last);
    last.verdict = verdict;
    delete last.observation;
    const result = compare(local(), next);
    assert.equal(result.compatible, false);
    assert.equal(result.exitCode, verdict === "ERROR" ? 1 : 3);
    assert.ok(result.changes.some((c) => c.kind === verdict.toLowerCase()));
  });
}

test("Testnet execution cannot be silently substituted for local coverage", () => {
  const result = compare(local(), report(recorded, "recording"));
  assert.equal(result.exitCode, 3);
  assert.ok(result.warnings.some((w) => w.includes("environments")));
});

test("a recorded origin stays visible when the execution methods match", () => {
  // The same offline observations model the two provenance labels.
  const result = compare(report(recorded, "testnet"), report(recorded, "recording"));
  assert.equal(result.exitCode, 0);
  assert.deepEqual(
    result.changes.map((c) => c.kind),
    ["provenance"],
  );
});

test("a simulation cannot replace confirmed Testnet evidence", () => {
  const baseline = report(recorded, "recording");
  const next = structuredClone(baseline);
  const first = next.run.steps[0];
  assert.ok(first);
  first.mode = "enforced-simulation";
  delete first.hash;
  const result = compare(baseline, next);
  assert.equal(result.exitCode, 3);
  assert.ok(result.changes.some((c) => c.id === "pay-2" && c.kind === "reduced-evidence"));
});
