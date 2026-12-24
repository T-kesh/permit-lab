import assert from "node:assert/strict";
import test from "node:test";
import { exitCode } from "./index.ts";

test("empty and incomplete runs must block release", () => {
  assert.equal(exitCode([]), 3);
  assert.equal(exitCode(["PASS", "UNSUPPORTED"]), 3);
  assert.equal(exitCode(["INCONCLUSIVE"]), 3);
  assert.equal(exitCode(["PASS"]), 0);
});
test("execution errors take priority over mismatches and missing coverage", () => {
  assert.equal(exitCode(["INCONCLUSIVE", "FAIL"]), 2);
  assert.equal(exitCode(["FAIL", "ERROR"]), 1);
});
