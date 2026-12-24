export type Decision = "allow" | "deny";
export type Verdict = "PASS" | "FAIL" | "INCONCLUSIVE" | "ERROR" | "UNSUPPORTED";
export type Mode = "local" | "confirmed-testnet" | "enforced-simulation";
export type State = { wallet: string; recipient: string; spent: string };
export type Step = {
  id: string;
  actor: "spender" | "admin";
  action: "transfer" | "admin";
  amount: string;
  expected: Decision;
};
export type Request = Omit<Step, "expected">;

export type Observation = {
  amount: string;
  observed: Decision;
  code: number | null;
  before: State;
  after: State;
  ledger: number;
  mode: Mode;
  hash?: string;
};
export type Identity = {
  account: string;
  policy: string;
  verifier: string;
  token: string;
  recipient: string;
  admin: string;
  spender: string;
  protocol: number;
  hashes: { account: string; policy: string; verifier: string };
};
export type Run = { identity: Identity; steps: Observation[] };

// A batch is an isolated sequence. Expected decisions never cross this boundary.
export interface ExecutionAdapter {
  environment: "local" | "testnet";
  execute(requests: readonly Request[]): Promise<Run>;
}

export function exitCode(results: readonly Verdict[]): 0 | 1 | 2 | 3 {
  if (results.includes("ERROR")) return 1;
  if (results.includes("FAIL")) return 2;
  return results.length > 0 && results.every((r) => r === "PASS") ? 0 : 3;
}
