import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parseSpec } from "../spec/index.ts";
import { generate } from "./generate.ts";

const spec = parseSpec(readFileSync("examples/payment-account/permit.yaml", "utf8"));

test("generation is reproducible and independent of fixture configuration", () => {
  const a = generate(spec, 42);
  assert.deepEqual(a, generate(a, 42));
  assert.notDeepEqual(a, generate(spec, 43));
  assert.equal(spec.steps.length, 2);
});
test("boundary probes remain payable even when a broken policy accepts everything", () => {
  for (const limit of ["3", "10", "49999999", "50000000"]) {
    for (const seed of [0, 42, 123456789, 0xffffffff]) {
      const { steps } = generate({ ...spec, limit }, seed);
      const [a, b, c, d] = steps.map((s) => BigInt(s.amount)) as [bigint, bigint, bigint, bigint];
      assert.equal(a + b, BigInt(limit) + 1n);
      assert.equal(a + c, BigInt(limit));
      assert.equal(d, 1n);
      assert.ok(a + b + c + d <= 100000000n);
      assert.deepEqual(
        steps.map((s) => s.expected),
        ["allow", "deny", "allow", "deny"],
      );
    }
  }
});
test("generation rejects unsigned seed overflow and unsupported fixtures", () => {
  for (const seed of [-1, 2.5, 0x100000000, Number.NaN]) assert.throws(() => generate(spec, seed));
  for (const limit of ["1", "2", "50000001"]) assert.throws(() => generate({ ...spec, limit }, 0));
  assert.throws(() => generate({ ...spec, expiresAt: 100 }, 1));
});
