import type { IncomingMessage, ServerResponse } from "node:http";
import { plan } from "../../packages/engine/index.ts";
import { createReport, verifyReport } from "../../packages/evidence/index.ts";
import { prepareTrial } from "../../packages/playground/index.ts";
import type { ExecutionAdapter } from "../../packages/shared/index.ts";
import { playgroundAdapter } from "../../packages/stellar-adapter/index.ts";

const maxBytes = 1024;
const uuid = /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/;

function readTrial(req: IncomingMessage): Promise<ReturnType<typeof prepareTrial>> {
  return new Promise((resolve, reject) => {
    let length = 0;
    let finished = false;
    const chunks: Buffer[] = [];
    const fail = () => {
      finished = true;
      clearTimeout(timer);
      reject(new Error("Invalid request body"));
    };
    const timer = setTimeout(fail, 3000);
    req.on("error", fail);
    req.on("aborted", fail);
    req.on("data", (chunk: Buffer) => {
      if (finished) return;
      length += chunk.length;
      if (length > maxBytes) return fail();
      chunks.push(chunk);
    });
    req.once("end", () => {
      if (finished) return;
      clearTimeout(timer);
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        const data: unknown = JSON.parse(raw);
        // Studio sends compact JSON. Reject duplicate keys and ambiguous token encodings.
        if (JSON.stringify(data) !== raw) return fail();
        resolve(prepareTrial(data));
      } catch {
        fail();
      }
    });
  });
}

type Options = {
  commit: string;
  adapter: (cap: string) => ExecutionAdapter;
  localOrigin?: string;
  now?: () => number;
};

export function createPlayground({ commit, adapter, localOrigin, now = Date.now }: Options) {
  if (!/^[a-f\d]{40}$/.test(commit)) throw new Error("Playground needs a Git revision.");
  let active = 0;
  const starts: number[] = [];
  return async (req: IncomingMessage, res: ServerResponse) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    const send = (status: number, value: unknown) => {
      res.statusCode = status;
      res.end(JSON.stringify(value));
    };
    if (req.url !== "/api/playground") return send(404, { error: "not_found" });
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return send(405, { error: "post_required" });
    }
    const headers = req.headers;
    const id = headers["x-permitlab-run"];
    const expectedOrigin = localOrigin ?? `https://${headers.host}`;
    if (
      !headers.host ||
      headers.origin !== expectedOrigin ||
      (headers["sec-fetch-site"] && headers["sec-fetch-site"] !== "same-origin") ||
      typeof id !== "string" ||
      !uuid.test(id)
    )
      return send(403, { error: "use_studio" });
    if (headers["content-type"] !== "application/json" || headers["content-encoding"])
      return send(415, { error: "json_required" });
    if (Number(headers["content-length"]) > maxBytes) return send(413, { error: "too_large" });
    // A small sliding window per worker. A public deployment also needs an edge quota.
    const current = now();
    while (starts[0] !== undefined && starts[0] <= current - 60000) starts.shift();
    if (active >= 2 || starts.length >= 30) {
      res.setHeader("Retry-After", "60");
      return send(429, { error: "busy" });
    }
    starts.push(current);
    active++;
    try {
      const trial = await readTrial(req).catch(() => null);
      if (!trial) return send(400, { error: "invalid_trial" });
      if (res.destroyed) return;
      const { spec, fixtureLimit } = trial;
      const { requests, unsupported } = plan(spec, "local");
      if (unsupported) return send(400, { error: "unsupported" });
      const host = adapter(fixtureLimit);
      if (host.environment !== "local") throw new Error();
      const run = await host.execute(requests);
      const report = await createReport({
        spec,
        fixtureLimit,
        run,
        commit,
        seed: null,
        origin: "local",
        capturedAt: new Date().toISOString(),
      });
      if (report.results.some((r) => r.verdict !== "PASS" && r.verdict !== "FAIL"))
        throw new Error();
      await verifyReport(JSON.stringify(report));
      res.setHeader("X-PermitLab-Run", id);
      send(200, report);
    } catch {
      // Never reflect provider messages, filesystem paths or input in the response.
      send(503, { error: "runner_unavailable" });
    } finally {
      active--;
    }
  };
}

export function signedPlayground(commit: string, runner: string, localOrigin?: string) {
  return createPlayground({
    commit,
    localOrigin,
    adapter: (cap) => playgroundAdapter(cap, runner),
  });
}
