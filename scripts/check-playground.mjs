import assert from "node:assert/strict";
import { accessSync, constants, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

// Exercise the actual packaged handler and native child using only Node on Linux.
// A loopback server supplies a production-style Host and Origin. No wallet or RPC.
const output = resolve(process.argv[2] || ".vercel/output");
const manifest = JSON.parse(readFileSync(resolve(output, "config.json"), "utf8"));
assert.equal(manifest.version, 3);
// Vercel may omit the trailing filesystem marker in the final deployment.
// Studio's index route must leave /api/playground for the function.
assert.ok(manifest.routes.some((route) => route.src === "^/$" && route.dest === "/index.html"));
for (const route of manifest.routes) {
  if (route.handle) break;
  if (route.src && new RegExp(route.src).test("/api/playground")) {
    assert.equal(route.continue, true, "A route intercepts /api/playground before the function.");
    assert.equal(route.dest, undefined);
  }
}
assert.match(readFileSync(resolve(output, "static/index.html"), "utf8"), /main\.js/);
assert.match(readFileSync(resolve(output, "static/main.js"), "utf8"), /\/api\/playground/);
const dir = resolve(output, "functions/api/playground.func");
accessSync(resolve(dir, "permitlab-local"), constants.X_OK);
const config = JSON.parse(readFileSync(resolve(dir, ".vc-config.json"), "utf8"));
assert.equal(config.runtime, "nodejs24.x");
assert.equal(config.shouldAddHelpers, false);
const { default: handler } = await import(pathToFileURL(resolve(dir, config.handler)).href);
const server = createServer(handler);
await new Promise((ok, reject) => server.once("error", reject).listen(0, "127.0.0.1", ok));
const host = `127.0.0.1:${server.address().port}`;
try {
  delete process.env.PERMITLAB_PLAYGROUND_ORIGIN;
  assert.equal((await fetch(`http://${host}/api/playground`)).status, 503);
  process.env.PERMITLAB_PLAYGROUND_ORIGIN = "https://different.example";
  assert.equal((await fetch(`http://${host}/api/playground`)).status, 503);
  process.env.PERMITLAB_PLAYGROUND_ORIGIN = `https://${host}`;
  const probe = await fetch(`http://${host}/api/playground`);
  assert.equal(probe.status, 405);
  assert.equal(probe.headers.get("allow"), "POST");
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
