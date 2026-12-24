import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { StrKey } from "@stellar/stellar-sdk/base";
import { generate } from "../engine/generate.ts";
import type { Run } from "../shared/index.ts";
import { canonical, digest, parseSpec } from "../spec/index.ts";
import { experiment } from "../stellar-adapter/index.ts";
import { createReport, type Report, verifyReport } from "./index.ts";

const source = new URL(
  "../../scripts/deploy-testnet/experiment-CBOFPA4IUMLQ32G63HEX2TVOCHUTYFLWYETZ53FKJ7AOFB6T5KRAWV65.json",
  import.meta.url,
);
const input = {
  spec: parseSpec(
    readFileSync(new URL("../../examples/payment-account/permit.yaml", import.meta.url), "utf8"),
  ),
  run: await experiment(fileURLToPath(source)),
  origin: "recording" as const,
  seed: null,
  fixtureLimit: "50000000",
  capturedAt: JSON.parse(readFileSync(source, "utf8")).capturedAt as string,
  commit: "c".repeat(40), // test metadata only
};
const report = await createReport(input);

async function rehash(change: (value: Report) => void) {
  const copy = structuredClone(report);
  change(copy);
  const { hash: _old, ...body } = copy;
  return JSON.stringify({ ...body, hash: await digest(body) });
}

test("recorded observations round-trip in compact, pretty and canonical JSON", async () => {
  assert.deepEqual(
    report.results.map((r) => r.verdict),
    ["PASS", "PASS"],
  );
  for (const text of [JSON.stringify(report), JSON.stringify(report, null, 2), canonical(report)])
    assert.deepEqual(await verifyReport(text), report);
});

test("changed metadata invalidates the report digest", async () => {
  await assert.rejects(
    verifyReport(JSON.stringify({ ...report, commit: "0".repeat(40) })),
    /checksum/,
  );
});

test("malformed input is bounded and errors omit imported content", async () => {
  await assert.rejects(verifyReport("ç".repeat(131073)), /256 KiB/);
  await assert.rejects(verifyReport('{"secret":bad}'), /^Error: Invalid evidence JSON/);
  await assert.rejects(verifyReport("[".repeat(100) + "]".repeat(100)), /nested/);
  await assert.rejects(verifyReport('{"hash":"a","hash":"b"}'), /Duplicate/);
  await assert.rejects(verifyReport('{"version":1e0}'), /noncanonical/);
});

function item<T>(items: T[], index: number) {
  const value = items[index];
  assert.ok(value);
  return value;
}

const tampering: [string, (r: Report) => void][] = [
  ["unsupported version", (r) => Object.assign(r, { format: "permitlab/9" })],
  [
    "malformed Git revision",
    (r) => {
      r.commit = "latest";
    },
  ],
  ["unexpected nested fields", (r) => Object.assign(r.run.identity, { secret: "forbidden" })],
  ["wrong network", (r) => Object.assign(r.spec, { network: "public" })],
  [
    "substituted deployment",
    (r) => {
      r.run.identity.verifier = r.run.identity.account;
    },
  ],
  [
    "changed executable",
    (r) => {
      r.run.identity.hashes.account = "f".repeat(64);
    },
  ],
  [
    "invalid account checksum",
    (r) => {
      r.run.identity.account = "C".repeat(56);
    },
  ],
  [
    "out-of-range balance",
    (r) => {
      item(r.run.steps, 0).after.wallet = String(1n << 127n);
    },
  ],
  [
    "stale specification digest",
    (r) => {
      r.spec.limit = "50000001";
    },
  ],
  [
    "capture labeled local",
    (r) => {
      r.environment = "local";
    },
  ],
  ["missing evidence", (r) => r.run.steps.pop()],
  [
    "absent payment hash",
    (r) => {
      delete item(r.run.steps, 0).hash;
    },
  ],
  [
    "simulation with a transaction reference",
    (r) => {
      item(r.run.steps, 1).hash = "f".repeat(64);
    },
  ],
  ["reordered steps", (r) => r.run.steps.reverse()],
  [
    "forged Testnet fixture limit",
    (r) => {
      r.fixtureLimit = "60000000";
    },
  ],
  [
    "seeded Testnet claim",
    (r) => {
      r.seed = 42;
    },
  ],
  [
    "confirmed payment labeled denied",
    (r) => {
      item(r.run.steps, 0).observed = "deny";
    },
  ],
  [
    "denial simulation labeled allowed",
    (r) => {
      item(r.run.steps, 1).observed = "allow";
    },
  ],
  [
    "forged verdict",
    (r) => {
      item(r.results, 1).verdict = "FAIL";
    },
  ],
  [
    "result detached from observation",
    (r) => {
      delete item(r.results, 1).observation;
    },
  ],
  [
    "changed policy error with stale results",
    (r) => {
      item(r.run.steps, 1).code = 3224;
    },
  ],
];
for (const [name, change] of tampering) {
  test(`rejects ${name} despite a fresh checksum`, async () => {
    await assert.rejects(verifyReport(await rehash(change)));
  });
}

test("verification preserves inconclusive outcomes and failed invariants", async () => {
  for (const code of [null, 3221]) {
    const run = structuredClone(input.run);
    const denied = run.steps.at(-1);
    assert.ok(denied);
    denied.code = code;
    if (code) denied.after.wallet = "79999999";
    const text = canonical(await createReport({ ...input, run }));
    assert.equal(
      (await verifyReport(text)).results.at(-1)?.verdict,
      code ? "FAIL" : "INCONCLUSIVE",
    );
  }
});

test("local generator metadata must reproduce the ordered plan", async () => {
  // Synthetic serialization vector only. No local host or network calls.
  const spec = generate(input.spec, 42);
  const run: Run = {
    identity: {
      ...input.run.identity,
      admin: "01".repeat(32),
      spender: "02".repeat(32),
      token: StrKey.encodeContract(new Uint8Array(32).fill(3)),
    },
    steps: spec.steps.map((step, i) => ({
      amount: step.amount,
      observed: "deny",
      code: null,
      ledger: 50001 + i,
      mode: "local",
      before: { wallet: "100000000", spent: "0", recipient: "50000000" },
      after: { wallet: "100000000", spent: "0", recipient: "50000000" },
    })),
  };
  const local = { ...input, spec, run, origin: "local" as const, seed: 42 };
  const verified = await verifyReport(canonical(await createReport(local)));
  assert.equal(verified.seed, 42);
  assert.ok(verified.results.every((r) => r.verdict === "INCONCLUSIVE"));
  await assert.rejects(createReport({ ...local, seed: 43 }), /seed/);
  const first = local.run.steps[0];
  assert.ok(first);
  first.code = 3221;
  await assert.rejects(createReport(local), /fits the configured allowance/);
  const stricter = await createReport({ ...local, fixtureLimit: "1" });
  assert.equal(stricter.results[0]?.verdict, "FAIL");
});
