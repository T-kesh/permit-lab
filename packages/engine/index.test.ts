import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { StrKey } from "@stellar/stellar-sdk/base";
import type { ExecutionAdapter, Observation, Request, Run, Verdict } from "../shared/index.ts";
import { parseSpec, type Spec } from "../spec/index.ts";
import { experiment } from "../stellar-adapter/index.ts";
import { evaluate, execute, plan } from "./index.ts";

function at<T>(steps: T[], index: number): T {
  const item = steps[index];
  assert.ok(item, `Missing fixture step ${index}`);
  return item;
}

const sample = parseSpec(
  readFileSync(new URL("../../examples/payment-account/permit.yaml", import.meta.url), "utf8"),
);
const pins = JSON.parse(
  readFileSync(new URL("../../contracts/test-fixtures/artifacts.json", import.meta.url), "utf8"),
);

// Synthetic local inputs exercise classification only. The runner tests cover actual signing.
function localRun(): Run {
  const contract = (n: number) => StrKey.encodeContract(new Uint8Array(32).fill(n));
  const initial = { wallet: "100000000", recipient: "50000000", spent: "0" };
  const paid = { wallet: "80000000", recipient: "70000000", spent: "20000000" };
  return {
    identity: {
      account: contract(1),
      policy: contract(2),
      verifier: contract(3),
      token: contract(4),
      recipient: contract(5),
      admin: "06".repeat(32),
      spender: "07".repeat(32),
      protocol: 30,
      hashes: { ...pins },
    },
    steps: [
      {
        amount: "20000000",
        observed: "allow",
        code: null,
        before: initial,
        after: paid,
        ledger: 50001,
        mode: "local",
      },
      {
        amount: "30000001",
        observed: "deny",
        code: 3221,
        before: { ...paid },
        after: { ...paid },
        ledger: 50002,
        mode: "local",
      },
    ],
  };
}

// This loader validates the public capture offline. No network lookup or signing.
const capture = await experiment(
  fileURLToPath(
    new URL(
      "../../scripts/deploy-testnet/experiment-CBOFPA4IUMLQ32G63HEX2TVOCHUTYFLWYETZ53FKJ7AOFB6T5KRAWV65.json",
      import.meta.url,
    ),
  ),
);

function localVerdicts(run: Run, spec = sample): Verdict[] {
  return evaluate(spec, run, "local").map((r) => r.verdict);
}

test("planning strips expected decisions and preserves order without changing the spec", () => {
  const spec = structuredClone(sample);
  const result = plan(spec, "local");
  assert.equal(result.unsupported, null);
  assert.deepEqual(result.requests, [
    { id: "pay-2", actor: "spender", action: "transfer", amount: "20000000" },
    { id: "over-by-one", actor: "spender", action: "transfer", amount: "30000001" },
  ]);
  assert.deepEqual(plan(spec, "local"), result);
  assert.deepEqual(spec, sample);
});

test("execution sends one isolated batch without leaking assertions to the adapter", async () => {
  const calls: (readonly Request[])[] = [];
  const result = await execute(sample, {
    environment: "local",
    async execute(requests) {
      calls.push(requests);
      return localRun();
    },
  });
  assert.deepEqual(calls, [plan(sample, "local").requests]);
  assert.deepEqual(
    result.map((r) => [r.id, r.expected, r.verdict, r.observation?.observed]),
    [
      ["pay-2", "allow", "PASS", "allow"],
      ["over-by-one", "deny", "PASS", "deny"],
    ],
  );
});

type Environment = ExecutionAdapter["environment"];
const unsupported: [string, Environment, (s: Spec) => void][] = [
  [
    "disabled local mode",
    "local",
    (s) => {
      s.execution.local = false;
    },
  ],
  [
    "disabled Testnet mode",
    "testnet",
    (s) => {
      s.execution.testnet = false;
    },
  ],
  [
    "read-only reference",
    "testnet",
    (s) => {
      s.account = capture.identity.account;
      s.execution = { local: false, testnet: false };
    },
  ],
  [
    "administrative signer",
    "local",
    (s) => {
      at(s.steps, 1).actor = "admin";
    },
  ],
  [
    "administrative action",
    "local",
    (s) => {
      at(s.steps, 1).action = "admin";
    },
  ],
  [
    "unknown spending window",
    "local",
    (s) => {
      s.windowLedgers = 17279;
    },
  ],
  [
    "rule expiration",
    "local",
    (s) => {
      s.expiresAt = 56000;
    },
  ],
  [
    "changed Testnet amount",
    "testnet",
    (s) => {
      at(s.steps, 1).amount = "30000000";
    },
  ],
  [
    "reordered Testnet sequence",
    "testnet",
    (s) => {
      s.steps.reverse();
    },
  ],
  [
    "incomplete Testnet sequence",
    "testnet",
    (s) => {
      s.steps.pop();
    },
  ],
];
for (const [name, environment, edit] of unsupported) {
  test(`blocks the entire batch before execution for ${name}`, async () => {
    const spec = structuredClone(sample);
    edit(spec);
    assert.ok(plan(spec, environment).unsupported);
    let calls = 0;
    const results = await execute(spec, {
      environment,
      async execute() {
        calls++;
        return localRun();
      },
    });
    assert.equal(calls, 0);
    assert.deepEqual(
      results.map((r) => [r.id, r.verdict]),
      spec.steps.map((step) => [step.id, "UNSUPPORTED"]),
    );
  });
}

for (const issue of ["RPC timeout", "tx_bad_seq"]) {
  test(`${issue} is an execution error even for an expected denial`, async () => {
    const results = await execute(sample, {
      environment: "testnet",
      async execute() {
        throw new Error(issue);
      },
    });
    assert.deepEqual(
      results.map((r) => r.verdict),
      ["ERROR", "ERROR"],
    );
  });
}

test("a looser spending cap permits a forbidden transfer under the unchanged specification", () => {
  const run = localRun();
  Object.assign(at(run.steps, 1), {
    observed: "allow",
    code: null,
    after: { wallet: "49999999", recipient: "100000001", spent: "50000001" },
  });
  assert.deepEqual(localVerdicts(run), ["PASS", "FAIL"]);
  assert.deepEqual(localVerdicts(localRun()), ["PASS", "PASS"]);
});

test("a genuine policy refusal fails an expected allow", () => {
  const spec = structuredClone(sample);
  spec.limit = "60000000";
  at(spec.steps, 1).expected = "allow";
  assert.deepEqual(localVerdicts(localRun(), spec), ["PASS", "FAIL"]);
});

test("an exact remaining payment succeeds after a denial with unchanged state", () => {
  const spec = structuredClone(sample);
  const run = localRun();
  spec.steps.push({ ...at(spec.steps, 0), id: "remaining", amount: "30000000" });
  run.steps.push({
    ...at(run.steps, 0),
    ledger: 50003,
    amount: "30000000",
    before: { ...at(run.steps, 1).after },
    after: { wallet: "50000000", recipient: "100000000", spent: "50000000" },
  });
  assert.deepEqual(localVerdicts(run, spec), ["PASS", "PASS", "PASS"]);
});

for (const field of ["wallet", "recipient", "spent"] as const) {
  test(`detects an incorrect ${field} delta on an allowed payment`, () => {
    const run = localRun();
    at(run.steps, 0).after[field] = at(run.steps, 0).before[field];
    assert.equal(localVerdicts(run)[0], "FAIL");
  });
  test(`denied transfer must preserve ${field}`, () => {
    const run = localRun();
    at(run.steps, 1).after[field] = "1";
    assert.deepEqual(localVerdicts(run), ["PASS", "FAIL"]);
  });
}

const ambiguous: [string, (observation: Observation) => void][] = [
  [
    "missing policy error",
    (o) => {
      o.code = null;
    },
  ],
  [
    "unrelated contract error",
    (o) => {
      o.code = 3222;
    },
  ],
  [
    "different amount",
    (o) => {
      o.amount = "30000002";
    },
  ],
  [
    "ledger regression",
    (o) => {
      o.ledger = 49999;
    },
  ],
  [
    "nonpositive ledger",
    (o) => {
      o.ledger = 0;
    },
  ],
  [
    "state discontinuity",
    (o) => {
      o.before.spent = "0";
      o.after.spent = "0";
    },
  ],
  [
    "wrong execution mode",
    (o) => {
      o.mode = "enforced-simulation";
    },
  ],
];
for (const [name, edit] of ambiguous) {
  test(`denial is inconclusive with ${name}`, () => {
    const run = localRun();
    edit(at(run.steps, 1));
    assert.deepEqual(localVerdicts(run), ["PASS", "INCONCLUSIVE"]);
  });
}

test("insufficient funds cannot explain a passing denial", () => {
  const spec = structuredClone(sample);
  const run = localRun();
  at(spec.steps, 1).amount = "80000001";
  at(run.steps, 1).amount = "80000001";
  assert.equal(localVerdicts(run, spec)[1], "INCONCLUSIVE");
});

test("unexpected starting funds invalidate an otherwise consistent sequence", () => {
  const run = localRun();
  at(run.steps, 0).before.wallet = "100000001";
  at(run.steps, 0).after.wallet = "80000001";
  at(run.steps, 1).before.wallet = "80000001";
  at(run.steps, 1).after.wallet = "80000001";
  assert.deepEqual(localVerdicts(run), ["INCONCLUSIVE", "INCONCLUSIVE"]);
});

test("a missing tail preserves coverage without discarding the successful payment", () => {
  const run = localRun();
  run.steps.pop();
  assert.deepEqual(localVerdicts(run), ["PASS", "INCONCLUSIVE"]);
});

test("extra evidence invalidates alignment of the whole batch", () => {
  const run = localRun();
  run.steps.push(at(run.steps, 1));
  assert.deepEqual(localVerdicts(run), ["INCONCLUSIVE", "INCONCLUSIVE"]);
});

test("a different protocol invalidates the evidence", () => {
  const run = localRun();
  run.identity.protocol = 29;
  assert.deepEqual(localVerdicts(run), ["INCONCLUSIVE", "INCONCLUSIVE"]);
});

test("checks every executable against its pin", () => {
  for (const name of ["account", "policy", "verifier"] as const) {
    const run = localRun();
    run.identity.hashes[name] = "ab".repeat(32);
    assert.deepEqual(localVerdicts(run), ["INCONCLUSIVE", "INCONCLUSIVE"], name);
  }
});

test("recorded Testnet evidence retains the payment hash and an unsubmitted denial", () => {
  const results = evaluate(sample, capture, "testnet");
  assert.deepEqual(
    results.map((r) => r.verdict),
    ["PASS", "PASS"],
  );
  assert.equal(results[0]?.observation?.hash, capture.steps[0]?.hash);
  assert.equal(results[1]?.observation?.mode, "enforced-simulation");
  assert.equal(results[1]?.observation?.hash, undefined);
});

test("a confirmed payment requires a transaction hash", () => {
  const run = structuredClone(capture);
  delete at(run.steps, 0).hash;
  assert.equal(evaluate(sample, run, "testnet")[0]?.verdict, "INCONCLUSIVE");
});

test("an enforced simulation cannot claim a transaction hash", () => {
  const run = structuredClone(capture);
  at(run.steps, 1).hash = at(run.steps, 0).hash;
  assert.equal(evaluate(sample, run, "testnet")[1]?.verdict, "INCONCLUSIVE");
});

test("Testnet evidence must identify the specified native token", () => {
  const run = structuredClone(capture);
  run.identity.token = localRun().identity.token;
  assert.equal(evaluate(sample, run, "testnet")[0]?.verdict, "INCONCLUSIVE");
});

test("an explicit allow cannot override the independently declared spending limit", () => {
  const spec = structuredClone(sample);
  spec.limit = "19999999";
  assert.equal(localVerdicts(localRun(), spec)[0], "FAIL");
});

test("a wrong first amount invalidates all later observations", () => {
  const run = localRun();
  at(run.steps, 0).amount = "19999999";
  assert.deepEqual(localVerdicts(run), ["INCONCLUSIVE", "INCONCLUSIVE"]);
});

test("a malformed signer or account cannot establish authorization", () => {
  for (const field of ["spender", "admin", "account", "policy", "verifier"] as const) {
    const run = localRun();
    run.identity[field] = "";
    assert.deepEqual(localVerdicts(run), ["INCONCLUSIVE", "INCONCLUSIVE"], field);
  }
});

test("a later spending window cannot prove a cumulative denial", () => {
  const run = localRun();
  at(run.steps, 1).ledger = at(run.steps, 0).ledger + sample.windowLedgers;
  assert.equal(localVerdicts(run)[1], "INCONCLUSIVE");
});

test("the same local ledger cannot provide multiple observations", () => {
  const run = localRun();
  at(run.steps, 1).ledger = at(run.steps, 0).ledger;
  assert.equal(localVerdicts(run)[1], "INCONCLUSIVE");
});
test("simulated approval cannot be treated as a committed balance change", () => {
  const run = structuredClone(capture);
  Object.assign(at(run.steps, 1), {
    observed: "allow",
    code: null,
    after: { wallet: "49999999", recipient: "100000001", spent: "50000001" },
  });
  assert.equal(evaluate(sample, run, "testnet")[1]?.verdict, "INCONCLUSIVE");
});
