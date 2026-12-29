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

export function describeDemo(demo: Awaited<ReturnType<typeof replayDemo>>) {
  const payment = demo.raised.results[1]?.observation;
  const fixed = demo.corrected.results[1]?.observation;
  if (!payment || !fixed) throw new Error("Missing demo observations.");
  return [
    "PermitLab · Can a successful payment break the rules?",
    "Offline replay of signed local Soroban tests. No new payments or network calls.",
    "",
    `Budget ${xlm(demo.budget)} · Already spent ${xlm(payment.before.spent)}`,
    `The bot asks for ${xlm(payment.amount)}. The wallet should deny it.`,
    "",
    `1. Raised limit · ${xlm(demo.raised.fixtureLimit)} · FAIL · diff exit ${demo.regression.exitCode}`,
    `   The wallet approved the payment. Spending reached ${xlm(payment.after.spent)}, one stroop over budget.`,
    `2. Restored limit · ${xlm(demo.corrected.fixtureLimit)} · PASS · diff exit ${demo.correction.exitCode}`,
    `   The policy denied it (error ${fixed.code}). Spending stayed at ${xlm(fixed.after.spent)}.`,
    "",
    "Demo passed. Both report digests and verdicts checked. The same rule caught the change.",
    "Next, run permitlab init permit.yaml to create your own spending test.",
  ].join("\n");
}
