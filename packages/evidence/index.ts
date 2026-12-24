import { StrKey } from "@stellar/stellar-sdk/base";
import { z } from "zod";
import { generate } from "../engine/generate.ts";
import { evaluate, pins, plan, type Result } from "../engine/index.ts";
import type { Run } from "../shared/index.ts";
import { canonical, digest, type Spec, validateNormalized } from "../spec/index.ts";

type Input = {
  spec: Spec;
  run: Run;
  commit: string;
  capturedAt: string;
  origin: "local" | "testnet" | "recording";
  seed: number | null;
  fixtureLimit: string;
};

export type Report = Input & {
  format: "permitlab/1";
  tool: "0.1.0";
  environment: "local" | "testnet";
  specHash: string;
  results: Result[];
  hash: string;
};

const sha = z.string().regex(/^[0-9a-f]{64}$/);
const contract = z
  .string()
  .length(56)
  .refine((id) => StrKey.isValidContract(id));
const publicKey = z
  .string()
  .length(56)
  .refine((id) => StrKey.isValidEd25519PublicKey(id));
const units = z
  .string()
  .regex(/^(0|[1-9][0-9]{0,38})$/)
  .refine(
    (s) => s.length < 39 || (s.length === 39 && s <= "170141183460469231731687303715884105727"),
  );
const positive = units.refine((s) => s !== "0");
const decision = z.enum(["allow", "deny"]);
const state = z.strictObject({ wallet: units, recipient: units, spent: units });
const observation = z.strictObject({
  amount: positive,
  observed: decision,
  code: z.uint32().nullable(),
  before: state,
  after: state,
  ledger: z.uint32().positive(),
  mode: z.enum(["local", "confirmed-testnet", "enforced-simulation"]),
  hash: sha.optional(),
});
const identity = z.strictObject({
  account: contract,
  policy: contract,
  verifier: contract,
  token: contract,
  admin: z.union([publicKey, sha]),
  spender: z.union([publicKey, sha]),
  recipient: z.union([publicKey, contract]),
  protocol: z.literal(30),
  hashes: z.strictObject({
    account: z.literal(pins.account),
    policy: z.literal(pins.policy),
    verifier: z.literal(pins.verifier),
  }),
});
const inputSchema = z.strictObject({
  spec: z.unknown().transform(validateNormalized),
  run: z.strictObject({ identity, steps: z.array(observation).min(1).max(64) }),
  commit: z.string().regex(/^[0-9a-f]{40}$/),
  capturedAt: z.iso.datetime().max(40),
  origin: z.enum(["local", "testnet", "recording"]),
  seed: z.uint32().nullable(),
  fixtureLimit: positive,
});
const reportSchema = z.strictObject({
  ...inputSchema.shape,
  format: z.literal("permitlab/1"),
  tool: z.literal("0.1.0"),
  environment: z.enum(["local", "testnet"]),
  specHash: sha,
  results: z
    .array(
      z.strictObject({
        id: z.string().regex(/^[a-z][a-z0-9_-]{0,63}$/),
        expected: decision,
        verdict: z.enum(["PASS", "FAIL", "INCONCLUSIVE", "ERROR", "UNSUPPORTED"]),
        reason: z.string().min(1).max(512),
        observation: observation.optional(),
      }),
    )
    .min(1)
    .max(64),
  hash: sha,
});

function validateProvenance(input: Input, environment: Report["environment"]) {
  const { spec, run, seed, fixtureLimit, origin } = input;
  const { account, policy, verifier, token, admin, spender, recipient } = run.identity;
  const local = environment === "local";
  if (
    local !== (origin === "local") ||
    new Set([account, policy, verifier, token, admin, spender, recipient]).size !== 7
  )
    throw new Error("Inconsistent report origin or fixture identity.");
  if (local) {
    if (!sha.safeParse(admin).success || !sha.safeParse(spender).success)
      throw new Error("Expected local signer bytes.");
    if (seed !== null && canonical(generate(spec, seed).steps) !== canonical(spec.steps))
      throw new Error("The seed does not reproduce these scenarios.");
  } else if (
    seed !== null ||
    fixtureLimit !== "50000000" ||
    ![admin, spender, recipient].every((k) => publicKey.safeParse(k).success) ||
    token !== spec.token.id ||
    policy !== "CC3CEYQAP6NPNFIYSWL5MVZRCPJZGWX4XO7WDEJOUVGO2FZX5OONYPA5" ||
    verifier !== "CAAVTMCBXEIBPR64EAASKFXERVPYFZA2JYP5A3BG6PESWEFUJX5IHKN4"
  ) {
    throw new Error("Unsupported Testnet provenance.");
  }
  const { requests, unsupported } = plan(spec, environment);
  if (unsupported) throw new Error(unsupported);
  if (requests.length !== run.steps.length) throw new Error("Incomplete or extra observations.");
  run.steps.forEach((step, i) => {
    const mode = local ? "local" : i === 0 ? "confirmed-testnet" : "enforced-simulation";
    if (
      step.mode !== mode ||
      (step.hash !== undefined) !== (mode === "confirmed-testnet") ||
      (!local && step.observed !== (i === 0 ? "allow" : "deny")) ||
      step.amount !== requests[i]?.amount
    )
      throw new Error(
        "Observation does not match its planned amount, mode or transaction reference.",
      );
    if (
      step.observed === "deny" &&
      step.code === 3221 &&
      BigInt(step.before.spent) + BigInt(step.amount) <= BigInt(fixtureLimit)
    )
      throw new Error("Reported spending-limit denial fits the configured allowance.");
  });
}

export async function createReport(input: Input): Promise<Report> {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid report input.");
  const data = parsed.data;
  const environment = data.origin === "local" ? "local" : "testnet";
  validateProvenance(data, environment);
  const body: Omit<Report, "hash"> = {
    ...data,
    format: "permitlab/1",
    tool: "0.1.0",
    environment,
    specHash: await digest(data.spec),
    results: evaluate(data.spec, data.run, environment),
  };
  return { ...body, hash: await digest(body) };
}

function readJson(text: string): unknown {
  const max = 256 * 1024;
  if (typeof text !== "string" || text.length > max || new TextEncoder().encode(text).length > max)
    throw new Error("Expected up to 256 KiB of JSON evidence.");
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error("Invalid evidence JSON.");
  }
  // Bound nesting before recursive serialization or schema processing.
  canonical(value);
  // Require JSON.stringify token spellings while allowing indentation and field order.
  // Duplicate keys and rounded or exponent-form numbers cannot survive this round trip.
  const compact = text.replace(/"(?:[^"\\]|\\.)*"|\s+/g, (s) => (s.startsWith('"') ? s : ""));
  if (compact !== JSON.stringify(value))
    throw new Error("Duplicate key or noncanonical JSON token.");
  return value;
}

// Offline consistency only. A checksum cannot authenticate a report's producer.
export async function verifyReport(text: string): Promise<Report> {
  const raw = readJson(text);
  const parsed = reportSchema.safeParse(raw);
  if (!parsed.success) throw new Error("Invalid PermitLab evidence schema.");
  const { hash, ...body } = parsed.data;
  if (canonical(raw) !== canonical(parsed.data)) throw new Error("Report spec must be normalized.");
  if (hash !== (await digest(body))) throw new Error("Report checksum mismatch.");
  if (body.specHash !== (await digest(body.spec)))
    throw new Error("Specification digest mismatch.");
  validateProvenance(body, body.environment);
  if (canonical(body.results) !== canonical(evaluate(body.spec, body.run, body.environment)))
    throw new Error("Reported verdicts differ from the engine evaluation.");
  return parsed.data;
}
