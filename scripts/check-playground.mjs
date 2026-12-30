import assert from "node:assert/strict";
import { accessSync, constants, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { productionOrigin } from "../apps/playground/origin.ts";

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
const pinned = productionOrigin(process.env);
const origin = pinned || "https://preview.example";
let host = "wrong.example";
const server = createServer((req, res) => {
  // Model the production Host on loopback without contacting a public site.
  req.headers.host = host;
  return handler(req, res);
});
await new Promise((ok, reject) => server.once("error", reject).listen(0, "127.0.0.1", ok));
const endpoint = `http://127.0.0.1:${server.address().port}/api/playground`;
try {
  delete process.env.PERMITLAB_PLAYGROUND_ORIGIN;
  if (!pinned) {
    const disabled = await fetch(endpoint);
    assert.equal(disabled.status, 503);
    assert.deepEqual(await disabled.json(), { error: "site_unconfigured" });
    process.env.PERMITLAB_PLAYGROUND_ORIGIN = `${origin}/\n`;
  }
  const mismatch = await fetch(endpoint, { headers: { "X-Forwarded-Host": new URL(origin).host } });
  assert.equal(mismatch.status, 503);
  assert.deepEqual(await mismatch.json(), { error: "site_mismatch" });
  host = new URL(origin).host;
  const probe = await fetch(endpoint);
  assert.equal(probe.status, 405);
  assert.equal(probe.headers.get("allow"), "POST");
  const foreign = await fetch(endpoint, {
    method: "POST",
    headers: { Origin: "https://wrong.example", "X-PermitLab-Run": crypto.randomUUID() },
  });
  assert.equal(foreign.status, 403);
  async function run(cap) {
    const id = crypto.randomUUID();
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: origin,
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
