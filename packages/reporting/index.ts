import { type Environment, evaluate, pins, type Result } from "../engine/index.ts";
import type { Run } from "../shared/index.ts";
import { canonical, type Spec } from "../spec/index.ts";

export type Comparable = {
  // Verified files have a report digest. Fresh in-memory runs may not.
  hash?: string;
  spec: Spec;
  specHash: string;
  seed: number | null;
  environment: Environment;
  fixtureLimit: string;
  run: Run;
  results: Result[];
  origin: "local" | "testnet" | "recording";
};

export type Comparison = {
  compatible: boolean;
  warnings: string[];
  changes: { id: string; kind: string; detail: string }[];
  exitCode: 0 | 1 | 2 | 3;
};

// Callers verify artifact hashes before comparison. Recompute observations and
// verdicts here to avoid interpreting a changed label as a behavioral change.
function checkRun(report: Comparable, side: string, warn: (message: string) => void) {
  const { run, spec, results, environment, origin } = report;
  if ((environment === "local") !== (origin === "local"))
    warn(`${side} origin conflicts with its execution environment.`);
  if (run.identity.protocol !== 30 || canonical(run.identity.hashes) !== canonical(pins))
    warn(`${side} protocol or executable hashes differ from the reviewed fixture.`);
  if (spec.steps.length !== results.length || spec.steps.length !== run.steps.length)
    warn(`${side} has missing or extra results or observations.`);

  const evaluated = evaluate(spec, run, environment);
  for (const [i, actual] of evaluated.entries()) {
    const supplied = results[i];
    if (!supplied || supplied.id !== actual.id || supplied.expected !== actual.expected) {
      warn(`${side} results do not match scenario order and expectations.`);
      continue;
    }
    if (supplied.verdict !== "PASS" && supplied.verdict !== "FAIL") {
      warn(`${side} has incomplete coverage.`);
      continue;
    }
    if (
      actual.verdict !== supplied.verdict ||
      !actual.observation ||
      !supplied.observation ||
      canonical(actual.observation) !== canonical(supplied.observation)
    )
      warn(`${side} evidence does not support the reported result for ${actual.id}.`);
  }
}

export function compare(baseline: Comparable, candidate: Comparable): Comparison {
  const warnings = new Set<string>();
  const changes: Comparison["changes"] = [];
  const warn = (message: string) => warnings.add(message);
  const change = (id: string, kind: string, detail: string) => changes.push({ id, kind, detail });

  if (baseline.hash && baseline.hash === candidate.hash) {
    warn("Both selections are the same report. Choose two different runs.");
  }

  if (
    baseline.specHash !== candidate.specHash ||
    !/^[a-f0-9]{64}$/.test(baseline.specHash) ||
    canonical(baseline.spec) !== canonical(candidate.spec)
  )
    warn("The normalized specifications, scenario order or digests differ.");
  if (baseline.seed !== candidate.seed) warn("Generator seeds differ.");
  if (baseline.environment !== candidate.environment) warn("Execution environments differ.");
  const start = baseline.run.steps[0]?.before;
  const nextStart = candidate.run.steps[0]?.before;
  if (!start || !nextStart || canonical(start) !== canonical(nextStart))
    warn("The starting balances or spending totals differ or are unavailable.");
  checkRun(baseline, "Baseline", warn);
  checkRun(candidate, "Candidate", warn);

  if (baseline.fixtureLimit !== candidate.fixtureLimit)
    change(
      "fixture",
      "configuration",
      `Spending cap changed from ${baseline.fixtureLimit} to ${candidate.fixtureLimit} stroops.`,
    );
  if (baseline.origin !== candidate.origin)
    change(
      "fixture",
      "provenance",
      `Origin changed from ${baseline.origin} to ${candidate.origin}.`,
    );

  // Coverage changes remain useful even when behavioral comparison is blocked.
  if (
    baseline.environment === "local" &&
    candidate.environment === "local" &&
    canonical(baseline.run.identity) !== canonical(candidate.run.identity)
  ) {
    warn("The deterministic local fixture identities differ.");
  }
  const baselineIds = new Set(baseline.spec.steps.map((step) => step.id));
  const nextIds = new Set(candidate.spec.steps.map((step) => step.id));
  const nextResults = new Map(candidate.results.map((result) => [result.id, result]));
  for (const id of baselineIds) {
    if (!nextIds.has(id) || !nextResults.has(id))
      change(id, "removed", "This scenario or its result is missing from the candidate.");
  }
  for (const [i, { id }] of candidate.spec.steps.entries()) {
    if (!baselineIds.has(id)) change(id, "added", "This scenario is new in the candidate.");
    const verdict = nextResults.get(id)?.verdict;
    if (verdict === "UNSUPPORTED" || verdict === "INCONCLUSIVE" || verdict === "ERROR")
      change(id, verdict.toLowerCase(), `The candidate reported ${verdict}.`);
    const before = baseline.run.steps[i];
    const after = candidate.run.steps[i];
    if (baseline.spec.steps[i]?.id !== id || !before) continue;
    if (!after || before.mode !== after.mode || (before.hash && !after.hash)) {
      warn("Execution methods or available evidence differ.");
      change(id, "reduced-evidence", "The candidate lacks equivalent execution evidence.");
    }
  }

  const error = [baseline, candidate].some((report) =>
    report.results.some((r) => r.verdict === "ERROR"),
  );
  if (warnings.size)
    return { compatible: false, warnings: [...warnings], changes, exitCode: error ? 1 : 3 };

  for (const [i, previous] of baseline.results.entries()) {
    const current = candidate.results[i];
    if (!current) continue;
    const { id } = previous;
    if (previous.verdict === "PASS" && current.verdict === "FAIL")
      change(id, "regression", "The scenario passed before and now fails.");
    if (previous.verdict === "FAIL" && current.verdict === "PASS")
      change(id, "resolved", "The scenario now passes.");
    if (previous.observation?.observed !== current.observation?.observed)
      change(
        id,
        "behavior",
        `Decision changed from ${previous.observation?.observed} to ${current.observation?.observed}.`,
      );
  }
  return {
    compatible: true,
    warnings: [],
    changes,
    exitCode: candidate.results.some((r) => r.verdict === "FAIL") ? 2 : 0,
  };
}
