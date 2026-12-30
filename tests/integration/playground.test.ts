import assert from "node:assert/strict";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { test } from "node:test";
import { configuredOrigin, productionOrigin } from "../../apps/playground/origin.ts";
import { createPlayground } from "../../apps/playground/service.ts";
import { verifyReport } from "../../packages/evidence/index.ts";
import type { ExecutionAdapter } from "../../packages/shared/index.ts";

const trial = { budget: "5", cap: "6", amounts: ["2", "3.0000001"] };
const raw = JSON.stringify(trial);
const commit = "1".repeat(40);
test("only PermitLab production builds pin the reviewed public origin", () => {
  const env = {
    VERCEL: "1",
    VERCEL_ENV: "production",
    VERCEL_PROJECT_PRODUCTION_URL: "permitlab.vercel.app",
  };
  const repo = {
    VERCEL: "1",
    VERCEL_ENV: "production",
    VERCEL_PROJECT_NAME: "permitlab",
    VERCEL_GIT_REPO_OWNER: "T-kesh",
    VERCEL_GIT_REPO_SLUG: "permit-lab",
  };
  for (const target of [env, repo]) {
    assert.equal(productionOrigin(target), "https://permitlab.vercel.app");
    assert.equal(productionOrigin({ ...target, VERCEL_ENV: "preview" }), "");
    assert.equal(productionOrigin({ ...target, VERCEL_ENV: "development" }), "");
    assert.equal(productionOrigin({ ...target, VERCEL: "0" }), "");
  }
  assert.equal(productionOrigin({ ...env, VERCEL_PROJECT_PRODUCTION_URL: "other.vercel.app" }), "");
  assert.equal(productionOrigin({ ...repo, VERCEL_GIT_REPO_OWNER: "other" }), "");
  assert.equal(productionOrigin({}), "");
});

test("preview origin parsing accepts HTTPS origins and rejects paths and credentials", () => {
  assert.equal(configuredOrigin(" https://PREVIEW.example:443/\n"), "https://preview.example");
  for (const invalid of [
    undefined,
    "",
    "http://preview.example",
    "https://example.org/preview",
    "https://test@example.org",
    "https://test.example#abc",
    "https://preview.example?query",
    "https://a,b",
    "https://preview.example:65536",
  ]) {
    assert.equal(configuredOrigin(invalid), "");
  }
});
const recording = JSON.parse(
  readFileSync(new URL("../../examples/regression-demo/raised.json", import.meta.url), "utf8"),
);
async function fixture(adapter: (cap: string) => ExecutionAdapter, now?: () => number) {
  const server = createServer(createPlayground({ commit, adapter, now }));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const info = server.address();
  assert.ok(info && typeof info === "object");
  const host = `127.0.0.1:${info.port}`;
  const url = `http://${host}/api/playground`;
  const post = (body = raw, extra: Record<string, string> = {}) =>
    fetch(url, {
      method: "POST",
      body,
      headers: {
        "content-type": "application/json",
        origin: `https://${host}`,
        "x-permitlab-run": crypto.randomUUID(),
        ...extra,
      },
    });
  return {
    post,
    url,
    async [Symbol.asyncDispose]() {
      server.closeAllConnections();
      server.close();
    },
  };
}

test("Playground returns verifiable evidence and keeps expected decisions out of host input", async () => {
  await using f = await fixture((cap) => {
    assert.equal(cap, "60000000");
    return {
      environment: "local",
      async execute(requests) {
        assert.deepEqual(
          requests.map((r) => r.amount),
          ["20000000", "30000001"],
        );
        for (const r of requests)
          assert.deepEqual(Object.keys(r).sort(), ["action", "actor", "amount", "id"]);
        return recording.run;
      },
    };
  });
  const id = crypto.randomUUID();
  const result = await f.post(raw, { "x-permitlab-run": id });
  assert.equal(result.status, 200);
  assert.equal(result.headers.get("x-permitlab-run"), id);
  assert.equal(result.headers.get("cache-control"), "no-store");
  assert.equal(result.headers.get("access-control-allow-origin"), null);
  const report = await verifyReport(await result.text());
  assert.equal(report.commit, commit);
  assert.equal(report.spec.execution.testnet, false);
  assert.deepEqual(
    report.results.map((r) => r.verdict),
    ["PASS", "FAIL"],
  );
});

test("Playground rejects cross-site or malformed requests before starting a runner", async () => {
  let started = 0;
  await using f = await fixture(() => {
    started++;
    throw new Error("should never start");
  });
  assert.equal((await fetch(f.url)).status, 405);
  assert.equal((await fetch(`${f.url}?x`)).status, 404);
  for (const bad of [
    { origin: "https://example.invalid" },
    { "x-permitlab-run": "bad" },
    { "sec-fetch-site": "cross-site" },
  ] as Record<string, string>[]) {
    assert.equal((await f.post(raw, bad)).status, 403);
  }
  assert.equal((await f.post(raw, { "content-type": "text/plain" })).status, 415);
  assert.equal((await f.post(raw, { "content-encoding": "gzip" })).status, 415);
  assert.equal((await f.post(" ".repeat(1025))).status, 413);
  for (const body of [
    "",
    raw.slice(1),
    raw.replace('"cap":', '"cap":"5","cap":'),
    JSON.stringify({ ...trial, runner: "external" }),
    JSON.stringify({ ...trial, amounts: ["8", "3"] }),
    JSON.stringify({ ...trial, execution: { testnet: true } }),
    JSON.stringify({ ...trial, cap: 6 }),
  ]) {
    assert.equal((await f.post(body)).status, 400);
  }
  assert.equal(started, 0);
});

test("Playground withholds raw failure text, unsupported results and incomplete evidence", async () => {
  for (const execute of [
    async () => {
      throw new Error("private file path");
    },
    async () => ({ ...recording.run, steps: [] }),
    async () => ({
      ...recording.run,
      steps: recording.run.steps.map((s: object) => ({ ...s, ledger: 1 })),
    }),
  ]) {
    await using f = await fixture(() => ({ environment: "local", execute }));
    const result = await f.post();
    assert.equal(result.status, 503);
    assert.deepEqual(await result.json(), { error: "runner_unavailable" });
    assert.equal(result.headers.get("x-permitlab-run"), null);
  }
});

test("two concurrent runs per worker and sliding window cap recover after completion", async () => {
  let release = () => {};
  let started = () => {};
  const gate = new Promise<void>((done) => {
    release = done;
  });
  const both = new Promise<void>((done) => {
    started = done;
  });
  let active = 0;
  let now = 1000;
  await using f = await fixture(
    () => ({
      environment: "local",
      async execute() {
        active++;
        if (active === 2) started();
        await gate;
        return recording.run;
      },
    }),
    () => now,
  );
  const pending = Promise.all([f.post(), f.post()]);
  await both;
  const limit = await f.post();
  release();
  assert.equal(limit.status, 429);
  assert.equal(limit.headers.get("retry-after"), "60");
  assert.deepEqual(
    (await pending).map((res) => res.status),
    [200, 200],
  );
  for (let i = 2; i < 30; i++) assert.equal((await f.post("{}")).status, 400);
  assert.equal((await f.post()).status, 429);
  now += 60000;
  assert.equal((await f.post()).status, 200);
});
