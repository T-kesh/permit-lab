import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { crc32 } from "node:zlib";
import { parse } from "yaml";
import { plan } from "../engine/index.ts";
import { createReport, type Report, verifyReport } from "../evidence/index.ts";
import { digest, parseSpec } from "../spec/index.ts";
import {
  boundaryTrial,
  exportRegression,
  paymentCases,
  prepareTrial,
  type Trial,
  trialYaml,
} from "./index.ts";

const base: Trial = { budget: "5", cap: "6", amounts: ["2", "3.0000001"] };
const recording = (name: string): Promise<Report> =>
  verifyReport(
    readFileSync(new URL(`../../examples/regression-demo/${name}.json`, import.meta.url), "utf8"),
  );

test("trial budget determines expected decisions independently of the wallet cap", () => {
  const trial = {
    ...base,
    budget: "1.250",
    amounts: ["0.5", "0.7500001", "0.7500000", "0.0000001"],
  };
  const { spec, fixtureLimit } = prepareTrial(trial);
  assert.equal(fixtureLimit, "60000000");
  assert.equal(spec.limit, "12500000");
  assert.deepEqual(
    spec.steps.map((s) => [s.id, s.amount, s.expected]),
    [
      ["pay-1", "5000000", "allow"],
      ["pay-2", "7500001", "deny"],
      ["pay-3", "7500000", "allow"],
      ["pay-4", "1", "deny"],
    ],
  );
  assert.deepEqual(prepareTrial({ ...trial, cap: "0.0000001" }).spec, spec);
  assert.equal(spec.account, "fixture");
  assert.deepEqual(spec.execution, { local: true, testnet: false });
  assert.equal(plan(spec, "local").requests.length, 4);
  assert.equal(plan(spec, "testnet").requests.length, 0);
  assert.deepEqual(parseSpec(trialYaml(trial)), spec);
});

test("trial inputs reject extra controls, missing fields, malformed arrays and prototype pollution", () => {
  for (const bad of [
    undefined,
    null,
    [],
    true,
    "{}",
    {},
    { budget: 1 },
    { ...base, runner: "bad" },
    { ...base, execution: { testnet: true } },
    JSON.parse('{"budget":"5","cap":"6","amounts":["2"],"__proto__":{}}'),
    Object.create(base),
    { ...base, amounts: "1" },
    { ...base, amounts: [] },
    { ...base, amounts: Array(9).fill("1") },
    { ...base, amounts: new Array(1) },
    { ...base, amounts: Object.assign(["1"], { extra: "2" }) },
  ]) {
    assert.throws(() => prepareTrial(bad), /Provide only|Enter between/);
  }
});

test("all fields require positive canonical decimal strings with at most seven fractional digits", () => {
  for (const bad of [
    0,
    1,
    NaN,
    {},
    null,
    undefined,
    [],
    false,
    "",
    "0",
    "0.0000000",
    " 1",
    "1\n",
    "1.",
    ".1",
    "001.2",
    "00.2",
    "-1",
    "+1",
    "1,2",
    "0.00000001",
    "1e-7",
    "1".repeat(80),
    "secret-token",
  ]) {
    assert.throws(() => prepareTrial({ ...base, budget: bad }), /^Error: Budget/);
    assert.throws(() => prepareTrial({ ...base, cap: bad }), /^Error: Wallet limit/);
    assert.throws(() => prepareTrial({ ...base, amounts: ["1", bad] }), /^Error: Payment 2/);
  }
  assert.throws(() => prepareTrial({ ...base, cap: "10" }), /9.9999999/);
  assert.throws(() => boundaryTrial("10", "1"), /9.9999999/);
  assert.throws(() => boundaryTrial("1", "0"), /at least/);
});

test("every payment counts towards funding, even after an expected denial", () => {
  assert.throws(() => prepareTrial({ ...base, amounts: ["9", "1.0000001"] }), /within 10 XLM/);
  assert.equal(prepareTrial({ ...base, amounts: ["10.0000000"] }).spec.steps[0]?.expected, "deny");
  assert.equal(prepareTrial({ ...base, amounts: Array(8).fill("1.25") }).spec.steps.length, 8);
});

test("boundary generation hits the smaller limit exactly and adds one stroop", () => {
  for (const [budget, cap, amounts, last] of [
    ["5", "6", ["2.5", "2.5", "0.0000001"], "deny"],
    ["6", "5", ["2.5", "2.5", "0.0000001"], "allow"],
    ["5", "5", ["2.5", "2.5", "0.0000001"], "deny"],
    ["9.9999999", "9.9999999", ["4.9999999", "5", "0.0000001"], "deny"],
    ["0.0000001", "1", ["0.0000001", "0.0000001"], "deny"],
    ["0.0000002", "0.0000001", ["0.0000001", "0.0000001"], "allow"],
    ["0.0000001", "0.0000001", ["0.0000001", "0.0000001"], "deny"],
    ["0.0000003", "1", ["0.0000001", "0.0000002", "0.0000001"], "deny"],
  ] as const) {
    const trial = boundaryTrial(budget, cap);
    assert.deepEqual(trial, { budget, cap, amounts });
    const { spec } = prepareTrial(trial);
    assert.equal(spec.steps.at(-1)?.expected, last);
    assert.ok(spec.steps.slice(0, -1).every((s) => s.expected === "allow"));
    assert.deepEqual(parseSpec(trialYaml(trial)), spec);
  }
});

test("finder keeps a passing prefix, skips an equivalent draft and handles incomplete rows", () => {
  const extend = paymentCases({ ...base, amounts: ["2", "1"] });
  assert.deepEqual(extend[0]?.amounts, ["2", "1", "2.0000001"]);
  const equivalent = paymentCases({ ...base, amounts: ["2.50", "2.5000000", "0.0000001"] });
  assert.deepEqual(equivalent[0]?.amounts, ["5.0000001"]);
  assert.ok(equivalent.every((c) => c.amounts.join(",") !== "2.5,2.5,0.0000001"));
  assert.deepEqual(paymentCases({ ...base, amounts: [""] })[0]?.amounts, [
    "2.5",
    "2.5",
    "0.0000001",
  ]);
  assert.throws(() => paymentCases({ ...base, cap: "10" }), /Wallet limit/);
});

test("finder produces distinct funded cases across equal, tiny, reversed and maximum limits", () => {
  const limits = [
    "0.0000001",
    "0.0000002",
    "0.0000003",
    "0.1000001",
    "4.25",
    "5",
    "6",
    "9.9999999",
  ];
  for (const budget of limits)
    for (const cap of limits) {
      const draft = { ...base, budget, cap };
      const cases = paymentCases(draft);
      const seen = new Set([draft.amounts.join(",")]);
      assert.ok(cases.length >= 2);
      for (const probe of cases) {
        const key = probe.amounts.join(",");
        assert.ok(!seen.has(key), key);
        seen.add(key);
        const { spec, fixtureLimit } = prepareTrial({ ...draft, amounts: probe.amounts });
        let actual = 0n;
        const mismatch = spec.steps.some((step) => {
          const next = actual + BigInt(step.amount);
          const allowed = next <= BigInt(fixtureLimit);
          if (allowed) actual = next;
          return allowed !== (step.expected === "allow");
        });
        assert.equal(mismatch, budget !== cap, JSON.stringify({ budget, cap, key }));
      }
    }
});

// Read the central directory independently of the writer. Use Node's own CRC
// implementation to verify every local member and its matching directory entry.
function unpack(archive: Uint8Array) {
  const zip = Buffer.from(archive);
  const end = zip.length - 22;
  assert.equal(zip.readUInt32LE(end), 0x06054b50);
  assert.equal(zip.readUInt16LE(end + 10), 4);
  let cursor = zip.readUInt32LE(end + 16);
  assert.equal(cursor + zip.readUInt32LE(end + 12), end);
  const files: Record<string, string> = {};
  for (let i = 0; i < 4; i++) {
    assert.equal(zip.readUInt32LE(cursor), 0x02014b50);
    const offset = zip.readUInt32LE(cursor + 42);
    assert.equal(zip.readUInt32LE(offset), 0x04034b50);
    assert.equal(zip.readUInt16LE(cursor + 10), 0);
    assert.deepEqual(zip.subarray(offset + 4, offset + 30), zip.subarray(cursor + 6, cursor + 32));
    const length = zip.readUInt16LE(cursor + 28);
    const name = zip.toString("utf8", cursor + 46, cursor + 46 + length);
    assert.equal(zip.toString("utf8", offset + 30, offset + 30 + length), name);
    const start = offset + 30 + length;
    const data = zip.subarray(start, start + zip.readUInt32LE(cursor + 24));
    assert.equal(crc32(data), zip.readUInt32LE(cursor + 16));
    files[name] = data.toString("utf8");
    cursor += 46 + length;
  }
  assert.equal(cursor, end);
  assert.deepEqual(Object.keys(files).sort(), [
    ".github/workflows/permitlab.yml",
    "README.md",
    "evidence.json",
    "permit.yaml",
  ]);
  return files;
}

// Re-evaluate real local observations with equivalent Playground step names.
async function trialReport(name: "raised" | "corrected") {
  const { commit, capturedAt, run } = await recording(name);
  const input = prepareTrial({ ...base, cap: name === "raised" ? "6" : "5" });
  return createReport({ ...input, commit, capturedAt, run, seed: null, origin: "local" });
}

test("export round-trips the spec and report and pins both release downloads before use", async () => {
  for (const name of ["raised", "corrected"] as const) {
    const report = await trialReport(name);
    const archive = await exportRegression(report);
    assert.deepEqual(archive, await exportRegression(report));
    const files = unpack(archive);
    assert.equal(await digest(parseSpec(files["permit.yaml"] ?? "")), report.specHash);
    assert.deepEqual(await verifyReport(files["evidence.json"] ?? ""), report);
    const wf = parse(files[".github/workflows/permitlab.yml"] ?? "");
    const job = wf.jobs.spending;
    assert.equal(job.env.FIXTURE_LIMIT, report.fixtureLimit);
    assert.equal(job["runs-on"], "ubuntu-24.04");
    assert.deepEqual(wf.permissions, { contents: "read" });
    for (const step of job.steps.filter((s: { uses?: string }) => s.uses))
      assert.match(step.uses, /@[0-9a-f]{40}$/);
    const run = job.steps.at(-1).run;
    assert.match(run, /releases\/download\/v0\.1\.0/);
    assert.match(run, /sha256sum --check --strict/);
    assert.equal(run.match(/^[a-f0-9]{64} {2}permitlab-/gm)?.length, 2);
    assert.ok(run.indexOf("sha256sum") < run.indexOf("tar -xzf"));
    assert.match(run, /--fixture-limit "\$FIXTURE_LIMIT"/);
    assert.doesNotMatch(run, /--write-testnet|--testnet/);
    assert.match(files["README.md"] ?? "", /FIXTURE_LIMIT to\n"50000000"/);
    assert.match(
      files["README.md"] ?? "",
      name === "raised" ? /fail with exit 2/ : /pass with exit 0/,
    );
  }
});

test("export refuses unrelated reports, altered evidence and specs with rewritten expectations", async () => {
  for (const name of ["raised", "corrected", "testnet", "seed-42"]) {
    const unrelated = await recording(name);
    await assert.rejects(exportRegression(unrelated), /Playground/);
  }
  const valid = await trialReport("raised");
  await assert.rejects(exportRegression({ ...valid, fixtureLimit: "50000000" }), /checksum/);
  await assert.rejects(exportRegression({ ...valid, fixtureLimit: "1\nunsafe: true" }));
  const { spec, run, commit, capturedAt, origin, fixtureLimit, seed } = valid;
  const step = spec.steps[1];
  assert.ok(step);
  step.expected = "allow";
  const unrelated = await createReport({
    spec,
    run,
    commit,
    capturedAt,
    origin,
    fixtureLimit,
    seed,
  });
  await assert.rejects(exportRegression(unrelated), /Playground/);
});
