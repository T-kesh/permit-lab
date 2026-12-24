import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { canonical, digest, parseSpec, validateNormalized } from "./index.ts";

function example(ext: string): string {
  return readFileSync(
    new URL(`../../examples/payment-account/permit.${ext}`, import.meta.url),
    "utf8",
  );
}
const json = example("json");
const yaml = example("yaml");
const expected = parseSpec(json);
const address = "CBOFPA4IUMLQ32G63HEX2TVOCHUTYFLWYETZ53FKJ7AOFB6T5KRAWV65";

test("examples normalize to one ordered plan in integer units", async () => {
  assert.deepEqual(parseSpec(yaml), expected);
  assert.deepEqual(
    expected.steps.map((step) => step.amount),
    ["20000000", "30000001"],
  );
  assert.equal(expected.limit, "50000000");
  assert.equal(
    await digest(expected),
    "d1a1331e4158a0389968067f6a49d9b236f907cffe7fe7e36261be632037a4a1",
  );
});

test("key ordering, role lists and equivalent XLM text preserve the digest", async () => {
  const reordered = yaml
    .replace("admin, transfer", "transfer, admin")
    .replace('"2"', '"2.0"')
    .replace("version: 1\nnetwork: testnet", "network: testnet\nversion: 1");
  assert.equal(await digest(parseSpec(reordered)), await digest(expected));
  assert.notEqual(
    await digest({ ...expected, steps: [...expected.steps].reverse() }),
    await digest(expected),
  );
});

test("expected outcomes remain independent of a changed allowance", () => {
  assert.deepEqual(parseSpec(yaml.replace('"5"', '"8"')).steps, expected.steps);
});

test("smallest amount and signed i128 maximum remain exact", () => {
  assert.equal(parseSpec(yaml.replace('"5"', '"0.0000001"')).limit, "1");
  assert.equal(
    parseSpec(yaml.replace('"5"', '"17014118346046923173168730371588.4105727"')).limit,
    ((1n << 127n) - 1n).toString(),
  );
});

test("normalized evidence keeps stroops and rejects decimals and ambiguous integers", () => {
  assert.deepEqual(validateNormalized(expected), expected);
  for (const limit of ["1.2", "03", 5, "0", (1n << 127n).toString()]) {
    assert.throws(() => validateNormalized({ ...expected, limit }), /limit/);
  }
});

test("read-only contract addresses must pass a Stellar checksum", () => {
  const inspect = { ...expected, account: address, execution: { local: false, testnet: false } };
  assert.deepEqual(validateNormalized(inspect), inspect);
  assert.throws(
    () => validateNormalized({ ...inspect, account: `${address.slice(0, -1)}A` }),
    /account/,
  );
  assert.throws(
    () => validateNormalized({ ...inspect, account: `G${address.slice(1)}` }),
    /account/,
  );
});

test("ledger expiry is an explicit field independent of window length", () => {
  assert.equal(parseSpec(yaml.replace("null", "4294967295")).expiresAt, 4294967295);
  assert.equal(expected.expiresAt, null);
  for (const expiry of ["~", "NULL", "", "0", "4.9", "1e3", "4294967296", '"50"']) {
    assert.throws(() => parseSpec(yaml.replace("null", expiry)));
  }
});

const invalid: [string, string, string, RegExp][] = [
  ["unsupported version", "version: 1", "version: 2", /version/],
  ["wrong network", "testnet", "mainnet", /network/],
  ["unknown implementation", "oz-0.8.0", "custom", /implementation/],
  ["writes to an external account", "fixture", address, /execution/],
  ["incorrect asset", "CDLZ", "CDLX", /token.id/],
  ["wrong precision", "decimals: 7", "decimals: 6", /token.decimals/],
  ["unknown actor", "actor: spender", "actor: nobody", /steps.0.actor/],
  ["unknown operation", "action: transfer", "action: issue", /steps.0.action/],
  ["conflicting rules", "deny: [admin]", "deny: [transfer]", /actors.spender/],
  ["missing rule", "deny: [admin]", "deny: []", /actors.spender/],
  ["contradictory allow", "action: transfer", "action: admin", /steps.0.expected/],
  ["unknown decision", "expected: deny", "expected: skip", /steps.1.expected/],
  ["negative amount", '"2"', '"-2"', /steps.0.amount/],
  ["zero transfer", '"2"', '"0.0000000"', /steps.0.amount/],
  ["implicit number", '"2"', "2", /steps.0.amount/],
  ["excess precision", '"2"', '"2.00000000"', /steps.0.amount/],
  ["exponent notation", '"2"', '"2e1"', /steps.0.amount/],
  ["leading zero", '"2"', '"02"', /steps.0.amount/],
  ["signed i128 overflow", '"5"', '"17014118346046923173168730371588.4105728"', /limit/],
  ["unbounded window", "17280", "0", /windowLedgers/],
  ["unsafe ledger", "17280", "9007199254740993", /integers/],
  ["implicit execution choice", "local: true", "local: yes", /execution.local/],
  ["repeated scenario", "over-by-one", "pay-2", /Duplicate scenario/],
  ["scenario path", "pay-2", "../path", /steps.0.id/],
  ["unknown field", "limit:", "limt: '2'\nlimit:", /Unknown field/],
  ["duplicate YAML key", "local: true", "local: true\n  local: false", /DUPLICATE_KEY/],
  ["explicit YAML tags", '"5"', "!!str 5", /tags/],
  ["anchors and aliases", '"5"', '&amount "5"', /anchors/],
  ["merge key", "limit:", "<<: {}\nlimit:", /mapping key/],
  ["prototype key", "limit:", "__proto__: {}\nlimit:", /mapping key/],
];
for (const [name, before, after, reason] of invalid) {
  test(`rejects ${name}`, () =>
    assert.throws(() => parseSpec(yaml.replace(before, after)), reason));
}

test("rejects duplicate JSON keys even when escaped", () => {
  assert.throws(
    () => parseSpec(json.replace('"version"', '"ver\\u0073ion": 3, "version"')),
    /DUPLICATE_KEY/,
  );
});

test("rejects multiple documents, excessive nesting and oversize UTF-8", () => {
  assert.throws(() => parseSpec(`${yaml}\n---\n${yaml}`), /MULTIPLE_DOCS/);
  assert.throws(() => parseSpec(`${"[".repeat(30)}0${"]".repeat(30)}`), /nested/);
  assert.throws(() => parseSpec(`${yaml}\n#${"€".repeat(22000)}`), /64 KiB/);
});

test("requires a bounded nonempty list of scenarios", () => {
  const steps = Array.from({ length: 65 }, (_, i) => ({ ...expected.steps[0], id: `p${i}` }));
  assert.throws(() => validateNormalized({ ...expected, steps: [] }), /steps/);
  assert.throws(() => validateNormalized({ ...expected, steps }), /steps/);
});

test("canonical bytes sort nested keys lexically and match independent SHA-256", async () => {
  const data = { b: [{ 2: "β", 10: "a" }], a: null };
  const serialized = '{"a":null,"b":[{"10":"a","2":"β"}]}';
  assert.equal(canonical(data), serialized);
  assert.equal(await digest(data), createHash("sha256").update(serialized).digest("hex"));
});

test("canonicalization refuses lossy conversions", () => {
  for (const value of [
    1.2,
    Number.NaN,
    Infinity,
    9007199254740992,
    1n,
    undefined,
    new Date(),
    Array(1),
  ]) {
    assert.throws(() => canonical({ value }));
  }
});
