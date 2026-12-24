import {
  Account,
  Address,
  Asset,
  Contract,
  hash,
  Networks,
  StrKey,
  scValToNative,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk/base";
import { Api, Server } from "@stellar/stellar-sdk/rpc";
import { z } from "zod";

// Match the reviewed Testnet artifact set in docs/research/stellar-capabilities.md.
const policy = "CC3CEYQAP6NPNFIYSWL5MVZRCPJZGWX4XO7WDEJOUVGO2FZX5OONYPA5";
const verifier = "CAAVTMCBXEIBPR64EAASKFXERVPYFZA2JYP5A3BG6PESWEFUJX5IHKN4";
const token = Asset.native().contractId(Networks.TESTNET);
const hashes = {
  account: "c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1",
  policy: "9bc17db0a804d6c82231a268c43bac1413650ea92cac0022e0d0a3b66ddc8189",
  verifier: "60e8798db610bdaf3370d39ebda56ee1dc2c15ce1c3a9e28b528bfa24a06b477",
};
const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
const ruleSchema = z.object({
  id: z.number(),
  valid_until: z.null(),
  context_type: z.union([
    z.tuple([z.literal("Default")]),
    z.tuple([z.literal("CallContract"), z.literal(token)]),
  ]),
  policies: z.union([z.tuple([]), z.tuple([z.literal(policy)])]),
  signers: z.tuple([
    z.tuple([z.literal("External"), z.literal(verifier), z.instanceof(Uint8Array)]),
  ]),
});
const usageSchema = z.object({
  spending_limit: z.bigint().positive(),
  period_ledgers: z.uint32().positive(),
  cached_total_spent: z.bigint().nonnegative(),
  spending_history: z.array(
    z.object({ amount: z.bigint().positive(), ledger_sequence: z.uint32() }),
  ),
});

export class InspectionError extends Error {
  readonly code: "INVALID" | "UNSUPPORTED" | "RPC";
  constructor(code: InspectionError["code"], message: string) {
    super(message);
    this.name = "InspectionError";
    this.code = code;
  }
}

export interface Inspection {
  network: "testnet";
  protocol: 30;
  account: string;
  implementation: "OpenZeppelin 0.8.0";
  token: string;
  policy: string;
  verifier: string;
  hashes: typeof hashes;
  rules: { id: 0 | 1; context: "Default" | "CallContract"; signer: string; ledger: number }[];
  spending: {
    limit: string;
    cachedSpent: string;
    periodLedgers: number;
    ledger: number;
    history: { amount: string; ledger: number }[];
  };
  scope: string;
}

async function verifyCode(server: Server, role: keyof typeof hashes, address: string) {
  const { executable } = await server.getContractInstance(address);
  const expected = hashes[role];
  if (
    executable.type !== "contractExecutableWasm" ||
    hex(executable.value.toBytes()) !== expected
  ) {
    throw new InspectionError("UNSUPPORTED", `Unsupported ${role} executable on Stellar Testnet.`);
  }
  if (hex(hash(await server.getContractWasmByHash(expected, "hex"))) !== expected) {
    throw new InspectionError("RPC", `Testnet returned inconsistent ${role} code.`);
  }
}

async function read(server: Server, target: string, method: string, ...args: xdr.ScVal[]) {
  // An unsigned simulation needs a transaction source. This zero public key has no wallet attached.
  const source = new Account(StrKey.encodeEd25519PublicKey(new Uint8Array(32)), "0");
  const tx = new TransactionBuilder(source, { fee: "100", networkPassphrase: Networks.TESTNET })
    .addOperation(new Contract(target).call(method, ...args))
    .setTimeout(60)
    .build();
  const sim = await server.simulateTransaction(tx, undefined, "enforce");
  if (Api.isSimulationError(sim) || Api.isSimulationRestore(sim) || !sim.result) {
    throw new InspectionError(
      "RPC",
      `Could not read ${method} on Testnet. Check the account and ledger availability.`,
    );
  }
  if (sim.result.auth.length)
    throw new InspectionError("UNSUPPORTED", "Unexpected authorization on a read.");
  return { ledger: sim.latestLedger, value: scValToNative(sim.result.retval) as unknown };
}

async function rule(
  server: Server,
  account: string,
  id: 0 | 1,
): Promise<Inspection["rules"][number]> {
  const { ledger, value } = await read(server, account, "get_context_rule", xdr.ScVal.scvU32(id));
  const result = ruleSchema.safeParse(value);
  if (
    !result.success ||
    result.data.id !== id ||
    result.data.context_type[0] !== (id === 0 ? "Default" : "CallContract") ||
    result.data.policies.length !== id ||
    result.data.signers[0][2].length !== 32
  ) {
    throw new InspectionError(
      "UNSUPPORTED",
      `Rule ${id} differs from the supported payment fixture.`,
    );
  }
  return {
    id,
    context: result.data.context_type[0],
    signer: StrKey.encodeEd25519PublicKey(result.data.signers[0][2]),
    ledger,
  };
}

export async function inspectAccount(account: string): Promise<Inspection> {
  if (!StrKey.isValidContract(account)) {
    throw new InspectionError("INVALID", "Enter a Stellar contract address beginning with C.");
  }
  const server = new Server("https://soroban-testnet.stellar.org", { timeout: 15000 });
  try {
    const network = await server.getNetwork();
    // SDK 17.5 declares a string. The public endpoint also returns a JSON number.
    const protocol: unknown = network.protocolVersion;
    if (network.passphrase !== Networks.TESTNET || (protocol !== 30 && protocol !== "30")) {
      throw new InspectionError("UNSUPPORTED", "Inspection requires Stellar Testnet protocol 30.");
    }
    await verifyCode(server, "account", account);
    await Promise.all([
      verifyCode(server, "policy", policy),
      verifyCode(server, "verifier", verifier),
    ]);
    const rules = await Promise.all([rule(server, account, 0), rule(server, account, 1)]);
    const { ledger, value } = await read(
      server,
      policy,
      "get_spending_limit_data",
      xdr.ScVal.scvU32(1),
      new Address(account).toScVal(),
    );
    const usage = usageSchema.safeParse(value);
    if (!usage.success)
      throw new InspectionError("UNSUPPORTED", "Unsupported spending policy data.");
    const data = usage.data;
    if (
      data.spending_history.some((h) => h.ledger_sequence > ledger) ||
      data.cached_total_spent !== data.spending_history.reduce((sum, h) => sum + h.amount, 0n)
    ) {
      throw new InspectionError("RPC", "Inconsistent spending history.");
    }
    return {
      network: "testnet",
      protocol: 30,
      account,
      implementation: "OpenZeppelin 0.8.0",
      token,
      policy,
      verifier,
      hashes: { ...hashes },
      rules,
      spending: {
        limit: String(data.spending_limit),
        cachedSpent: String(data.cached_total_spent),
        periodLedgers: data.period_ledgers,
        ledger,
        history: data.spending_history.map((h) => ({
          amount: String(h.amount),
          ledger: h.ledger_sequence,
        })),
      },
      scope:
        "Only rules 0 and 1 were inspected. Amounts are in stroops. Cached spending can include expired entries. These separate reads do not establish authorization behavior.",
    };
  } catch (error) {
    if (error instanceof InspectionError) throw error;
    throw new InspectionError(
      "RPC",
      "Could not read this account from Stellar Testnet. Check the address and try again.",
    );
  }
}
