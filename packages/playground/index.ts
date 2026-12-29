import { stringify } from "yaml";
import { type Report, verifyReport } from "../evidence/index.ts";
import { canonical, NATIVE_TOKEN, type Spec, validateNormalized } from "../spec/index.ts";
import { regressionZip } from "./regression.ts";

export type Trial = { budget: string; cap: string; amounts: string[] };

const funding = 100_000_000n;
const maxSteps = 8;

// Both the editor and the endpoint consume decimal XLM. Only integer strings
// cross the adapter boundary. Reject ambiguous values before converting them.
function stroops(value: unknown, field: string): bigint {
  if (typeof value !== "string" || !/^(0|[1-9][0-9]?)(\.[0-9]{1,7})?$/.test(value)) {
    throw new Error(`${field} needs an XLM amount such as 1.25 with up to seven decimal places.`);
  }
  const [whole, fraction = ""] = value.split(".");
  const amount = BigInt(whole + fraction.padEnd(7, "0"));
  if (amount === 0n) throw new Error(`${field} must be at least 0.0000001 XLM.`);
  return amount;
}

function limit(value: unknown, field: string): bigint {
  const amount = stroops(value, field);
  if (amount >= funding) throw new Error(`${field} must be at most 9.9999999 XLM.`);
  return amount;
}

function xlm(value: bigint | string) {
  const padded = value.toString().padStart(8, "0");
  const fraction = padded.slice(-7).replace(/0+$/, "");
  return padded.slice(0, -7) + (fraction ? `.${fraction}` : "");
}

export function prepareTrial(input: unknown): { spec: Spec; fixtureLimit: string } {
  if (
    !input ||
    typeof input !== "object" ||
    Array.isArray(input) ||
    (Object.getPrototypeOf(input) !== null && Object.getPrototypeOf(input) !== Object.prototype) ||
    Reflect.ownKeys(input).length !== 3 ||
    !["budget", "cap", "amounts"].every((key) => Object.hasOwn(input, key))
  ) {
    throw new Error("Provide only a budget, a wallet cap and a list of payment amounts.");
  }
  const { budget, cap, amounts } = input as Record<string, unknown>;
  const intended = limit(budget, "Budget");
  const fixtureLimit = limit(cap, "Wallet limit").toString();
  if (
    !Array.isArray(amounts) ||
    amounts.length < 1 ||
    amounts.length > maxSteps ||
    Reflect.ownKeys(amounts).length !== amounts.length + 1
  ) {
    throw new Error(`Enter between 1 and ${maxSteps} payments.`);
  }
  let attempted = 0n;
  let spent = 0n;
  const steps: Spec["steps"] = [];
  for (let i = 0; i < amounts.length; i++) {
    const amount = stroops(amounts[i], `Payment ${i + 1}`);
    attempted += amount;
    if (attempted > funding) {
      throw new Error(
        "Keep all payment attempts together within 10 XLM, including expected denials.",
      );
    }
    // Expected state evolves only under the declared budget. Never let the
    // configuration under test rewrite later expectations.
    const allow = spent + amount <= intended;
    if (allow) spent += amount;
    steps.push({
      id: `pay-${i + 1}`,
      actor: "spender",
      action: "transfer",
      amount: amount.toString(),
      expected: allow ? "allow" : "deny",
    });
  }
  const spec = validateNormalized({
    version: 1,
    network: "testnet",
    implementation: "oz-0.8.0",
    account: "fixture",
    token: { id: NATIVE_TOKEN, decimals: 7 },
    actors: {
      admin: { allow: ["admin", "transfer"], deny: [] },
      spender: { allow: ["transfer"], deny: ["admin"] },
    },
    limit: intended.toString(),
    windowLedgers: 17280,
    expiresAt: null,
    execution: { local: true, testnet: false },
    steps,
  });
  return { spec, fixtureLimit };
}

export function boundaryTrial(budget: string, cap: string): Trial {
  const intended = limit(budget, "Budget");
  const actual = limit(cap, "Wallet limit");
  // biome-ignore lint/complexity/useMathMinMax: Math.min cannot accept bigint values.
  const smaller = intended < actual ? intended : actual;
  const first = smaller / 2n;
  const sequence = first === 0n ? [smaller, 1n] : [first, smaller - first, 1n];
  return { budget, cap, amounts: sequence.map(xlm) };
}

function specYaml(spec: Spec) {
  return stringify({
    ...spec,
    limit: xlm(spec.limit),
    steps: spec.steps.map((s) => ({ ...s, amount: xlm(s.amount) })),
  });
}

export function trialYaml(trial: Trial): string {
  return specYaml(prepareTrial(trial).spec);
}

export async function exportRegression(report: Report): Promise<Uint8Array<ArrayBuffer>> {
  const evidence = await verifyReport(JSON.stringify(report));
  if (
    evidence.origin !== "local" ||
    evidence.seed !== null ||
    evidence.results.some((r) => r.verdict !== "PASS" && r.verdict !== "FAIL")
  ) {
    throw new Error("Choose a completed local Playground run to export.");
  }
  const { spec, fixtureLimit } = prepareTrial({
    budget: xlm(evidence.spec.limit),
    cap: xlm(evidence.fixtureLimit),
    amounts: evidence.spec.steps.map((s) => xlm(s.amount)),
  });
  if (fixtureLimit !== evidence.fixtureLimit || canonical(spec) !== canonical(evidence.spec)) {
    throw new Error("This report does not match the Playground rules. Run a new Playground test.");
  }
  return regressionZip(specYaml(spec), evidence);
}
