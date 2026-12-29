import { type Report, verifyReport } from "../../packages/evidence/index.ts";
import { prepareTrial, type Trial } from "../../packages/playground/index.ts";
import { canonical } from "../../packages/spec/index.ts";

export class PlaygroundUnavailable extends Error {
  constructor() {
    super("This site can't run signed tests right now. Download the spec and run it locally.");
    this.name = "PlaygroundUnavailable";
  }
}

export async function runTrial(trial: Trial, signal?: AbortSignal): Promise<Report> {
  const { spec, fixtureLimit } = prepareTrial(trial);
  const id = crypto.randomUUID();
  const timeout = AbortSignal.timeout(20_000);
  try {
    const response = await fetch("/api/playground", {
      method: "POST",
      // Protected preview deployments may require the site's own session cookie.
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error",
      mode: "same-origin",
      headers: { "Content-Type": "application/json", "X-PermitLab-Run": id },
      body: JSON.stringify(trial),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (
      [404, 405].includes(response.status) ||
      response.status >= 500 ||
      (response.ok && !response.headers.get("content-type")?.startsWith("application/json"))
    )
      throw new PlaygroundUnavailable();
    if (response.status === 429)
      throw new Error("The runner is busy. Wait a minute and try again.");
    if (response.status === 400 || response.status === 413)
      throw new Error(
        "The runner rejected these amounts. Check the budget, wallet limit and payments.",
      );
    if (response.status === 403)
      throw new Error("Open Playground directly on the Studio site and try again.");
    if (!response.ok)
      throw new Error("The signed run did not finish. Retry or use the local runner.");
    try {
      if (response.headers.get("x-permitlab-run") !== id) throw new Error();
      const report = await verifyReport(await response.text());
      if (
        report.origin !== "local" ||
        report.seed !== null ||
        report.fixtureLimit !== fixtureLimit ||
        canonical(report.spec) !== canonical(spec) ||
        report.results.some((r) => r.verdict !== "PASS" && r.verdict !== "FAIL")
      )
        throw new Error();
      return report;
    } catch {
      throw new Error("The returned evidence did not verify against this test. Run it again.");
    }
  } catch (error) {
    if (signal?.aborted) throw signal.reason;
    if (timeout.aborted) throw new PlaygroundUnavailable();
    if (error instanceof TypeError) throw new PlaygroundUnavailable();
    throw error;
  }
}
