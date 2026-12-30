import { compare, type Report, verifyReport } from "../../packages/sdk/index.ts";

// A successful demo means the two real reports still prove both directions of the
// example. A successful release comparison has a different meaning.
export async function replayDemo(correctedText: string, raisedText: string) {
  const corrected = await verifyReport(correctedText);
  const raised = await verifyReport(raisedText);
  const regression = compare(corrected, raised);
  const correction = compare(raised, corrected);
  const allowed = raised.run.steps[1];
  const denied = corrected.run.steps[1];
  if (
    corrected.origin !== "local" ||
    corrected.spec.steps.length !== 2 ||
    corrected.spec.limit !== corrected.fixtureLimit ||
    BigInt(raised.fixtureLimit) < BigInt(allowed?.after.spent ?? "0") ||
    corrected.spec.steps[1]?.expected !== "deny" ||
    raised.results[0]?.verdict !== "PASS" ||
    allowed?.observed !== "allow" ||
    BigInt(allowed.after.spent) !== BigInt(corrected.spec.limit) + 1n ||
    denied?.observed !== "deny" ||
    denied.code !== 3221 ||
    !regression.compatible ||
    regression.exitCode !== 2 ||
    !regression.changes.some((c) => c.id === "over-by-one" && c.kind === "regression") ||
    !correction.compatible ||
    correction.exitCode !== 0 ||
    !correction.changes.some((c) => c.id === "over-by-one" && c.kind === "resolved")
  ) {
    throw new Error("The bundled runs do not reproduce the expected regression and correction.");
  }
  const summarize = (report: Report) => ({
    hash: report.hash,
    fixtureLimit: report.fixtureLimit,
    capturedAt: report.capturedAt,
    results: report.results,
  });
  return {
    offline: true,
    environment: corrected.environment,
    specHash: corrected.specHash,
    budget: corrected.spec.limit,
    unit: "stroops",
    raised: summarize(raised),
    corrected: summarize(corrected),
    regression,
    correction,
  };
}

function xlm(value: string) {
  return `${value
    .padStart(8, "0")
    .replace(/(\d{7})$/, ".$1")
    .replace(/\.?0+$/, "")} XLM`;
}

export function describeDemo(demo: Awaited<ReturnType<typeof replayDemo>>, symbols = false) {
  const payment = demo.raised.results[1]?.observation;
  if (!payment) throw new Error("Missing demo observations.");
  const decision = (value: "allow" | "deny") => (value === "allow" ? "APPROVED" : "DENIED");
  const section = (title: string, run: typeof demo.raised) => {
    const result = run.results[1];
    const step = result?.observation;
    if (!result || !step) throw new Error("Missing demo observations.");
    const excess = BigInt(step.after.spent) - BigInt(demo.budget);
    const mark = symbols ? (result.verdict === "PASS" ? " ✅" : " ❌") : "";
    const reason =
      excess > 0n
        ? `Spent ${xlm(step.after.spent)}, ${excess} stroop over budget.`
        : `Spending stayed at ${xlm(step.after.spent)} (policy code ${step.code}).`;
    return [
      `${title} · ${xlm(run.fixtureLimit)}`,
      `   Wallet decision:    ${decision(step.observed)}`,
      `   Expected decision:  ${decision(result.expected)}`,
      `   Policy test:        ${result.verdict}${mark}`,
      `   Reason:             ${reason}`,
    ];
  };
  return [
    "PermitLab · Can a successful payment break the rules?",
    "Offline replay of signed Soroban tests. No new payments or network calls.",
    "",
    `Budget ${xlm(demo.budget)} · Already spent ${xlm(payment.before.spent)}`,
    `The bot requests another ${xlm(payment.amount)}. Both runs use the same rule.`,
    "",
    ...section("1. Raised limit", demo.raised),
    "",
    ...section("2. Restored limit", demo.corrected),
    "",
    "Replay verified. Blocking the over-budget payment fixed the failure.",
    `Comparison exits · ${demo.regression.exitCode} (regression) → ${demo.correction.exitCode} (fixed)`,
    "",
    'To create your own test, replace "demo" with "init permit.yaml".',
  ].join("\n");
}
