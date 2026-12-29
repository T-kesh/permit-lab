import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

// Exercise the actual packaged handler and native child using only Node on Linux.
// A loopback server supplies a production-style Host and Origin. No wallet or RPC.
const dir = resolve(process.argv[2] || ".vercel/output", "functions/api/playground.func");
const config = JSON.parse(readFileSync(resolve(dir, ".vc-config.json"), "utf8"));
assert.equal(config.shouldAddHelpers, false);
const { default: handler } = await import(pathToFileURL(resolve(dir, config.handler)).href);
const server = createServer(handler);
await new Promise((ok, reject) => server.once("error", reject).listen(0, "127.0.0.1", ok));
const host = `127.0.0.1:${server.address().port}`;
try {
  delete process.env.PERMITLAB_PLAYGROUND_ORIGIN;
  assert.equal((await fetch(`http://${host}/api/playground`)).status, 503);
  process.env.PERMITLAB_PLAYGROUND_ORIGIN = `https://${host}`;
  async function run(cap) {
    const id = crypto.randomUUID();
    const res = await fetch(`http://${host}/api/playground`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: `https://${host}`,
        "X-PermitLab-Run": id,
      },
      body: JSON.stringify({ budget: "4.25", cap, amounts: ["1.25", "3", "0.0000001"] }),
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("x-permitlab-run"), id);
    const report = await res.json();
    assert.equal(report.origin, "local");
    assert.equal(report.run.steps[0].before.spent, "0");
    assert.equal(report.run.steps[1].after.spent, "42500000");
    assert.match(report.commit, /^[a-f0-9]{40}$/);
    return report;
  }
  const raised = await run("5");
  const fixed = await run("4.25");
  assert.equal(raised.specHash, fixed.specHash);
  assert.equal(raised.run.steps[2].after.spent, "42500001");
  assert.equal(raised.results[2].verdict, "FAIL");
  assert.equal(fixed.run.steps[2].code, 3221);
  assert.deepEqual(fixed.run.steps[2].before, fixed.run.steps[2].after);
  assert.ok(fixed.results.every((r) => r.verdict === "PASS"));
  console.log(
    "Packaged handler verified the one-stroop regression and resolution at",
    fixed.commit,
  );
} finally {
  server.close();
}
