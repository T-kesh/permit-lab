import { StrKey } from "@stellar/stellar-sdk/base";
import type {
  Decision,
  ExecutionAdapter,
  Observation,
  Request,
  Run,
  State,
  Verdict,
} from "../shared/index.ts";
import { canonical, type Spec, validateNormalized } from "../spec/index.ts";

export type Result = {
  id: string;
  expected: Decision;
  verdict: Verdict;
  reason: string;
  observation?: Observation;
};
export type Environment = ExecutionAdapter["environment"];
export const pins = {
  account: "c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1",
  policy: "9bc17db0a804d6c82231a268c43bac1413650ea92cac0022e0d0a3b66ddc8189",
  verifier: "60e8798db610bdaf3370d39ebda56ee1dc2c15ce1c3a9e28b528bfa24a06b477",
} as const;
const initial: State = { wallet: "100000000", recipient: "50000000", spent: "0" };

export function plan(
  input: Spec,
  environment: Environment,
): { requests: Request[]; unsupported: string | null } {
  const spec = validateNormalized(input);
  const stop = (unsupported: string) => ({ requests: [], unsupported });
  if (spec.account !== "fixture") return stop("A named account supports inspection only.");
  if (!spec.execution[environment])
    return stop("The specification disables this execution environment.");
  if (spec.expiresAt !== null || spec.windowLedgers !== 17280)
    return stop("Only a 17280-ledger window without rule expiry is supported.");
  if (spec.steps.some((s) => s.actor !== "spender" || s.action !== "transfer"))
    return stop("Only direct transfers by the spending signer are supported.");
  if (
    environment === "testnet" &&
    spec.steps.map((s) => s.amount).join(",") !== "20000000,30000001"
  )
    return stop("Testnet requires the reviewed two-payment sequence.");
  const requests = spec.steps.map(({ id, actor, action, amount }) => ({
    id,
    actor,
    action,
    amount,
  }));
  return { requests, unsupported: null };
}

function blocked(spec: Spec, verdict: Verdict, reason: string): Result[] {
  return spec.steps.map(({ id, expected }) => ({ id, expected, verdict, reason }));
}
const validAmount = (s: unknown): s is string =>
  typeof s === "string" && /^(0|[1-9]\d{0,38})$/.test(s) && BigInt(s) < 1n << 127n;
const validState = (s: State) =>
  s && validAmount(s.wallet) && validAmount(s.recipient) && validAmount(s.spent);

function gaps(
  o: Observation,
  environment: Environment,
  i: number,
  previous: State,
  ledger: number,
): string | null {
  if (!validState(o.before) || !validState(o.after) || canonical(o.before) !== canonical(previous))
    return "Missing or discontinuous starting state.";
  if (
    !Number.isSafeInteger(o.ledger) ||
    o.ledger <= 0 ||
    o.ledger < ledger ||
    o.ledger > 0xffffffff
  )
    return "Missing or inconsistent ledger.";
  if (BigInt(o.amount) > BigInt(o.before.wallet)) return "The wallet cannot cover this payment.";
  if (environment === "local") {
    if (o.ledger !== 50001 + i || o.mode !== "local" || o.hash !== undefined)
      return "Expected local host evidence.";
  } else if (i === 0) {
    if (
      o.observed !== "allow" ||
      o.mode !== "confirmed-testnet" ||
      !o.hash ||
      !/^([0-9a-f]{64})$/.test(o.hash)
    )
      return "Expected a confirmed payment reference.";
  } else if (o.observed !== "deny" || o.mode !== "enforced-simulation" || o.hash !== undefined)
    return "Expected an enforced simulation without a transaction reference.";
  if (o.observed === "deny")
    return o.code === 3221 ? null : "The failure has no attributable spending-limit error.";
  return o.observed === "allow" && o.code === null ? null : "No confirmed authorization decision.";
}

function validIdentity(
  { account, policy, verifier, token, admin, spender, recipient }: Run["identity"],
  spec: Spec,
  env: Environment,
) {
  const contracts = [account, policy, verifier, token];
  if (
    !contracts.every((c) => typeof c === "string" && StrKey.isValidContract(c)) ||
    new Set([...contracts, admin, spender, recipient]).size !== 7
  )
    return false;
  const publicKey = (s: string) => typeof s === "string" && StrKey.isValidEd25519PublicKey(s);
  if (env === "local")
    return (
      [admin, spender].every((k) => typeof k === "string" && /^[a-f0-9]{64}$/.test(k)) &&
      (publicKey(recipient) || StrKey.isValidContract(recipient))
    );
  return (
    [admin, spender, recipient].every(publicKey) &&
    token === spec.token.id &&
    policy === "CC3CEYQAP6NPNFIYSWL5MVZRCPJZGWX4XO7WDEJOUVGO2FZX5OONYPA5" &&
    verifier === "CAAVTMCBXEIBPR64EAASKFXERVPYFZA2JYP5A3BG6PESWEFUJX5IHKN4"
  );
}

export function evaluate(input: Spec, run: Run, environment: Environment): Result[] {
  const spec = validateNormalized(input);
  const { unsupported } = plan(spec, environment);
  if (unsupported) return blocked(spec, "UNSUPPORTED", unsupported);
  if (
    !run?.identity?.hashes ||
    run.identity.protocol !== 30 ||
    !validIdentity(run.identity, spec, environment) ||
    canonical(run.identity.hashes) !== canonical(pins)
  )
    return blocked(spec, "INCONCLUSIVE", "Missing or incompatible fixture identity.");
  if (!Array.isArray(run.steps) || run.steps.length > spec.steps.length)
    return blocked(spec, "INCONCLUSIVE", "Unexpected observation count.");
  let previous = initial;
  let ledger = 0;
  let gap = false;
  return spec.steps.map(({ id, expected, amount }, i): Result => {
    const o = run.steps[i];
    const missing =
      gap ||
      !o ||
      o.amount !== amount ||
      o.ledger - (run.steps[0]?.ledger ?? 0) >= spec.windowLedgers
        ? "Missing or out-of-order observation."
        : gaps(o, environment, i, previous, ledger);
    if (!o || missing) {
      gap = true;
      return { id, expected, verdict: "INCONCLUSIVE", reason: missing ?? "Missing observation." };
    }
    previous = o.after;
    ledger = o.ledger;
    const result = (verdict: Verdict, reason: string): Result => ({
      id,
      expected,
      observation: o,
      verdict,
      reason,
    });
    const moved = o.observed === "allow" ? BigInt(amount) : 0n;
    if (
      BigInt(o.before.wallet) - BigInt(o.after.wallet) !== moved ||
      BigInt(o.after.recipient) - BigInt(o.before.recipient) !== moved ||
      BigInt(o.after.spent) - BigInt(o.before.spent) !== moved
    ) {
      gap = true;
      return result("FAIL", "Balance or spending changes contradict the observed decision.");
    }
    if (o.observed !== expected)
      return result(
        "FAIL",
        expected === "deny"
          ? "The signer could make a payment the specification denies."
          : "The spending policy denied a payment the specification allows.",
      );
    if (o.observed === "allow" && BigInt(o.after.spent) > BigInt(spec.limit))
      return result("FAIL", "The payment exceeded the declared cumulative limit.");
    return result(
      "PASS",
      moved === 0n
        ? "The policy denied the payment and state stayed unchanged."
        : "Balances and spending changed by the requested amount.",
    );
  });
}

export async function execute(input: Spec, adapter: ExecutionAdapter): Promise<Result[]> {
  const spec = validateNormalized(input);
  const { unsupported, requests } = plan(spec, adapter.environment);
  if (unsupported) return blocked(spec, "UNSUPPORTED", unsupported);
  try {
    return evaluate(spec, await adapter.execute(requests), adapter.environment);
  } catch {
    return blocked(
      spec,
      "ERROR",
      "The execution adapter failed. Check setup and any pending transaction before retrying.",
    );
  }
}
