import type { Step } from "../shared/index.ts";
import { type Spec, validateNormalized } from "../spec/index.ts";
import { plan } from "./index.ts";

// A seed chooses the first payment. The rest probes remaining, remaining + 1,
// and a single stroop after the allowance is exhausted. No chain data is used.
export function generate(input: Spec, seed: number): Spec {
  const spec = validateNormalized(input);
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
    throw new Error("Seed must be a uint32.");
  const unsupported = plan(spec, "local").unsupported;
  if (unsupported) throw new Error(unsupported);
  if (spec.actors.spender.deny.includes("transfer"))
    throw new Error("Generation requires a spending role.");
  const cap = Number(spec.limit);
  if (cap < 3 || cap > 50_000_000)
    throw new Error("Generation requires a cap from 3 to 50000000 stroops.");
  // This LCG is a reproducible integer sampler. It is never used for key material.
  const index = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  const first = 2 + (index % (cap - 2));
  const remaining = cap - first;
  const step = (id: string, amount: number, expected: Step["expected"]): Step => ({
    id,
    actor: "spender",
    action: "transfer",
    amount: String(amount),
    expected,
  });
  return validateNormalized({
    ...spec,
    steps: [
      step("below-limit", first, "allow"),
      step("one-over-remaining", remaining + 1, "deny"),
      step("exact-remaining", remaining, "allow"),
      step("after-exhaustion", 1, "deny"),
    ],
  });
}
