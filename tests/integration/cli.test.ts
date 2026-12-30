import assert from "node:assert/strict";
import { mkdtempDisposableSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, test } from "node:test";
import { describeDemo, replayDemo } from "../../apps/cli/demo.ts";
import { main } from "../../apps/cli/main.ts";
import type { Report } from "../../packages/evidence/index.ts";
import type { Comparison } from "../../packages/reporting/index.ts";
import type { Request } from "../../packages/shared/index.ts";
import type { Spec } from "../../packages/spec/index.ts";

// Exercise the real command dispatcher and public captures, with no network reads
// or writes. Each output file is private to this invocation of the test suite.
const temp = mkdtempDisposableSync(join(tmpdir(), "permitlab cli "));
after(() => temp.remove());
const spec = "examples/payment-account/permit.yaml";
const source = readFileSync(spec, "utf8");
const corrected = "examples/regression-demo/corrected.json";
const raised = "examples/regression-demo/raised.json";
const seed42 = "examples/regression-demo/seed-42.json";
const recording =
  "scripts/deploy-testnet/experiment-CBOFPA4IUMLQ32G63HEX2TVOCHUTYFLWYETZ53FKJ7AOFB6T5KRAWV65.json";
const trusted: Report = JSON.parse(readFileSync(corrected, "utf8"));

async function invoke(expectedCode: number, ...args: string[]) {
  const lines: string[] = [];
  const code = await main(args, (line) => lines.push(line));
  const output = lines.join("\n");
  assert.equal(code, expectedCode, `${args.join(" ")} returned ${code}. ${output.slice(0, 256)}`);
  return output;
}

test("permitlab --version matches the package release", async () => {
  const manifest = JSON.parse(readFileSync("package.json", "utf8"));
  assert.equal(await invoke(0, "--version"), manifest.version);
});

async function json<T>(code: number, ...args: string[]): Promise<T> {
  return JSON.parse(await invoke(code, ...args, "--json"));
}

test("init accepts a path containing spaces and creates a valid spec", async () => {
  const file = join(temp.path, "my account.yaml");
  const result = await json<{ path: string }>(0, "init", file);
  assert.equal(resolve(result.path), file);
  const validated = await json<{ specHash: string }>(0, "validate", file);
  assert.equal(validated.specHash, trusted.specHash);
});

test("init preserves existing user data", async () => {
  const file = join(temp.path, "existing.yaml");
  writeFileSync(file, "preserve this");
  await invoke(1, "init", file);
  assert.equal(readFileSync(file, "utf8"), "preserve this");
});

test("validate returns the same normalized plan for YAML and JSON with either flag position", async () => {
  const yaml = JSON.parse(await invoke(0, "--json", "validate", spec));
  const result = await json<{ spec: Spec; specHash: string }>(
    0,
    "validate",
    "examples/payment-account/permit.json",
  );
  assert.deepEqual(yaml, result);
  assert.equal(result.spec.limit, "50000000");
  assert.equal(result.specHash, trusted.specHash);
});

test("wrong network and oversized spec are rejected", async () => {
  const file = join(temp.path, "invalid.yaml");
  writeFileSync(file, source.replace("network: testnet", "network: mainnet"));
  assert.match(await invoke(1, "validate", file), /network|testnet/i);
  writeFileSync(file, `${source}\n#${"x".repeat(65536)}`);
  await invoke(1, "validate", file);
});

test("plan sends ordered integer amounts without expected decisions", async () => {
  const plan = await json<{ requests: Request[]; unsupported: string | null; seed: number | null }>(
    0,
    "plan",
    spec,
  );
  assert.equal(plan.unsupported, null);
  assert.equal(plan.seed, null);
  assert.deepEqual(plan.requests, [
    { id: "pay-2", actor: "spender", action: "transfer", amount: "20000000" },
    { id: "over-by-one", actor: "spender", action: "transfer", amount: "30000001" },
  ]);
});

test("a seeded plan reproduces the public boundary run and refuses out-of-range seeds", async () => {
  const known: Report = JSON.parse(readFileSync(seed42, "utf8"));
  const plan = await json<{ requests: Request[]; specHash: string; seed: number }>(
    0,
    "plan",
    spec,
    "--seed",
    "42",
  );
  assert.equal(plan.seed, 42);
  assert.equal(plan.specHash, known.specHash);
  assert.deepEqual(
    plan.requests.map((r) => r.amount),
    known.run.steps.map((s) => s.amount),
  );
  await invoke(1, "plan", spec, "--seed", "4294967296");
});

test("unsupported windows return incomplete coverage before invoking a runner", async () => {
  const file = join(temp.path, "window.yaml");
  writeFileSync(file, source.replace("17280", "9000"));
  const plan = await json<{ requests: Request[]; unsupported: string }>(3, "plan", file);
  assert.ok(plan.unsupported);
  assert.deepEqual(plan.requests, []);
  await invoke(3, "test", file, "--runner", join(temp.path, "no-such-runner"));
});

test("import and export preserve the distinction between submission and enforced simulation", async () => {
  const destination = join(temp.path, "offline.json");
  const result = await json<Report>(
    0,
    "test",
    spec,
    "--recording",
    recording,
    "--out",
    destination,
  );
  assert.equal(result.origin, "recording");
  assert.equal(result.environment, "testnet");
  assert.equal(result.capturedAt, "2026-12-24T21:00:45.841Z");
  assert.deepEqual(
    result.results.map((r) => r.verdict),
    ["PASS", "PASS"],
  );
  const [paid, denied] = result.run.steps;
  assert.equal(paid?.mode, "confirmed-testnet");
  assert.equal(paid?.hash, "a0da2efc8f0dec02390fb06fa2641a647d4c6ccef1a059de1591bf65fd7f269c");
  assert.equal(denied?.mode, "enforced-simulation");
  assert.equal(denied?.code, 3221);
  assert.equal(denied?.hash, undefined);
  assert.deepEqual(JSON.parse(readFileSync(destination, "utf8")), result);
  assert.deepEqual(await json<Report>(0, "report", destination), result);
});

test("the recording loader refuses a PermitLab report in place of raw observations", async () => {
  await invoke(1, "test", spec, "--recording", "examples/regression-demo/testnet.json");
});

test("offline verification states what was checked even for a valid failing report", async () => {
  const result = await json<{ hash: string; integrity: boolean; networkChecked: boolean }>(
    0,
    "verify",
    raised,
  );
  assert.equal(result.hash, JSON.parse(readFileSync(raised, "utf8")).hash);
  assert.equal(result.integrity, true);
  assert.equal(result.networkChecked, false);
});

test("tampered evidence cannot be verified, displayed or used as a comparison baseline", async () => {
  const file = join(temp.path, "altered.json");
  writeFileSync(file, JSON.stringify({ ...trusted, fixtureLimit: "50000001" }));
  await invoke(1, "verify", file);
  await invoke(1, "report", file);
  await invoke(1, "diff", file, corrected);
});

test("a regression and its correction have distinct exit statuses and matching scenario IDs", async () => {
  const regression = await json<Comparison>(2, "diff", corrected, raised);
  const correction = await json<Comparison>(0, "diff", raised, corrected);
  assert.ok(regression.changes.some((c) => c.id === "over-by-one" && c.kind === "regression"));
  assert.ok(correction.changes.some((c) => c.id === "over-by-one" && c.kind === "resolved"));
});

test("a renamed copy of a verified report cannot pass a release comparison", async () => {
  const copy = join(temp.path, "renamed.json");
  writeFileSync(copy, JSON.stringify(trusted));
  for (const candidate of [corrected, copy]) {
    const result = await json<Comparison>(3, "diff", corrected, candidate);
    assert.equal(result.compatible, false);
    assert.match(result.warnings.join(" "), /same report/);
  }
});

test("incompatible coverage cannot produce a successful diff", async () => {
  const result = await json<Comparison>(3, "diff", corrected, seed42);
  assert.equal(result.compatible, false);
  assert.ok(result.warnings.length);
});

test("malformed contract addresses fail before inspection", async () => {
  assert.match(await invoke(1, "inspect", "invalid-address"), /contract|address/i);
});

test("Testnet execution requires an explicit write flag", async () => {
  await invoke(1, "test", spec, "--testnet");
});

test("CI refuses write flags before opening a spec or selecting a signer", async () => {
  const previous = process.env.CI;
  process.env.CI = "true";
  try {
    // A missing path prevents execution even if the guard were removed.
    const missing = join(temp.path, "absent.yaml");
    const message = await invoke(1, "test", missing, "--testnet", "--write-testnet");
    assert.match(message, /outside CI/);
    const info = await json<{ testnetWrites: string }>(0, "doctor");
    assert.equal(info.testnetWrites, "disabled");
  } finally {
    if (previous === undefined) delete process.env.CI;
    else process.env.CI = previous;
  }
});

test("recorded observations cannot be combined with a local cap override", async () => {
  const message = await invoke(
    1,
    "test",
    spec,
    "--recording",
    recording,
    "--fixture-limit",
    "60000000",
  );
  assert.match(message, /execution mode/);
});

test("doctor identifies the runtime without contacting Testnet", async () => {
  const result = await json<{ node: string }>(0, "doctor");
  assert.equal(result.node.replace(/^v/, ""), process.versions.node);
});

test("doctor provides build instructions when no Rust tools are on PATH", async () => {
  const previous = process.env.PATH;
  process.env.PATH = "";
  try {
    const details = await json<{
      tools: unknown;
      localRunner: string;
      rustHint: string | null;
      releases: string;
      buildGuide: string;
    }>(1, "doctor", "--runner", join(temp.path, "missing-runner"));
    assert.match(details.buildGuide, /runners\/soroban-local/);
    assert.match(details.releases, /permit-lab\/releases/);
    if (process.platform === "win32") {
      assert.equal(details.tools, null);
      assert.match(details.localRunner, /--runner wsl:\/mnt/);
    } else {
      assert.deepEqual(details.tools, { cargo: false, rustc: false });
      assert.match(details.rustHint ?? "", /rustup/);
    }
  } finally {
    if (previous === undefined) delete process.env.PATH;
    else process.env.PATH = previous;
  }
});

test("demo verifies the bundled reports and explains two comparison exits offline", async () => {
  const result = await json<Awaited<ReturnType<typeof replayDemo>>>(0, "demo");
  assert.equal(result.offline, true);
  assert.equal(result.environment, "local");
  assert.equal(result.specHash, trusted.specHash);
  assert.equal(result.corrected.hash, trusted.hash);
  assert.equal(result.raised.hash, JSON.parse(readFileSync(raised, "utf8")).hash);
  assert.deepEqual(result.regression, await json<Comparison>(2, "diff", corrected, raised));
  assert.deepEqual(result.correction, await json<Comparison>(0, "diff", raised, corrected));
  const output = await invoke(0, "demo");
  assert.match(output, /Offline replay/);
  assert.match(output, /3\.0000001 XLM/);
  assert.match(
    output,
    /1\. Raised limit · 6 XLM\n {3}Wallet decision: +APPROVED\n {3}Expected decision: +DENIED\n {3}Policy test: +FAIL/,
  );
  assert.match(output, /Spent 5\.0000001 XLM, 1 stroop over budget/);
  assert.match(
    output,
    /2\. Restored limit · 5 XLM\n {3}Wallet decision: +DENIED\n {3}Expected decision: +DENIED\n {3}Policy test: +PASS/,
  );
  assert.match(output, /Spending stayed at 2 XLM \(policy code 3221\)/);
  assert.match(output, /2 \(regression\) → 0 \(fixed\)/);
  assert.match(output, /replace "demo" with "init permit.yaml"/);
});

test("demo lines fit an 80-column console and the icons never replace text verdicts", async () => {
  const demo = await replayDemo(readFileSync(corrected, "utf8"), readFileSync(raised, "utf8"));
  const plain = describeDemo(demo);
  const interactive = describeDemo(demo, true);
  assert.match(interactive, /FAIL ❌/);
  assert.match(interactive, /PASS ✅/);
  assert.equal(interactive.replace(/ [❌✅]/gu, ""), plain);
  assert.ok(plain.split("\n").every((line) => line.length <= 80));
  const fields = plain.split("\n").filter((line) => line.startsWith("   "));
  assert.equal(fields.length, 8);
  assert.ok(fields.every((line) => line.search(/(?<=: +)\S/) === 23));
});

test("demo rejects stale checksums, reordered or duplicated recordings and live flags", async () => {
  const good = readFileSync(corrected, "utf8");
  const bad = readFileSync(raised, "utf8");
  await assert.rejects(
    replayDemo(good, JSON.stringify({ ...trusted, fixtureLimit: "1" })),
    /checksum/,
  );
  await assert.rejects(replayDemo(bad, good), /regression and correction/);
  await assert.rejects(replayDemo(good, good), /regression and correction/);
  await invoke(1, "demo", "--write-testnet");
});

test("demo and doctor explain the offline workflow in help", async () => {
  assert.match(await invoke(0, "--help"), /demo/);
  assert.match(await invoke(0, "demo", "--help"), /No wallet/);
  assert.match(await invoke(0, "doctor", "--help"), /--runner/);
});

test("doctor checks files without invoking them or echoing private paths", async () => {
  const present = await json<{ runnerStatus: string; localRunner: string }>(
    0,
    "doctor",
    "--runner",
    process.execPath,
  );
  assert.equal(present.runnerStatus, "present");
  assert.match(present.localRunner, /No binary executed/);
  const secret = "private-path-do-not-print";
  const absent = await invoke(1, "doctor", "--runner", join(temp.path, secret), "--json");
  assert.ok(!absent.includes(secret));
  assert.equal(JSON.parse(absent).runnerStatus, "missing");
  assert.match(await invoke(1, "doctor", "--runner", temp.path), /permitlab-local/);
  assert.match(await invoke(1, "doctor", "--runner", "relative/path"), /absolute/);
  if (process.platform !== "win32") {
    assert.match(await invoke(1, "doctor", "--runner", "wsl:/bin/test"), /Windows/);
  }
});
